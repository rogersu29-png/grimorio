-- Dos históricos separados:
--   Mercado (card_prices, card_price_weeks): precio de cada impresión, la tenga alguien o no. Común a todos.
--   Colección (collection_moves, valuation_snapshots): cantidades y valor de cada usuario en cada fecha. Privado.
-- Los precios van en céntimos. Los días son los de Madrid.

-- ---------- Mercado ----------
create table public.price_sources (id smallint primary key, name text not null, metric text not null, currency text not null, url text not null);
insert into public.price_sources values
  (1, 'Cardmarket', 'Tendencia', 'EUR', 'https://www.cardmarket.com/en/Magic/Data/Price-Guide'),
  (3, 'Cardmarket, por MTGJSON', 'Tendencia', 'EUR', 'https://mtgjson.com');

-- Una lectura por día. Si un día no está aquí, ese día no se leyó: no se inventa.
create table public.price_readings (
  day date primary key,
  source smallint not null references public.price_sources(id),
  file_at timestamptz,
  read_at timestamptz not null default now(),
  cards integer not null default 0,
  changed integer not null default 0
);

-- Solo se escribe cuando el precio cambia. Entre dos filas, el precio se mantuvo en todas las lecturas.
create table public.card_prices (card integer not null, day date not null, eur integer, foil integer, primary key (card, day));

-- Detalle antiguo de las cartas que nadie ha tenido: un precio por semana, el del primer día leído (price_weeks.day).
create table public.price_weeks (year smallint not null, week smallint not null, day date not null unique, primary key (year, week));
create table public.card_price_weeks (card integer not null, year smallint not null, eur integer[], foil integer[], primary key (card, year)) with (fillfactor = 60);

-- cards.n: número corto para el histórico. history_from: primer día con precio. *_missing: desde cuándo falta en la fuente.
alter table public.cards drop column usd, drop column usd_foil;
alter table public.cards set (fillfactor = 85, autovacuum_vacuum_scale_factor = 0.05);
alter table public.cards add column n integer generated always as identity;
create unique index cards_n_idx on public.cards (n);
create index cards_market_idx on public.cards (cardmarket_id);
alter table public.cards add column history_from date, add column eur_missing date, add column foil_missing date;
alter table public.sync_state add column prices_day date, add column db_mb integer;

create function public.today() returns date language sql stable set search_path to '' as $$ select (now() at time zone 'Europe/Madrid')::date $$;

-- Guarda una parte de la guía de precios (los productos entre p_from y p_to). Repetirla no cambia nada.
create function public.ingest_prices(p_day date, p_from integer, p_to integer, p_ids integer[], p_trend integer[], p_foil integer[]) returns integer
language plpgsql set search_path to '' as $$
declare k integer;
begin
  if exists (select 1 from public.price_readings where day >= p_day) then return 0; end if;
  with f as (select u.id, nullif(u.t, 0) as t, nullif(u.tf, 0) as tf from unnest(p_ids, p_trend, p_foil) as u(id, t, tf)),
  x as (
    select c.id, c.n, c.history_from, (c.eur * 100)::int as e0, (c.eur_foil * 100)::int as g0, c.eur_missing as em, c.foil_missing as gm,
      case when 'nonfoil' = any(c.finishes) then f.t end as e,
      case when not ('nonfoil' = any(c.finishes)) then coalesce(f.tf, f.t) when cardinality(c.finishes) > 1 then f.tf end as g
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
end $$;

-- Cierra la lectura del día. A partir de aquí ese día ya no cambia.
create function public.finish_prices(p_day date, p_file_at timestamptz) returns integer language plpgsql set search_path to '' as $$
declare k integer;
begin
  select count(*) into k from public.card_prices where day = p_day;
  insert into public.price_readings (day, source, file_at, cards, changed)
  select p_day, 1, p_file_at, count(*) filter (where eur_min is not null), k from public.cards
  on conflict do nothing;
  update public.sets s set value_min = x.v, value_min_base = x.vb
  from (select set_code, coalesce(sum(eur_min), 0) as v, coalesce(sum(eur_min) filter (where is_base), 0) as vb from public.cards where not retired group by set_code) x
  where s.code = x.set_code and (s.value_min, s.value_min_base) is distinct from (x.v, x.vb);
  update public.sync_state set prices_day = greatest(prices_day, p_day), db_mb = pg_database_size(current_database()) / 1048576 where id;
  return k;
end $$;

create function public.price_day_done(p_day date) returns boolean language sql stable set search_path to '' as $$
  select exists (select 1 from public.price_readings where day >= p_day)
$$;

-- La descarga de Scryfall ya no toca los precios: solo da uno provisional a las cartas nuevas, hasta la siguiente lectura.
create or replace function public.ingest_cards(p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.oracles as t (oracle_id, name, oracle_text, color_identity, keywords, legalities, edhrec_rank)
  select distinct on (r.oracle_id) r.oracle_id, r.name, r.oracle_text, r.color_identity, r.keywords, r.legalities, r.edhrec_rank
  from jsonb_to_recordset(p) r(oracle_id uuid, name text, oracle_text text, color_identity text[], keywords text[], legalities jsonb, edhrec_rank int)
  where r.oracle_id is not null
  on conflict (oracle_id) do update set name = excluded.name, oracle_text = excluded.oracle_text, color_identity = excluded.color_identity,
    keywords = excluded.keywords, legalities = excluded.legalities, edhrec_rank = excluded.edhrec_rank
  where (t.name, t.oracle_text, t.legalities) is distinct from (excluded.name, excluded.oracle_text, excluded.legalities);

  insert into public.cards as t (id, oracle_id, set_code, collector_number, sort_key, lang, name, search, rarity, layout, mana_cost, cmc, type_line,
    colors, finishes, artist, has_image, has_back, promo, cardmarket_id, eur, eur_foil, eur_etched)
  select r.id, r.oracle_id, r.set_code, r.collector_number, r.sort_key, r.lang, r.name, lower(extensions.unaccent(r.name)), r.rarity, r.layout, r.mana_cost, r.cmc, r.type_line,
    r.colors, r.finishes, r.artist, r.has_image, r.has_back, r.promo, r.cardmarket_id, r.eur, r.eur_foil, r.eur_etched
  from jsonb_to_recordset(p) r(id uuid, oracle_id uuid, set_code text, collector_number text, sort_key text, lang text, name text, rarity text, layout text,
    mana_cost text, cmc numeric, type_line text, colors text[], finishes text[], artist text, has_image boolean, has_back boolean, promo boolean, cardmarket_id int,
    eur numeric, eur_foil numeric, eur_etched numeric)
  on conflict (id) do update set oracle_id = excluded.oracle_id, set_code = excluded.set_code, collector_number = excluded.collector_number,
    sort_key = excluded.sort_key, lang = excluded.lang, name = excluded.name,
    search = lower(extensions.unaccent(excluded.name || coalesce(' ' || t.name_es, ''))),
    rarity = excluded.rarity, layout = excluded.layout, mana_cost = excluded.mana_cost, cmc = excluded.cmc, type_line = excluded.type_line,
    colors = excluded.colors, finishes = excluded.finishes, artist = excluded.artist, has_image = excluded.has_image, has_back = excluded.has_back,
    promo = excluded.promo, cardmarket_id = excluded.cardmarket_id
  where (t.name, t.collector_number, t.set_code, t.finishes, t.has_image, t.rarity, t.type_line, t.oracle_id, t.cardmarket_id)
    is distinct from (excluded.name, excluded.collector_number, excluded.set_code, excluded.finishes, excluded.has_image, excluded.rarity, excluded.type_line, excluded.oracle_id, excluded.cardmarket_id);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.finish_cards(p_set text, p_ids uuid[]) returns void language plpgsql set search_path = '' as $$
declare ps int;
begin
  select printed_size into ps from public.sets where code = p_set;
  -- Base: numeración impresa si se conoce; si no, la primera versión de cada carta distinta.
  with x as (
    select c.id, not (c.id = any(p_ids)) as ret,
      case when ps is not null then c.collector_number ~ '^\d{1,6}$' and left(c.sort_key, 6)::int <= ps
           else row_number() over (partition by coalesce(c.oracle_id, c.id), (c.id = any(p_ids)) order by c.sort_key, c.id) = 1 end as base
    from public.cards c where c.set_code = p_set
  )
  update public.cards c set retired = x.ret, is_base = x.base from x
  where c.id = x.id and (c.retired, c.is_base) is distinct from (x.ret, x.base);
  update public.sets s set cards_synced_at = now(), sync_failed_at = null, sync_error = null,
    total = x.n, total_base = x.nb, value_min = x.v, value_min_base = x.vb
  from (select count(*)::int n, count(*) filter (where is_base)::int nb, coalesce(sum(eur_min),0) v, coalesce(sum(eur_min) filter (where is_base),0) vb
        from public.cards where set_code = p_set and not retired) x
  where s.code = p_set;
end $$;
drop trigger primer_precio on public.collection_items;
drop function private.first_price();

-- Precio de una impresión en una fecha: el de la última lectura hasta ese día.
create function public.price_on(p_card integer, p_day date, out eur integer, out foil integer) language plpgsql stable set search_path to '' as $$
begin
  select p.eur, p.foil into eur, foil from public.card_prices p where p.card = p_card and p.day <= p_day order by p.day desc limit 1;
  if found then return; end if;
  select y.eur[w.week], y.foil[w.week] into eur, foil from public.price_weeks w join public.card_price_weeks y on y.year = w.year and y.card = p_card
   where w.day between p_day - 6 and p_day order by w.day desc limit 1;
end $$;

-- Histórico de una impresión: día a día donde hay detalle y semana a semana en lo más antiguo.
create function public.card_history(p_card uuid) returns table (day date, eur numeric, foil numeric, weekly boolean, source smallint)
language sql stable set search_path to '' as $$
  with c as (select x.n, coalesce((select min(p.day) from public.card_prices p where p.card = x.n), 'infinity'::date) as first from public.cards x where x.id = p_card)
  select w.day, y.eur[w.week] / 100.0, y.foil[w.week] / 100.0, true, r.source
  from c join public.card_price_weeks y on y.card = c.n join public.price_weeks w on w.year = y.year join public.price_readings r on r.day = w.day
  where w.day < c.first and coalesce(y.eur[w.week], y.foil[w.week]) is not null
  union all
  select r.day, p.eur / 100.0, p.foil / 100.0, false, r.source
  from c join public.price_readings r on r.day >= c.first
  cross join lateral (select q.eur, q.foil from public.card_prices q where q.card = c.n and q.day <= r.day order by q.day desc limit 1) p
  order by 1
$$;

-- Pasa a semanal lo que tiene más de p_keep días. Las cartas que alguien tiene o ha tenido conservan el detalle diario.
create function private.compact_prices(p_keep integer default 35) returns integer language plpgsql security definer set search_path to '' as $$
declare cut date := date_trunc('week', public.today() - p_keep)::date; w record; k integer := 0;
begin
  for w in select extract(isoyear from r.day)::int as y, extract(week from r.day)::int as n, min(r.day) as day from public.price_readings r
           where r.day < cut and not exists (select 1 from public.price_weeks z where z.year = extract(isoyear from r.day) and z.week = extract(week from r.day))
           group by 1, 2 order by 3 loop
    insert into public.price_weeks values (w.y, w.n, w.day);
    insert into public.card_price_weeks as t (card, year, eur[w.n], foil[w.n])
    select p.card, w.y, p.eur, p.foil from (select distinct on (q.card) q.card, q.eur, q.foil from public.card_prices q where q.day <= w.day order by q.card, q.day desc) p
    where coalesce(p.eur, p.foil) is not null
    on conflict (card, year) do update set eur[w.n] = excluded.eur[w.n], foil[w.n] = excluded.foil[w.n];
    k := k + 1;
  end loop;
  -- Se queda la última fila anterior al corte: es el precio con el que empieza el detalle diario.
  delete from public.card_prices p where p.day < cut
    and p.day < (select max(q.day) from public.card_prices q where q.card = p.card and q.day <= cut)
    and not exists (select 1 from public.collection_moves m join public.cards c on c.id = m.card_id where c.n = p.card);
  return k;
end $$;

-- ---------- Colección ----------
-- Cada alta, baja o cambio, con su fecha. Lo escribe la base de datos; nadie lo puede editar.
create table public.collection_moves (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  card_id uuid not null references public.cards(id),
  finish text not null,
  language text not null,
  condition text not null,
  delta integer not null check (delta <> 0)
);
create index collection_moves_user_idx on public.collection_moves (user_id, at);
create index collection_moves_card_idx on public.collection_moves (card_id);

create function private.log_move() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'UPDATE' and (old.card_id, old.finish, old.language, old.condition) = (new.card_id, new.finish, new.language, new.condition) then
    if new.quantity <> old.quantity then
      insert into public.collection_moves (user_id, card_id, finish, language, condition, delta) values (new.user_id, new.card_id, new.finish, new.language, new.condition, new.quantity - old.quantity);
    end if;
    return null;
  end if;
  -- Al borrar una cuenta, su usuario ya no existe y sus movimientos se van con ella.
  if tg_op <> 'INSERT' and exists (select 1 from auth.users where id = old.user_id) then
    insert into public.collection_moves (user_id, card_id, finish, language, condition, delta) values (old.user_id, old.card_id, old.finish, old.language, old.condition, -old.quantity);
  end if;
  if tg_op <> 'DELETE' then
    insert into public.collection_moves (user_id, card_id, finish, language, condition, delta) values (new.user_id, new.card_id, new.finish, new.language, new.condition, new.quantity);
  end if;
  return null;
end $$;
create trigger anotar_movimiento after insert or update or delete on public.collection_items for each row execute function private.log_move();
insert into public.collection_moves (user_id, at, card_id, finish, language, condition, delta)
select user_id, created_at, card_id, finish, language, condition, quantity from public.collection_items;

-- price_change: lo que cambió el valor por los precios. moved: por añadir o quitar cartas. price_day: de qué día son los precios.
alter table public.valuation_snapshots add column unpriced integer not null default 0, add column price_change numeric(12,2), add column moved numeric(12,2), add column price_day date;

create function public.value_day(p_user uuid, p_day date, p_prev date)
returns table (total numeric, copies integer, unique_cards integer, unpriced integer, price_change numeric, price_day date)
language sql stable set search_path to '' as $$
  with h as (
    select m.card_id, m.finish, sum(m.delta) as q1, coalesce(sum(m.delta) filter (where m.at < (p_prev + 1)::timestamp at time zone 'Europe/Madrid'), 0) as q0
    from public.collection_moves m where m.user_id = p_user and m.at < (p_day + 1)::timestamp at time zone 'Europe/Madrid' group by 1, 2),
  v as (
    select h.card_id, h.q0, h.q1, case when h.finish = 'nonfoil' then a.eur else a.foil end as p1, case when h.finish = 'nonfoil' then b.eur else b.foil end as p0
    from h join public.cards c on c.id = h.card_id cross join lateral public.price_on(c.n, p_day) a left join lateral public.price_on(c.n, p_prev) b on true)
  select coalesce(sum(q1 * p1), 0) / 100.0, coalesce(sum(q1), 0)::int, (count(distinct card_id) filter (where q1 > 0))::int, coalesce(sum(q1) filter (where p1 is null), 0)::int,
    case when p_prev is not null then coalesce(sum(q0 * (p1 - p0)), 0) / 100.0 end, (select max(r.day) from public.price_readings r where r.day <= p_day)
  from v
$$;

-- Guarda los días terminados que falten, con las cantidades y los precios de cada día. Un día guardado no se toca.
create or replace function private.take_snapshots() returns void language plpgsql security definer set search_path to '' as $$
declare u record; d date; prev record;
begin
  for u in select m.user_id, min((m.at at time zone 'Europe/Madrid')::date) as first from public.collection_moves m group by 1 loop
    select max(s.day) into d from public.valuation_snapshots s where s.user_id = u.user_id;
    d := coalesce(d + 1, u.first);
    while d < public.today() loop
      select s.day, s.total_eur into prev from public.valuation_snapshots s where s.user_id = u.user_id and s.day < d order by s.day desc limit 1;
      insert into public.valuation_snapshots (user_id, day, total_eur, copies, unique_cards, unpriced, price_change, moved, price_day)
      select u.user_id, d, v.total, v.copies, v.unique_cards, v.unpriced, v.price_change, v.total - prev.total_eur - v.price_change, v.price_day
      from public.value_day(u.user_id, d, prev.day) v on conflict do nothing;
      d := d + 1;
    end loop;
  end loop;
end $$;

-- Mis días guardados y, al final, el de hoy calculado al momento.
create function public.my_valuation() returns table (day date, total_eur numeric, copies integer, unpriced integer, price_change numeric, moved numeric, price_day date)
language sql stable set search_path to '' as $$
  with s as (select * from public.valuation_snapshots where user_id = (select auth.uid())),
  l as (select x.day, x.total_eur from s x order by x.day desc limit 1)
  select s.day, s.total_eur, s.copies, s.unpriced, s.price_change, s.moved, s.price_day from s where s.day < public.today()
  union all
  select public.today(), v.total, v.copies, v.unpriced, v.price_change, v.total - (select l.total_eur from l) - v.price_change, v.price_day
  from public.value_day((select auth.uid()), public.today(), (select l.day from l)) v
  where exists (select 1 from public.collection_moves m where m.user_id = (select auth.uid()))
  order by 1
$$;

-- Precio de mis cartas hace p_days días. Sin lectura de esas fechas, no devuelve nada.
drop function public.price_changes();
create function public.price_changes(p_days integer default 1) returns table (card_id uuid, day date, prev_day date, prev_eur numeric, prev_eur_foil numeric, prev_eur_etched numeric)
language sql stable set search_path to '' as $$
  with l as (select max(r.day) as day from public.price_readings r),
  b as (select l.day, (select max(r.day) from public.price_readings r where r.day <= l.day - p_days) as prev from l)
  select c.id, b.day, b.prev, p.eur / 100.0, p.foil / 100.0, null::numeric
  from b join (select distinct i.card_id from public.collection_items i where i.user_id = (select auth.uid())) m on b.prev >= b.day - p_days - 7
  join public.cards c on c.id = m.card_id cross join lateral public.price_on(c.n, b.prev) p
  where coalesce(p.eur, p.foil) is not null
  order by c.id
$$;

-- ---------- Permisos ----------
alter table public.price_sources enable row level security;
alter table public.price_readings enable row level security;
alter table public.card_prices enable row level security;
alter table public.price_weeks enable row level security;
alter table public.card_price_weeks enable row level security;
alter table public.collection_moves enable row level security;
revoke all on public.price_sources, public.price_readings, public.card_prices, public.price_weeks, public.card_price_weeks, public.collection_moves from anon, authenticated;
grant select on public.price_sources, public.price_readings, public.card_prices, public.price_weeks, public.card_price_weeks, public.collection_moves to authenticated;
grant all on public.price_sources, public.price_readings, public.card_prices, public.price_weeks, public.card_price_weeks, public.collection_moves to service_role;
create policy "mercado visible" on public.price_sources for select to authenticated using (true);
create policy "mercado visible" on public.price_readings for select to authenticated using (true);
create policy "mercado visible" on public.card_prices for select to authenticated using (true);
create policy "mercado visible" on public.price_weeks for select to authenticated using (true);
create policy "mercado visible" on public.card_price_weeks for select to authenticated using (true);
create policy "mis movimientos" on public.collection_moves for select to authenticated using (user_id = (select auth.uid()));

revoke all on function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]), public.finish_prices(date, timestamptz), public.price_day_done(date) from public, anon, authenticated;
grant execute on function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]), public.finish_prices(date, timestamptz), public.price_day_done(date) to service_role;
revoke all on function public.today(), public.value_day(uuid, date, date), public.price_on(integer, date), public.card_history(uuid), public.my_valuation(), public.price_changes(integer) from public, anon;
grant execute on function public.today(), public.value_day(uuid, date, date), public.price_on(integer, date), public.card_history(uuid), public.my_valuation(), public.price_changes(integer) to authenticated, service_role;
revoke all on function private.compact_prices(integer), private.log_move(), private.take_snapshots() from public, anon, authenticated;

-- ---------- Tareas ----------
insert into storage.buckets (id, name, public) values ('precios', 'precios', false) on conflict do nothing;

create function private.kick_prices() returns void language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from public.price_readings where day >= public.today()) then return; end if;
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-cardmarket',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')),
    timeout_milliseconds := 110000);
end $$;
revoke all on function private.kick_prices() from public, anon, authenticated;
-- Cardmarket publica sobre las 02:45. Se intenta cada hora hasta tener la lectura del día.
select cron.schedule('grimorio-precios', '20 * * * *', 'select private.kick_prices()');
select cron.unschedule('grimorio-valoracion');
select cron.schedule('grimorio-valoracion', '5 22,23 * * *', 'select private.take_snapshots()');
select cron.schedule('grimorio-compactar', '40 4 * * 1', 'select private.compact_prices()');
