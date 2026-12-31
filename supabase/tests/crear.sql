-- Crear mazos: para qué es cada uno, cartas para proponer.
insert into auth.users values ('00000000-0000-0000-0000-0000000000c1'), ('00000000-0000-0000-0000-0000000000c2');
insert into public.sets (code, name, set_type, released_at) values ('zc1', 'Prueba de crear', 'commander', '2024-01-01'), ('zc2', 'Otra de crear', 'expansion', '2020-01-01'), ('zct', 'Fichas de crear', 'token', '2024-01-01');
insert into public.oracles (oracle_id, name, oracle_text, color_identity, keywords, legalities, edhrec_rank, power, toughness) values
  ('c0000000-0000-0000-0000-0000000000a1', 'Zorro Capitán', 'Other Foxes you control get +1/+1.', '{W,R}', '{}', '{"commander":"legal"}', 50, '3', '3'),
  ('c0000000-0000-0000-0000-0000000000a2', 'Zorro Menor', 'Haste', '{R}', '{Haste}', '{"commander":"legal"}', 900, '2', '1'),
  ('c0000000-0000-0000-0000-0000000000a3', 'Pez Azul', 'Flying', '{U}', '{Flying}', '{"commander":"legal"}', 10, '1', '1'),
  ('c0000000-0000-0000-0000-0000000000a4', 'Plains', '({T}: Add {W}.)', '{W}', '{}', '{"commander":"legal"}', null, null, null),
  ('c0000000-0000-0000-0000-0000000000a5', 'Prohibida', 'Draw 100% of your library.', '{R}', '{}', '{"commander":"banned"}', 1, null, null),
  ('c0000000-0000-0000-0000-0000000000a6', 'Anillo', '{T}: Add {C}{C}.', '{}', '{}', '{"commander":"legal"}', 2, null, null),
  ('c0000000-0000-0000-0000-0000000000a7', 'Paseante', 'Zorro Paseante can be your commander.', '{W,R}', '{}', '{"commander":"legal"}', 700, null, null);
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, lang, name, name_es, search, rarity, layout, mana_cost, cmc, type_line, colors, finishes, has_image, has_back, promo, eur) values
  ('c1000000-0000-0000-0000-0000000000a1', 'c0000000-0000-0000-0000-0000000000a1', 'zc1', '1', '000001', 'en', 'Zorro Capitán', null, 'zorro capitan', 'mythic', 'normal', '{1}{R}{W}', 3, 'Legendary Creature — Fox Soldier', '{W,R}', '{nonfoil}', true, false, false, 4.00),
  ('c1000000-0000-0000-0000-0000000000b1', 'c0000000-0000-0000-0000-0000000000a1', 'zc2', '1', '000001', 'en', 'Zorro Capitán', null, 'zorro capitan', 'mythic', 'normal', '{1}{R}{W}', 3, 'Legendary Creature — Fox Soldier', '{W,R}', '{nonfoil}', true, false, false, 2.50),
  ('c1000000-0000-0000-0000-0000000000a2', 'c0000000-0000-0000-0000-0000000000a2', 'zc1', '2', '000002', 'en', 'Zorro Menor', null, 'zorro menor', 'common', 'normal', '{R}', 1, 'Creature — Fox', '{R}', '{nonfoil}', true, false, false, 0.10),
  ('c1000000-0000-0000-0000-0000000000a3', 'c0000000-0000-0000-0000-0000000000a3', 'zc1', '3', '000003', 'en', 'Pez Azul', null, 'pez azul', 'common', 'normal', '{U}', 1, 'Creature — Fish', '{U}', '{nonfoil}', true, false, false, 0.10),
  ('c1000000-0000-0000-0000-0000000000a4', 'c0000000-0000-0000-0000-0000000000a4', 'zc1', '4', '000004', 'en', 'Plains', 'Llanura', 'plains llanura', 'common', 'normal', '', 0, 'Basic Land — Plains', '{}', '{nonfoil}', true, false, false, 0.05),
  ('c1000000-0000-0000-0000-0000000000a5', 'c0000000-0000-0000-0000-0000000000a5', 'zc1', '5', '000005', 'en', 'Prohibida', null, 'prohibida', 'rare', 'normal', '{R}', 1, 'Sorcery', '{R}', '{nonfoil}', true, false, false, 1),
  ('c1000000-0000-0000-0000-0000000000a6', 'c0000000-0000-0000-0000-0000000000a6', 'zc1', '6', '000006', 'en', 'Anillo', null, 'anillo', 'uncommon', 'normal', '{1}', 1, 'Artifact', '{}', '{nonfoil}', true, false, false, null),
  ('c1000000-0000-0000-0000-0000000000a7', 'c0000000-0000-0000-0000-0000000000a7', 'zc1', '7', '000007', 'en', 'Paseante', null, 'paseante', 'mythic', 'normal', '{4}', 4, 'Legendary Planeswalker — Zorro', '{W,R}', '{nonfoil}', true, false, false, 3);
select private.refresh_staples();
select prueba.ok('crear: solo entran las legales en Commander, una fila por carta', (select count(*) = 6 from public.staples where oracle_id::text like 'c0000000%'));
select prueba.ok('crear: el precio es el de la edición más barata y la imagen, de la más reciente', (select low = 250 and card_id = 'c1000000-0000-0000-0000-0000000000a1' and colors = 9 and lead from public.staples where oracle_id = 'c0000000-0000-0000-0000-0000000000a1'));
select prueba.ok('crear: puede ser comandante quien lo dice en su texto, y nadie más', (select array_agg(right(oracle_id::text, 2) order by oracle_id) = '{a1,a7}' from public.staples where oracle_id::text like 'c0000000%' and lead));
select prueba.ok('crear: rehacerlo sin cambios no escribe nada', private.refresh_staples() = 0);

grant usage on schema prueba to authenticated;
select set_config('request.uid', '00000000-0000-0000-0000-0000000000c1', false); set role authenticated;

create function pg_temp.names(j jsonb) returns text language sql as $$ select string_agg(x->>'n', ',' order by x->>'n') from jsonb_array_elements(j) x where x->>'o' like 'c0000000%' $$;
select prueba.ok('cartas: solo las que caben en los colores, con las básicas', pg_temp.names(public.deck_pool(9, '{}', 1500)) = 'Anillo,Paseante,Plains,Zorro Capitán,Zorro Menor');
select prueba.ok('cartas: con un solo color no entran las de dos', pg_temp.names(public.deck_pool(8, '{}', 1500)) = 'Anillo,Plains,Zorro Menor');
select prueba.ok('cartas: las que hablan de lo que se busca entran aunque se jueguen poco', pg_temp.names(public.deck_pool(9, '{Fox}', 0)) = 'Plains,Zorro Capitán,Zorro Menor' and pg_temp.names(public.deck_pool(9, '{}', 0)) = 'Plains');
select prueba.ok('cartas: los comodines no valen como palabra', pg_temp.names(public.deck_pool(9, '{%%%,___}', 0)) = 'Plains');
select prueba.ok('cartas: llevan texto, precio, fuerza y colores', (select x->>'x' like 'Other Foxes%' and x->>'l' = '250' and x->>'p' = '3' and x->>'i' = '9' from jsonb_array_elements(public.deck_pool(9, '{}', 1500)) x where x->>'n' = 'Zorro Capitán'));
select prueba.ok('comandantes: con esos colores justos y primero los del tema', (select string_agg(x->>'n', ',' order by k) from jsonb_array_elements(public.deck_leads(9, '{can be your}')) with ordinality z(x, k) where x->>'o' like 'c0000000%') = 'Paseante,Zorro Capitán' and pg_temp.names(public.deck_leads(1)) is null);
select prueba.ok('precios de hoy: diez bytes por carta', (select length(b) = 10 * (select count(*) from public.staples) from decode(public.staple_prices(), 'base64') b));
select prueba.ok('precios de hoy: cada carta con el suyo', (select bool_and(substring(b from (n * 10 + 1)::integer for 6) = decode(left(replace(k.oracle_id::text, '-', ''), 12), 'hex') and ('x' || encode(substring(b from (n * 10 + 7)::integer for 4), 'hex'))::bit(32)::integer = coalesce(k.low, -1))
  from decode(public.staple_prices(), 'base64') b, (select oracle_id, low, row_number() over (order by oracle_id) - 1 as n from public.staples) k));
select prueba.ok('una lista suelta: solo lo pedido', jsonb_array_length(public.deck_briefs('{c0000000-0000-0000-0000-0000000000a6,c0000000-0000-0000-0000-0000000000a5}')) = 1);

-- Para qué es cada mazo.
do $$ declare n uuid; c uuid; f jsonb; begin
  n := public.apply_once(gen_random_uuid(), 'create_deck', '{"name":"Lo quiero","format":"commander","plan":"want","about":"Propuesto","cards":[{"card":"c1000000-0000-0000-0000-0000000000a1","board":"commander","quantity":1}]}')::uuid;
  perform prueba.ok('para qué: se guarda al crear y sale en mis mazos', (select x->>'plan' = 'want' and x->>'description' = 'Propuesto' from jsonb_array_elements(public.my_decks(n)) x));
  c := public.copy_deck(n); perform prueba.ok('para qué: la copia lo conserva', (select plan = 'want' from public.decks where id = c));
  perform public.create_deck('Normal', 'libre', '[]');
  f := public.backup_data();
  perform prueba.ok('para qué: la copia de seguridad lo lleva solo si lo hay', (select count(*) filter (where x->>'plan' = 'want') = 2 and count(*) filter (where not x ? 'plan') = 1 from jsonb_array_elements(f->'decks') x));
  perform prueba.ok('para qué: restaurar lo mismo no cambia nada', (public.restore_data(f)->>'same')::boolean);
  update public.decks set plan = '' where id = n; delete from public.decks where id = c;
  perform prueba.ok('para qué: se nota si ha cambiado', public.restore_data(f)->'decks'->'changed' = '["Lo quiero"]');
  perform public.restore_data(f, null, true);
  perform prueba.ok('para qué: restaurar lo devuelve, en los que estaban y en los borrados', (select count(*) = 2 from public.decks where id in (n, c) and plan = 'want'));
end $$;
do $$ begin perform public.create_deck('Raro', 'modern', '[]', 'otro'); raise exception 'no debía'; exception when check_violation then null; end $$;
reset role;
\echo NOTICE:  TODO CORRECTO (crear)
