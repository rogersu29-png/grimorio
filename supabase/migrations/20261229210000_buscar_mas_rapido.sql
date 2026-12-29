-- 1) Pegar una lista ya no recorre todos los nombres: con el servidor en frío tardaba unos seis segundos.
-- «unaccent» no se puede usar en un índice porque su diccionario podría cambiar. Aquí se fija el de siempre.
create function public.plain_name(t text) returns text language sql immutable strict parallel safe set search_path to '' as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, t))
$$;
revoke all on function public.plain_name(text) from public, anon;
grant execute on function public.plain_name(text) to authenticated, service_role;
create index oracles_plain_idx on public.oracles (public.plain_name(name));
create index oracles_half_idx on public.oracles (split_part(public.plain_name(name), ' // ', 1)) where name like '% // %';
create index cards_es_idx on public.cards (public.plain_name(name_es)) where name_es is not null;
create index cards_es_half_idx on public.cards (split_part(public.plain_name(name_es), ' // ', 1)) where name_es like '% // %';
-- Sin estadísticas de los índices nuevos, la base de datos sigue recorriendo la tabla.
analyze public.oracles;
analyze public.cards;

create or replace function public.match_cards(p jsonb) returns jsonb language plpgsql stable set search_path to '' as $$
declare q jsonb; hit jsonb; es jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'k', public.name_key(x.name), 's', lower(x."set"), 'n', lower(x.num))), '[]') into q
  from (select * from jsonb_to_recordset(p) t(i int, name text, "set" text, num text) where length(trim(name)) > 0 limit 400) x;
  -- Primero por el nombre en inglés; lo que falte, por el español. Un nombre entero gana a media carta.
  select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'o', v.oracle_id)), '[]') into hit
  from jsonb_to_recordset(q) x(i int, k text) cross join lateral (
    select m.oracle_id from (
      select o.oracle_id, 0 as r from public.oracles o where public.plain_name(o.name) = x.k
      union all select o.oracle_id, 1 from public.oracles o where o.name like '% // %' and split_part(public.plain_name(o.name), ' // ', 1) = x.k) m
    where public.in_decks(m.oracle_id) order by m.r limit 1) v;
  if jsonb_array_length(hit) < jsonb_array_length(q) then
    select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'o', v.oracle_id)), '[]') into es
    from jsonb_to_recordset(q) x(i int, k text) cross join lateral (
      select m.oracle_id from (
        select distinct c.oracle_id, 0 as r from public.cards c where c.name_es is not null and c.oracle_id is not null and public.plain_name(c.name_es) = x.k
        union all select distinct c.oracle_id, 1 from public.cards c where c.name_es like '% // %' and c.oracle_id is not null and split_part(public.plain_name(c.name_es), ' // ', 1) = x.k) m
      where public.in_decks(m.oracle_id) order by m.r limit 1) v
    where not exists (select 1 from jsonb_to_recordset(hit) h(i int) where h.i = x.i);
    hit := hit || es;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'exact', v.exact, 'card', to_jsonb(v.c) - 'search' - 'usd' - 'usd_foil' - 'layout' - 'promo') order by x.i), '[]')
    from jsonb_to_recordset(hit) h(i int, o uuid) join jsonb_to_recordset(q) x(i int, s text, n text) on x.i = h.i
    cross join lateral (
      select c, coalesce(c.set_code = x.s and lower(c.collector_number) = x.n, false) as exact
      from public.cards c join public.sets s on s.code = c.set_code where c.oracle_id = h.o and not c.retired
        and s.set_type not in ('token','memorabilia','minigame') and coalesce(c.layout, '') not in ('token','double_faced_token','emblem','art_series','planar','scheme','vanguard')
      order by coalesce(c.set_code = x.s and lower(c.collector_number) = x.n, false) desc, coalesce(c.set_code = x.s, false) desc,
        c.has_image desc, c.promo, c.is_base desc, (c.eur_min is null), s.released_at desc nulls last, c.sort_key limit 1) v);
end $$;

-- 2) Con tres letras, como con una y dos: las 60 más jugadas que empiezan así, ya preparadas. Antes se leían miles de cartas para enseñar 250.
-- 3) Hallazgo de Gemini: si un principio se queda con menos cartas, se quitan las filas que sobran al final.
create or replace function private.refresh_short_names() returns integer language plpgsql set search_path to '' as $$
declare n integer;
begin
  with usable as (
    select c.id, c.oracle_id, c.name, c.name_es, c.has_image, c.promo, c.is_base, c.eur_min, c.sort_key, s.released_at from public.cards c join public.sets s on s.code = c.set_code
    where not c.retired and c.oracle_id is not null and s.set_type not in ('token', 'memorabilia', 'minigame')
      and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')),
  names as (
    select distinct oracle_id, lower(extensions.unaccent(x)) as t from usable, unnest(array[name, name_es]) x where x is not null),
  starts as (
    -- Cada palabra del nombre da sus una, dos y tres primeras letras. Delante, la que se llama justo así.
    select oracle_id, left(w.word, l.len) as k, min(case when t = left(w.word, l.len) then -1 when w.i = 1 then 0 else 1 end) as p
    from names, regexp_split_to_table(t, '[^a-z0-9]+') with ordinality w(word, i), (values (1), (2), (3)) l(len)
    where length(w.word) >= l.len group by 1, 2),
  ranked as (
    select s.k, s.oracle_id, row_number() over (partition by s.k order by s.p, o.edhrec_rank nulls last, o.name) as pos
    from starts s join public.oracles o on o.oracle_id = s.oracle_id),
  best as (
    select distinct on (oracle_id) oracle_id, id from usable
    where oracle_id in (select oracle_id from ranked where pos <= 60)
    order by oracle_id, has_image desc, promo, is_base desc, (eur_min is null), released_at desc nulls last, sort_key),
  list as materialized (select r.k collate "C" as k, r.pos, b.id from ranked r join best b on b.oracle_id = r.oracle_id where r.pos <= 60),
  gone as (delete from public.short_names t where not exists (select 1 from list l where l.k = t.k and l.pos = t.pos) returning 1),
  put as (
    insert into public.short_names as t (k, pos, card_id) select l.k, l.pos, l.id from list l
    on conflict (k, pos) do update set card_id = excluded.card_id where t.card_id <> excluded.card_id returning 1)
  select (select count(*) from gone) + (select count(*) from put) into n;
  return n;
end $$;
select private.refresh_short_names();

-- Lo escrito tiene su lista preparada: una o dos letras, o tres sin signos y con alguna carta que empiece así.
create function public.is_short(t text) returns boolean language sql stable set search_path to '' as $$
  select length(t) < 3 or (t ~ '^[a-z0-9]{3}$' and exists (select 1 from public.short_names x where x.k = t collate "C"))
$$;
revoke all on function public.is_short(text) from public, anon;
grant execute on function public.is_short(text) to authenticated, service_role;

create or replace function public.search_cards(q text, max_rows integer default 60) returns setof public.cards
language plpgsql stable set search_path to '' set plan_cache_mode to force_custom_plan as $$
declare t text := replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', '');
begin
  if length(t) < 1 then return;
  elsif public.is_short(t) then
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
  elsif public.is_short(t) then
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
