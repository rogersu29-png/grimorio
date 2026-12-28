-- Mazos. built_at: el mazo está montado y sus copias quedan reservadas, por orden de montaje.
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  format text not null default 'libre' check (format in ('libre','standard','pioneer','modern','legacy','vintage','pauper','commander')),
  built_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index decks_user_idx on public.decks (user_id);

-- card_id es la impresión que se enseña. Si no está fijada (pinned), vale cualquier edición de la misma carta.
create table public.deck_cards (
  id uuid primary key default gen_random_uuid(),
  deck_id uuid not null,
  user_id uuid not null default auth.uid(),
  card_id uuid not null references public.cards(id),
  board text not null default 'main' check (board in ('main','side','commander')),
  quantity integer not null check (quantity between 1 and 999),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (deck_id, user_id) references public.decks(id, user_id) on delete cascade,
  unique (deck_id, board, card_id)
);
create index deck_cards_card_idx on public.deck_cards (card_id);

alter table public.decks enable row level security;
alter table public.deck_cards enable row level security;
revoke all on public.decks, public.deck_cards from anon, authenticated;
grant select, insert, update, delete on public.decks, public.deck_cards to authenticated;
grant all on public.decks, public.deck_cards to service_role;
create policy "mis mazos" on public.decks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "cartas de mis mazos" on public.deck_cards for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Mis mazos con sus cartas, su legalidad en el formato y el precio de la edición más barata.
create function public.my_decks(p_deck uuid default null) returns jsonb language sql stable set search_path to '' as $$
  select coalesce(jsonb_agg(d.j order by d.created_at desc), '[]'::jsonb) from (
    select k.created_at, jsonb_build_object('id', k.id, 'name', k.name, 'format', k.format, 'built_at', k.built_at, 'created_at', k.created_at,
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

-- Suma o resta copias en un mazo. Si ya hay otra edición sin fijar de la misma carta, cuenta en esa línea.
create function public.set_deck_card(p_deck uuid, p_card uuid, p_board text, p_delta integer) returns integer language plpgsql set search_path to '' as $$
declare r public.deck_cards; q int;
begin
  perform 1 from public.decks where id = p_deck and user_id = auth.uid() for update;
  if not found then raise exception 'Ese mazo ya no existe.'; end if;
  select t.* into r from public.deck_cards t join public.cards c on c.id = t.card_id
   where t.deck_id = p_deck and t.board = p_board
     and (t.card_id = p_card or (not t.pinned and c.oracle_id = (select x.oracle_id from public.cards x where x.id = p_card)))
   order by (t.card_id = p_card) desc, t.created_at limit 1;
  update public.decks set updated_at = now() where id = p_deck;
  if r.id is null then
    if p_delta <= 0 then return 0; end if;
    insert into public.deck_cards (deck_id, card_id, board, quantity) values (p_deck, p_card, p_board, least(p_delta, 999));
    return least(p_delta, 999);
  end if;
  q := least(r.quantity + p_delta, 999);
  if q <= 0 then delete from public.deck_cards where id = r.id; return 0; end if;
  update public.deck_cards set quantity = q where id = r.id;
  return q;
end $$;

-- Cambia de zona o de edición una línea. Si coincide con otra, se juntan.
create function public.edit_deck_card(p_row uuid, p_board text default null, p_card uuid default null, p_pinned boolean default null) returns void language plpgsql set search_path to '' as $$
declare r public.deck_cards; other uuid; o uuid; nb text; nc uuid; np boolean;
begin
  select * into r from public.deck_cards where id = p_row and user_id = auth.uid();
  if r.id is null then raise exception 'Esa carta ya no está en el mazo.'; end if;
  perform 1 from public.decks where id = r.deck_id for update;
  nb := coalesce(p_board, r.board); nc := coalesce(p_card, r.card_id); np := coalesce(p_pinned, r.pinned);
  select oracle_id into o from public.cards where id = r.card_id;
  if not exists (select 1 from public.cards where id = nc and oracle_id = o) then raise exception 'Esa edición es de otra carta.'; end if;
  select t.id into other from public.deck_cards t join public.cards c on c.id = t.card_id
   where t.deck_id = r.deck_id and t.board = nb and t.id <> r.id
     and (t.card_id = nc or (not np and not t.pinned and c.oracle_id = o))
   order by (t.card_id = nc) desc limit 1;
  update public.decks set updated_at = now() where id = r.deck_id;
  if other is null then
    update public.deck_cards set board = nb, card_id = nc, pinned = np where id = r.id;
  else
    delete from public.deck_cards where id = r.id;
    update public.deck_cards set quantity = least(quantity + r.quantity, 999), card_id = nc, pinned = np where id = other;
  end if;
end $$;

-- Busca cartas distintas, no ediciones: una fila por carta, las más usadas primero.
create function public.search_deck_cards(q text, max_rows integer default 40) returns setof public.cards language sql stable set search_path to '' as $$
  with t as (select replace(replace(replace(lower(extensions.unaccent(trim(q))), '\', ''), '%', ''), '_', '') as s),
  m as (
    select c.oracle_id, min(case when c.search like t.s || '%' then 0 else 1 end) as p
    from t, public.cards c join public.sets s on s.code = c.set_code
    where length(t.s) >= 2 and not c.retired and s.set_type not in ('token','memorabilia','minigame')
      and coalesce(c.layout, '') not in ('token','double_faced_token','emblem','art_series','planar','scheme','vanguard')
      and c.search like '%' || t.s || '%'
    group by c.oracle_id),
  top as (
    select m.oracle_id, row_number() over (order by m.p, o.edhrec_rank nulls last, o.name) as n
    from m join public.oracles o on o.oracle_id = m.oracle_id order by n limit least(max_rows, 100))
  select v.* from top cross join lateral (
    select x.* from public.cards x join public.sets s on s.code = x.set_code
    where x.oracle_id = top.oracle_id and not x.retired and s.set_type not in ('token','memorabilia','minigame')
    order by x.has_image desc, x.promo, x.is_base desc, (x.eur_min is null), s.released_at desc nulls last, x.sort_key limit 1) v
  order by top.n
$$;

revoke all on function public.my_decks(uuid), public.set_deck_card(uuid, uuid, text, integer), public.edit_deck_card(uuid, text, uuid, boolean), public.search_deck_cards(text, integer) from public, anon;
grant execute on function public.my_decks(uuid), public.set_deck_card(uuid, uuid, text, integer), public.edit_deck_card(uuid, text, uuid, boolean), public.search_deck_cards(text, integer) to authenticated, service_role;
