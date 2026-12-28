
create or replace function public.change_quantity(p_card uuid, p_delta int, p_finish text default 'nonfoil', p_language text default 'es', p_condition text default 'NM')
returns int language plpgsql set search_path = '' as $$
declare q int; item uuid;
begin
  if p_delta > 0 then
    insert into public.collection_items as t (user_id, card_id, quantity, finish, language, condition)
    values (auth.uid(), p_card, p_delta, p_finish, p_language, p_condition)
    on conflict (user_id, card_id, finish, language, condition)
    do update set quantity = t.quantity + p_delta, updated_at = now()
    returning quantity into q;
    return q;
  end if;
  select id, quantity into item, q from public.collection_items
   where user_id = auth.uid() and card_id = p_card and finish = p_finish and language = p_language and condition = p_condition
   for update;
  if item is null then return 0; end if;
  if q + p_delta <= 0 then
    delete from public.collection_items where id = item;
    return 0;
  end if;
  update public.collection_items set quantity = q + p_delta, updated_at = now() where id = item;
  return q + p_delta;
end $$;
drop function public.my_set_progress();
