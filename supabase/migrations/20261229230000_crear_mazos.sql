-- Crear mazos: con lo que se tiene, uno que se quiere, y propuestas a partir de los preconstruidos.

-- ---------- Para qué es cada mazo ----------
-- own: solo con cartas propias. want: uno que se va completando. Vacío: sin decir.
alter table public.decks add column plan text not null default '' check (plan in ('', 'own', 'want'));

-- Mismas funciones que antes, con el dato nuevo. Se cambia solo lo necesario y se comprueba que el cambio ha entrado.
do $$
declare f text; g text; c record;
begin
  for c in select * from (values
    ('public.my_decks(uuid)', '''description'', k.description,', '''description'', k.description, ''plan'', k.plan,'),
    ('public.copy_deck(uuid)', 'insert into public.decks (name, description, format)', 'insert into public.decks (name, description, format, plan)'),
    ('public.copy_deck(uuid)', '80), description, format from', '80), description, format, plan from'),
    -- En la copia de seguridad va solo si lo hay: así las copias anteriores siguen siendo iguales a lo que hay.
    ('public.backup_data(uuid)', 'order by r.board, r.card_id) from public.deck_cards r join public.cards c on c.id = r.card_id where r.deck_id = k.id), ''[]''))', 'order by r.board, r.card_id) from public.deck_cards r join public.cards c on c.id = r.card_id where r.deck_id = k.id), ''[]'')) || case when k.plan = '''' then ''{}''::jsonb else jsonb_build_object(''plan'', k.plan) end'),
    ('public.restore_data(jsonb, uuid, boolean)', '''cards'', q.cards, ''unknown'', q.unknown)), ''[]'') into m', '''cards'', q.cards, ''unknown'', q.unknown) || case when x.plan in (''own'', ''want'') then jsonb_build_object(''plan'', x.plan) else ''{}''::jsonb end), ''[]'') into m'),
    ('public.restore_data(jsonb, uuid, boolean)', 'from jsonb_to_recordset(d->''decks'') as x(id uuid, name text,', 'from jsonb_to_recordset(d->''decks'') as x(id uuid, plan text, name text,'),
    ('public.restore_data(jsonb, uuid, boolean)', 'for r in select * from jsonb_to_recordset(m) as x(id uuid, name text,', 'for r in select * from jsonb_to_recordset(m) as x(id uuid, plan text, name text,'),
    ('public.restore_data(jsonb, uuid, boolean)', 'set name = r.name, description = r.description,', 'set name = r.name, plan = coalesce(r.plan, ''''), description = r.description,'),
    ('public.restore_data(jsonb, uuid, boolean)', 'insert into public.decks (id, name, description, format, built_at, created_at) values (r.id, r.name,', 'insert into public.decks (id, plan, name, description, format, built_at, created_at) values (r.id, coalesce(r.plan, ''''), r.name,'),
    ('public.restore_data(jsonb, uuid, boolean)', 'insert into public.decks (name, description, format, built_at, created_at) values (r.name,', 'insert into public.decks (plan, name, description, format, built_at, created_at) values (coalesce(r.plan, ''''), r.name,')
  ) t(fn, old, new) loop
    f := pg_get_functiondef(c.fn::regprocedure);
    g := replace(f, c.old, c.new);
    if g = f then raise exception 'No encuentro el texto que hay que cambiar en %: %', c.fn, left(c.old, 60); end if;
    execute g;
  end loop;
end $$;

drop function public.create_deck(text, text, jsonb);
-- Crea el mazo con todas sus cartas o no crea nada. p_cards: [{"card":"…","board":"main","quantity":4,"pinned":false}]
create function public.create_deck(p_name text, p_format text, p_cards jsonb, p_plan text default '', p_about text default '') returns uuid language plpgsql set search_path to '' as $$
declare n uuid;
begin
  insert into public.decks (name, format, plan, description) values (trim(p_name), p_format, coalesce(p_plan, ''), left(coalesce(p_about, ''), 500)) returning id into n;
  insert into public.deck_cards (deck_id, card_id, board, quantity, pinned)
  select n, x.card, x.board, least(sum(x.quantity), 999), bool_or(coalesce(x.pinned, false))
  from jsonb_to_recordset(p_cards) x(card uuid, board text, quantity int, pinned boolean) group by x.card, x.board;
  return n;
end $$;
do $$
declare f text := pg_get_functiondef('public.apply_once(uuid, text, jsonb)'::regprocedure); g text;
begin
  g := replace(f, 'public.create_deck(p->>''name'', p->>''format'', coalesce(p->''cards'', ''[]''))', 'public.create_deck(p->>''name'', p->>''format'', coalesce(p->''cards'', ''[]''), coalesce(p->>''plan'', ''''), coalesce(p->>''about'', ''''))');
  if g = f then raise exception 'No encuentro create_deck en apply_once'; end if;
  execute g;
end $$;
revoke all on function public.create_deck(text, text, jsonb, text, text) from public, anon;
grant execute on function public.create_deck(text, text, jsonb, text, text) to authenticated, service_role;

-- ---------- Cartas para proponer ----------
-- Una fila por carta que se puede jugar en Commander, con lo que hace falta para elegir deprisa. Se rehace cada noche.
create table public.staples (
  oracle_id uuid primary key references public.oracles(oracle_id) on delete cascade,
  card_id uuid not null references public.cards(id),
  -- Identidad de color: blanco 1, azul 2, negro 4, rojo 8, verde 16.
  colors smallint not null,
  -- Puesto entre las más jugadas en Commander, según Scryfall. Sin dato, al final.
  rank integer not null,
  -- Precio de la edición más barata, en céntimos.
  low integer,
  -- Puede ser comandante.
  lead boolean not null default false
);
create index staples_rank_idx on public.staples (rank);
create index staples_lead_idx on public.staples (rank) where lead;
alter table public.staples enable row level security;
revoke all on public.staples from public, anon, authenticated;
grant select on public.staples to authenticated;
grant all on public.staples to service_role;
create policy "cartas visibles" on public.staples for select to authenticated using (true);

create function public.color_bits(c text[]) returns smallint language sql immutable parallel safe set search_path to '' as $$
  select (case when 'W' = any(c) then 1 else 0 end + case when 'U' = any(c) then 2 else 0 end + case when 'B' = any(c) then 4 else 0 end + case when 'R' = any(c) then 8 else 0 end + case when 'G' = any(c) then 16 else 0 end)::smallint
$$;

create function private.refresh_staples() returns integer language plpgsql set search_path to '' set statement_timeout to '120s' as $$
declare n integer;
begin
  with usable as (
    select c.*, s.released_at, s.set_type from public.cards c join public.sets s on s.code = c.set_code
    where not c.retired and c.oracle_id is not null and s.set_type not in ('token', 'memorabilia', 'minigame')
      and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')),
  best as (select distinct on (u.oracle_id) u.oracle_id, u.id, split_part(u.type_line, ' // ', 1) as front from usable u
    order by u.oracle_id, u.has_image desc, u.promo, u.is_base desc, (u.eur_min is null), u.released_at desc nulls last, u.sort_key),
  low as (select u.oracle_id, (min(u.eur_min) * 100)::integer as low from usable u group by 1),
  list as materialized (
    select b.oracle_id, b.id, public.color_bits(o.color_identity) as colors, coalesce(o.edhrec_rank, 1000000) as rank, l.low,
      (b.front ~ 'Legendary' and (b.front ~ 'Creature' or (b.front ~ 'Vehicle|Spacecraft' and o.power is not null)) or coalesce(o.oracle_text, '') ~ 'can be your commander') as lead
    from best b join public.oracles o on o.oracle_id = b.oracle_id join low l on l.oracle_id = b.oracle_id where o.legalities->>'commander' = 'legal'),
  gone as (delete from public.staples t where not exists (select 1 from list l where l.oracle_id = t.oracle_id) returning 1),
  put as (
    insert into public.staples as t (oracle_id, card_id, colors, rank, low, lead) select * from list
    on conflict (oracle_id) do update set card_id = excluded.card_id, colors = excluded.colors, rank = excluded.rank, low = excluded.low, lead = excluded.lead
    where (t.card_id, t.colors, t.rank, t.low, t.lead) is distinct from (excluded.card_id, excluded.colors, excluded.rank, excluded.low, excluded.lead) returning 1)
  select (select count(*) from gone) + (select count(*) from put) into n;
  return n;
end $$;
revoke all on function private.refresh_staples() from public, anon, authenticated;
select private.refresh_staples();
-- Después de leer los precios del día.
select cron.schedule('grimorio-basicas', '55 4 * * *', 'select private.refresh_staples()');

-- Lo que hace falta de una carta para clasificarla, puntuarla y simularla.
create function public.card_brief(s public.staples) returns jsonb language sql stable set search_path to '' as $$
  select jsonb_strip_nulls(jsonb_build_object('o', s.oracle_id, 'c', c.id, 'n', c.name, 'es', c.name_es, 'm', c.mana_cost, 'v', coalesce(c.cmc, 0), 't', c.type_line, 'x', o.oracle_text, 'i', s.colors,
    'p', o.power, 'd', o.toughness, 'r', s.rank, 'l', s.low, 'img', c.has_image, 'back', c.has_back, 'q', c.rarity))
  from public.cards c, public.oracles o where c.id = s.card_id and o.oracle_id = s.oracle_id
$$;

-- Las más jugadas que caben en esos colores y, además, las que hablan de lo que se busca. p_words: palabras en inglés, sin comodines.
create function public.deck_pool(p_colors integer, p_words text[] default '{}', p_limit integer default 900) returns jsonb language plpgsql stable set search_path to '' as $$
declare w text[];
begin
  select coalesce(array_agg('%' || x || '%'), '{}') into w from (select trim(regexp_replace(y, '[^A-Za-z0-9''/ +-]', '', 'g')) as x from unnest(p_words[1:8]) y) z where length(x) > 2;
  return (
    with a as (select s from public.staples s where (s.colors::integer & ~p_colors) = 0 order by s.rank limit least(p_limit, 1500)),
    b as (select s from public.staples s join public.oracles o on o.oracle_id = s.oracle_id join public.cards c on c.id = s.card_id
      where cardinality(w) > 0 and (s.colors::integer & ~p_colors) = 0 and s.rank < 1000000 and (o.oracle_text ilike any(w) or c.type_line ilike any(w)) order by s.rank limit 400),
    -- Las tierras básicas, siempre.
    k as (select s from public.staples s join public.cards c on c.id = s.card_id where c.type_line like 'Basic Land%' and c.name in ('Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'))
    select coalesce(jsonb_agg(public.card_brief(z.s)), '[]') from (select s from a union select s from b union select s from k) z);
end $$;

-- Posibles comandantes: con esos colores justos (o cualquiera, si no se dicen). Primero los que hablan de lo que se busca.
create function public.deck_leads(p_colors integer default null, p_words text[] default '{}', p_limit integer default 60) returns jsonb language plpgsql stable set search_path to '' as $$
declare w text[];
begin
  select coalesce(array_agg('%' || x || '%'), '{}') into w from (select trim(regexp_replace(y, '[^A-Za-z0-9''/ +-]', '', 'g')) as x from unnest(p_words[1:8]) y) z where length(x) > 2;
  return (select coalesce(jsonb_agg(public.card_brief(q.s) order by q.hit desc, (q.s).rank), '[]') from (
    select s, (cardinality(w) > 0 and (coalesce(o.oracle_text, '') ilike any(w) or c.type_line ilike any(w))) as hit
    from public.staples s join public.oracles o on o.oracle_id = s.oracle_id join public.cards c on c.id = s.card_id
    where s.lead and s.rank < 1000000 and (p_colors is null or s.colors = p_colors) order by 2 desc, s.rank limit least(p_limit, 200)) q);
end $$;

-- Las cartas que se pidan, por su identificador. Para analizar un mazo cualquiera.
create function public.deck_briefs(p_oracles uuid[]) returns jsonb language sql stable set search_path to '' as $$
  select coalesce(jsonb_agg(public.card_brief(s)), '[]') from public.staples s where s.oracle_id = any(p_oracles[1:400])
$$;

-- ---------- Preconstruidos ----------
-- Las listas vienen de MTGJSON (licencia MIT), que las publica con el identificador de cada carta.
create table public.precons (
  id integer generated always as identity primary key,
  file text not null unique,
  name text not null,
  set_code text not null,
  set_name text not null default '',
  released date,
  colors smallint not null default 0,
  read_at timestamptz not null default now()
);
create table public.precon_cards (
  precon_id integer not null references public.precons(id) on delete cascade,
  oracle_id uuid not null references public.oracles(oracle_id),
  card_id uuid not null references public.cards(id),
  board text not null check (board in ('main', 'commander')),
  quantity integer not null check (quantity between 1 and 99),
  primary key (precon_id, oracle_id, board)
);
create index precon_cards_oracle_idx on public.precon_cards (oracle_id);
create index precon_cards_card_idx on public.precon_cards (card_id);
alter table public.precons enable row level security;
alter table public.precon_cards enable row level security;
revoke all on public.precons, public.precon_cards from public, anon, authenticated;
grant select on public.precons, public.precon_cards to authenticated;
grant all on public.precons, public.precon_cards to service_role;
create policy "preconstruidos visibles" on public.precons for select to authenticated using (true);
create policy "preconstruidos visibles" on public.precon_cards for select to authenticated using (true);

-- Guarda un preconstruido. p: {"file","name","code","released","cards":[{"card","oracle","board","n"}]}. Devuelve qué no se ha podido usar.
create function public.ingest_precon(p jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare k integer; l jsonb; lost jsonb; total integer;
begin
  select coalesce(jsonb_agg(jsonb_build_object('o', z.o, 'c', z.c, 'b', z.board, 'n', z.n)) filter (where z.o is not null), '[]'), coalesce(jsonb_agg(z.name) filter (where z.o is null), '[]'), coalesce(sum(z.n), 0) into l, lost, total from (
    select coalesce(c.oracle_id, s.oracle_id) as o, coalesce((array_agg(c.id) filter (where c.id is not null))[1], (array_agg(s.card_id) filter (where s.card_id is not null))[1]) as c, x.board, sum(x.n)::integer as n, min(x.name) as name
    from jsonb_to_recordset(p->'cards') x(card uuid, oracle uuid, name text, board text, n integer)
    left join public.cards c on c.id = x.card and c.oracle_id is not null left join public.staples s on s.oracle_id = x.oracle group by 1, 3) z;
  -- Un mazo de Commander tiene 100 cartas y comandante. Si no, no es lo que se busca.
  if total <> 100 or jsonb_array_length(lost) > 0 or not exists (select 1 from jsonb_array_elements(l) x where x->>'b' = 'commander') then return jsonb_build_object('file', p->>'file', 'total', total, 'lost', lost); end if;
  insert into public.precons as t (file, name, set_code, set_name, released) values (p->>'file', p->>'name', lower(p->>'code'), coalesce((select s.name from public.sets s where s.code = lower(p->>'code')), ''), (p->>'released')::date)
    on conflict (file) do update set name = excluded.name, set_code = excluded.set_code, set_name = excluded.set_name, released = excluded.released, read_at = now() returning id into k;
  delete from public.precon_cards t where t.precon_id = k and not exists (select 1 from jsonb_to_recordset(l) x(o uuid, b text) where x.o = t.oracle_id and x.b = t.board);
  insert into public.precon_cards as t (precon_id, oracle_id, card_id, board, quantity) select k, x.o, x.c, x.b, x.n from jsonb_to_recordset(l) x(o uuid, c uuid, b text, n integer)
    on conflict (precon_id, oracle_id, board) do update set card_id = excluded.card_id, quantity = excluded.quantity where (t.card_id, t.quantity) is distinct from (excluded.card_id, excluded.quantity);
  update public.precons t set colors = coalesce((select bit_or(public.color_bits(o.color_identity)) from public.precon_cards r join public.oracles o on o.oracle_id = r.oracle_id where r.precon_id = k and r.board = 'commander'), 0) where t.id = k;
  return null;
end $$;
revoke all on function public.ingest_precon(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_precon(jsonb) to service_role;

-- Todos, con lo que cuestan hoy sus cartas sueltas y lo que falta por comprar. p_free: copias libres de cada carta, {"oracle": n}.
create function public.precon_list(p_free jsonb default '{}', p_basics boolean default true) returns jsonb language sql stable set search_path to '' as $$
  with r as (
    select t.precon_id, t.oracle_id, t.card_id, t.board, t.quantity as n, s.low, (p_basics and c.type_line like 'Basic%') as free, c.name, c.name_es, c.has_image, c.has_back,
      case when p_basics and c.type_line like 'Basic%' then t.quantity else least(t.quantity, coalesce((p_free->>t.oracle_id::text)::integer, 0)) end as have
    from public.precon_cards t join public.cards c on c.id = t.card_id left join public.staples s on s.oracle_id = t.oracle_id)
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'code', p.set_code, 'set', p.set_name, 'day', p.released, 'colors', p.colors, 'size', z.size, 'have', z.have, 'value', z.value, 'missing', z.missing, 'unpriced', z.unpriced, 'leads', z.leads) order by p.released desc nulls last, p.name), '[]')
  from public.precons p join lateral (
    select sum(r.n)::integer as size, sum(r.have)::integer as have, coalesce(sum(r.n * r.low) filter (where not r.free), 0)::integer as value, coalesce(sum((r.n - r.have) * r.low), 0)::integer as missing,
      coalesce(sum(r.n - r.have) filter (where r.low is null), 0)::integer as unpriced, jsonb_agg(jsonb_build_object('o', r.oracle_id, 'c', r.card_id, 'n', r.name, 'es', r.name_es, 'img', r.has_image, 'back', r.has_back) order by r.name) filter (where r.board = 'commander') as leads
    from r where r.precon_id = p.id) z on true
$$;

-- Las listas de varios, con sus cartas una sola vez.
create function public.precon_decks(p_ids integer[]) returns jsonb language sql stable set search_path to '' as $$
  with r as (select * from public.precon_cards t where t.precon_id = any(p_ids[1:220]))
  select jsonb_build_object(
    'decks', (select coalesce(jsonb_agg(jsonb_build_object('id', z.precon_id, 'cards', z.l)), '[]') from (select r.precon_id, jsonb_agg(jsonb_build_array(r.oracle_id, r.quantity, r.board = 'commander')) as l from r group by 1) z),
    'cards', (select coalesce(jsonb_agg(public.card_brief(s)), '[]') from public.staples s where s.oracle_id in (select r.oracle_id from r)))
$$;

revoke all on function public.color_bits(text[]), public.card_brief(public.staples), public.deck_pool(integer, text[], integer), public.deck_leads(integer, text[], integer), public.deck_briefs(uuid[]), public.precon_list(jsonb, boolean), public.precon_decks(integer[]) from public, anon;
grant execute on function public.color_bits(text[]), public.card_brief(public.staples), public.deck_pool(integer, text[], integer), public.deck_leads(integer, text[], integer), public.deck_briefs(uuid[]), public.precon_list(jsonb, boolean), public.precon_decks(integer[]) to authenticated, service_role;

-- La lectura de MTGJSON, una vez por semana. La función reparte el trabajo en tandas y se vuelve a llamar mientras quede.
create function private.kick_precons() returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-precons', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')), timeout_milliseconds := 110000);
end $$;
revoke all on function private.kick_precons() from public, anon, authenticated;
-- Los domingos, varias veces seguidas: cada una sigue donde se quedó la anterior y, si no queda nada, no hace nada.
select cron.schedule('grimorio-preconstruidos', '10-50/10 6 * * 0', 'select private.kick_precons()');
