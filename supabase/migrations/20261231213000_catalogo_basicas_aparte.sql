-- El catálogo dice aparte cuántas de las cartas que «se tienen» son básicas dadas por hechas. Sin eso, un mazo del que no hay nada sale con 24 de 60.
create or replace function public.shelf(p_kind text, p_basics boolean default true) returns jsonb language sql stable set search_path to '' as $$
  with d as materialized (select * from public.shelf_decks d where (d.event_id is not null) = (p_kind = 'event')),
  mine as materialized (select c.oracle_id, sum(i.quantity)::integer as q from public.collection_items i join public.cards c on c.id = i.card_id where i.user_id = (select auth.uid()) and c.oracle_id is not null group by 1),
  -- Las básicas se dan por hechas, si así se ha elegido.
  basics as materialized (select o.oracle_id, 10000 as q from public.oracles o where p_basics and public.plain_name(o.name) = any('{plains,island,swamp,mountain,forest,wastes,snow-covered plains,snow-covered island,snow-covered swamp,snow-covered mountain,snow-covered forest,snow-covered wastes}'::text[])),
  have as materialized (select c.n, h.oracle_id, h.q from (select * from basics union all select m.* from mine m where not exists (select 1 from basics b where b.oracle_id = m.oracle_id)) h join public.cards c on c.oracle_id = h.oracle_id),
  own as (select z.id, sum(least(z.need, z.q))::integer as own, coalesce(sum(z.need) filter (where z.q = 10000), 0)::integer as free from (
    select d.id, h.oracle_id, min(h.q) as q, sum(u.c & 255) as need from d cross join lateral unnest(d.chief || d.main || d.side) u(c) join have h on h.n = u.c >> 8 group by 1, 2) z group by 1)
  select jsonb_build_object(
    'decks', (select coalesce(jsonb_agg(jsonb_build_array(d.id, d.name, d.type, d.set_code, d.released, d.colors, d.total + (select coalesce(sum(s & 255), 0) from unnest(d.side) s), d.cost, d.unpriced, coalesce(own.own, 0),
        l.id, l.name, l.name_es, l.artist, d.event_id, d.place, d.player, m.name, m.name_es, coalesce(own.free, 0)) order by coalesce(d.released, t.held) desc nulls last, t.level desc, t.players desc, d.event_id, d.place, d.name), '[]')
      from d left join public.tournaments t on t.id = d.event_id left join own on own.id = d.id left join public.cards l on l.n = d.lead left join public.cards m on m.n = d.mate),
    'events', case when p_kind = 'event' then (select coalesce(jsonb_agg(jsonb_build_array(t.id, t.name, t.format, t.held, t.players, t.level) order by t.held desc, t.level desc, t.players desc, t.id), '[]') from public.tournaments t) else '[]' end)
$$;
