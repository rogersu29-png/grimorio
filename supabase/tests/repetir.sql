-- Repetir un cambio con la misma clave no lo aplica dos veces. Va después de portal.sql.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000041'), ('00000000-0000-0000-0000-000000000042');
insert into public.sets (code, name, set_type) values ('rep', 'Repetir', 'expansion');
insert into public.cards (id, set_code, collector_number, sort_key, name, rarity, finishes) select ('90000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, 'rep', i::text, i::text, 'Repetir ' || i, 'common', '{nonfoil,foil}' from generate_series(1, 2) i;
create function prueba.suma(k uuid, d int default 1) returns text language sql as $$ select public.apply_once(k, 'change_quantity', jsonb_build_object('card', '90000000-0000-0000-0000-000000000001', 'delta', d, 'finish', 'nonfoil', 'language', 'es', 'condition', 'NM')) $$;
create function prueba.copias() returns bigint language sql as $$ select coalesce(sum(quantity), 0) from public.collection_items $$;
grant execute on function prueba.suma(uuid, int), prueba.copias() to authenticated;
select set_config('request.uid', '00000000-0000-0000-0000-000000000041', false); set role authenticated;
select prueba.ok('repetir: la primera vez suma', prueba.suma('a0000000-0000-4000-8000-000000000001') = '1');
select prueba.ok('repetir: la segunda, con la misma clave, contesta lo mismo', prueba.suma('a0000000-0000-4000-8000-000000000001') = '1');
select prueba.ok('repetir: y no ha sumado otra', prueba.copias() = 1);
select prueba.ok('repetir: con otra clave sí suma', prueba.suma('b0000000-0000-4000-8000-000000000001') = '2');
select prueba.ok('repetir: restar tampoco se repite', prueba.suma('c0000000-0000-4000-8000-000000000001', -1) = '1' and prueba.suma('c0000000-0000-4000-8000-000000000001', -1) = '1');
select prueba.ok('repetir: queda una', prueba.copias() = 1);
-- Una copia suelta
select prueba.ok('repetir: copia suelta', public.apply_once('d0000000-0000-4000-8000-000000000001', 'change_item', jsonb_build_object('item', (select id from public.collection_items), 'delta', 3)) = '4' and public.apply_once('d0000000-0000-4000-8000-000000000001', 'change_item', jsonb_build_object('item', (select id from public.collection_items), 'delta', 3)) = '4');
select public.apply_once('e0000000-0000-4000-8000-000000000001', 'edit_copies', jsonb_build_object('item', (select id from public.collection_items), 'patch', '{"location":"Caja"}'::jsonb, 'count', 1));
create temp table suelta as select id from public.collection_items where location is null;
select public.apply_once('e0000000-0000-4000-8000-000000000001', 'edit_copies', jsonb_build_object('item', (select id from suelta), 'patch', '{"location":"Caja"}'::jsonb, 'count', 1));
select prueba.ok('repetir: separar una copia no separa dos', (select quantity = 1 from public.collection_items where location = 'Caja') and (select quantity = 3 from public.collection_items where location is null));
-- Mazos
select prueba.ok('repetir: crear un mazo no crea dos', public.apply_once('f0000000-0000-4000-8000-000000000001', 'create_deck', '{"name":"Uno","format":"modern"}') = public.apply_once('f0000000-0000-4000-8000-000000000001', 'create_deck', '{"name":"Uno","format":"modern"}'));
select prueba.ok('repetir: hay un mazo', (select count(*) = 1 from public.decks));
create temp table mz as select id from public.decks;
select public.apply_once('f1000000-0000-4000-8000-000000000001', 'set_deck_card', jsonb_build_object('deck', (select id from mz), 'card', '90000000-0000-0000-0000-000000000002', 'board', 'main', 'delta', 2)) from generate_series(1, 1);
select public.apply_once('f1000000-0000-4000-8000-000000000001', 'set_deck_card', jsonb_build_object('deck', (select id from mz), 'card', '90000000-0000-0000-0000-000000000002', 'board', 'main', 'delta', 2)) from generate_series(1, 1);
select prueba.ok('repetir: la carta del mazo entra una vez', (select quantity = 2 from public.deck_cards));
select public.apply_once('f2000000-0000-4000-8000-000000000001', 'copy_deck', jsonb_build_object('deck', (select id from mz)));
select public.apply_once('f2000000-0000-4000-8000-000000000001', 'copy_deck', jsonb_build_object('deck', (select id from mz)));
select prueba.ok('repetir: duplicar un mazo no hace dos copias', (select count(*) = 2 from public.decks));
-- Si falla, la clave no se gasta
select prueba.ok('repetir: un cambio que falla avisa', prueba.falla($q$select public.apply_once('f3000000-0000-4000-8000-000000000001', 'change_quantity', '{"card":"99999999-0000-0000-0000-000000000009","delta":1,"finish":"nonfoil","language":"es","condition":"NM"}')$q$, 'foreign key'));
select prueba.ok('repetir: y se puede volver a intentar', prueba.suma('f3000000-0000-4000-8000-000000000001') = '5');
select prueba.ok('repetir: un cambio desconocido no hace nada', prueba.falla($q$select public.apply_once('f4000000-0000-4000-8000-000000000001', 'borrar_todo', '{}')$q$, 'Cambio desconocido'));
-- Dos claves casi iguales son dos cambios, y se recuerdan las dos
select prueba.ok('repetir: dos claves parecidas son dos cambios', prueba.suma('a0000000-0000-4000-8000-0000000000ff') = '6');
select prueba.ok('repetir: se recuerdan todas', (select count(*) = 2 from public.change_keys where key in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000ff')));
do $$ begin for i in 1..1500 loop perform prueba.suma(gen_random_uuid(), case when i % 2 = 0 then -1 else 1 end); end loop; end $$;
select prueba.ok('repetir: 1.500 cambios después, la primera sigue sin aplicarse otra vez', prueba.suma('a0000000-0000-4000-8000-000000000001') = '1' and prueba.copias() = 6);
-- Cambios sin conexión: llegan tarde y puede haber entrado otra cuenta
reset role;
create function prueba.suma_de(k uuid, quien text) returns text language sql as $$ select public.apply_once(k, 'change_quantity', jsonb_build_object('user', quien, 'card', '90000000-0000-0000-0000-000000000001', 'delta', 1, 'finish', 'nonfoil', 'language', 'es', 'condition', 'NM')) $$;
grant execute on function prueba.suma_de(uuid, text) to authenticated;
set role authenticated;
select prueba.ok('sin conexión: un cambio propio entra', prueba.suma_de('f5000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000041') = '7');
select prueba.ok('sin conexión: el de otra cuenta se rechaza como sesión no válida', prueba.falla($q$select prueba.suma_de('f6000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000042')$q$, 'otra cuenta') and prueba.copias() = 7);
do $$ begin perform prueba.suma_de('f6000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000042'); exception when others then perform prueba.ok('sin conexión: responde 401, para que siga esperando', sqlstate = 'PT401'); end $$;
select prueba.ok('sin conexión: esa clave no se gasta y su dueño puede usarla', not exists (select 1 from public.change_keys where key = 'f6000000-0000-4000-8000-000000000001'));
select prueba.ok('sin conexión: sumar a una copia que ya no está avisa', prueba.falla($q$select public.apply_once('f7000000-0000-4000-8000-000000000001', 'change_item', '{"item":"99999999-0000-0000-0000-000000000009","delta":1}')$q$, 'se quitó en otro dispositivo'));
select prueba.ok('sin conexión: quitar una copia que ya no está no es un fallo', public.apply_once('f8000000-0000-4000-8000-000000000001', 'change_item', '{"item":"99999999-0000-0000-0000-000000000009","delta":-1}') = '0');
select prueba.ok('sin conexión: dos aparatos restan a la vez y nunca queda en negativo', prueba.suma('fa000000-0000-4000-8000-000000000001', -900) = '0' and prueba.suma('fb000000-0000-4000-8000-000000000001', -1) = '0' and prueba.copias() >= 0);
reset role; select set_config('request.uid', '00000000-0000-0000-0000-000000000042', false); set role authenticated;
select prueba.ok('repetir: la misma clave en otra cuenta es otro cambio', prueba.suma('b0000000-0000-4000-8000-000000000001') = '1');
select prueba.ok('repetir: cada cuenta solo ve sus claves', (select count(*) = 1 from public.change_keys));
reset role; set role anon;
select prueba.ok('repetir: sin sesión no se puede', prueba.falla($q$select public.apply_once(gen_random_uuid(), 'change_quantity', '{}')$q$, 'permission denied'));
reset role;

-- Buscar con pocas letras: por el principio de cada palabra
insert into public.oracles (oracle_id, name) values ('91000000-0000-0000-0000-000000000001', 'Ow'), ('91000000-0000-0000-0000-000000000002', 'Owlbear');
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, name, name_es, rarity, finishes) values
 ('90000000-0000-0000-0000-000000000011', '91000000-0000-0000-0000-000000000001', 'rep', '11', '11', 'Ow', null, 'common', '{nonfoil}'),
 ('90000000-0000-0000-0000-000000000012', '91000000-0000-0000-0000-000000000002', 'rep', '12', '12', 'Owlbear', 'Oso búho', 'common', '{nonfoil}');
update public.cards set search = trim(lower(extensions.unaccent(name || ' ' || coalesce(name_es, '')))) where set_code = 'rep';
update public.oracles set edhrec_rank = 9 where name = 'Owlbear';
insert into public.oracles (oracle_id, name, edhrec_rank) values ('91000000-0000-0000-0000-000000000003', 'Angry Owl', 1);
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, name, rarity, finishes, search) values ('90000000-0000-0000-0000-000000000013', '91000000-0000-0000-0000-000000000003', 'rep', '13', '13', 'Angry Owl', 'common', '{nonfoil}', 'angry owl');
select private.refresh_short_names();
select prueba.ok('buscar: con dos letras, primero la que se llama así, luego las que empiezan así y al final las que lo llevan dentro', (select array_agg(name) = '{Ow,Owlbear,"Angry Owl"}' from public.search_cards('OW')) and (select array_agg(name) = '{Ow,Owlbear,"Angry Owl"}' from public.search_deck_cards('ow')));
select prueba.ok('buscar: con una letra, también por el nombre en español', (select 'Owlbear' = any(array_agg(name)) from public.search_cards('b')) and (select 'Owlbear' = any(array_agg(name)) from public.search_cards('Ó')));
select prueba.ok('buscar: recalcular sin cambios no escribe nada', private.refresh_short_names() = 0);
set role authenticated;
select prueba.ok('buscar: la app puede leer la lista y no escribirla', (select count(*) > 0 from public.short_names) and prueba.falla($q$delete from public.short_names$q$, 'permission denied'));
reset role;
select prueba.ok('buscar: con tres, en cualquier parte y sin acentos', (select array_agg(name) = '{Owlbear}' from public.search_cards('buh')) and (select array_agg(name) = '{Owlbear}' from public.search_deck_cards('búh')));
select prueba.ok('buscar: con tres letras, las que empiezan así, también por la mitad del nombre', (select array_agg(name) = '{Owlbear,"Angry Owl"}' from public.search_cards('owl')) and (select array_agg(name) = '{Owlbear,"Angry Owl"}' from public.search_deck_cards('Owl')));
select prueba.ok('buscar: tres con un signo o que no empiezan ninguna palabra se buscan por dentro', (select array_agg(name) = '{Owlbear}' from public.search_cards('wlb')) and (select array_agg(name) = '{"Angry Owl"}' from public.search_cards('y o')));
update public.cards set retired = true where id = '90000000-0000-0000-0000-000000000013';
select private.refresh_short_names();
select prueba.ok('buscar: si un principio se queda con menos cartas, no quedan restos', (select count(*) = 1 from public.short_names where k = 'owl') and not exists (select 1 from public.short_names where card_id = '90000000-0000-0000-0000-000000000013') and not exists (select 1 from public.short_names group by k having count(*) <> max(pos)));
update public.cards set retired = false where id = '90000000-0000-0000-0000-000000000013';
select private.refresh_short_names();
select prueba.ok('buscar: los comodines no cuentan como letras', (select count(*) = 0 from public.search_cards('%%%')) and (select count(*) = 0 from public.search_deck_cards('__')) and (select (array_agg(name))[1] = 'Ow' from public.search_cards('o%w')));
select prueba.ok('buscar: vacío no da nada', (select count(*) = 0 from public.search_cards('  ')));
select prueba.ok('permisos: ninguna tabla se puede vaciar desde la app', (select count(*) = 0 from information_schema.role_table_grants where grantee in ('anon', 'authenticated') and table_schema = 'public' and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')));
select prueba.ok('permisos: todas las tablas tienen protección por fila', (select count(*) = 0 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity));
