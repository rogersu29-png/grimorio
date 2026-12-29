-- Mercado, primera etapa: la oferta más barata y la media de 30 días de Cardmarket, y el seguimiento de precios con avisos dentro de la app.

-- ---------- Última lectura de «desde» y media ----------
-- Solo la última. Va aparte de cards porque cambia casi entera cada día. En céntimos, como el histórico.
create table public.card_quotes (
  card_id uuid primary key references public.cards(id) on delete cascade,
  low integer, low_foil integer, avg30 integer, avg30_foil integer
) with (fillfactor = 70, autovacuum_vacuum_scale_factor = 0.05);
alter table public.sync_state add column quotes_day date;

-- Guarda una parte del archivo (los productos entre p_from y p_to). Lo que la fuente deja de dar se queda vacío: aquí no vale el último conocido.
create function public.ingest_quotes(p_from integer, p_to integer, p_ids integer[], p_low integer[], p_low_foil integer[], p_avg integer[], p_avg_foil integer[]) returns integer
language plpgsql set search_path to '' set plan_cache_mode to force_custom_plan set statement_timeout = '30s' as $$
declare k integer;
begin
  with f as (select u.id, nullif(u.l, 0) as l, nullif(u.lf, 0) as lf, nullif(u.a, 0) as a, nullif(u.af, 0) as af from unnest(p_ids, p_low, p_low_foil, p_avg, p_avg_foil) as u(id, l, lf, a, af)),
  -- Mismo reparto que en ingest_prices: si la carta solo existe en foil, el precio normal del producto es el suyo.
  x as (
    select c.id, case when b.normal then f.l end as l, case when not b.normal then coalesce(f.lf, f.l) when cardinality(c.finishes) > 1 then f.lf end as lf,
      case when b.normal then f.a end as a, case when not b.normal then coalesce(f.af, f.a) when cardinality(c.finishes) > 1 then f.af end as af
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
end $$;

create function public.finish_quotes(p_day date) returns void language plpgsql set search_path to '' set statement_timeout = '60s' as $$
begin
  delete from public.card_quotes q using public.cards c where c.id = q.card_id and c.cardmarket_id is null;
  update public.sync_state set quotes_day = greatest(quotes_day, p_day), db_mb = pg_database_size(current_database()) / 1048576 where id;
end $$;

-- Qué falta por guardar de un día: los precios y las ofertas van por separado para poder repetir solo lo que falló.
create function public.price_work(p_day date) returns table (prices boolean, quotes boolean) language sql stable set search_path to '' as $$
  select not exists (select 1 from public.price_readings where day >= p_day), not exists (select 1 from public.sync_state where quotes_day >= p_day)
$$;

create or replace function private.kick_prices() returns void language plpgsql security definer set search_path to '' as $$
begin
  if extract(hour from now() at time zone 'Europe/Madrid') < 3 or not exists (select 1 from public.price_work(public.today()) w where w.prices or w.quotes) then return; end if;
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-cardmarket',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')),
    timeout_milliseconds := 110000);
end $$;

-- ---------- Seguimiento ----------
-- hit_day y hit_price: cuándo llegó al precio pedido y a cuánto. seen: si ya se ha visto el aviso.
create table public.price_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null references public.cards(id),
  finish text not null check (finish in ('nonfoil', 'foil', 'etched')),
  direction text not null default 'down' check (direction in ('down', 'up')),
  target numeric(10,2) check (target between 0.01 and 999999),
  hit_day date, hit_price numeric(10,2), seen boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, card_id, finish)
);
create index price_follows_card_idx on public.price_follows (card_id);

-- Precio con el que se avisa: la tendencia de esa impresión y ese acabado. Un precio que Cardmarket ha dejado de dar no avisa de nada.
create function private.live_price(p_finish text, c public.cards) returns numeric language sql immutable set search_path to '' as $$
  select case when p_finish = 'nonfoil' then case when c.eur_missing is null then c.eur end when c.foil_missing is null then public.unit_price(p_finish, c.eur, c.eur_foil, c.eur_etched) end
$$;
create function private.reached(p_direction text, p_target numeric, p_price numeric) returns boolean language sql immutable set search_path to '' as $$
  select coalesce(case when p_direction = 'down' then p_price <= p_target else p_price >= p_target end, false)
$$;

-- Al empezar a seguir o cambiar el aviso se empieza de cero. Si el precio ya cumple, se apunta como visto: quien lo pone lo tiene delante.
create function private.set_follow() returns trigger language plpgsql security definer set search_path to '' as $$
declare c public.cards; p numeric;
begin
  if tg_op = 'UPDATE' and (new.direction, new.target) is not distinct from (old.direction, old.target) then return new; end if;
  select * into c from public.cards where id = new.card_id;
  if not (new.finish = any(c.finishes)) then raise exception 'Esta carta no existe en ese acabado.'; end if;
  p := private.live_price(new.finish, c);
  new.seen := true; new.hit_day := null; new.hit_price := null;
  if private.reached(new.direction, new.target, p) then new.hit_day := (select prices_day from public.sync_state where id); new.hit_price := p; end if;
  return new;
end $$;
create trigger preparar_aviso before insert or update of direction, target on public.price_follows for each row execute function private.set_follow();

-- Con cada lectura nueva: avisa de los que llegan a su precio y deja listos para avisar otra vez a los que ya se vieron y se han alejado.
create function private.check_follows() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from public.price_readings where day > new.day) then return null; end if;
  update public.price_follows f set hit_day = null, hit_price = null
  from public.cards c where c.id = f.card_id and f.hit_day is not null and f.seen and private.live_price(f.finish, c) is not null and not private.reached(f.direction, f.target, private.live_price(f.finish, c));
  update public.price_follows f set hit_day = new.day, hit_price = private.live_price(f.finish, c), seen = false
  from public.cards c where c.id = f.card_id and f.hit_day is null and private.reached(f.direction, f.target, private.live_price(f.finish, c));
  return null;
end $$;
create trigger avisar_de_precios after insert on public.price_readings for each row execute function private.check_follows();

-- El cambio de precio también para las cartas que se siguen, se tengan o no.
create or replace function public.price_changes(p_days integer default 1) returns table (card_id uuid, day date, prev_day date, prev_eur numeric, prev_eur_foil numeric, prev_eur_etched numeric)
language sql stable set search_path to '' as $$
  with l as (select max(r.day) as day from public.price_readings r),
  b as (select l.day, (select max(r.day) from public.price_readings r where r.day <= l.day - p_days) as prev from l)
  select c.id, b.day, b.prev, p.eur / 100.0, p.foil / 100.0, null::numeric
  from b join (select i.card_id from public.collection_items i where i.user_id = (select auth.uid()) union select f.card_id from public.price_follows f where f.user_id = (select auth.uid())) m on b.prev >= b.day - p_days - 7
  join public.cards c on c.id = m.card_id cross join lateral public.price_on(c.n, b.prev) p
  where coalesce(p.eur, p.foil) is not null
  order by c.id
$$;

-- Las cartas que se siguen conservan el detalle diario, como las que se tienen o se han tenido.
create or replace function private.compact_prices(p_keep integer default 35) returns integer language plpgsql security definer set search_path to '' as $$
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
    and not exists (select 1 from public.collection_moves m join public.cards c on c.id = m.card_id where c.n = p.card)
    and not exists (select 1 from public.price_follows f join public.cards c on c.id = f.card_id where c.n = p.card);
  return k;
end $$;

-- Primero las que se llaman justo así, luego las que empiezan así y después el resto.
create or replace function public.search_cards(q text, max_rows int default 60)
returns setof public.cards language sql stable set search_path = '' as $$
  with w as (select lower(extensions.unaccent(trim(q))) as t)
  select c.* from w cross join public.cards c join public.sets s on s.code = c.set_code
  where not c.retired and length(trim(q)) >= 2
    and c.search like '%' || replace(replace(replace(w.t, '\', ''), '%', ''), '_', '') || '%'
  order by (w.t in (lower(extensions.unaccent(c.name)), lower(extensions.unaccent(coalesce(c.name_es, ''))), lower(extensions.unaccent(split_part(c.name, ' // ', 1))), lower(extensions.unaccent(split_part(coalesce(c.name_es, ''), ' // ', 1))))) desc,
    (c.search like w.t || '%') desc, s.released_at desc nulls last, c.sort_key
  limit least(max_rows, 250)
$$;

-- ---------- Permisos ----------
alter table public.card_quotes enable row level security;
alter table public.price_follows enable row level security;
revoke all on public.card_quotes, public.price_follows from anon, authenticated;
grant select on public.card_quotes to authenticated;
grant all on public.card_quotes, public.price_follows to service_role;
create policy "mercado visible" on public.card_quotes for select to authenticated using (true);
-- El aviso (hit_day, hit_price) solo lo pone la base de datos.
grant select, delete on public.price_follows to authenticated;
grant insert (card_id, finish, direction, target), update (direction, target, seen) on public.price_follows to authenticated;
create policy "mi seguimiento" on public.price_follows for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on function public.ingest_quotes(integer, integer, integer[], integer[], integer[], integer[], integer[]), public.finish_quotes(date), public.price_work(date) from public, anon, authenticated;
grant execute on function public.ingest_quotes(integer, integer, integer[], integer[], integer[], integer[], integer[]), public.finish_quotes(date), public.price_work(date) to service_role;
revoke all on function private.live_price(text, public.cards), private.reached(text, numeric, numeric), private.set_follow(), private.check_follows() from public, anon, authenticated;
