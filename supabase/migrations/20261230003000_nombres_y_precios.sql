-- Más cartas con su nombre en español y con precio.

-- ---------- Nombres ----------
-- Muchas versiones (promos, Commander, The List) no se imprimieron en español, pero otra edición de la misma carta sí: vale ese nombre.
-- id_es se queda vacío, así que la imagen sigue siendo la que existe y el idioma al añadirla no cambia.
create function private.fill_names(p_max integer default 8000) returns integer
language plpgsql security definer set search_path to '' set statement_timeout to '120s' as $$
declare k integer;
begin
  with es as materialized (
    -- El de la edición española más nueva. Si alguna lo trae en inglés por error, antes otra.
    select distinct on (c.oracle_id) c.oracle_id, c.name, c.name_es
    from public.cards c join public.sets s on s.code = c.set_code
    where c.id_es is not null and c.name_es is not null and c.oracle_id is not null
    order by c.oracle_id, (c.name_es = c.name), s.released_at desc nulls last, c.sort_key, c.id),
  half as materialized (
    select distinct on (split_part(e.name, ' // ', 1)) split_part(e.name, ' // ', 1) as name, split_part(e.name_es, ' // ', 1) as name_es
    from es e order by split_part(e.name, ' // ', 1), (e.name like '% // %'), e.oracle_id),
  w as (
    select c.id, coalesce(e.name_es, h.name_es || ' // ' || h.name_es) as said
    from public.cards c left join es e on e.oracle_id = c.oracle_id
      -- Las cartas de arte se llaman «Isla // Isla» y no son la misma carta que la Isla.
      left join half h on e.oracle_id is null and c.name = h.name || ' // ' || h.name
    where not c.retired and (c.name_es is null or (c.name_es = c.name and c.id_es is null) or (c.name_es = c.name and e.name_es is not null))
      and coalesce(e.name_es, h.name_es || ' // ' || h.name_es) <> c.name
    limit p_max)
  update public.cards c set name_es = w.said, search = lower(extensions.unaccent(c.name || ' ' || w.said)) from w where c.id = w.id;
  get diagnostics k = row_count;
  return k;
end $$;

-- ---------- Foils que Cardmarket vende dentro del mismo producto ----------
-- En la 7.ª, 8.ª y 9.ª edición, Warhammer y algunos Secret Lair, la versión foil tiene número propio («233★») pero en Cardmarket es el producto normal en foil.
alter table public.cards add column market_shared boolean not null default false;
comment on column public.cards.market_shared is 'Usa el producto de su versión normal. Solo vale su precio foil.';

create function private.link_foils() returns integer
language plpgsql security definer set search_path to '' as $$
declare k integer;
begin
  update public.cards f set cardmarket_id = b.cardmarket_id, market_shared = true
  from public.cards b
  where f.cardmarket_id is null and not f.retired and f.collector_number like '%★' and f.finishes = '{foil}'
    and b.set_code = f.set_code and b.collector_number = rtrim(f.collector_number, '★') and b.oracle_id = f.oracle_id and b.lang = f.lang
    -- Si la normal ya existe en foil, la de la estrella es otro tratamiento y ese precio no es el suyo.
    and b.finishes = '{nonfoil}' and b.cardmarket_id is not null and not b.market_shared and not b.retired;
  get diagnostics k = row_count;
  return k;
end $$;

-- La descarga diaria trae el producto vacío para estas cartas: no se pierde el que se les puso. Si un día trae el suyo, manda ese.
create function private.keep_market() returns trigger language plpgsql set search_path to '' as $$
begin
  if old.market_shared and new.cardmarket_id is null then new.cardmarket_id := old.cardmarket_id;
  elsif old.market_shared and new.cardmarket_id is distinct from old.cardmarket_id then new.market_shared := false;
  end if;
  return new;
end $$;
create trigger conservar_producto before update of cardmarket_id on public.cards for each row execute function private.keep_market();

-- Igual que antes, salvo que a estas cartas nunca se les pone el precio de la normal.
CREATE OR REPLACE FUNCTION public.ingest_prices(p_day date, p_from integer, p_to integer, p_ids integer[], p_trend integer[], p_foil integer[])
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
 SET plan_cache_mode TO 'force_custom_plan'
 SET statement_timeout TO '30s'
AS $function$
declare k integer;
begin
  if exists (select 1 from public.price_readings where day >= p_day) then return 0; end if;
  with f as (select u.id, nullif(u.t, 0) as t, nullif(u.tf, 0) as tf from unnest(p_ids, p_trend, p_foil) as u(id, t, tf)),
  x as (
    select c.id, c.n, c.history_from, (c.eur * 100)::int as e0, (c.eur_foil * 100)::int as g0, c.eur_missing as em, c.foil_missing as gm,
      case when 'nonfoil' = any(c.finishes) then f.t end as e,
      case when not ('nonfoil' = any(c.finishes)) then coalesce(f.tf, case when not c.market_shared then f.t end) when cardinality(c.finishes) > 1 then f.tf end as g
    from public.cards c left join f on f.id = c.cardmarket_id
    where c.cardmarket_id between p_from and p_to),
  y as (select x.*, case when e is null and e0 is not null then coalesce(em, p_day) end as em1, case when g is null and g0 is not null then coalesce(gm, p_day) end as gm1 from x),
  -- Si la fuente deja de dar un precio, el último vale 7 días. Después, la carta queda sin precio.
  z as (select y.id, y.n, y.history_from, e0, g0, em, gm,
      coalesce(e, case when em1 > p_day - 7 then e0 end) as e1, coalesce(g, case when gm1 > p_day - 7 then g0 end) as g1,
      case when em1 > p_day - 7 then em1 end as em2, case when gm1 > p_day - 7 then gm1 end as gm2 from y),
  h as (
    insert into public.card_prices (card, day, eur, foil)
    select n, p_day, e1, g1 from z
    where case when history_from is null then coalesce(e1, g1) is not null else (e1, g1) is distinct from (e0, g0) end
    on conflict do nothing returning 1),
  u as (
    update public.cards c set eur = z.e1 / 100.0, eur_foil = z.g1 / 100.0, eur_missing = z.em2, foil_missing = z.gm2,
      history_from = coalesce(c.history_from, case when coalesce(z.e1, z.g1) is not null then p_day end)
    from z where c.id = z.id and ((z.e1, z.g1, z.em2, z.gm2) is distinct from (z.e0, z.g0, z.em, z.gm) or (c.history_from is null and coalesce(z.e1, z.g1) is not null))
    returning 1)
  select count(*) into k from h;
  return k;
end $function$;

CREATE OR REPLACE FUNCTION public.ingest_quotes(p_from integer, p_to integer, p_ids integer[], p_low integer[], p_low_foil integer[], p_avg integer[], p_avg_foil integer[])
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
 SET plan_cache_mode TO 'force_custom_plan'
 SET statement_timeout TO '30s'
AS $function$
declare k integer;
begin
  with f as (select u.id, nullif(u.l, 0) as l, nullif(u.lf, 0) as lf, nullif(u.a, 0) as a, nullif(u.af, 0) as af from unnest(p_ids, p_low, p_low_foil, p_avg, p_avg_foil) as u(id, l, lf, a, af)),
  -- Mismo reparto que en ingest_prices: si la carta solo existe en foil, el precio normal del producto es el suyo.
  x as (
    select c.id, case when b.normal then f.l end as l, case when not b.normal then coalesce(f.lf, case when not c.market_shared then f.l end) when cardinality(c.finishes) > 1 then f.lf end as lf,
      case when b.normal then f.a end as a, case when not b.normal then coalesce(f.af, case when not c.market_shared then f.a end) when cardinality(c.finishes) > 1 then f.af end as af
    from public.cards c cross join lateral (select 'nonfoil' = any(c.finishes) as normal) b left join f on f.id = c.cardmarket_id
    where c.cardmarket_id between p_from and p_to),
  w as (
    insert into public.card_quotes as t (card_id, low, low_foil, avg30, avg30_foil)
    select x.id, x.l, x.lf, x.a, x.af from x left join public.card_quotes q on q.card_id = x.id
    where (x.l, x.lf, x.a, x.af) is distinct from (q.low, q.low_foil, q.avg30, q.avg30_foil)
    on conflict (card_id) do update set low = excluded.low, low_foil = excluded.low_foil, avg30 = excluded.avg30, avg30_foil = excluded.avg30_foil
    returning 1)
  select count(*) into k from w;
  return k;
end $function$;

-- Igual que antes, sin tomar por subida un precio que estaba mal y se ha corregido.
CREATE OR REPLACE FUNCTION private.refresh_movers(p_force boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d date; p date; k integer;
begin
  select max(r.day) into d from public.price_readings r;
  select max(r.day) into p from public.price_readings r where r.day <= d - 7;
  if p is null or p < d - 14 or not exists (select 1 from public.sync_state s where s.quotes_day >= d) then return 0; end if;
  if not p_force and exists (select 1 from public.market_movers m where m.day >= d) then return 0; end if;
  with c as materialized (
    select c.id, c.n, coalesce(c.oracle_id, c.id) as same, c.set_code, c.eur, q.avg30 / 100.0 as avg30
    from public.cards c join public.sets s on s.code = c.set_code join public.card_quotes q on q.card_id = c.id
    where c.eur >= 5 and c.eur_missing is null and not c.retired and not s.digital and 'nonfoil' = any(c.finishes) and s.set_type not in ('memorabilia', 'token', 'minigame')
      -- Ediciones que casi no se venden: un solo anuncio les mueve el precio.
      and c.set_code not in ('lea', 'leb', '2ed', 'ced', 'cei', 'fbb', '4bb', 'sum', 'ren', 'rin', '30a')
      -- La oferta más barata y la media de 30 días tienen que acompañar al precio. Si no, es un dato suelto.
      and q.low >= c.eur * 25 and q.avg30 between c.eur * 40 and c.eur * 250),
  m as materialized (
    select c.*, x.eur / 100.0 as prev, c.eur / (x.eur / 100.0) - 1 as move
    from c cross join lateral (select h.eur from public.card_prices h where h.card = c.n and h.day <= p order by h.day desc limit 1) x where x.eur > 0
      -- Multiplicarse por más de diez en una semana es un precio que estaba mal y se ha corregido, no una subida.
      and c.eur <= x.eur / 10.0),
  -- Una versión por carta y dos cartas por expansión como mucho: si no, una expansión recién salida ocupa toda la lista.
  sided as (select m.*, case when m.move > 0 then 'up' else 'down' end as kind from m where (m.move >= 0.03 and m.eur >= m.avg30 * 0.95) or (m.move <= -0.03 and m.eur <= m.avg30)),
  one as (select s.*, row_number() over (partition by s.kind, s.same order by abs(s.move) desc, s.id) as v from sided s),
  two as (select o.*, row_number() over (partition by o.kind, o.set_code order by abs(o.move) desc, o.id) as e from one o where o.v = 1),
  top as (select t.*, row_number() over (partition by t.kind order by abs(t.move) desc, t.id) as pos from two t where t.e <= 2),
  any_ as (select r.*, row_number() over (order by random()) as pos from (select distinct on (m.same) m.* from m order by m.same, random()) r),
  w as (
    insert into public.market_movers as t (kind, pos, card_id, price, prev, day, prev_day)
    select z.kind, z.pos, z.id, z.eur, z.prev, d, p from (select kind, pos, id, eur, prev from top where pos <= 20 union all select 'random', pos, id, eur, prev from any_ where pos <= 60) z
    on conflict (kind, pos) do update set card_id = excluded.card_id, price = excluded.price, prev = excluded.prev, day = excluded.day, prev_day = excluded.prev_day
    returning 1)
  select count(*) into k from w;
  return k;
end $function$;

revoke all on function private.fill_names(integer), private.link_foils(), private.keep_market() from public, anon, authenticated;

-- Cada noche, antes de leer los precios: lo que haya llegado nuevo ese día.
select cron.schedule('grimorio-nombres', '10 1 * * *', 'select private.link_foils(), private.fill_names()');
