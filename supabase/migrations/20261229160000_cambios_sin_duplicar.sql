-- Un cambio que se repite porque se perdió la respuesta no se aplica dos veces.
-- La app pone una clave a cada cambio y la conserva al reintentar. Aquí se recuerdan las últimas de cada cuenta, en un número fijo de huecos:
-- una clave nueva ocupa el hueco de una antigua, así que la tabla no crece. Los reintentos llegan en segundos.
create table public.change_keys (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slot smallint not null check (slot between 0 and 1023),
  key uuid not null,
  result text,
  at timestamptz not null default now(),
  primary key (user_id, slot)
) with (fillfactor = 70);
alter table public.change_keys enable row level security;
revoke all on public.change_keys from public, anon, authenticated;
grant select, insert, update on public.change_keys to authenticated;
grant all on public.change_keys to service_role;
create policy "mis claves" on public.change_keys for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Si el cambio falla, se deshace también la clave: repetirlo lo vuelve a intentar.
create function public.apply_once(p_key uuid, p_op text, p jsonb) returns text language plpgsql set search_path to '' as $$
declare s smallint := get_byte(uuid_send(p_key), 0) * 4 + get_byte(uuid_send(p_key), 1) % 4; r text;
begin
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
revoke execute on function public.apply_once(uuid, text, jsonb) from public, anon;
grant execute on function public.apply_once(uuid, text, jsonb) to authenticated;
