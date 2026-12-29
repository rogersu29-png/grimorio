-- Portal: qué cartas suben y bajan, titulares de Magic y grandes torneos en España. Todo es común a todas las cuentas y solo se lee desde la app.

-- ---------- Suben, bajan y al azar ----------
-- Se calcula una vez con cada lectura de precios: recorrer el mercado entero en cada visita sería lento.
-- Las filas se reescriben en su sitio. Si un día salen menos, las que sobran conservan una fecha anterior y la app no las enseña.
create table public.market_movers (
  kind text not null check (kind in ('up', 'down', 'random')),
  pos smallint not null check (pos between 1 and 60),
  card_id uuid not null references public.cards(id) on delete cascade,
  price numeric(10,2) not null, prev numeric(10,2) not null,
  day date not null, prev_day date not null,
  primary key (kind, pos)
);
create index market_movers_card_idx on public.market_movers(card_id);

create function private.refresh_movers(p_force boolean default false) returns integer language plpgsql security definer set search_path to '' as $$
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
    from c cross join lateral (select h.eur from public.card_prices h where h.card = c.n and h.day <= p order by h.day desc limit 1) x where x.eur > 0),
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
end $$;

-- ---------- Titulares ----------
-- Solo título, fecha y enlace, de los canales que esas páginas publican para esto. El artículo se lee en su página.
create table public.news (
  id bigint generated always as identity primary key,
  source text not null check (source in ('godcards', 'mtggoldfish')),
  title text not null check (length(title) between 3 and 300),
  url text not null unique check (url ~ '^https://(godcards\.es|www\.mtggoldfish\.com)/'),
  rumor boolean not null default false,
  published_at timestamptz not null
);
create index news_date_idx on public.news(published_at desc);

create function public.ingest_news(p_source text, p_items jsonb) returns integer language plpgsql set search_path to '' as $$
declare k integer;
begin
  insert into public.news as t (source, title, url, rumor, published_at)
  select distinct on (x.url) p_source, x.title, x.url, coalesce(x.rumor, false), x.published_at from jsonb_to_recordset(p_items) as x(title text, url text, rumor boolean, published_at timestamptz)
  where x.published_at <= now() + interval '1 day' order by x.url
  on conflict (url) do update set title = excluded.title, rumor = excluded.rumor where (t.title, t.rumor) is distinct from (excluded.title, excluded.rumor);
  get diagnostics k = row_count;
  return k;
end $$;

create function private.kick_news() returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-news',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')),
    timeout_milliseconds := 60000);
end $$;

-- ---------- Torneos ----------
-- Lista revisada a mano con la página de quien lo organiza. Sin fecha: ligas y circuitos con varias citas al año.
create table public.events (
  id bigint generated always as identity primary key,
  name text not null, format text not null, city text not null, place text,
  starts date, ends date, note text,
  url text not null unique check (url ~ '^https://'),
  checked_on date not null,
  check ((starts is null) = (ends is null) and ends >= starts)
);
insert into public.events (name, format, city, place, starts, ends, note, url, checked_on) values
 ('Regional Championship Bilbao', 'Standard', 'Bilbao', 'Bilbao Exhibition Centre', '2027-02-12', '2027-02-14', 'Hay que clasificarse para el torneo principal. Los paralelos son aparte.', 'https://www.fanfinity.gg/event/ultimate-guard-european-magic-series-regional-championship-bilbao-2027/', '2026-12-29'),
 ('Magic Spotlight: Zhalfir', 'Pioneer', 'Valencia', 'Feria Valencia', '2027-10-15', '2027-10-17', 'Se juega con entrada.', 'https://www.fanfinity.gg/event/magic-spotlight-zhalfir-valencia/', '2026-12-29'),
 ('CommandFest Valencia', 'Commander', 'Valencia', 'Feria Valencia', '2027-10-15', '2027-10-17', 'Un fin de semana de partidas de Commander.', 'https://www.fanfinity.gg/event/commandfest-valencia-2027/', '2026-12-29'),
 ('Spanish Legacy Nationals', 'Legacy', 'Toda España', null, null, null, 'Ligas locales que clasifican para el nacional de Legacy.', 'https://slnreporter.vercel.app/', '2026-12-29'),
 ('Circuito cEDH España', 'Commander', 'Toda España', null, null, null, 'Commander competitivo: torneos que puntúan para una final por invitación.', 'https://cedhspain.github.io/', '2026-12-29');

-- ---------- Permisos ----------
alter table public.market_movers enable row level security;
alter table public.news enable row level security;
alter table public.events enable row level security;
revoke all on public.market_movers, public.news, public.events from public, anon, authenticated;
grant select on public.market_movers, public.news, public.events to authenticated;
grant all on public.market_movers, public.news, public.events to service_role;
create policy "movimientos visibles" on public.market_movers for select to authenticated using (true);
create policy "titulares visibles" on public.news for select to authenticated using (true);
create policy "torneos visibles" on public.events for select to authenticated using (true);
revoke execute on function private.refresh_movers(boolean), private.kick_news() from public, anon, authenticated;
revoke execute on function public.ingest_news(text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_news(text, jsonb) to service_role;

-- Cada hora se mira si hay precios nuevos; si no los hay, no hace nada. Los titulares, cada tres horas.
select cron.schedule('grimorio-movimientos', '35 * * * *', 'select private.refresh_movers()');
select cron.schedule('grimorio-noticias', '50 */3 * * *', 'select private.kick_news()');
