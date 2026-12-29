-- Copias de seguridad: una al día si algo ha cambiado, guardadas 30 días, y restauración con resumen previo.
-- La copia lleva también expansión, número y nombre: sirve aunque se pierda esta base de datos.
create table public.backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  -- daily: la automática. before: cómo estaba todo justo antes de restaurar.
  kind text not null check (kind in ('daily', 'before')),
  content jsonb not null,
  copies integer not null,
  decks integer not null,
  made_at timestamptz not null default now(),
  -- Último día en que todo seguía igual que en esta copia.
  checked_at timestamptz not null default now()
);
create index backups_user_idx on public.backups(user_id, made_at desc);
alter table public.backups enable row level security;
revoke all on public.backups from public, anon, authenticated;
grant select, insert on public.backups to authenticated;
create policy "mis copias" on public.backups for select to authenticated using (user_id = (select auth.uid()));
create policy "guardar antes de restaurar" on public.backups for insert to authenticated with check (user_id = (select auth.uid()) and kind = 'before');

-- Todo lo que es del usuario. Con los permisos de quien pregunta: nadie saca lo de otra cuenta.
create function public.backup_data(p_user uuid default auth.uid()) returns jsonb language sql stable set search_path to '' as $$
  select jsonb_build_object('app', 'grimorio', 'version', 1,
    'items', coalesce((select jsonb_agg(jsonb_build_object('card', i.card_id, 'set', c.set_code, 'number', c.collector_number, 'name', c.name, 'quantity', i.quantity, 'finish', i.finish,
        'language', i.language, 'condition', i.condition, 'price', trim_scale(i.purchase_price), 'location', i.location, 'notes', i.notes, 'added', i.created_at)
        order by c.set_code, c.sort_key, c.id, i.finish, i.language, i.condition, i.purchase_price, i.location, i.notes)
      from public.collection_items i join public.cards c on c.id = i.card_id where i.user_id = p_user), '[]'),
    'decks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'description', k.description, 'format', k.format, 'built_at', k.built_at, 'created_at', k.created_at,
        'cards', coalesce((select jsonb_agg(jsonb_build_object('card', r.card_id, 'set', c.set_code, 'number', c.collector_number, 'name', c.name, 'board', r.board, 'quantity', r.quantity, 'pinned', r.pinned)
          order by r.board, r.card_id) from public.deck_cards r join public.cards c on c.id = r.card_id where r.deck_id = k.id), '[]')) order by k.created_at, k.id)
      from public.decks k where k.user_id = p_user), '[]'),
    'follows', coalesce((select jsonb_agg(jsonb_build_object('card', f.card_id, 'set', c.set_code, 'number', c.collector_number, 'name', c.name, 'finish', f.finish, 'direction', f.direction, 'target', trim_scale(f.target), 'created_at', f.created_at)
        order by f.card_id, f.finish) from public.price_follows f join public.cards c on c.id = f.card_id where f.user_id = p_user), '[]'))
$$;

create function private.take_backups() returns void language plpgsql security definer set search_path to '' as $$
declare u record; d jsonb; last record;
begin
  for u in select id from auth.users loop
    d := public.backup_data(u.id);
    select b.id, b.content into last from public.backups b where b.user_id = u.id and b.kind = 'daily' order by b.made_at desc limit 1;
    if last.id is null and d->'items' = '[]' and d->'decks' = '[]' and d->'follows' = '[]' then continue; end if;
    if last.content = d then update public.backups set checked_at = now() where id = last.id;
    else insert into public.backups (user_id, kind, content, copies, decks)
      values (u.id, 'daily', d, (select coalesce(sum((x->>'quantity')::int), 0) from jsonb_array_elements(d->'items') x), jsonb_array_length(d->'decks')); end if;
  end loop;
  -- La última diaria se queda siempre, aunque la tarea lleve tiempo parada.
  delete from public.backups b where b.checked_at < now() - interval '30 days'
    and b.id not in (select distinct on (x.user_id) x.id from public.backups x where x.kind = 'daily' order by x.user_id, x.made_at desc);
end $$;
revoke execute on function private.take_backups() from public, anon, authenticated;

-- Deja la colección, los mazos y el seguimiento como en la copia. Sin p_apply solo cuenta qué cambiaría.
-- Todo o nada. Compara y toca solo lo distinto: lo que sigue igual no genera movimientos en el histórico.
create function public.restore_data(p_content jsonb default null, p_backup uuid default null, p_apply boolean default false) returns jsonb
language plpgsql set search_path to '' set statement_timeout to '60s' as $$
declare
  me uuid := auth.uid(); d jsonb := p_content; l jsonb; m jsonb; f jsonb; cur jsonb; r record; k uuid; saved uuid;
  gain integer; loss integer; moved integer; gains jsonb; losses jsonb; deck_new jsonb; deck_gone jsonb; deck_diff jsonb; follow_diff integer; lost integer; lost_names jsonb; total integer; same boolean;
begin
  if me is null then raise exception 'Vuelve a entrar en tu cuenta.'; end if;
  if p_backup is not null then
    select b.content into d from public.backups b where b.id = p_backup;
    if not found then raise exception 'Esa copia ya no existe.'; end if;
  end if;
  if jsonb_typeof(d) is distinct from 'object' or d->>'app' is distinct from 'grimorio' then raise exception 'Este archivo no es una copia de Grimorio.'; end if;
  if d->>'version' is distinct from '1' then raise exception 'Esta copia es de otra versión de Grimorio. Actualiza la app y vuelve a probar.'; end if;
  if jsonb_typeof(d->'items') is distinct from 'array' or jsonb_typeof(d->'decks') is distinct from 'array' or jsonb_typeof(d->'follows') is distinct from 'array' then raise exception 'La copia está dañada y no se puede leer.'; end if;

  -- Cada carta se busca por su identificador y, si ya no existe, por expansión y número.
  select coalesce(jsonb_agg(to_jsonb(z) || jsonb_build_object('k', md5(jsonb_build_array(z.card, z.finish, z.language, z.condition, z.price, z.location, z.notes)::text))), '[]') into l from (
    select coalesce(c.id, s.id) as card, x.finish, x.language, x.condition, trim_scale(x.price) as price, x.location, x.notes, sum(x.quantity)::integer as quantity, min(x.added) as added,
      case when coalesce(c.id, s.id) is null then x.name end as unknown, bool_or(x.quantity is null or x.quantity < 1 or x.finish is null or x.language is null or x.condition is null) as bad
    from jsonb_to_recordset(d->'items') as x(card uuid, "set" text, number text, name text, quantity integer, finish text, language text, condition text, price numeric, location text, notes text, added timestamptz)
    left join public.cards c on c.id = x.card
    left join lateral (select y.id from public.cards y where c.id is null and y.set_code = x."set" and y.collector_number = x.number order by y.retired, y.lang = 'en' desc limit 1) s on true
    group by 1, 2, 3, 4, 5, 6, 7, 10) z;
  if exists (select 1 from jsonb_array_elements(l) x where (x->>'bad')::boolean) then raise exception 'La copia está dañada y no se puede leer.'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'description', coalesce(x.description, ''), 'format', x.format, 'built_at', x.built_at, 'created_at', coalesce(x.created_at, now()), 'cards', q.cards, 'unknown', q.unknown)), '[]') into m
  from jsonb_to_recordset(d->'decks') as x(id uuid, name text, description text, format text, built_at timestamptz, created_at timestamptz, cards jsonb)
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('card', z.card, 'board', z.board, 'quantity', z.quantity, 'pinned', z.pinned) order by z.board, z.card) filter (where z.card is not null), '[]') as cards,
      coalesce(jsonb_agg(jsonb_build_object('name', z.unknown, 'n', z.quantity)) filter (where z.card is null), '[]') as unknown
    from (select coalesce(c.id, s.id) as card, y.board, least(sum(y.quantity), 999)::integer as quantity, bool_or(coalesce(y.pinned, false)) as pinned, case when coalesce(c.id, s.id) is null then y.name end as unknown
      from jsonb_to_recordset(x.cards) as y(card uuid, "set" text, number text, name text, board text, quantity integer, pinned boolean)
      left join public.cards c on c.id = y.card
      left join lateral (select v.id from public.cards v where c.id is null and v.set_code = y."set" and v.collector_number = y.number order by v.retired, v.lang = 'en' desc limit 1) s on true
      group by 1, 2, 5) z) q;
  if exists (select 1 from jsonb_array_elements(m) x where x->>'id' is null or x->>'name' is null) or (select count(*) <> count(distinct x->>'id') from jsonb_array_elements(m) x) then raise exception 'La copia está dañada y no se puede leer.'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('card', z.card, 'finish', z.finish, 'direction', z.direction, 'target', z.target, 'created_at', z.created_at)), '[]') into f from (
    select distinct on (c.id, x.finish) c.id as card, x.finish, x.direction, x.target, coalesce(x.created_at, now()) as created_at
    from jsonb_to_recordset(d->'follows') as x(card uuid, "set" text, number text, finish text, direction text, target numeric, created_at timestamptz)
    join public.cards c on c.id = coalesce((select v.id from public.cards v where v.id = x.card), (select v.id from public.cards v where v.set_code = x."set" and v.collector_number = x.number order by v.retired, v.lang = 'en' desc limit 1))
    where x.finish = any(c.finishes) order by c.id, x.finish) z;

  -- Qué copias físicas vuelven y cuáles se van.
  with a as (select x.card, x.finish, x.language, x.condition, sum(x.quantity) as n from jsonb_to_recordset(l) as x(card uuid, finish text, language text, condition text, quantity integer) where x.card is not null group by 1, 2, 3, 4),
  b as (select i.card_id as card, i.finish, i.language, i.condition, sum(i.quantity) as n from public.collection_items i where i.user_id = me group by 1, 2, 3, 4),
  t as (select card, sum(greatest(coalesce(a.n, 0) - coalesce(b.n, 0), 0))::integer as up, sum(greatest(coalesce(b.n, 0) - coalesce(a.n, 0), 0))::integer as down from a full join b using (card, finish, language, condition) group by 1)
  select coalesce(sum(t.up), 0), coalesce(sum(t.down), 0),
    coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'name_es', c.name_es, 'n', y.up) order by y.up desc, c.name) from (select * from t where up > 0 order by up desc, card limit 6) y join public.cards c on c.id = y.card), '[]'),
    coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'name_es', c.name_es, 'n', y.down) order by y.down desc, c.name) from (select * from t where down > 0 order by down desc, card limit 6) y join public.cards c on c.id = y.card), '[]')
  into gain, loss, gains, losses from t;

  -- Las demás diferencias son de coste, sitio o notas.
  with b as (select md5(jsonb_build_array(i.card_id, i.finish, i.language, i.condition, trim_scale(i.purchase_price), i.location, i.notes)::text) as k, i.quantity as n from public.collection_items i where i.user_id = me),
  a as (select x.k, x.quantity as n from jsonb_to_recordset(l) as x(k text, card uuid, quantity integer) where x.card is not null)
  select coalesce(sum(greatest(coalesce(a.n, 0) - coalesce(b.n, 0), 0)), 0) - gain into moved from a full join b using (k);

  cur := public.backup_data();
  with a as (select x->>'id' as id, x->>'name' as name, x - 'unknown' - 'created_at' as j from jsonb_array_elements(m) x),
  b as (select x->>'id' as id, x->>'name' as name, (x - 'created_at') || jsonb_build_object('cards', (select coalesce(jsonb_agg(y - 'set' - 'number' - 'name' order by y->>'board', (y->>'card')::uuid), '[]') from jsonb_array_elements(x->'cards') y)) as j from jsonb_array_elements(cur->'decks') x)
  select coalesce(jsonb_agg(a.name order by a.name) filter (where b.id is null), '[]'), coalesce(jsonb_agg(b.name order by b.name) filter (where a.id is null), '[]'),
    coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name) filter (where a.id is not null and b.id is not null and a.j <> b.j), '[]')
  into deck_new, deck_gone, deck_diff from a full join b using (id);

  with a as (select * from jsonb_to_recordset(f) as x(card uuid, finish text, direction text, target numeric)), b as (select g.card_id as card, g.finish, g.direction, g.target from public.price_follows g where g.user_id = me)
  select count(*) into follow_diff from a full join b using (card, finish) where (a.direction, a.target) is distinct from (b.direction, b.target) or a.direction is null or b.direction is null;

  select coalesce(sum(z.n), 0), coalesce(jsonb_agg(distinct z.name) filter (where z.name is not null), '[]') into lost, lost_names from (
    select x->>'unknown' as name, (x->>'quantity')::integer as n from jsonb_array_elements(l) x where x->>'card' is null
    union all select y->>'name', (y->>'n')::integer from jsonb_array_elements(m) x cross join lateral jsonb_array_elements(x->'unknown') y) z;
  select coalesce(sum(i.quantity), 0) into total from public.collection_items i where i.user_id = me;
  same := gain = 0 and loss = 0 and moved = 0 and deck_new = '[]' and deck_gone = '[]' and deck_diff = '[]' and follow_diff = 0;

  if p_apply and not same then
    insert into public.backups (kind, content, copies, decks) values ('before', cur, total, jsonb_array_length(cur->'decks')) returning id into saved;

    delete from public.collection_items i where i.user_id = me and md5(jsonb_build_array(i.card_id, i.finish, i.language, i.condition, trim_scale(i.purchase_price), i.location, i.notes)::text) not in (select x->>'k' from jsonb_array_elements(l) x where x->>'card' is not null);
    update public.collection_items i set quantity = x.quantity, created_at = coalesce(x.added, i.created_at), updated_at = now() from jsonb_to_recordset(l) as x(k text, card uuid, quantity integer, added timestamptz)
     where i.user_id = me and x.card is not null and x.k = md5(jsonb_build_array(i.card_id, i.finish, i.language, i.condition, trim_scale(i.purchase_price), i.location, i.notes)::text) and (i.quantity, i.created_at) is distinct from (x.quantity, coalesce(x.added, i.created_at));
    insert into public.collection_items (card_id, quantity, finish, language, condition, purchase_price, location, notes, created_at)
    select x.card, x.quantity, x.finish, x.language, x.condition, x.price, x.location, x.notes, coalesce(x.added, now())
      from jsonb_to_recordset(l) as x(k text, card uuid, quantity integer, finish text, language text, condition text, price numeric, location text, notes text, added timestamptz)
     where x.card is not null and x.k not in (select md5(jsonb_build_array(i.card_id, i.finish, i.language, i.condition, trim_scale(i.purchase_price), i.location, i.notes)::text) from public.collection_items i where i.user_id = me);

    delete from public.decks o where o.user_id = me and o.id not in (select (x->>'id')::uuid from jsonb_array_elements(m) x);
    for r in select * from jsonb_to_recordset(m) as x(id uuid, name text, description text, format text, built_at timestamptz, created_at timestamptz, cards jsonb) loop
      k := r.id;
      if exists (select 1 from public.decks o where o.id = r.id and o.user_id = me) then
        continue when not exists (select 1 from jsonb_array_elements(deck_diff) x where (x->>'id')::uuid = r.id);
        update public.decks set name = r.name, description = r.description, format = r.format, built_at = r.built_at, updated_at = now() where id = r.id;
      else
        insert into public.decks (id, name, description, format, built_at, created_at) values (r.id, r.name, r.description, r.format, r.built_at, r.created_at) on conflict do nothing;
        -- Ese identificador puede ser ya de otra cuenta: entonces el mazo entra con uno nuevo.
        if not found then insert into public.decks (name, description, format, built_at, created_at) values (r.name, r.description, r.format, r.built_at, r.created_at) returning id into k; end if;
      end if;
      delete from public.deck_cards t where t.deck_id = k and not exists (select 1 from jsonb_array_elements(r.cards) y where (y->>'card')::uuid = t.card_id and y->>'board' = t.board);
      insert into public.deck_cards as t (deck_id, card_id, board, quantity, pinned) select k, y.card, y.board, y.quantity, y.pinned from jsonb_to_recordset(r.cards) as y(card uuid, board text, quantity integer, pinned boolean)
        on conflict (deck_id, board, card_id) do update set quantity = excluded.quantity, pinned = excluded.pinned where (t.quantity, t.pinned) is distinct from (excluded.quantity, excluded.pinned);
    end loop;

    delete from public.price_follows g where g.user_id = me and not exists (select 1 from jsonb_array_elements(f) x where (x->>'card')::uuid = g.card_id and x->>'finish' = g.finish);
    insert into public.price_follows as g (card_id, finish, direction, target, created_at) select x.card, x.finish, x.direction, x.target, x.created_at from jsonb_to_recordset(f) as x(card uuid, finish text, direction text, target numeric, created_at timestamptz)
      on conflict (user_id, card_id, finish) do update set direction = excluded.direction, target = excluded.target where (g.direction, g.target) is distinct from (excluded.direction, excluded.target);
  end if;

  return jsonb_build_object('same', same, 'saved', saved,
    'cards', jsonb_build_object('now', total, 'after', total + gain - loss, 'gain', gain, 'loss', loss, 'moved', moved, 'gains', gains, 'losses', losses),
    'decks', jsonb_build_object('now', jsonb_array_length(cur->'decks'), 'after', jsonb_array_length(m), 'new', deck_new, 'gone', deck_gone, 'changed', (select coalesce(jsonb_agg(x->>'name'), '[]') from jsonb_array_elements(deck_diff) x)),
    'follows', follow_diff, 'lost', lost, 'lost_names', lost_names);
exception when data_exception or integrity_constraint_violation then raise exception 'La copia está dañada y no se puede leer.';
end $$;

-- Al restaurar, cada seguimiento vuelve con su fecha.
grant insert (created_at) on public.price_follows to authenticated;
revoke execute on function public.backup_data(uuid), public.restore_data(jsonb, uuid, boolean) from public, anon;
grant execute on function public.backup_data(uuid), public.restore_data(jsonb, uuid, boolean) to authenticated;

-- A las 4:35 en invierno y las 5:35 en verano, después de leer los precios. La primera, ahora mismo.
select cron.schedule('grimorio-copias', '35 3 * * *', 'select private.take_backups()');
select private.take_backups();
