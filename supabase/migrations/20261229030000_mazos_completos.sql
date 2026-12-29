-- Mazos: descripción, duplicar y crear a partir de una lista pegada.
alter table public.decks add column description text not null default '' check (length(description) <= 500);

-- Igual que antes, con la descripción.
create or replace function public.my_decks(p_deck uuid default null) returns jsonb language sql stable set search_path to '' as $$
  select coalesce(jsonb_agg(d.j order by d.created_at desc), '[]'::jsonb) from (
    select k.created_at, jsonb_build_object('id', k.id, 'name', k.name, 'description', k.description, 'format', k.format, 'built_at', k.built_at, 'created_at', k.created_at,
      'cards', coalesce((
        select jsonb_agg(jsonb_build_object('id', r.id, 'board', r.board, 'quantity', r.quantity, 'pinned', r.pinned,
          'legal', o.legalities->>k.format, 'identity', coalesce(o.color_identity, '{}'),
          'copies', case when c.type_line like 'Basic%' or o.oracle_text ~* 'any number of cards named' then 0
                         when o.oracle_text ~* 'up to seven cards named' then 7
                         when o.oracle_text ~* 'up to nine cards named' then 9 end,
          'low', case when r.pinned then c.eur_min else low.eur_min end,
          'card', to_jsonb(c) - 'search' - 'usd' - 'usd_foil' - 'layout' - 'promo') order by c.cmc, c.name, r.id)
        from public.deck_cards r
        join public.cards c on c.id = r.card_id
        left join public.oracles o on o.oracle_id = c.oracle_id
        left join lateral (
          select min(x.eur_min) as eur_min from public.cards x join public.sets s on s.code = x.set_code
          where x.oracle_id = c.oracle_id and not x.retired and s.set_type <> 'memorabilia') low on not r.pinned
        where r.deck_id = k.id), '[]'::jsonb)) as j
    from public.decks k where k.user_id = (select auth.uid()) and (p_deck is null or k.id = p_deck)) d
$$;

-- La copia nace sin montar: no reserva cartas.
create function public.copy_deck(p_deck uuid) returns uuid language plpgsql set search_path to '' as $$
declare n uuid;
begin
  insert into public.decks (name, description, format)
  select left('Copia de ' || name, 80), description, format from public.decks where id = p_deck and user_id = auth.uid() returning id into n;
  if n is null then raise exception 'Ese mazo ya no existe.'; end if;
  insert into public.deck_cards (deck_id, card_id, board, quantity, pinned)
  select n, card_id, board, quantity, pinned from public.deck_cards where deck_id = p_deck;
  return n;
end $$;

-- Un nombre escrito a mano, en la misma forma que los del catálogo en minúsculas y sin tildes.
create function public.name_key(t text) returns text language sql stable set search_path to '' as $$
  select regexp_replace(regexp_replace(translate(replace(lower(extensions.unaccent(trim(t))), '’', ''''), '%_\', ''), '\s*/+\s*', ' // ', 'g'), '\s+', ' ', 'g')
$$;

-- Si la carta puede ir en un mazo: ni fichas, ni emblemas, ni retiradas.
create function public.in_decks(p_oracle uuid) returns boolean language sql stable set search_path to '' as $$
  select exists (select 1 from public.cards c join public.sets s on s.code = c.set_code where c.oracle_id = p_oracle and 
    not c.retired and s.set_type not in ('token','memorabilia','minigame') and coalesce(c.layout, '') not in ('token','double_faced_token','emblem','art_series','planar','scheme','vanguard'))
$$;

-- Qué carta es cada línea de una lista. p: [{"i":0,"name":"Old Thrush","set":"hob","num":"2"}]. Vale el nombre en inglés o en español,
-- entero o solo la primera mitad. Devuelve [{"i":0,"card":{…}}] con las que encuentra.
create or replace function public.match_cards(p jsonb) returns jsonb language plpgsql stable set search_path to '' as $$
declare q jsonb; hit jsonb; es jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'k', public.name_key(x.name), 's', lower(x."set"), 'n', lower(x.num))), '[]') into q
  from (select * from jsonb_to_recordset(p) t(i int, name text, "set" text, num text) where length(trim(name)) > 0 limit 400) x;
  -- Primero por el nombre en inglés; lo que falte, por el español. Un nombre entero gana a media carta.
  -- «materialized»: los nombres se preparan una sola vez, no una por línea.
  with x as materialized (select * from jsonb_to_recordset(q) t(i int, k text)),
  n as materialized (select oracle_id, lower(extensions.unaccent(name)) as k from public.oracles),
  m as materialized (select x.i, n.oracle_id, 0 as r from x join n on n.k = x.k
    union all select x.i, h.oracle_id, 1 from x join (select oracle_id, split_part(k, ' // ', 1) as k from n where k like '% // %') h on h.k = x.k)
  select coalesce(jsonb_agg(jsonb_build_object('i', d.i, 'o', d.oracle_id)), '[]') into hit
  from (select distinct on (m.i) m.i, m.oracle_id from m where public.in_decks(m.oracle_id) order by m.i, m.r) d;
  if jsonb_array_length(hit) < jsonb_array_length(q) then
    with x as materialized (select * from jsonb_to_recordset(q) t(i int, k text) where length(t.k) > 2 and not exists (select 1 from jsonb_to_recordset(hit) h(i int) where h.i = t.i)),
    n as materialized (select distinct x.i, x.k as asked, c.oracle_id, c.name_es from x join public.cards c on c.search like '%' || x.k || '%' where c.name_es is not null and c.oracle_id is not null),
    m as materialized (select i, asked, oracle_id, lower(extensions.unaccent(name_es)) as k from n)
    select coalesce(jsonb_agg(jsonb_build_object('i', d.i, 'o', d.oracle_id)), '[]') into es
    from (select distinct on (m.i) m.i, m.oracle_id from m where m.asked in (m.k, split_part(m.k, ' // ', 1)) and public.in_decks(m.oracle_id) order by m.i, (m.asked <> m.k)) d;
    hit := hit || es;
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('i', x.i, 'exact', v.exact, 'card', to_jsonb(v.c) - 'search' - 'usd' - 'usd_foil' - 'layout' - 'promo') order by x.i), '[]')
    from jsonb_to_recordset(hit) h(i int, o uuid) join jsonb_to_recordset(q) x(i int, s text, n text) on x.i = h.i
    cross join lateral (
      select c, coalesce(c.set_code = x.s and lower(c.collector_number) = x.n, false) as exact
      from public.cards c join public.sets s on s.code = c.set_code where c.oracle_id = h.o and 
    not c.retired and s.set_type not in ('token','memorabilia','minigame') and coalesce(c.layout, '') not in ('token','double_faced_token','emblem','art_series','planar','scheme','vanguard')
      order by coalesce(c.set_code = x.s and lower(c.collector_number) = x.n, false) desc, coalesce(c.set_code = x.s, false) desc,
        c.has_image desc, c.promo, c.is_base desc, (c.eur_min is null), s.released_at desc nulls last, c.sort_key limit 1) v);
end $$;

-- Crea el mazo con todas sus cartas o no crea nada. p_cards: [{"card":"…","board":"main","quantity":4,"pinned":false}]
create function public.create_deck(p_name text, p_format text, p_cards jsonb) returns uuid language plpgsql set search_path to '' as $$
declare n uuid;
begin
  insert into public.decks (name, format) values (trim(p_name), p_format) returning id into n;
  insert into public.deck_cards (deck_id, card_id, board, quantity, pinned)
  select n, x.card, x.board, least(sum(x.quantity), 999), bool_or(coalesce(x.pinned, false))
  from jsonb_to_recordset(p_cards) x(card uuid, board text, quantity int, pinned boolean) group by x.card, x.board;
  return n;
end $$;

revoke all on function public.copy_deck(uuid), public.name_key(text), public.in_decks(uuid), public.match_cards(jsonb), public.create_deck(text, text, jsonb) from public, anon;
grant execute on function public.copy_deck(uuid), public.name_key(text), public.in_decks(uuid), public.match_cards(jsonb), public.create_deck(text, text, jsonb) to authenticated, service_role;
