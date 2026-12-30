-- Buscar cartas por tribu o tema leyendo todos los textos tardaba siete segundos en frío. Ahora cada carta lleva sus palabras preparadas y con índice.
alter table public.staples add column words tsvector not null default '';
alter table public.staples set (fillfactor = 85);
create index staples_words_idx on public.staples using gin (words) with (fastupdate = off);

create or replace function private.refresh_staples() returns integer language plpgsql set search_path to '' set statement_timeout to '120s' as $$
declare n integer;
begin
  with usable as (
    select c.*, s.released_at, s.set_type from public.cards c join public.sets s on s.code = c.set_code
    where not c.retired and c.oracle_id is not null and s.set_type not in ('token', 'memorabilia', 'minigame')
      and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')),
  best as (select distinct on (u.oracle_id) u.oracle_id, u.id, u.type_line, split_part(u.type_line, ' // ', 1) as front from usable u
    order by u.oracle_id, u.has_image desc, u.promo, u.is_base desc, (u.eur_min is null), u.released_at desc nulls last, u.sort_key),
  low as (select u.oracle_id, (min(u.eur_min) * 100)::integer as low from usable u group by 1),
  list as materialized (
    select b.oracle_id, b.id, public.color_bits(o.color_identity) as colors, coalesce(o.edhrec_rank, 1000000) as rank, l.low,
      (b.front ~ 'Legendary' and (b.front ~ 'Creature' or (b.front ~ 'Vehicle|Spacecraft' and o.power is not null)) or coalesce(o.oracle_text, '') ~ 'can be your commander') as lead,
      strip(to_tsvector('simple', coalesce(b.type_line, '') || ' ' || coalesce(o.oracle_text, ''))) as words
    from best b join public.oracles o on o.oracle_id = b.oracle_id join low l on l.oracle_id = b.oracle_id where o.legalities->>'commander' = 'legal'),
  gone as (delete from public.staples t where not exists (select 1 from list l where l.oracle_id = t.oracle_id) returning 1),
  put as (
    insert into public.staples as t (oracle_id, card_id, colors, rank, low, lead, words) select * from list
    on conflict (oracle_id) do update set card_id = excluded.card_id, colors = excluded.colors, rank = excluded.rank, low = excluded.low, lead = excluded.lead, words = excluded.words
    where (t.card_id, t.colors, t.rank, t.low, t.lead, t.words) is distinct from (excluded.card_id, excluded.colors, excluded.rank, excluded.low, excluded.lead, excluded.words) returning 1)
  select (select count(*) from gone) + (select count(*) from put) into n;
  return n;
end $$;
-- Vaciarla antes evita que se quede al doble de tamaño: se rellena entera.
truncate public.staples;
select private.refresh_staples();

-- «Goblin» encuentra también «Goblins». De una expresión con varias palabras tienen que estar todas; de varias expresiones basta una.
create function public.theme_query(p_words text[]) returns tsquery language sql immutable set search_path to '' as $$
  select nullif(string_agg('(' || q || ')', ' | '), '')::tsquery from (
    select (select string_agg(w || ':*', ' & ') from regexp_split_to_table(lower(x), '[^a-z0-9]+') w where length(w) > 2) as q from unnest(p_words[1:8]) x) y where q is not null
$$;

create or replace function public.deck_pool(p_colors integer, p_words text[] default '{}', p_limit integer default 900) returns jsonb language plpgsql stable set search_path to '' as $$
declare w tsquery := public.theme_query(p_words);
begin
  return (
    with a as (select s.oracle_id from public.staples s where (s.colors::integer & ~p_colors) = 0 order by s.rank limit least(p_limit, 1500)),
    b as (select s.oracle_id from public.staples s where w is not null and s.words @@ w and (s.colors::integer & ~p_colors) = 0 and s.rank < 1000000 order by s.rank limit 400),
    -- Las tierras básicas, siempre.
    k as (select o.oracle_id from public.oracles o where public.plain_name(o.name) in ('plains', 'island', 'swamp', 'mountain', 'forest', 'wastes'))
    select coalesce(jsonb_agg(public.card_brief(s)), '[]') from public.staples s where s.oracle_id in (select a.oracle_id from a union select b.oracle_id from b union select k.oracle_id from k));
end $$;

create or replace function public.deck_leads(p_colors integer default null, p_words text[] default '{}', p_limit integer default 60) returns jsonb language plpgsql stable set search_path to '' as $$
declare w tsquery := public.theme_query(p_words);
begin
  return (select coalesce(jsonb_agg(public.card_brief(q.s) order by q.hit desc, (q.s).rank), '[]') from (
    select s, coalesce(s.words @@ w, false) as hit from public.staples s
    where s.lead and s.rank < 1000000 and (p_colors is null or s.colors = p_colors) order by 2 desc, s.rank limit least(p_limit, 200)) q);
end $$;
revoke all on function public.theme_query(text[]) from public, anon;
grant execute on function public.theme_query(text[]) to authenticated, service_role;
