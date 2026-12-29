-- Escáner, primera etapa: añadir de una vez la lista revisada y poder deshacerla.
-- El número de lote lo pone la app: si se corta la conexión y se repite el envío, no se añade dos veces.
create table public.scan_batches (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lines jsonb not null,
  copies integer not null,
  undone boolean not null default false,
  created_at timestamptz not null default now()
);
create index scan_batches_user_idx on public.scan_batches(user_id, created_at);
alter table public.scan_batches enable row level security;
create policy "Mis lotes" on public.scan_batches for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.scan_batches from anon;
grant select, insert, update, delete on public.scan_batches to authenticated;

-- Todo o nada: si una línea no vale, no entra ninguna.
create function public.add_scanned(p_batch uuid, p_lines jsonb) returns integer language plpgsql set search_path to '' as $$
declare l record; n integer := 0;
begin
  select b.copies into n from public.scan_batches b where b.id = p_batch;
  if found then return n; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 500 then raise exception 'La lista tiene que llevar entre 1 y 500 líneas.'; end if;
  n := 0;
  for l in select * from jsonb_to_recordset(p_lines) as x(card uuid, finish text, language text, quantity integer) loop
    if l.quantity is null or l.quantity not between 1 and 99 then raise exception 'La cantidad tiene que estar entre 1 y 99.'; end if;
    if not exists (select 1 from public.cards c where c.id = l.card and l.finish = any(c.finishes)) then raise exception 'Una de las cartas no existe en ese acabado.'; end if;
    perform public.change_quantity(l.card, l.quantity, l.finish, l.language, 'NM');
    n := n + l.quantity;
  end loop;
  insert into public.scan_batches (id, lines, copies) values (p_batch, p_lines, n);
  delete from public.scan_batches b where b.user_id = auth.uid() and b.created_at < now() - interval '30 days';
  return n;
end $$;

-- Quita solo copias sin coste, sitio ni notas, que es como entraron. Las que ya tenían datos no se tocan.
create function public.undo_scanned(p_batch uuid) returns integer language plpgsql set search_path to '' as $$
declare b record; l record; i record; k integer; n integer := 0;
begin
  select * into b from public.scan_batches where id = p_batch and not undone for update;
  if not found then return 0; end if;
  for l in select * from jsonb_to_recordset(b.lines) as x(card uuid, finish text, language text, quantity integer) loop
    select id, quantity into i from public.collection_items
     where user_id = auth.uid() and card_id = l.card and finish = l.finish and language = l.language and condition = 'NM'
       and purchase_price is null and location is null and notes is null for update;
    continue when not found;
    k := least(i.quantity, l.quantity); n := n + k;
    if k = i.quantity then delete from public.collection_items where id = i.id;
    else update public.collection_items set quantity = quantity - k, updated_at = now() where id = i.id; end if;
  end loop;
  update public.scan_batches set undone = true where id = p_batch;
  return n;
end $$;
revoke execute on function public.add_scanned(uuid, jsonb), public.undo_scanned(uuid) from public, anon;
grant execute on function public.add_scanned(uuid, jsonb), public.undo_scanned(uuid) to authenticated;
