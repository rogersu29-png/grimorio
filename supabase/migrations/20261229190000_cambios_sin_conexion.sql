-- Cambios hechos sin conexión: pueden llegar horas o días después.
-- 1. Más memoria de claves: 32.768 por cuenta (unos 3 MB como mucho). Con 1.024, otros mil cambios podían borrar la clave de uno que esperaba respuesta.
alter table public.change_keys drop constraint change_keys_slot_check;
alter table public.change_keys add constraint change_keys_slot_check check (slot >= 0);

-- 2. Cada cambio dice de qué cuenta es. Si en el dispositivo ha entrado otra, no se aplica: responde como una sesión que no vale, y el cambio sigue esperando a su dueño.
create or replace function public.apply_once(p_key uuid, p_op text, p jsonb) returns text language plpgsql set search_path to '' as $$
declare s smallint := get_byte(uuid_send(p_key), 0) * 128 + get_byte(uuid_send(p_key), 1) % 128; r text;
begin
  if p ? 'user' and p->>'user' is distinct from auth.uid()::text then raise exception 'Este cambio es de otra cuenta.' using errcode = 'PT401'; end if;
  -- Dos envíos a la vez con la misma clave: el segundo espera aquí a que acabe el primero y ve que ya está hecho.
  insert into public.change_keys as t (slot, key) values (s, p_key)
  on conflict (user_id, slot) do update set key = excluded.key, result = null, at = now() where t.key <> excluded.key;
  if not found then return (select k.result from public.change_keys k where k.user_id = auth.uid() and k.slot = s); end if;
  case p_op
    when 'change_quantity' then r := public.change_quantity((p->>'card')::uuid, (p->>'delta')::integer, p->>'finish', p->>'language', p->>'condition');
    when 'change_item' then r := public.change_item((p->>'item')::uuid, (p->>'delta')::integer);
    when 'edit_copies' then perform public.edit_copies((p->>'item')::uuid, p->'patch', (p->>'count')::integer);
    when 'set_deck_card' then r := public.set_deck_card((p->>'deck')::uuid, (p->>'card')::uuid, p->>'board', (p->>'delta')::integer);
    when 'create_deck' then r := public.create_deck(p->>'name', p->>'format', coalesce(p->'cards', '[]'));
    when 'copy_deck' then r := public.copy_deck((p->>'deck')::uuid);
    else raise exception 'Cambio desconocido.';
  end case;
  update public.change_keys k set result = r where k.user_id = auth.uid() and k.slot = s;
  return r;
end $$;

-- 3. Sumar a una línea que ya se quitó en otro dispositivo no se pierde en silencio: se rechaza y la app lo enseña. Quitar lo que ya no está no es un problema.
create or replace function public.change_item(p_item uuid, p_delta integer) returns integer language plpgsql set search_path to '' as $$
declare q int;
begin
  select quantity into q from public.collection_items where id = p_item and user_id = auth.uid() for update;
  if q is null then
    if p_delta > 0 then raise exception 'Esa copia ya no está: se quitó en otro dispositivo.'; end if;
    return 0;
  end if;
  if q + p_delta <= 0 then delete from public.collection_items where id = p_item; return 0; end if;
  update public.collection_items set quantity = q + p_delta, updated_at = now() where id = p_item;
  return q + p_delta;
end $$;
