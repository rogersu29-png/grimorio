-- Catálogo de mazos: los de tienda y los de torneo.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-0000000000e1');
insert into public.sets (code, name, set_type, released_at) values ('ke1', 'Catálogo uno', 'expansion', '2020-01-01'), ('ke2', 'Catálogo dos', 'expansion', '2025-01-01'), ('kem', 'Recuerdo', 'memorabilia', '2025-06-01');
insert into public.oracles (oracle_id, name, oracle_text, color_identity, keywords, legalities) values
  ('e0000000-0000-0000-0000-000000000001', 'Rana Reina', '', '{G,U}', '{}', '{"commander":"legal","modern":"legal","duel":"legal"}'),
  ('e0000000-0000-0000-0000-000000000002', 'Rana Común', '', '{G}', '{}', '{"modern":"legal"}'),
  ('e0000000-0000-0000-0000-000000000003', 'Rayo de Prueba // Trueno', '', '{R}', '{}', '{"modern":"banned"}'),
  ('e0000000-0000-0000-0000-000000000004', 'Snow-Covered Forest', '', '{G}', '{}', '{"modern":"legal"}'),
  ('e0000000-0000-0000-0000-000000000005', 'Charca', '', '{U}', '{}', '{"modern":"legal"}'),
  ('e0000000-0000-0000-0000-000000000006', 'Libélula', '', '{G}', '{}', '{"modern":"legal"}');
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, lang, name, name_es, search, rarity, layout, mana_cost, cmc, type_line, colors, finishes, has_image, has_back, promo, eur) values
  ('e1000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'ke1', '1', '1', 'en', 'Rana Reina', 'La rana reina', 'rana reina', 'mythic', 'normal', '{G}{U}', 2, 'Legendary Creature — Frog', '{G,U}', '{nonfoil}', true, false, false, 9),
  ('e1000000-0000-0000-0000-000000000011', 'e0000000-0000-0000-0000-000000000001', 'ke2', '1', '1', 'en', 'Rana Reina', null, 'rana reina', 'mythic', 'normal', '{G}{U}', 2, 'Legendary Creature — Frog', '{G,U}', '{nonfoil}', true, false, false, 4),
  ('e1000000-0000-0000-0000-000000000021', 'e0000000-0000-0000-0000-000000000001', 'kem', '1', '1', 'en', 'Rana Reina', null, 'rana reina', 'mythic', 'normal', '{G}{U}', 2, 'Legendary Creature — Frog', '{G,U}', '{nonfoil}', true, false, false, 1),
  ('e1000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 'ke1', '2', '2', 'en', 'Rana Común', null, 'rana comun', 'common', 'normal', '{G}', 1, 'Creature — Frog', '{G}', '{nonfoil}', true, false, false, 0.10),
  ('e1000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000003', 'ke1', '3', '3', 'en', 'Rayo de Prueba // Trueno', null, 'rayo', 'rare', 'split', '{R} // {1}{R}', 3, 'Instant // Instant', '{R}', '{nonfoil}', true, false, false, 2),
  ('e1000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000004', 'ke1', '4', '4', 'en', 'Snow-Covered Forest', 'Bosque nevado', 'bosque nevado', 'common', 'normal', '', 0, 'Basic Land — Forest', '{}', '{nonfoil}', true, false, false, 0.05),
  ('e1000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000005', 'ke1', '5', '5', 'en', 'Charca', null, 'charca', 'rare', 'normal', '', 0, 'Land', '{}', '{nonfoil}', true, false, false, null),
  ('e1000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000006', 'ke1', '6', '6', 'en', 'Libélula', null, 'libelula', 'common', 'normal', '{G}', 1, 'Creature — Insect', '{G}', '{nonfoil}', true, false, false, 0.20);

create function prueba.tienda(f text, forests int, extra jsonb default '[]') returns jsonb language sql as $$ select public.ingest_shop(jsonb_build_object('file', f, 'name', 'Ranas', 'type', 'Theme Deck', 'code', 'KE1', 'released', '2020-01-01', 'cards',
  jsonb_build_array(jsonb_build_object('card', 'e1000000-0000-0000-0000-000000000001', 'board', 'main', 'n', 2), jsonb_build_object('card', 'e1000000-0000-0000-0000-000000000002', 'board', 'main', 'n', 14), jsonb_build_object('card', 'e1000000-0000-0000-0000-000000000004', 'board', 'main', 'n', forests)) || extra)) $$;
-- Lo que hace una función no se ve desde la misma orden: primero se llama y después se mira.
create temp table hecho (k serial, v jsonb);
insert into hecho (v) select prueba.tienda('Ranas_KE1', 2);
select prueba.ok('tienda: una lista casi vacía no entra', (select v->>'total' = '18' from hecho where k = 1) and (select count(*) = 0 from public.shelf_decks) and (select count(*) = 1 from public.shelf_skips where file = 'Ranas_KE1'));
select prueba.ok('tienda: si no se encuentra una de cada diez, tampoco', prueba.tienda('Ranas_KE1', 20, '[{"card":"e1000000-0000-0000-0000-0000000000ff","board":"main","n":9}]')->>'lost' = '9');
insert into hecho (v) select prueba.tienda('Ranas_KE1', 24, '[{"card":"e1000000-0000-0000-0000-000000000003","board":"side","n":3}]');
select prueba.ok('tienda: completa entra y deja de estar apartada', (select v is null from hecho where k = 2) and (select count(*) = 0 from public.shelf_skips where file = 'Ranas_KE1'));
select prueba.ok('tienda: total, colores sin contar el banquillo y su carta más rara como portada', (select d.total = 40 and d.colors = 18 and cardinality(d.main) = 3 and cardinality(d.side) = 1 and c.name = 'Rana Reina' and c.set_code = 'ke1' from public.shelf_decks d join public.cards c on c.n = d.lead));
insert into hecho (v) select prueba.tienda('Ranas_KE1', 25);
select prueba.ok('tienda: leerla otra vez no la duplica', (select v is null from hecho where k = 3) and (select count(*) = 1 and min(total) = 41 and min(cardinality(side)) = 0 from public.shelf_decks));
insert into hecho (v) select prueba.tienda('Otras_KE1', 24, '[{"card":"e1000000-0000-0000-0000-0000000000ff","oracle":"e0000000-0000-0000-0000-000000000001","board":"commander","n":1}]');
select prueba.ok('tienda: una edición desconocida vale si se conoce la carta, y se elige la que mejor la representa', (select v is null from hecho where k = 4)
  and (select c.set_code = 'ke2' and c.n = d.lead from public.shelf_decks d join public.cards c on c.n = d.chief[1] >> 8 where d.file = 'Otras_KE1'));

create function prueba.torneo(f text, lev int, dia date, decks jsonb) returns jsonb language sql as $$ select public.ingest_event(jsonb_build_object('file', f, 'name', 'Copa', 'format', 'Modern', 'held', dia, 'url', 'https://x.es/', 'players', 80, 'level', lev, 'decks', decks)) $$;
create function prueba.lista(p int, frogs int, other text) returns jsonb language sql as $$ select jsonb_build_object('place', p, 'player', 'Ana', 'url', 'https://x.es/' || p, 'chief', '[]'::jsonb, 'main', jsonb_build_array(jsonb_build_array('Rana Común', frogs), jsonb_build_array(other, 4), jsonb_build_array('Snow-Covered Forest', 60)), 'side', '[["Rayo de Prueba",2]]'::jsonb) $$;
select prueba.ok('torneo: entra con sus mazos; la mitad de una carta doble basta para encontrarla', prueba.torneo('Tournaments/a', 3, current_date, jsonb_build_array(prueba.lista(1, 4, 'Rana Reina'), prueba.lista(2, 4, 'Rana Reina'), prueba.lista(3, 4, 'Rana Reina'), prueba.lista(4, 4, 'Libélula'), prueba.lista(5, 4, 'Libélula'), prueba.lista(6, 4, 'Libélula'), prueba.lista(7, 1, 'Nadie'))) = '{"saved": 7, "lost": ["Nadie"]}');
select prueba.ok('torneo: lo que no se encuentra queda apuntado en su mazo', (select lost = 4 and total = 65 from public.shelf_decks where place = 7));
insert into hecho (v) select prueba.torneo('Tournaments/a', 3, current_date, (select jsonb_agg(prueba.lista(k, 4, case when k < 4 then 'Rana Reina' else 'Libélula' end)) from generate_series(1, 6) k));
select prueba.ok('torneo: leerlo otra vez lo sustituye', (select v->>'saved' = '6' from hecho where k = 5) and (select count(*) = 6 from public.shelf_decks where event_id is not null) and (select count(*) = 1 from public.tournaments));
insert into hecho (v) select prueba.torneo('Tournaments/vacio', 2, current_date, '[]');
select prueba.ok('torneo: sin ningún mazo que valga, no se guarda y no se vuelve a mirar', (select v->>'saved' = '0' from hecho where k = 6) and (select count(*) = 0 from public.tournaments where file = 'Tournaments/vacio') and (select why = 'sin mazos' from public.shelf_skips where file = 'Tournaments/vacio'));
select prueba.torneo('Tournaments/viejo1', 1, current_date - 90, jsonb_build_array(prueba.lista(1, 4, 'Libélula'))), prueba.torneo('Tournaments/viejo2', 2, current_date - 90, jsonb_build_array(prueba.lista(1, 4, 'Libélula'))), prueba.torneo('Tournaments/viejo3', 3, current_date - 900, jsonb_build_array(prueba.lista(1, 4, 'Libélula')));
select private.tidy_shelf();
select prueba.ok('cada noche: fuera los Challenge de hace dos meses, apuntados para no releerlos; los demás se quedan', (select array_agg(file order by file) = '{Tournaments/a,Tournaments/viejo2,Tournaments/viejo3}' from public.tournaments) and (select why = 'antiguo' from public.shelf_skips where file = 'Tournaments/viejo1'));
select prueba.ok('nombre: la carta que lo distingue, y detrás la que comparte con todos', (select c.name = 'Rana Reina' and m.name = 'Rana Común' from public.shelf_decks d join public.tournaments t on t.id = d.event_id join public.cards c on c.n = d.lead join public.cards m on m.n = d.mate where t.file = 'Tournaments/a' and d.place = 1));
select prueba.ok('precio: la edición más barata, sin recuerdos ni básicas y con banquillo', (select cost = 4 * 400 + 4 * 10 + 2 * 200 and unpriced = 0 from public.shelf_decks d join public.tournaments t on t.id = d.event_id where t.file = 'Tournaments/a' and d.place = 1));
select prueba.ok('precio y nombre: repetirlo sin cambios no escribe nada', private.price_shelf() = 0 and private.name_shelf() = 0);

insert into public.collection_items (user_id, card_id, finish, language, condition, quantity) values ('00000000-0000-0000-0000-0000000000e1', 'e1000000-0000-0000-0000-000000000011', 'nonfoil', 'en', 'NM', 3), ('00000000-0000-0000-0000-0000000000e1', 'e1000000-0000-0000-0000-000000000006', 'nonfoil', 'en', 'NM', 9);
select set_config('request.uid', '00000000-0000-0000-0000-0000000000e1', false); set role authenticated;
select prueba.ok('lista de tienda: cuenta lo que se tiene en cualquier edición, y las básicas', (select (x->>6)::int = 41 and (x->>9)::int = 2 + 25 and (x->>19)::int = 25 and x->>1 = 'Ranas' and x->>12 = 'La rana reina' and x->>14 is null from jsonb_array_elements(public.shelf('shop')->'decks') x where x->>0 = (select id::text from public.shelf_decks where file = 'Ranas_KE1')));
select prueba.ok('lista de tienda: sin dar por hechas las básicas', (select (x->>9)::int = 2 and x->>19 = '0' from jsonb_array_elements(public.shelf('shop', false)->'decks') x where x->>0 = (select id::text from public.shelf_decks where file = 'Ranas_KE1')) and jsonb_array_length(public.shelf('shop')->'events') = 0);
select prueba.ok('lista de torneos: el más reciente primero, con su puesto, y el banquillo cuenta', (select jsonb_array_length(j->'events') = 3 and jsonb_array_length(j->'decks') = 8 and j->'decks'->0->>15 = '1' and j->'decks'->0->>6 = '70' and j->'decks'->0->>9 = '63' and j->'decks'->0->>17 = 'Rana Común' and j->'events'->0->>1 = 'Copa' and j->'events'->0->>4 = '80' from (select public.shelf('event') as j)));
select prueba.ok('un mazo: con sus cartas, su zona, si son legales y lo que cuestan', (select j->>'format' = 'modern' and j->'event'->>'players' = '80' and jsonb_array_length(j->'cards') = 4 and (select x->>'legal' = 'banned' and x->>'board' = 'side' and x->>'quantity' = '2' from jsonb_array_elements(j->'cards') x where x->'card'->>'name' like 'Rayo%') and (select (x->>'low')::numeric = 4 from jsonb_array_elements(j->'cards') x where x->'card'->>'name' = 'Rana Reina')
  from (select public.shelf_deck((select d.id from public.shelf_decks d join public.tournaments t on t.id = d.event_id where t.file = 'Tournaments/a' and d.place = 1)) as j)));
select prueba.ok('un mazo que no existe', public.shelf_deck(-1) is null);
do $$ begin perform public.ingest_shop('{}'); raise exception 'ha entrado'; exception when insufficient_privilege then perform prueba.ok('una cuenta no puede escribir en el catálogo', true); end $$;
do $$ begin insert into public.tournaments (file, name, format, held, players, level) values ('x', 'x', 'x', now(), 1, 1); raise exception 'ha entrado'; exception when insufficient_privilege then perform prueba.ok('ni añadir torneos a mano', true); end $$;
do $$ begin perform 1 from public.shelf_skips; raise exception 'ha entrado'; exception when insufficient_privilege then perform prueba.ok('ni ver lo apartado', true); end $$;
reset role;

-- Lo que la fuente cuenta mal.
insert into public.oracles (oracle_id, name, oracle_text, color_identity, keywords, legalities) values ('636cc915-9d1b-4ffe-9e74-795b78663911', 'Superior Spider-Man', '', '{U,B}', '{}', '{"modern":"legal"}');
insert into public.oracles (oracle_id, name, oracle_text, color_identity, keywords, legalities) select ('e0000000-0000-0000-0000-00000000002' || k)::uuid, 'Fuera ' || k, '', '{}', '{}', '{"modern":"not_legal"}' from generate_series(1, 4) k;
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, lang, name, search, rarity, layout, cmc, type_line, colors, finishes, has_image, has_back, promo, eur)
  select ('e1000000-0000-0000-0000-00000000003' || right(o.oracle_id::text, 1))::uuid, o.oracle_id, 'ke1', '3' || right(o.oracle_id::text, 1), '3' || right(o.oracle_id::text, 1), 'en', o.name, lower(o.name), 'rare', 'normal', 1, 'Creature', '{U}', '{nonfoil}', true, false, false, 1 from public.oracles o where o.name like 'Fuera _';
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, lang, name, search, rarity, layout, cmc, type_line, colors, finishes, has_image, has_back, promo, eur) values ('e1000000-0000-0000-0000-000000000040', '636cc915-9d1b-4ffe-9e74-795b78663911', 'ke1', '40', '40', 'en', 'Superior Spider-Man', 'superior', 'mythic', 'normal', 4, 'Legendary Creature', '{U,B}', '{nonfoil}', true, false, false, 5);
create function prueba.breve(p int, lista jsonb) returns jsonb language sql as $$ select jsonb_build_object('place', p, 'player', 'Eva', 'main', lista) $$;
insert into hecho (v) select prueba.torneo('Tournaments/protour', 3, current_date, jsonb_build_array(prueba.breve(1, '[["Rana Común",23],["Snow-Covered Forest",17]]'), prueba.breve(2, '[["Rana Común",36],["Snow-Covered Forest",24]]')));
select prueba.ok('torneo: el mazo de draft de un Pro Tour no se guarda', (select v->>'saved' = '1' from hecho order by k desc limit 1) and (select array_agg(d.place) = '{2}' from public.shelf_decks d join public.tournaments t on t.id = d.event_id where t.file = 'Tournaments/protour'));
select prueba.ok('torneo: si no dice con qué reglas se leyó, con las primeras', (select rules = 1 from public.tournaments where file = 'Tournaments/protour'));
insert into hecho (v) select prueba.torneo('Tournaments/mtgo.com_limited_data/2026/11/22/modern-challenge-32-2026-11-0812858947.json', 1, current_date, jsonb_build_array(prueba.lista(1, 4, 'Libélula')));
insert into hecho (v) select prueba.torneo('Tournaments/mtgo.com_limited_data/2026/11/22/modern-challenge-32-2026-11-2212858947.json', 1, current_date, jsonb_build_array(prueba.lista(1, 4, 'Libélula')));
insert into hecho (v) select prueba.torneo('Tournaments/mtgo.com_limited_data/2026/11/22/modern-challenge-32-2026-11-2212858948.json', 1, current_date, jsonb_build_array(prueba.lista(1, 4, 'Libélula')));
select prueba.ok('torneo: el de Magic Online publicado con dos fechas queda una vez', (select count(*) = 2 and bool_and(file like '%-2026-11-22%') from public.tournaments where file like 'Tournaments/mtgo%'));
insert into hecho (v) select prueba.torneo('Tournaments/historic', 3, current_date, jsonb_build_array(prueba.breve(1, '[["Rana Común",40],["Fuera 1",4],["Fuera 2",4],["Fuera 3",4],["Fuera 4",4],["Snow-Covered Forest",20]]')));
select prueba.ok('torneo: si varias cartas no son del formato que dice, se aparta', (select v->>'saved' = '0' from hecho order by k desc limit 1) and (select count(*) = 0 from public.tournaments where file = 'Tournaments/historic') and (select why = 'no es de Modern: 4 cartas que no valen' from public.shelf_skips where file = 'Tournaments/historic'));
insert into hecho (v) select prueba.torneo('Tournaments/omenpath', 3, current_date, jsonb_build_array(prueba.breve(1, '[["Kavaero, Mind-Bitten",4],["Rana Común // Rana Común",4],["Fuera 1",3],["Snow-Covered Forest",60]]')));
select prueba.ok('torneo: se conocen los nombres de Magic Online y los repetidos a los dos lados', (select v = '{"saved": 1, "lost": []}' from hecho order by k desc limit 1));
create function prueba.mazo_a() returns jsonb language sql stable as $$ select x from jsonb_array_elements(public.shelf('event')->'decks') x where x->>15 = '1' and x->>14 = (select id::text from public.tournaments where file = 'Tournaments/a') $$;
select set_config('request.uid', '00000000-0000-0000-0000-0000000000e1', false); set role authenticated;
select prueba.ok('lista de torneos: los recién leídos esperan a tener nombre', (select jsonb_array_length(j->'events') = 3 and jsonb_array_length(j->'decks') = 8 from (select public.shelf('event') as j)));
reset role; select private.tidy_shelf(); set role authenticated;
select prueba.ok('y salen al ponérselo', (select jsonb_array_length(j->'events') = 7 and jsonb_array_length(j->'decks') = 12 from (select public.shelf('event') as j)));
-- Tiene 3 Rana Reina (de 4 €, y el mazo pide 4) y 9 Libélula (el mazo no lleva).
select prueba.ok('lista: lo que valen las que se tienen, sin básicas', (select prueba.mazo_a()->>20 = '1200' and prueba.mazo_a()->>9 = '63'));
insert into public.decks (id, name, format, built_at) values ('e2000000-0000-0000-0000-000000000001', 'Montado', 'modern', now());
insert into public.deck_cards (deck_id, card_id, quantity) values ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 2), ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000006', 20);
select prueba.ok('lista: las copias de un mazo montado están ocupadas', (select prueba.mazo_a()->>20 = '400' and prueba.mazo_a()->>9 = '61'));
reset role;
