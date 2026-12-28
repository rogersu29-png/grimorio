
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_net;
create extension if not exists pg_cron;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.sets (
  code text primary key,
  scryfall_id uuid unique,
  name text not null,
  set_type text not null,
  released_at date,
  printed_size int,
  icon_svg_uri text,
  parent_set_code text,
  digital boolean not null default false,
  total int not null default 0,
  total_base int not null default 0,
  value_min numeric(12,2) not null default 0,
  value_min_base numeric(12,2) not null default 0,
  cards_synced_at timestamptz,
  es_synced_at timestamptz,
  sync_failed_at timestamptz,
  sync_error text
);

create table public.oracles (
  oracle_id uuid primary key,
  name text not null,
  oracle_text text,
  color_identity text[] not null default '{}',
  keywords text[] not null default '{}',
  legalities jsonb not null default '{}',
  edhrec_rank int
);

create table public.cards (
  id uuid primary key,
  oracle_id uuid references public.oracles(oracle_id),
  set_code text not null references public.sets(code),
  collector_number text not null,
  sort_key text not null,
  lang text not null default 'en',
  name text not null,
  name_es text,
  id_es uuid,
  search text not null default '',
  rarity text not null,
  layout text,
  mana_cost text,
  cmc numeric,
  type_line text,
  colors text[] not null default '{}',
  finishes text[] not null default '{nonfoil}',
  artist text,
  has_image boolean not null default true,
  has_back boolean not null default false,
  promo boolean not null default false,
  is_base boolean not null default true,
  retired boolean not null default false,
  cardmarket_id int,
  eur numeric(10,2),
  eur_foil numeric(10,2),
  eur_etched numeric(10,2),
  usd numeric(10,2),
  usd_foil numeric(10,2),
  eur_min numeric(10,2) generated always as (least(eur, eur_foil, eur_etched)) stored
);
create index cards_set_idx on public.cards(set_code, sort_key);
create index cards_oracle_idx on public.cards(oracle_id);
create index cards_search_idx on public.cards using gin (search extensions.gin_trgm_ops);

create table public.collection_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null references public.cards(id),
  quantity int not null check (quantity > 0 and quantity < 100000),
  finish text not null default 'nonfoil' check (finish in ('nonfoil','foil','etched')),
  language text not null default 'es' check (length(language) between 2 and 5),
  condition text not null default 'NM' check (condition in ('MT','NM','EX','GD','LP','PL','PO')),
  purchase_price numeric(10,2) check (purchase_price >= 0),
  location text check (length(location) <= 200),
  notes text check (length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, card_id, finish, language, condition)
);
create index collection_card_idx on public.collection_items(card_id);

create table public.price_history (
  card_id uuid not null references public.cards(id),
  day date not null default current_date,
  eur numeric(10,2),
  eur_foil numeric(10,2),
  eur_etched numeric(10,2),
  primary key (card_id, day)
);

create table public.valuation_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default current_date,
  total_eur numeric(12,2) not null,
  copies int not null,
  unique_cards int not null,
  primary key (user_id, day)
);

create table public.sync_state (
  id boolean primary key default true check (id),
  sets_synced_at timestamptz,
  lease_until timestamptz not null default 'epoch',
  last_run_at timestamptz,
  last_error text
);
insert into public.sync_state default values;

alter table public.sets enable row level security;
alter table public.oracles enable row level security;
alter table public.cards enable row level security;
alter table public.collection_items enable row level security;
alter table public.price_history enable row level security;
alter table public.valuation_snapshots enable row level security;
alter table public.sync_state enable row level security;

revoke all on public.sets, public.oracles, public.cards, public.collection_items, public.price_history, public.valuation_snapshots, public.sync_state from anon, authenticated;
grant select on public.sets, public.oracles, public.cards, public.price_history, public.valuation_snapshots, public.sync_state to authenticated;
grant select, insert, update, delete on public.collection_items to authenticated;
grant all on public.sets, public.oracles, public.cards, public.collection_items, public.price_history, public.valuation_snapshots, public.sync_state to service_role;

create policy "catalogo visible" on public.sets for select to authenticated using (true);
create policy "catalogo visible" on public.oracles for select to authenticated using (true);
create policy "catalogo visible" on public.cards for select to authenticated using (true);
create policy "estado visible" on public.sync_state for select to authenticated using (true);
create policy "mi coleccion" on public.collection_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "historial de mis cartas" on public.price_history for select to authenticated
  using (exists (select 1 from public.collection_items i where i.card_id = price_history.card_id and i.user_id = (select auth.uid())));
create policy "mis valoraciones" on public.valuation_snapshots for select to authenticated
  using (user_id = (select auth.uid()));

create function public.unit_price(finish text, eur numeric, eur_foil numeric, eur_etched numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case finish when 'foil' then eur_foil when 'etched' then coalesce(eur_etched, eur_foil) else eur end
$$;

-- ---------- Uso desde la app ----------
create function public.my_set_progress()
returns table(set_code text, owned int, owned_base int, copies int, value numeric, owned_min numeric, owned_min_base numeric)
language sql stable set search_path = '' as $$
  with o as (
    select c.id, c.set_code, c.is_base, c.retired, c.eur_min,
           sum(i.quantity)::int q,
           sum(i.quantity * coalesce(public.unit_price(i.finish, c.eur, c.eur_foil, c.eur_etched), 0)) v
    from public.collection_items i join public.cards c on c.id = i.card_id
    where i.user_id = (select auth.uid())
    group by c.id
  )
  select o.set_code, count(*) filter (where not retired)::int, count(*) filter (where is_base and not retired)::int,
         sum(q)::int, sum(v),
         coalesce(sum(eur_min) filter (where not retired), 0), coalesce(sum(eur_min) filter (where is_base and not retired), 0)
  from o group by o.set_code
$$;

create function public.change_quantity(p_card uuid, p_delta int, p_finish text default 'nonfoil', p_language text default 'es', p_condition text default 'NM')
returns int language plpgsql set search_path = '' as $$
declare q int;
begin
  select quantity into q from public.collection_items
   where user_id = auth.uid() and card_id = p_card and finish = p_finish and language = p_language and condition = p_condition
   for update;
  if q is not null and q + p_delta <= 0 then
    delete from public.collection_items
     where user_id = auth.uid() and card_id = p_card and finish = p_finish and language = p_language and condition = p_condition;
    return 0;
  end if;
  if q is null and p_delta <= 0 then return 0; end if;
  insert into public.collection_items as t (user_id, card_id, quantity, finish, language, condition)
  values (auth.uid(), p_card, p_delta, p_finish, p_language, p_condition)
  on conflict (user_id, card_id, finish, language, condition)
  do update set quantity = t.quantity + p_delta, updated_at = now()
  returning quantity into q;
  return q;
end $$;

create function public.search_cards(q text, max_rows int default 60)
returns setof public.cards language sql stable set search_path = '' as $$
  select c.* from public.cards c join public.sets s on s.code = c.set_code
  where not c.retired and length(trim(q)) >= 2
    and c.search like '%' || replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', '') || '%'
  order by (c.search like lower(extensions.unaccent(trim(q))) || '%') desc, s.released_at desc nulls last, c.sort_key
  limit least(max_rows, 200)
$$;

-- ---------- Uso exclusivo de la descarga automática ----------
create function public.sync_check_secret(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'grimorio_sync' and decrypted_secret = p)
$$;

create function public.sync_claim() returns boolean language sql set search_path = '' as $$
  with u as (update public.sync_state set lease_until = now() + interval '100 seconds', last_run_at = now()
             where lease_until < now() returning 1)
  select exists (select 1 from u)
$$;

create function public.sync_release(p_error text default null) returns void language sql set search_path = '' as $$
  update public.sync_state set lease_until = now(), last_error = p_error where id
$$;

create function public.sync_next() returns table(task text, code text) language sql stable set search_path = '' as $$
  select * from (
    (select 'sets'::text, null::text from public.sync_state where sets_synced_at is null or sets_synced_at < now() - interval '24 hours')
    union all
    (select 'cards', s.code from public.sets s
      where not s.digital and (s.cards_synced_at is null or s.cards_synced_at < now() - interval '24 hours')
        and (s.sync_failed_at is null or s.sync_failed_at < now() - interval '1 hour')
      order by s.cards_synced_at nulls first, s.released_at desc nulls last limit 1)
    union all
    (select 'es', s.code from public.sets s
      where not s.digital and s.cards_synced_at is not null and s.total > 0
        and (s.es_synced_at is null or s.es_synced_at < now() - interval '60 days'
             or (s.released_at > current_date - 90 and s.es_synced_at < now() - interval '7 days'))
        and (s.sync_failed_at is null or s.sync_failed_at < now() - interval '1 hour')
      order by s.released_at desc nulls last limit 1)
  ) t limit 1
$$;

create function public.ingest_sets(p jsonb) returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into public.sets as t (code, scryfall_id, name, set_type, released_at, printed_size, icon_svg_uri, parent_set_code, digital)
  select r.code, r.id, r.name, r.set_type, r.released_at, r.printed_size, r.icon_svg_uri, r.parent_set_code, coalesce(r.digital, false)
  from jsonb_to_recordset(p) r(code text, id uuid, name text, set_type text, released_at date, printed_size int, icon_svg_uri text, parent_set_code text, digital boolean)
  on conflict (code) do update set scryfall_id = excluded.scryfall_id, name = excluded.name, set_type = excluded.set_type,
    released_at = excluded.released_at, printed_size = excluded.printed_size, icon_svg_uri = excluded.icon_svg_uri,
    parent_set_code = excluded.parent_set_code, digital = excluded.digital;
  get diagnostics n = row_count;
  update public.sync_state set sets_synced_at = now() where id;
  return n;
end $$;

create function public.ingest_cards(p jsonb) returns int language plpgsql set search_path = '' as $$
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
    colors, finishes, artist, has_image, has_back, promo, cardmarket_id, eur, eur_foil, eur_etched, usd, usd_foil)
  select r.id, r.oracle_id, r.set_code, r.collector_number, r.sort_key, r.lang, r.name, lower(extensions.unaccent(r.name)), r.rarity, r.layout, r.mana_cost, r.cmc, r.type_line,
    r.colors, r.finishes, r.artist, r.has_image, r.has_back, r.promo, r.cardmarket_id, r.eur, r.eur_foil, r.eur_etched, r.usd, r.usd_foil
  from jsonb_to_recordset(p) r(id uuid, oracle_id uuid, set_code text, collector_number text, sort_key text, lang text, name text, rarity text, layout text,
    mana_cost text, cmc numeric, type_line text, colors text[], finishes text[], artist text, has_image boolean, has_back boolean, promo boolean, cardmarket_id int,
    eur numeric, eur_foil numeric, eur_etched numeric, usd numeric, usd_foil numeric)
  on conflict (id) do update set oracle_id = excluded.oracle_id, set_code = excluded.set_code, collector_number = excluded.collector_number,
    sort_key = excluded.sort_key, lang = excluded.lang, name = excluded.name,
    search = lower(extensions.unaccent(excluded.name || coalesce(' ' || t.name_es, ''))),
    rarity = excluded.rarity, layout = excluded.layout, mana_cost = excluded.mana_cost, cmc = excluded.cmc, type_line = excluded.type_line,
    colors = excluded.colors, finishes = excluded.finishes, artist = excluded.artist, has_image = excluded.has_image, has_back = excluded.has_back,
    promo = excluded.promo, cardmarket_id = excluded.cardmarket_id,
    eur = excluded.eur, eur_foil = excluded.eur_foil, eur_etched = excluded.eur_etched, usd = excluded.usd, usd_foil = excluded.usd_foil
  where (t.eur, t.eur_foil, t.eur_etched, t.usd, t.usd_foil, t.name, t.collector_number, t.set_code, t.finishes, t.has_image, t.rarity)
    is distinct from (excluded.eur, excluded.eur_foil, excluded.eur_etched, excluded.usd, excluded.usd_foil, excluded.name, excluded.collector_number, excluded.set_code, excluded.finishes, excluded.has_image, excluded.rarity);
  get diagnostics n = row_count;
  return n;
end $$;

create function public.ingest_es(p_set text, p jsonb) returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.cards c set name_es = r.name_es, id_es = r.id_es,
    search = lower(extensions.unaccent(c.name || coalesce(' ' || r.name_es, '')))
  from jsonb_to_recordset(p) r(collector_number text, name_es text, id_es uuid)
  where c.set_code = p_set and c.collector_number = r.collector_number;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.finish_es(p_set text) returns void language sql set search_path = '' as $$
  update public.sets set es_synced_at = now() where code = p_set
$$;

create function public.finish_cards(p_set text, p_ids uuid[]) returns void language plpgsql set search_path = '' as $$
declare ps int;
begin
  select printed_size into ps from public.sets where code = p_set;
  update public.cards c set
    retired = not (c.id = any(p_ids)),
    is_base = (ps is null or (c.collector_number ~ '^\d{1,6}$' and c.collector_number::int <= ps))
  where c.set_code = p_set
    and (c.retired is distinct from (not (c.id = any(p_ids)))
      or c.is_base is distinct from (ps is null or (c.collector_number ~ '^\d{1,6}$' and c.collector_number::int <= ps)));
  update public.sets s set cards_synced_at = now(), sync_failed_at = null, sync_error = null,
    total = x.n, total_base = x.nb, value_min = x.v, value_min_base = x.vb
  from (select count(*)::int n, count(*) filter (where is_base)::int nb, coalesce(sum(eur_min),0) v, coalesce(sum(eur_min) filter (where is_base),0) vb
        from public.cards where set_code = p_set and not retired) x
  where s.code = p_set;
  insert into public.price_history as h (card_id, day, eur, eur_foil, eur_etched)
  select c.id, current_date, c.eur, c.eur_foil, c.eur_etched from public.cards c
  where c.set_code = p_set and exists (select 1 from public.collection_items i where i.card_id = c.id)
  on conflict (card_id, day) do update set eur = excluded.eur, eur_foil = excluded.eur_foil, eur_etched = excluded.eur_etched;
end $$;

create function public.fail_set(p_set text, p_error text) returns void language sql set search_path = '' as $$
  update public.sets set sync_failed_at = now(), sync_error = left(p_error, 500) where code = p_set
$$;

create function private.take_snapshots() returns void language sql security definer set search_path = '' as $$
  insert into public.valuation_snapshots as t (user_id, day, total_eur, copies, unique_cards)
  select i.user_id, current_date, coalesce(sum(i.quantity * public.unit_price(i.finish, c.eur, c.eur_foil, c.eur_etched)), 0),
         sum(i.quantity)::int, count(distinct i.card_id)::int
  from public.collection_items i join public.cards c on c.id = i.card_id group by i.user_id
  on conflict (user_id, day) do update set total_eur = excluded.total_eur, copies = excluded.copies, unique_cards = excluded.unique_cards
$$;

create function private.kick_sync() returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.sync_next()) and exists (select 1 from public.sync_state where lease_until < now()) then
    perform net.http_post(
      url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-scryfall',
      body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type','application/json','x-sync-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')),
      timeout_milliseconds := 110000);
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['sync_check_secret(text)','sync_claim()','sync_release(text)','sync_next()','ingest_sets(jsonb)','ingest_cards(jsonb)','ingest_es(text,jsonb)','finish_es(text)','finish_cards(text,uuid[])','fail_set(text,text)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['my_set_progress()','change_quantity(uuid,int,text,text,text)','search_cards(text,int)','unit_price(text,numeric,numeric,numeric)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'grimorio_sync', 'Autoriza la descarga diaria de Scryfall');
