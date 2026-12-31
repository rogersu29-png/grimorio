-- Mazos de otros: todos los que se han vendido hechos y los que ganan torneos.
-- Sustituye a los preconstruidos de Commander, que ocupaban una fila por carta y ya no usaba nadie. Aquí cada mazo es una fila: las cartas van en listas de números.

drop function public.precon_list(jsonb, boolean), public.precon_decks(integer[]), public.ingest_precon(jsonb);
drop table public.precon_cards, public.precons;

create table public.tournaments (
  id integer generated always as identity primary key,
  file text not null unique,
  name text not null,
  format text not null,
  held date not null,
  url text,
  players integer not null,
  level smallint not null check (level between 1 and 3)
);
comment on table public.tournaments is 'Torneos de nivel. level: 3 grandes (mundial, Pro Tour, regionales), 2 clasificatorios y torneos de 64 o más, 1 Challenge de MTGO.';

create table public.shelf_decks (
  id integer generated always as identity primary key,
  file text unique,
  event_id integer references public.tournaments(id) on delete cascade,
  place smallint,
  player text,
  url text,
  name text,
  type text,
  set_code text,
  released date,
  colors smallint not null default 0,
  chief integer[] not null default '{}',
  main integer[] not null,
  side integer[] not null default '{}',
  lead integer,
  mate integer,
  total smallint not null,
  lost smallint not null default 0,
  cost integer,
  unpriced smallint not null default 0,
  read_at timestamptz not null default now(),
  check ((file is null) <> (event_id is null))
);
comment on column public.shelf_decks.main is 'Cada número es cards.n * 256 + copias.';
comment on column public.shelf_decks.lead is 'cards.n de la carta que lo representa: el comandante, la más valiosa o, en torneos, la que lo distingue de los demás.';
comment on column public.shelf_decks.lost is 'Copias de la lista que no se han encontrado en la base de cartas.';
comment on column public.shelf_decks.cost is 'Céntimos. Suma de la edición más barata de cada carta, sin tierras básicas.';
create index shelf_decks_event_idx on public.shelf_decks (event_id);

-- Lo que ya se ha mirado y no entra, para no volver a descargarlo.
create table public.shelf_skips (file text primary key, why text not null, read_at timestamptz not null default now());

alter table public.tournaments enable row level security;
alter table public.shelf_decks enable row level security;
alter table public.shelf_skips enable row level security;
revoke all on public.tournaments, public.shelf_decks, public.shelf_skips from public, anon, authenticated;
grant select on public.tournaments, public.shelf_decks to authenticated;
grant all on public.tournaments, public.shelf_decks, public.shelf_skips to service_role;
create policy "torneos visibles" on public.tournaments for select to authenticated using (true);
create policy "mazos del catálogo visibles" on public.shelf_decks for select to authenticated using (true);

-- La edición que mejor representa a una carta: con imagen, normal, con precio y la más nueva.
create function private.print_of(p_oracle uuid) returns integer language sql stable set search_path to '' as $$
  select c.n from public.cards c join public.sets s on s.code = c.set_code
  where c.oracle_id = p_oracle and not c.retired and s.set_type not in ('token', 'memorabilia', 'minigame')
    and coalesce(c.layout, '') not in ('token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard')
  order by c.has_image desc, c.promo, c.is_base desc, (c.eur_min is null), s.released_at desc nulls last, c.sort_key limit 1
$$;

create function private.cards_named(p text[]) returns table (name text, n integer) language sql stable set search_path to '' as $$
  select x.name, private.print_of(v.oracle_id)
  from (select u as name, public.name_key(u) as k from unnest(p) u group by u) x cross join lateral (
    select m.oracle_id from (
      select o.oracle_id, 0 as r from public.oracles o where public.plain_name(o.name) = x.k
      union all select o.oracle_id, 1 from public.oracles o where o.name like '% // %' and split_part(public.plain_name(o.name), ' // ', 1) = x.k) m
    where public.in_decks(m.oracle_id) order by m.r limit 1) v
$$;

-- Los colores de un mazo: los del comandante o, sin él, los de las cartas que se juegan.
create function private.shelf_colors(p_chief integer[], p_main integer[]) returns smallint language sql stable set search_path to '' as $$
  select coalesce(case when cardinality(p_chief) > 0
    then (select bit_or(public.color_bits(o.color_identity)) from unnest(p_chief) z join public.cards c on c.n = z >> 8 join public.oracles o on o.oracle_id = c.oracle_id)
    else (select bit_or(public.color_bits(c.colors)) from unnest(p_main) z join public.cards c on c.n = z >> 8 where split_part(c.type_line, ' // ', 1) not like '%Land%') end, 0)::smallint
$$;

-- Guarda un mazo de tienda. p: {"file","name","type","code","released","cards":[{"card","oracle","board","n"}]}. Devuelve por qué no entra, o null.
create function public.ingest_shop(p jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare z record; v_lead integer;
begin
  with x as (
    select coalesce(c.n, private.print_of(x.oracle)) as n, x.board, x.n as q
    from jsonb_to_recordset(p->'cards') x(card uuid, oracle uuid, board text, n integer) left join public.cards c on c.id = x.card and not c.retired
    where x.n between 1 and 255),
  y as (select x.n, x.board, sum(x.q)::integer as q from x group by 1, 2)
  select coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.board = 'commander' and y.n is not null), '{}') as chief,
    coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.board = 'main' and y.n is not null), '{}') as main,
    coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.board = 'side' and y.n is not null), '{}') as side,
    coalesce(sum(y.q) filter (where y.board <> 'side'), 0)::integer as total, coalesce(sum(y.q) filter (where y.n is null), 0)::integer as lost into z from y;
  if z.total < 19 or z.total > 400 or z.lost * 10 > z.total then
    insert into public.shelf_skips values (p->>'file', format('%s cartas, %s sin encontrar', z.total, z.lost)) on conflict (file) do update set why = excluded.why, read_at = now();
    delete from public.shelf_decks d where d.file = p->>'file';
    return jsonb_build_object('file', p->>'file', 'total', z.total, 'lost', z.lost);
  end if;
  -- La cara del mazo: su comandante o su carta más rara y más valiosa.
  select c.n into v_lead from unnest(z.chief || z.main) u join public.cards c on c.n = u >> 8 where c.has_image
    order by (u = any(z.chief)) desc, c.type_line like 'Basic%', array_position('{mythic,rare,special,bonus,uncommon,common}'::text[], c.rarity), c.eur_min desc nulls last, c.n limit 1;
  insert into public.shelf_decks as t (file, name, type, set_code, released, colors, chief, main, side, lead, total, lost)
    values (p->>'file', p->>'name', p->>'type', lower(p->>'code'), nullif(p->>'released', '')::date, private.shelf_colors(z.chief, z.main), z.chief, z.main, z.side, v_lead, z.total, z.lost)
    on conflict (file) do update set name = excluded.name, type = excluded.type, set_code = excluded.set_code, released = excluded.released, colors = excluded.colors,
      chief = excluded.chief, main = excluded.main, side = excluded.side, lead = excluded.lead, total = excluded.total, lost = excluded.lost, read_at = now();
  delete from public.shelf_skips s where s.file = p->>'file';
  return null;
end $$;

-- Guarda un torneo con sus mejores mazos, o apunta que no entra. p: {"file","name","format","held","url","players","level","decks":[{"place","player","url","chief","main","side"}]}, con las cartas como [["nombre", copias]].
create function public.ingest_event(p jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare k integer; v_names jsonb; r jsonb; z record; v_lost jsonb := '[]'; saved integer := 0;
begin
  select coalesce(jsonb_object_agg(c.name, c.n) filter (where c.n is not null), '{}') into v_names from private.cards_named(array(
    select distinct l->>0 from jsonb_array_elements(p->'decks') d, jsonb_array_elements(coalesce(d->'chief', '[]') || coalesce(d->'main', '[]') || coalesce(d->'side', '[]')) l)) c;
  delete from public.tournaments t where t.file = p->>'file';
  insert into public.tournaments (file, name, format, held, url, players, level)
    values (p->>'file', p->>'name', p->>'format', (p->>'held')::date, p->>'url', (p->>'players')::integer, (p->>'level')::smallint) returning id into k;
  for r in select d from jsonb_array_elements(p->'decks') d loop
    select coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'chief' and y.n is not null), '{}') as chief,
      coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'main' and y.n is not null), '{}') as main,
      coalesce(array_agg(y.n * 256 + y.q order by y.n) filter (where y.b = 'side' and y.n is not null), '{}') as side,
      coalesce(sum(y.q) filter (where y.b <> 'side'), 0)::integer as total, coalesce(sum(y.q) filter (where y.n is null), 0)::integer as lost into z
    from (select (v_names->>(l->>0))::integer as n, b.b, sum((l->>1)::integer)::integer as q
      from (values ('chief'), ('main'), ('side')) b(b), jsonb_array_elements(coalesce(r->b.b, '[]')) l where (l->>1)::integer between 1 and 255 group by 1, 2) y;
    continue when z.total < 40 or z.lost * 10 > z.total;
    insert into public.shelf_decks (event_id, place, player, url, colors, chief, main, side, total, lost)
      values (k, (r->>'place')::smallint, left(r->>'player', 60), r->>'url', private.shelf_colors(z.chief, z.main), z.chief, z.main, z.side, z.total, z.lost);
    saved := saved + 1;
  end loop;
  select coalesce(jsonb_agg(distinct l->>0), '[]') into v_lost from jsonb_array_elements(p->'decks') d, jsonb_array_elements(coalesce(d->'chief', '[]') || coalesce(d->'main', '[]') || coalesce(d->'side', '[]')) l where not v_names ? (l->>0);
  if saved = 0 then
    delete from public.tournaments t where t.id = k;
    insert into public.shelf_skips values (p->>'file', 'sin mazos') on conflict (file) do update set why = excluded.why, read_at = now();
  end if;
  return jsonb_build_object('saved', saved, 'lost', v_lost);
end $$;

-- Los mazos de torneo no traen nombre: se les llama por las dos cartas que más los distinguen de los demás de su formato.
create function private.name_shelf() returns integer language plpgsql set search_path to '' set statement_timeout to '120s' as $$
declare k integer;
begin
  with u as materialized (
    select d.id, t.format, d.chief[1] >> 8 as boss, z.c >> 8 as n, (z.c & 255) as q from public.shelf_decks d join public.tournaments t on t.id = d.event_id cross join lateral unnest(d.main) z(c)),
  c as materialized (select c.n, c.oracle_id, split_part(c.type_line, ' // ', 1) like '%Land%' as land, c.type_line like 'Basic%' as basic, c.has_image from public.cards c where c.n in (select u.n from u)),
  x as materialized (select u.id, u.format, u.boss, c.oracle_id, min(u.n) as n, sum(u.q) as q, bool_or(c.land) as land from u join c on c.n = u.n where not c.basic and c.has_image group by 1, 2, 3, 4),
  f as (select x.format, x.oracle_id, count(*)::numeric as df from x group by 1, 2),
  t as (select x.format, count(distinct x.id)::numeric as al from x group by 1),
  -- Una carta que solo lleva un mazo es un capricho, no su seña: hacen falta tres para contar entera.
  s as (select x.id, x.n, x.boss, row_number() over (partition by x.id order by x.land, least(x.q, 4) * ln(t.al / f.df + 1) * least(f.df, 3) / 3 desc, x.n) as r from x join f using (format, oracle_id) join t using (format)),
  w as (select s.id, coalesce(min(s.boss), min(s.n) filter (where s.r = 1)) as lead, case when min(s.boss) is null then min(s.n) filter (where s.r = 2) end as mate from s where s.r <= 2 group by s.id)
  update public.shelf_decks d set lead = w.lead, mate = w.mate from w where w.id = d.id and (d.lead, d.mate) is distinct from (w.lead, w.mate);
  get diagnostics k = row_count;
  return k;
end $$;

-- Lo que cuestan hoy. Solo escribe los que cambian.
create function private.price_shelf() returns integer language plpgsql set search_path to '' set statement_timeout to '120s' as $$
declare k integer;
begin
  with u as materialized (select d.id, z.c >> 8 as n, (z.c & 255) as q from public.shelf_decks d cross join lateral unnest(d.chief || d.main || d.side) z(c)),
  c as materialized (select c.n, c.oracle_id from public.cards c where c.n in (select u.n from u) and coalesce(c.type_line, '') not like 'Basic%'),
  l as materialized (select x.oracle_id, min(x.eur_min) as low from public.cards x join public.sets s on s.code = x.set_code where x.oracle_id in (select c.oracle_id from c) and not x.retired and s.set_type <> 'memorabilia' group by 1),
  w as (select u.id, coalesce(sum(u.q * l.low) * 100, 0)::integer as cost, coalesce(sum(u.q) filter (where l.low is null), 0)::smallint as unpriced from u join c on c.n = u.n join l on l.oracle_id = c.oracle_id group by 1)
  update public.shelf_decks d set cost = w.cost, unpriced = w.unpriced from w where w.id = d.id and (d.cost, d.unpriced) is distinct from (w.cost, w.unpriced);
  get diagnostics k = row_count;
  return k;
end $$;

-- Cada noche: nombres, precios y fuera lo viejo. De los grandes torneos no se borra nada.
create function private.tidy_shelf() returns void language plpgsql set search_path to '' as $$
begin
  with old as (delete from public.tournaments where (level = 1 and held < current_date - 60) or (level = 2 and held < current_date - 365) returning file)
  insert into public.shelf_skips (file, why) select old.file, 'antiguo' from old on conflict (file) do nothing;
  delete from public.shelf_skips where file like 'Tournaments/%' and read_at < now() - interval '1 year';
  perform private.name_shelf();
  perform private.price_shelf();
end $$;

-- La lista entera, con cuántas cartas de cada uno se tienen. Cada mazo es una fila de datos sueltos para que pese poco: el orden está en src/lib/shelf.ts.
create function public.shelf(p_kind text, p_basics boolean default true) returns jsonb language sql stable set search_path to '' as $$
  with d as materialized (select * from public.shelf_decks d where (d.event_id is not null) = (p_kind = 'event')),
  mine as materialized (select c.oracle_id, sum(i.quantity)::integer as q from public.collection_items i join public.cards c on c.id = i.card_id where i.user_id = (select auth.uid()) and c.oracle_id is not null group by 1),
  -- Las básicas se dan por hechas, si así se ha elegido.
  basics as materialized (select o.oracle_id, 10000 as q from public.oracles o where p_basics and public.plain_name(o.name) = any('{plains,island,swamp,mountain,forest,wastes,snow-covered plains,snow-covered island,snow-covered swamp,snow-covered mountain,snow-covered forest,snow-covered wastes}'::text[])),
  have as materialized (select c.n, h.oracle_id, h.q from (select * from basics union all select m.* from mine m where not exists (select 1 from basics b where b.oracle_id = m.oracle_id)) h join public.cards c on c.oracle_id = h.oracle_id),
  own as (select z.id, sum(least(z.need, z.q))::integer as own from (
    select d.id, h.oracle_id, min(h.q) as q, sum(u.c & 255) as need from d cross join lateral unnest(d.chief || d.main || d.side) u(c) join have h on h.n = u.c >> 8 group by 1, 2) z group by 1)
  select jsonb_build_object(
    'decks', (select coalesce(jsonb_agg(jsonb_build_array(d.id, d.name, d.type, d.set_code, d.released, d.colors, d.total + (select coalesce(sum(s & 255), 0) from unnest(d.side) s), d.cost, d.unpriced, coalesce(own.own, 0),
        l.id, l.name, l.name_es, l.artist, d.event_id, d.place, d.player, m.name, m.name_es) order by coalesce(d.released, t.held) desc nulls last, t.level desc, t.players desc, d.event_id, d.place, d.name), '[]')
      from d left join public.tournaments t on t.id = d.event_id left join own on own.id = d.id left join public.cards l on l.n = d.lead left join public.cards m on m.n = d.mate),
    'events', case when p_kind = 'event' then (select coalesce(jsonb_agg(jsonb_build_array(t.id, t.name, t.format, t.held, t.url, t.players, t.level) order by t.held desc, t.level desc, t.players desc, t.id), '[]') from public.tournaments t) else '[]' end)
$$;

-- Un mazo con sus cartas, con la misma forma que los del usuario.
create function public.shelf_deck(p_id integer) returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('id', d.id, 'name', d.name, 'type', d.type, 'set_code', d.set_code, 'released', d.released, 'lost', d.lost, 'place', d.place, 'player', d.player, 'url', coalesce(d.url, t.url),
    'lead', (select c.name from public.cards c where c.n = d.lead), 'lead_es', (select c.name_es from public.cards c where c.n = d.lead), 'mate', (select c.name from public.cards c where c.n = d.mate), 'mate_es', (select c.name_es from public.cards c where c.n = d.mate),
    'lead_id', (select c.id from public.cards c where c.n = d.lead),
    'event', case when t.id is not null then jsonb_build_object('name', t.name, 'format', t.format, 'held', t.held, 'players', t.players, 'level', t.level, 'url', t.url) end,
    'format', f.f, 'cards', (
      select coalesce(jsonb_agg(jsonb_build_object('id', u.board || '-' || c.n, 'board', u.board, 'quantity', u.z & 255, 'pinned', false,
        'legal', o.legalities->>f.f, 'identity', coalesce(o.color_identity, '{}'),
        'copies', case when c.type_line like 'Basic%' or o.oracle_text ~* 'any number of cards named' then 0 when o.oracle_text ~* 'up to seven cards named' then 7 when o.oracle_text ~* 'up to nine cards named' then 9 end,
        'low', low.eur_min, 'card', to_jsonb(c) - 'search' - 'layout' - 'promo') order by c.cmc, c.name, c.n), '[]')
      from (select 'commander' as board, unnest(d.chief) as z union all select 'main', unnest(d.main) union all select 'side', unnest(d.side)) u
      join public.cards c on c.n = u.z >> 8 left join public.oracles o on o.oracle_id = c.oracle_id
      left join lateral (select min(x.eur_min) as eur_min from public.cards x join public.sets s on s.code = x.set_code where x.oracle_id = c.oracle_id and not x.retired and s.set_type <> 'memorabilia') low on true))
  from public.shelf_decks d left join public.tournaments t on t.id = d.event_id
    cross join lateral (select case when t.format = 'Duel Commander' then 'duel' when t.id is not null then lower(t.format) when cardinality(d.chief) > 0 and d.total = 100 then 'commander' else 'libre' end as f) f
  where d.id = p_id
$$;

revoke all on function public.ingest_shop(jsonb), public.ingest_event(jsonb), public.shelf(text, boolean), public.shelf_deck(integer) from public, anon, authenticated;
revoke all on function private.print_of(uuid), private.cards_named(text[]), private.shelf_colors(integer[], integer[]), private.name_shelf(), private.price_shelf(), private.tidy_shelf() from public, anon, authenticated;
grant execute on function public.ingest_shop(jsonb), public.ingest_event(jsonb), private.print_of(uuid), private.cards_named(text[]), private.shelf_colors(integer[], integer[]) to service_role;
grant execute on function public.shelf(text, boolean), public.shelf_deck(integer) to authenticated, service_role;

-- La lectura de los torneos, cada mañana. La fuente publica los lunes: si no hay nada nuevo, la primera llamada lo ve y no sigue.
create function private.kick_events() returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-torneos', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')), timeout_milliseconds := 110000);
end $$;
revoke all on function private.kick_events() from public, anon, authenticated;
select cron.schedule('grimorio-torneos', '5-55/10 6 * * *', 'select private.kick_events()');
select cron.schedule('grimorio-catalogo', '20 7 * * *', 'select private.tidy_shelf()');
