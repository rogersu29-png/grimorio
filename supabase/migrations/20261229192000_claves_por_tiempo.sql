-- Hallazgo de Gemini: con un número fijo de huecos, un cambio que perdió la respuesta podía encontrar su clave sustituida por otra y aplicarse dos veces.
-- Ahora se guardan todas las claves durante 30 días. La app no repite sola un envío dudoso de más de 25. Ocupa unos 100 bytes por cambio.
alter table public.change_keys drop constraint change_keys_pkey;
alter table public.change_keys drop column slot;
alter table public.change_keys add primary key (user_id, key);
create index change_keys_at_idx on public.change_keys (at);
select cron.schedule('grimorio-claves', '25 5 * * *', $$delete from public.change_keys where at < now() - interval '30 days'$$);

create or replace function public.apply_once(p_key uuid, p_op text, p jsonb) returns text language plpgsql set search_path to '' as $$
declare r text;
begin
  if p ? 'user' and p->>'user' is distinct from auth.uid()::text then raise exception 'Este cambio es de otra cuenta.' using errcode = 'PT401'; end if;
  -- Dos envíos a la vez con la misma clave: el segundo espera aquí a que acabe el primero y ve que ya está hecho.
  insert into public.change_keys (key) values (p_key) on conflict (user_id, key) do nothing;
  if not found then return (select k.result from public.change_keys k where k.user_id = auth.uid() and k.key = p_key); end if;
  case p_op
    when 'change_quantity' then r := public.change_quantity((p->>'card')::uuid, (p->>'delta')::integer, p->>'finish', p->>'language', p->>'condition');
    when 'change_item' then r := public.change_item((p->>'item')::uuid, (p->>'delta')::integer);
    when 'edit_copies' then perform public.edit_copies((p->>'item')::uuid, p->'patch', (p->>'count')::integer);
    when 'set_deck_card' then r := public.set_deck_card((p->>'deck')::uuid, (p->>'card')::uuid, p->>'board', (p->>'delta')::integer);
    when 'create_deck' then r := public.create_deck(p->>'name', p->>'format', coalesce(p->'cards', '[]'));
    when 'copy_deck' then r := public.copy_deck((p->>'deck')::uuid);
    else raise exception 'Cambio desconocido.';
  end case;
  update public.change_keys k set result = r where k.user_id = auth.uid() and k.key = p_key;
  return r;
end $$;
