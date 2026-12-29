-- Con una o dos letras salen las cartas que empiezan así, las más jugadas primero. Buscarlas en el momento obliga a leer miles de cartas del disco
-- (de 0,5 a 5 segundos la primera vez): la lista de cada principio se calcula una vez al día y se lee al instante. Ocupa unos 5 MB.
create table public.short_names (
  k text collate "C" not null,
  pos smallint not null,
  card_id uuid not null references public.cards(id) on delete cascade,
  primary key (k, pos)
);
create index short_names_card_idx on public.short_names (card_id);
alter table public.short_names enable row level security;
revoke all on public.short_names from public, anon, authenticated;
grant select on public.short_names to authenticated;
grant all on public.short_names to service_role;
create policy "catálogo" on public.short_names for select to authenticated using (true);

create function private.refresh_short_names() returns integer language plpgsql set search_path to '' as $$
declare n integer;
begin
  with usable as (
    select c.id, c.oracle_id, c.name, c.name_es, c.has_image, c.promo, c.is_base, c.eur_min, c.sort_key, s.released_at from public.cards c join public.sets s on s.code = c.set_code
    where not c.retired and c.oracle_id is not null and s.set_type not in ('token', 'memorabilia', 'minigame')
      and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')),
  names as (
    select distinct oracle_id, lower(extensions.unaccent(x)) as t from usable, unnest(array[name, name_es]) x where x is not null),
  starts as (
    -- Cada palabra del nombre da su primera letra y sus dos primeras. Delante, la que se llama justo así.
    select oracle_id, left(w.word, l.len) as k, min(case when t = left(w.word, l.len) then -1 when w.i = 1 then 0 else 1 end) as p
    from names, regexp_split_to_table(t, '[^a-z0-9]+') with ordinality w(word, i), (values (1), (2)) l(len)
    where length(w.word) >= l.len group by 1, 2),
  ranked as (
    select s.k, s.oracle_id, row_number() over (partition by s.k order by s.p, o.edhrec_rank nulls last, o.name) as pos
    from starts s join public.oracles o on o.oracle_id = s.oracle_id),
  best as (
    select distinct on (oracle_id) oracle_id, id from usable
    where oracle_id in (select oracle_id from ranked where pos <= 60)
    order by oracle_id, has_image desc, promo, is_base desc, (eur_min is null), released_at desc nulls last, sort_key)
  insert into public.short_names as t (k, pos, card_id)
  select r.k, r.pos, b.id from ranked r join best b on b.oracle_id = r.oracle_id where r.pos <= 60
  on conflict (k, pos) do update set card_id = excluded.card_id where t.card_id <> excluded.card_id;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.refresh_short_names() from public, anon, authenticated;
select private.refresh_short_names();
select cron.schedule('grimorio-letras', '50 4 * * *', 'select private.refresh_short_names()');

create or replace function public.search_cards(q text, max_rows integer default 60) returns setof public.cards
language plpgsql stable set search_path to '' set plan_cache_mode to force_custom_plan as $$
declare t text := replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', '');
begin
  if length(t) < 1 then return;
  elsif length(t) < 3 then
    -- Primero todas las versiones de las que se llaman justo así («Ow», «Ox»); después, una de cada carta que empieza así.
    return query
    with same as (
      select c.id, row_number() over (order by s.released_at desc nulls last, c.sort_key) as n from public.cards c join public.sets s on s.code = c.set_code
      where not c.retired and (c.search like t or c.search like t || ' %') and t in (lower(extensions.unaccent(c.name)), lower(extensions.unaccent(coalesce(c.name_es, '')))) order by 2 limit 60),
    ids as (select id, n from same union all select x.card_id, 1000 + x.pos from public.short_names x where x.k = t collate "C" and not exists (select 1 from same where same.id = x.card_id))
    select c.* from ids join public.cards c on c.id = ids.id where not c.retired order by ids.n limit least(max_rows, 250);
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
  elsif length(t) < 3 then
    -- Una versión de cada carta: la que se llama justo así, si la hay, y las que empiezan así.
    return query select c.* from public.short_names x join public.cards c on c.id = x.card_id where x.k = t collate "C" and not c.retired
      order by (t in (lower(extensions.unaccent(c.name)), lower(extensions.unaccent(coalesce(c.name_es, ''))))) desc, x.pos limit least(max_rows, 100);
    return;
  end if;
  select array_agg(c.id) into hits from public.cards c where c.search like '%' || t || '%';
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
