-- Archivista: permisos por zona, propuestas de cambio y registro. Las conversaciones no se guardan aquí.
create table public.archivist_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  read_catalog boolean not null default true,
  read_prices boolean not null default true,
  read_collection boolean not null default true,
  read_decks boolean not null default true,
  propose_collection boolean not null default true,
  propose_decks boolean not null default true,
  updated_at timestamptz not null default now(),
  -- Sin leer una zona no se puede proponer nada en ella.
  check (read_collection or not propose_collection), check (read_decks or not propose_decks)
);

-- ops, en cada zona: collection [{card,name,finish,language,condition,before,after}], deck [{card,name,board,before,after,pinned}],
-- new_deck [{name,format,cards:[{card,board,quantity,pinned}]}].
create table public.archivist_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  area text not null check (area in ('collection','deck','new_deck')),
  deck_id uuid references public.decks(id) on delete set null,
  deck_name text,
  ops jsonb not null,
  status text not null default 'pending' check (status in ('pending','applied','discarded','stale','undone')),
  result text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index archivist_changes_user_idx on public.archivist_changes (user_id, created_at desc);
create index archivist_changes_deck_idx on public.archivist_changes (deck_id);

alter table public.archivist_settings enable row level security;
alter table public.archivist_changes enable row level security;
revoke all on public.archivist_settings, public.archivist_changes from anon, authenticated;
grant select, insert, update on public.archivist_settings to authenticated;
-- El registro solo se lee: se escribe por las funciones de abajo.
grant select on public.archivist_changes to authenticated;
grant all on public.archivist_settings, public.archivist_changes to service_role;
create policy "mis permisos" on public.archivist_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "mi registro" on public.archivist_changes for select to authenticated using (user_id = (select auth.uid()));

create function private.archivist_check(p_user uuid, p_area text) returns void language plpgsql stable set search_path to '' as $$
declare s public.archivist_settings;
begin
  if p_user is null then raise exception 'Tu sesión ha caducado. Vuelve a entrar.'; end if;
  select * into s from public.archivist_settings where user_id = p_user;
  if s.user_id is null then return; end if;
  if not s.enabled then raise exception 'El Archivista está desactivado.'; end if;
  if p_area = 'collection' and not s.propose_collection then raise exception 'Falta el permiso de proponer cambios en tu colección.'; end if;
  if p_area <> 'collection' and not s.propose_decks then raise exception 'Falta el permiso de proponer cambios en tus mazos.'; end if;
end $$;

-- Copias que hay ahora. En la colección solo cuentan las sueltas: las que tienen coste, sitio o notas no se tocan nunca.
create function private.archivist_now(p_user uuid, p_area text, p_deck uuid, op jsonb) returns integer language sql stable set search_path to '' as $$
  select coalesce(case when p_area = 'collection' then
    (select i.quantity from public.collection_items i where i.user_id = p_user and i.card_id = (op->>'card')::uuid and i.finish = op->>'finish' and i.language = op->>'language'
      and i.condition = op->>'condition' and i.purchase_price is null and i.location is null and i.notes is null)
  else (select r.quantity from public.deck_cards r where r.deck_id = p_deck and r.user_id = p_user and r.board = op->>'board' and r.card_id = (op->>'card')::uuid) end, 0)
$$;

create function public.archivist_propose(p_area text, p_deck uuid, p_ops jsonb) returns public.archivist_changes language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); op jsonb; out_ops jsonb := '[]'; d public.decks; c public.archivist_changes; r public.deck_cards; n int; b int; nm text; o uuid;
begin
  perform private.archivist_check(u, p_area);
  if p_area not in ('collection','deck','new_deck') then raise exception 'Zona desconocida.'; end if;
  if jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) not between 1 and 60 then raise exception 'La propuesta tiene que llevar entre 1 y 60 cambios.'; end if;
  if p_area = 'deck' then
    select * into d from public.decks where id = p_deck and user_id = u;
    if d.id is null then raise exception 'Ese mazo ya no existe.'; end if;
  end if;
  if p_area = 'new_deck' then
    op := p_ops->0;
    if length(trim(coalesce(op->>'name', ''))) not between 1 and 80 then raise exception 'El mazo necesita un nombre.'; end if;
    out_ops := jsonb_build_array(jsonb_build_object('name', trim(op->>'name'), 'format', coalesce(op->>'format', 'libre'), 'cards', coalesce(op->'cards', '[]')));
  else
    for op in select * from jsonb_array_elements(p_ops) loop
      n := (op->>'after')::int;
      if n is null or n not between 0 and 999 then raise exception 'Cantidad no válida.'; end if;
      select name, oracle_id into nm, o from public.cards where id = (op->>'card')::uuid;
      if nm is null then raise exception 'Esa carta no existe.'; end if;
      op := op || jsonb_build_object('name', nm);
      if p_area = 'deck' then
        -- Como al añadir a mano: si ya hay otra edición sin fijar de la misma carta, se cuenta en esa línea.
        select t.* into r from public.deck_cards t join public.cards k on k.id = t.card_id
         where t.deck_id = p_deck and t.board = op->>'board' and (t.card_id = (op->>'card')::uuid or (not t.pinned and k.oracle_id = o))
         order by (t.card_id = (op->>'card')::uuid) desc, t.created_at limit 1;
        if r.id is not null then op := op || jsonb_build_object('card', r.card_id, 'pinned', r.pinned); end if;
      end if;
      b := private.archivist_now(u, p_area, p_deck, op);
      if b <> n then out_ops := out_ops || jsonb_build_array(op || jsonb_build_object('before', b, 'after', n)); end if;
    end loop;
    if jsonb_array_length(out_ops) = 0 then raise exception 'No hay nada que cambiar.'; end if;
  end if;
  insert into public.archivist_changes (user_id, area, deck_id, deck_name, ops) values (u, p_area, d.id, coalesce(d.name, out_ops->0->>(case when p_area = 'new_deck' then 'name' end)), out_ops) returning * into c;
  return c;
end $$;

-- Lleva cada línea a la cantidad pedida. Quien llama ya ha comprobado que nada ha cambiado.
create function private.archivist_put(p_user uuid, c public.archivist_changes, p_key text) returns void language plpgsql set search_path to '' as $$
declare op jsonb; n int; id_ uuid := null;
begin
  for op in select * from jsonb_array_elements(c.ops) loop
    n := (op->>p_key)::int;
    if c.area = 'collection' then
      select i.id into id_ from public.collection_items i where i.user_id = p_user and i.card_id = (op->>'card')::uuid and i.finish = op->>'finish' and i.language = op->>'language'
        and i.condition = op->>'condition' and i.purchase_price is null and i.location is null and i.notes is null;
      if n = 0 then delete from public.collection_items where id = id_;
      elsif id_ is null then insert into public.collection_items (user_id, card_id, quantity, finish, language, condition) values (p_user, (op->>'card')::uuid, n, op->>'finish', op->>'language', op->>'condition');
      else update public.collection_items set quantity = n, updated_at = now() where id = id_; end if;
    else
      select r.id into id_ from public.deck_cards r where r.deck_id = c.deck_id and r.board = op->>'board' and r.card_id = (op->>'card')::uuid;
      if n = 0 then delete from public.deck_cards where id = id_;
      elsif id_ is null then insert into public.deck_cards (deck_id, user_id, card_id, board, quantity, pinned) values (c.deck_id, p_user, (op->>'card')::uuid, op->>'board', n, coalesce((op->>'pinned')::boolean, false));
      else update public.deck_cards set quantity = n where id = id_; end if;
    end if;
  end loop;
  if c.area = 'deck' then update public.decks set updated_at = now() where id = c.deck_id; end if;
end $$;

-- La primera línea que ya no está como se esperaba, o nada.
create function private.archivist_moved(p_user uuid, c public.archivist_changes, p_key text) returns text language plpgsql set search_path to '' as $$
declare op jsonb; n int;
begin
  if c.area = 'collection' then perform 1 from public.collection_items where user_id = p_user and card_id in (select (x->>'card')::uuid from jsonb_array_elements(c.ops) x) for update;
  else
    perform 1 from public.decks where id = c.deck_id and user_id = p_user for update;
    if not found then return 'Ese mazo ya no existe.'; end if;
  end if;
  for op in select * from jsonb_array_elements(c.ops) loop
    n := private.archivist_now(p_user, c.area, c.deck_id, op);
    if n <> (op->>p_key)::int then return format('%s: había %s y ahora hay %s.', op->>'name', op->>p_key, n); end if;
  end loop;
  return null;
end $$;

-- Aplica todo o nada. Si los datos han cambiado desde la propuesta, no toca nada y lo deja dicho.
create function public.archivist_apply(p_id uuid) returns public.archivist_changes language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); c public.archivist_changes; why text; nd uuid;
begin
  select * into c from public.archivist_changes where id = p_id and user_id = u for update;
  if c.id is null then raise exception 'Esa propuesta no existe.'; end if;
  if c.status <> 'pending' then raise exception 'Esa propuesta ya no está pendiente.'; end if;
  perform private.archivist_check(u, c.area);
  if c.area = 'new_deck' then
    insert into public.decks (user_id, name, format) values (u, c.ops->0->>'name', c.ops->0->>'format') returning id into nd;
    insert into public.deck_cards (deck_id, user_id, card_id, board, quantity, pinned)
    select nd, u, x.card, x.board, least(sum(x.quantity), 999), bool_or(coalesce(x.pinned, false)) from jsonb_to_recordset(c.ops->0->'cards') x(card uuid, board text, quantity int, pinned boolean) group by x.card, x.board;
  else
    why := private.archivist_moved(u, c, 'before');
    if why is not null then
      update public.archivist_changes set status = 'stale', result = why, closed_at = now() where id = p_id returning * into c;
      return c;
    end if;
    perform private.archivist_put(u, c, 'after');
  end if;
  update public.archivist_changes set status = 'applied', deck_id = coalesce(nd, deck_id), closed_at = now() where id = p_id returning * into c;
  return c;
end $$;

create function public.archivist_discard(p_id uuid) returns public.archivist_changes language plpgsql security definer set search_path to '' as $$
declare c public.archivist_changes;
begin
  update public.archivist_changes set status = 'discarded', closed_at = now() where id = p_id and user_id = auth.uid() and status = 'pending' returning * into c;
  if c.id is null then raise exception 'Esa propuesta ya no está pendiente.'; end if;
  return c;
end $$;

-- Vuelve a como estaba, solo si nadie ha tocado después lo mismo. No depende de los permisos: deshacer siempre se puede.
create function public.archivist_undo(p_id uuid) returns public.archivist_changes language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); c public.archivist_changes; why text;
begin
  select * into c from public.archivist_changes where id = p_id and user_id = u for update;
  if c.id is null or c.status <> 'applied' then raise exception 'Ese cambio no se puede deshacer.'; end if;
  if c.area = 'new_deck' then
    perform 1 from public.decks where id = c.deck_id and user_id = u and built_at is null and description = '' and name = c.ops->0->>'name' for update;
    if not found or exists (
      (select card_id, board, quantity from public.deck_cards where deck_id = c.deck_id except select x.card, x.board, least(sum(x.quantity), 999)::int from jsonb_to_recordset(c.ops->0->'cards') x(card uuid, board text, quantity int) group by 1, 2)
      union all (select x.card, x.board, least(sum(x.quantity), 999)::int from jsonb_to_recordset(c.ops->0->'cards') x(card uuid, board text, quantity int) group by 1, 2 except select card_id, board, quantity from public.deck_cards where deck_id = c.deck_id))
    then raise exception 'Has cambiado ese mazo después. No lo toco.'; end if;
    delete from public.decks where id = c.deck_id;
  else
    why := private.archivist_moved(u, c, 'after');
    if why is not null then raise exception 'No se puede deshacer. %', why; end if;
    perform private.archivist_put(u, c, 'before');
  end if;
  update public.archivist_changes set status = 'undone', closed_at = now() where id = p_id returning * into c;
  return c;
end $$;

revoke all on function private.archivist_check(uuid, text), private.archivist_now(uuid, text, uuid, jsonb), private.archivist_put(uuid, public.archivist_changes, text), private.archivist_moved(uuid, public.archivist_changes, text) from public, anon, authenticated;
revoke all on function public.archivist_propose(text, uuid, jsonb), public.archivist_apply(uuid), public.archivist_discard(uuid), public.archivist_undo(uuid) from public, anon;
grant execute on function public.archivist_propose(text, uuid, jsonb), public.archivist_apply(uuid), public.archivist_discard(uuid), public.archivist_undo(uuid) to authenticated, service_role;
