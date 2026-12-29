-- Mazos: listas pegadas, duplicar, borrar y separación entre cuentas. Va después de historico.sql.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000000c'), ('00000000-0000-0000-0000-00000000000d');
insert into public.sets (code, name, set_type, released_at) values ('mza', 'Mazos A', 'expansion', '2020-01-01'), ('mzb', 'Mazos B', 'expansion', '2022-01-01'), ('tmz', 'Fichas', 'token', '2023-01-01');
insert into public.oracles (oracle_id, name, oracle_text, color_identity, legalities) values
 ('30000000-0000-0000-0000-000000000001', 'Old Thrush', 'Flying', '{}', '{"modern":"legal"}'), ('30000000-0000-0000-0000-000000000002', 'Dáin, Lord of the Iron Hills', '', '{W}', '{"modern":"banned"}'),
 ('30000000-0000-0000-0000-000000000003', 'Bofur, Reliable Guardian // Concerted Care', '', '{W}', '{"modern":"legal"}'), ('30000000-0000-0000-0000-000000000004', 'Fire // Ice', '', '{U,R}', '{"modern":"legal"}'),
 ('30000000-0000-0000-0000-000000000005', 'Fire', '', '{R}', '{}'), ('30000000-0000-0000-0000-000000000006', 'Goblin', '', '{R}', '{}');
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, name, name_es, rarity, finishes, has_image, is_base, layout, eur) values
 ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'mza', '2', '000002-', 'Old Thrush', 'Zorzal viejo', 'common', '{nonfoil}', true, true, 'normal', 1),
 ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'mzb', '7', '000007-', 'Old Thrush', null, 'common', '{nonfoil}', true, true, 'normal', 2),
 ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002', 'mza', '8', '000008-', 'Dáin, Lord of the Iron Hills', 'Dáin, señor de las Colinas de Hierro', 'rare', '{nonfoil}', true, true, 'normal', 3),
 ('40000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000003', 'mza', '6', '000006-', 'Bofur, Reliable Guardian // Concerted Care', null, 'uncommon', '{nonfoil}', true, true, 'adventure', 4),
 ('40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000004', 'mza', '9', '000009-', 'Fire // Ice', null, 'uncommon', '{nonfoil}', true, true, 'split', 5),
 ('40000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000005', 'mza', '10', '000010-', 'Fire', null, 'uncommon', '{nonfoil}', true, true, 'normal', 6),
 ('40000000-0000-0000-0000-000000000007', '30000000-0000-0000-0000-000000000006', 'tmz', '1', '000001-', 'Goblin', null, 'common', '{nonfoil}', true, true, 'token', 7);
update public.cards set search = lower(extensions.unaccent(name || coalesce(' ' || name_es, ''))) where set_code in ('mza', 'mzb', 'tmz');
select set_config('request.uid', '00000000-0000-0000-0000-00000000000c', false);
set role authenticated;
create temp table r as select (x->>'i')::int i, x->'card'->>'id' id, (x->>'exact')::boolean ex from jsonb_array_elements(public.match_cards('[{"i":0,"name":"old  THRUSH"},{"i":1,"name":"Old Thrush","set":"MZA","num":"2"},{"i":2,"name":"Dain, Lord of the Iron Hills"},{"i":3,"name":"Bofur, Reliable Guardian"},{"i":4,"name":"Fire/Ice"},{"i":5,"name":"Fire"},{"i":6,"name":"zorzal viejo"},{"i":7,"name":"Goblin"},{"i":8,"name":"No existe"},{"i":9,"name":"Old Thrush","set":"xxx","num":"1"}]')) x;
select prueba.ok('lista: por nombre, la edición más reciente', (select id like '%2' and not ex from r where i = 0));
select prueba.ok('lista: edición y número exactos', (select id like '%1' and ex from r where i = 1));
select prueba.ok('lista: sin tildes', (select id like '%3' from r where i = 2));
select prueba.ok('lista: basta la primera mitad del nombre', (select id like '%4' from r where i = 3));
select prueba.ok('lista: «Fire/Ice» es la carta partida', (select id like '%5' from r where i = 4));
select prueba.ok('lista: un nombre entero gana a media carta', (select id like '%6' from r where i = 5));
select prueba.ok('lista: nombre en español', (select id like '%1' or id like '%2' from r where i = 6));
select prueba.ok('lista: las fichas y lo que no existe no se encuentran', (select count(*) = 0 from r where i in (7, 8)));
select prueba.ok('lista: con una edición desconocida vale el nombre', (select id like '%2' and not ex from r where i = 9));
select set_config('prueba.mazo', public.create_deck(' Mazo ', 'modern', '[{"card":"40000000-0000-0000-0000-000000000001","board":"main","quantity":3},{"card":"40000000-0000-0000-0000-000000000001","board":"main","quantity":1,"pinned":true},{"card":"40000000-0000-0000-0000-000000000003","board":"side","quantity":2}]')::text, false);
select prueba.ok('crear con cartas: junta las repetidas', (select sum(quantity) = 6 and count(*) = 2 from public.deck_cards where deck_id = current_setting('prueba.mazo')::uuid) and (select pinned and quantity = 4 from public.deck_cards where deck_id = current_setting('prueba.mazo')::uuid and board = 'main'));
do $$ begin perform public.create_deck('Roto', 'modern', '[{"card":"40000000-0000-0000-0000-000000000099","board":"main","quantity":1}]'); raise exception 'no debía'; exception when foreign_key_violation then null; end $$;
select prueba.ok('si una carta falla no queda un mazo a medias', (select count(*) = 0 from public.decks where name = 'Roto'));
update public.decks set description = 'Pájaros', built_at = now() where id = current_setting('prueba.mazo')::uuid;
select set_config('prueba.copia', public.copy_deck(current_setting('prueba.mazo')::uuid)::text, false);
select prueba.ok('duplicar: mismas cartas y descripción, sin montar', (select name = 'Copia de Mazo' and description = 'Pájaros' and format = 'modern' and built_at is null from public.decks where id = current_setting('prueba.copia')::uuid)
  and not exists ((select card_id, board, quantity, pinned from public.deck_cards where deck_id = current_setting('prueba.mazo')::uuid) except (select card_id, board, quantity, pinned from public.deck_cards where deck_id = current_setting('prueba.copia')::uuid)));
select public.set_deck_card(current_setting('prueba.copia')::uuid, '40000000-0000-0000-0000-000000000001', 'main', -4);
select prueba.ok('tocar la copia no cambia el original', (select sum(quantity) = 6 from public.deck_cards where deck_id = current_setting('prueba.mazo')::uuid) and (select sum(quantity) = 2 from public.deck_cards where deck_id = current_setting('prueba.copia')::uuid));
select prueba.ok('mis mazos trae descripción y legalidad', (select x->>'description' = 'Pájaros' and x->'cards' @> '[{"board":"side","legal":"banned"}]' from jsonb_array_elements(public.my_decks()) x where x->>'name' = 'Mazo'));
select prueba.ok('los mazos no tocan la colección', (select count(*) = 0 from public.collection_items) and (select count(*) = 0 from public.collection_moves));
select set_config('request.uid', '00000000-0000-0000-0000-00000000000d', false);
select prueba.ok('otra cuenta no ve mis mazos', public.my_decks() = '[]'::jsonb and (select count(*) = 0 from public.deck_cards));
do $$ begin perform public.copy_deck(current_setting('prueba.mazo')::uuid); raise exception 'FALLO: otra cuenta ha copiado mi mazo'; exception when raise_exception then if sqlerrm like 'FALLO%' then raise; end if; end $$;
select prueba.ok('otra cuenta no puede copiarlos', (select count(*) = 0 from public.decks));
select set_config('request.uid', '00000000-0000-0000-0000-00000000000c', false);
delete from public.decks where id = current_setting('prueba.mazo')::uuid;
select prueba.ok('borrar uno se lleva sus cartas y deja los demás', (select count(*) = 1 from public.decks) and (select count(*) = 1 from public.deck_cards));
reset role;
\echo NOTICE:  TODO CORRECTO (mazos)
