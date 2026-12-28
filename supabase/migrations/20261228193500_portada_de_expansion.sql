alter table public.sets add column cover_id uuid, add column cover_artist text;
create function private.pick_cover() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.total > 0 and (new.cover_id is null or new.released_at > current_date - 30) then
    select c.id, c.artist into new.cover_id, new.cover_artist from public.cards c
    where c.set_code = new.code and not c.retired and c.has_image and coalesce(c.type_line, '') not like 'Basic%'
    order by (c.layout = 'normal') desc, c.is_base desc, c.eur_min desc nulls last, c.sort_key limit 1;
  end if;
  return new;
end $$;
create trigger portada before update of cards_synced_at on public.sets for each row execute function private.pick_cover();
update public.sets set cards_synced_at = cards_synced_at where total > 0;
