
create or replace function public.finish_cards(p_set text, p_ids uuid[]) returns void language plpgsql set search_path = '' as $$
declare ps int;
begin
  select printed_size into ps from public.sets where code = p_set;
  -- Base: numeración impresa si se conoce; si no, la primera versión de cada carta distinta.
  with x as (
    select c.id, not (c.id = any(p_ids)) as ret,
      case when ps is not null then c.collector_number ~ '^\d{1,6}$' and left(c.sort_key, 6)::int <= ps
           else row_number() over (partition by coalesce(c.oracle_id, c.id), (c.id = any(p_ids)) order by c.sort_key, c.id) = 1 end as base
    from public.cards c where c.set_code = p_set
  )
  update public.cards c set retired = x.ret, is_base = x.base from x
  where c.id = x.id and (c.retired, c.is_base) is distinct from (x.ret, x.base);
  update public.sets s set cards_synced_at = now(), sync_failed_at = null, sync_error = null,
    total = x.n, total_base = x.nb, value_min = x.v, value_min_base = x.vb
  from (select count(*)::int n, count(*) filter (where is_base)::int nb, coalesce(sum(eur_min),0) v, coalesce(sum(eur_min) filter (where is_base),0) vb
        from public.cards where set_code = p_set and not retired) x
  where s.code = p_set;
  insert into public.price_history as h (card_id, day, eur, eur_foil, eur_etched)
  select c.id, current_date, c.eur, c.eur_foil, c.eur_etched from public.cards c
  where c.set_code = p_set and exists (select 1 from public.collection_items i where i.card_id = c.id)
  on conflict (card_id, day) do update set eur = excluded.eur, eur_foil = excluded.eur_foil, eur_etched = excluded.eur_etched;
end $$;

do $$ declare s record; begin
  for s in select code from public.sets where cards_synced_at is not null loop
    perform public.finish_cards(s.code, array(select id from public.cards where set_code = s.code));
  end loop;
end $$;

select cron.schedule('grimorio-descarga', '* * * * *', 'select private.kick_sync()');
select cron.schedule('grimorio-valoracion', '50 3 * * *', 'select private.take_snapshots()');
select cron.schedule('grimorio-limpieza', '15 4 * * *', $c$delete from cron.job_run_details where end_time < now() - interval '3 days'$c$);
