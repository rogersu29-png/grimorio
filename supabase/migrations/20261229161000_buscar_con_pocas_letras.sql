-- Con una o dos letras, buscar en mitad de los nombres recorre las 111.000 cartas y puede pasar del límite de 8 segundos.
-- Con tan pocas se buscan solo las que se llaman justo así («Ow», «Ox»), que sí usan el índice. Desde tres letras, igual que antes.
create or replace function public.search_cards(q text, max_rows integer default 60) returns setof public.cards
language plpgsql stable set search_path to '' set plan_cache_mode to force_custom_plan as $$
declare t text := replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', '');
begin
  if length(t) < 1 then return;
  elsif length(t) < 3 then
    return query select c.* from public.cards c join public.sets s on s.code = c.set_code
      where not c.retired and (c.search like t or c.search like t || ' %')
      order by s.released_at desc nulls last, c.sort_key limit least(max_rows, 250);
  else
    return query select c.* from public.cards c join public.sets s on s.code = c.set_code
      where not c.retired and c.search like '%' || t || '%'
      order by (t in (lower(extensions.unaccent(c.name)), lower(extensions.unaccent(coalesce(c.name_es, ''))), lower(extensions.unaccent(split_part(c.name, ' // ', 1))), lower(extensions.unaccent(split_part(coalesce(c.name_es, ''), ' // ', 1))))) desc,
        (c.search like t || '%') desc, s.released_at desc nulls last, c.sort_key
      limit least(max_rows, 250);
  end if;
end $$;

create or replace function public.search_deck_cards(q text, max_rows integer default 40) returns setof public.cards
language plpgsql stable set search_path to '' set plan_cache_mode to force_custom_plan as $$
declare t text := replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', ''); hits uuid[];
begin
  if length(t) < 1 then return;
  elsif length(t) < 3 then select array_agg(distinct c.id) into hits from public.cards c where c.search like t or c.search like t || ' %';
  else select array_agg(c.id) into hits from public.cards c where c.search like '%' || t || '%'; end if;
  return query
  with m as (
    select c.oracle_id, min(case when c.search like t || '%' then 0 else 1 end) as p
    from public.cards c join public.sets s on s.code = c.set_code
    where c.id = any(hits) and not c.retired and s.set_type not in ('token', 'memorabilia', 'minigame')
      and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')
    group by c.oracle_id),
  top as (
    select m.oracle_id, row_number() over (order by m.p, o.edhrec_rank nulls last, o.name) as n
    from m join public.oracles o on o.oracle_id = m.oracle_id order by n limit least(max_rows, 100))
  select v.* from top cross join lateral (
    select x.* from public.cards x join public.sets s on s.code = x.set_code
    where x.oracle_id = top.oracle_id and not x.retired and s.set_type not in ('token', 'memorabilia', 'minigame')
    order by x.has_image desc, x.promo, x.is_base desc, (x.eur_min is null), s.released_at desc nulls last, x.sort_key limit 1) v
  order by top.n;
end $$;
