-- 1. Dos copias iguales pueden tener distinto coste, sitio o notas: cada combinación es una línea.
alter table public.collection_items drop constraint collection_items_user_id_card_id_finish_language_condition_key;
create unique index collection_items_linea on public.collection_items
  (user_id, card_id, finish, language, condition, purchase_price, location, md5(notes)) nulls not distinct;

-- 2. Suma en la línea sin datos propios. Al restar quita primero esas y luego las más recientes.
create or replace function public.change_quantity(p_card uuid, p_delta integer, p_finish text default 'nonfoil', p_language text default 'es', p_condition text default 'NM')
returns integer language plpgsql set search_path to '' as $$
declare q int; left_over int := -p_delta; r record;
begin
  if p_delta > 0 then
    insert into public.collection_items as t (user_id, card_id, quantity, finish, language, condition)
    values (auth.uid(), p_card, p_delta, p_finish, p_language, p_condition)
    on conflict (user_id, card_id, finish, language, condition, purchase_price, location, md5(notes))
    do update set quantity = t.quantity + p_delta, updated_at = now();
  else
    for r in select id, quantity from public.collection_items
      where user_id = auth.uid() and card_id = p_card and finish = p_finish and language = p_language and condition = p_condition
      order by (purchase_price is null and location is null and notes is null) desc, created_at desc, id for update
    loop
      exit when left_over <= 0;
      if r.quantity <= left_over then delete from public.collection_items where id = r.id;
      else update public.collection_items set quantity = quantity - left_over, updated_at = now() where id = r.id;
      end if;
      left_over := left_over - r.quantity;
    end loop;
  end if;
  select coalesce(sum(quantity), 0)::int into q from public.collection_items
   where user_id = auth.uid() and card_id = p_card and finish = p_finish and language = p_language and condition = p_condition;
  return q;
end $$;

-- 3. Suma o resta en una línea concreta.
create function public.change_item(p_item uuid, p_delta integer) returns integer language plpgsql set search_path to '' as $$
declare q int;
begin
  select quantity into q from public.collection_items where id = p_item and user_id = auth.uid() for update;
  if q is null then return 0; end if;
  if q + p_delta <= 0 then delete from public.collection_items where id = p_item; return 0; end if;
  update public.collection_items set quantity = q + p_delta, updated_at = now() where id = p_item;
  return q + p_delta;
end $$;

-- 4. Cambia los datos de una línea o solo de algunas de sus copias (p_count). Si el resultado ya existe, se juntan.
create function public.edit_copies(p_item uuid, p_patch jsonb, p_count integer default null) returns void language plpgsql set search_path to '' as $$
declare o public.collection_items; n public.collection_items; k int; other uuid;
begin
  select * into o from public.collection_items where id = p_item and user_id = auth.uid() for update;
  if o.id is null then raise exception 'Esa copia ya no está en tu colección.'; end if;
  k := least(coalesce(p_count, o.quantity), o.quantity);
  if k < 1 then return; end if;
  n := o;
  if p_patch ? 'finish' then n.finish := p_patch->>'finish'; end if;
  if p_patch ? 'language' then n.language := p_patch->>'language'; end if;
  if p_patch ? 'condition' then n.condition := p_patch->>'condition'; end if;
  if p_patch ? 'purchase_price' then n.purchase_price := (p_patch->>'purchase_price')::numeric; end if;
  if p_patch ? 'location' then n.location := nullif(trim(p_patch->>'location'), ''); end if;
  if p_patch ? 'notes' then n.notes := nullif(trim(p_patch->>'notes'), ''); end if;
  if (n.finish, n.language, n.condition, n.purchase_price, n.location, n.notes) is not distinct from
     (o.finish, o.language, o.condition, o.purchase_price, o.location, o.notes) then return; end if;
  select id into other from public.collection_items where user_id = o.user_id and card_id = o.card_id and id <> o.id
    and (finish, language, condition, purchase_price, location, notes) is not distinct from (n.finish, n.language, n.condition, n.purchase_price, n.location, n.notes) for update;
  if other is null and k = o.quantity then
    update public.collection_items set finish = n.finish, language = n.language, condition = n.condition, purchase_price = n.purchase_price,
      location = n.location, notes = n.notes, updated_at = now() where id = o.id;
    return;
  end if;
  if k = o.quantity then delete from public.collection_items where id = o.id;
  else update public.collection_items set quantity = quantity - k, updated_at = now() where id = o.id; end if;
  if other is not null then update public.collection_items set quantity = quantity + k, updated_at = now() where id = other;
  else
    insert into public.collection_items (user_id, card_id, quantity, finish, language, condition, purchase_price, location, notes, created_at)
    values (o.user_id, o.card_id, k, n.finish, n.language, n.condition, n.purchase_price, n.location, n.notes, o.created_at);
  end if;
end $$;

-- 5. Al añadir una carta se anota su precio de ese día, para poder comparar desde la siguiente actualización.
create function private.first_price() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  insert into public.price_history (card_id, day, eur, eur_foil, eur_etched)
  select c.id, s.cards_synced_at::date, c.eur, c.eur_foil, c.eur_etched
  from public.cards c join public.sets s on s.code = c.set_code
  where c.id = new.card_id and s.cards_synced_at is not null
  on conflict (card_id, day) do nothing;
  return null;
end $$;
revoke all on function private.first_price() from public, anon, authenticated;
create trigger primer_precio after insert on public.collection_items for each row execute function private.first_price();

-- 6. Precio anterior de cada carta de mi colección: la penúltima observación, no una estimación.
create function public.price_changes() returns table (card_id uuid, day date, prev_day date, prev_eur numeric, prev_eur_foil numeric, prev_eur_etched numeric)
language sql stable set search_path to '' as $$
  select m.card_id, h.days[1], p.day, p.eur, p.eur_foil, p.eur_etched
  from (select distinct i.card_id from public.collection_items i where i.user_id = (select auth.uid())) m
  cross join lateral (select array(select x.day from public.price_history x where x.card_id = m.card_id order by x.day desc limit 2) as days) h
  join public.price_history p on p.card_id = m.card_id and p.day = h.days[2]
  order by m.card_id
$$;

revoke all on function public.change_item(uuid, integer), public.edit_copies(uuid, jsonb, integer), public.price_changes() from public, anon;
grant execute on function public.change_item(uuid, integer), public.edit_copies(uuid, jsonb, integer), public.price_changes() to authenticated, service_role;
