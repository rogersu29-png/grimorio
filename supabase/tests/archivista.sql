-- Archivista: permisos, propuestas, datos cambiados, deshacer y separación entre cuentas. Va después de mazos.sql.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-00000000000e'), ('00000000-0000-0000-0000-00000000000f');
create function prueba.falla(q text, trozo text) returns boolean language plpgsql as $$ begin execute q; return false; exception when others then return sqlerrm like '%' || trozo || '%'; end $$;
create temp table v (k text primary key, id uuid); grant all on v to authenticated;
select set_config('request.uid', '00000000-0000-0000-0000-00000000000e', false);
set role authenticated;
select public.change_quantity('40000000-0000-0000-0000-000000000001', 4, 'nonfoil', 'es', 'NM');
insert into public.collection_items (card_id, quantity, finish, language, condition, purchase_price) values ('40000000-0000-0000-0000-000000000003', 2, 'nonfoil', 'es', 'NM', 5);
insert into v select 'mazo', public.create_deck('Pájaros', 'modern', '[{"card":"40000000-0000-0000-0000-000000000001","board":"main","quantity":4},{"card":"40000000-0000-0000-0000-000000000004","board":"main","quantity":2}]');
-- Colección
insert into v select 'c1', (public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":6},{"card":"40000000-0000-0000-0000-000000000005","finish":"nonfoil","language":"es","condition":"NM","after":1}]')).id;
select prueba.ok('proponer no cambia nada', (select sum(quantity) = 6 from public.collection_items));
select prueba.ok('la propuesta dice cuántas había y cuántas habrá', (select ops @> '[{"name":"Old Thrush","before":4,"after":6},{"before":0,"after":1}]' and status = 'pending' from public.archivist_changes where id = (select id from v where k = 'c1')));
select public.archivist_apply((select id from v where k = 'c1'));
select prueba.ok('aplicar cambia las dos cartas', (select status = 'applied' from public.archivist_changes where id = (select id from v where k = 'c1')) and (select sum(quantity) = 9 from public.collection_items));
select prueba.ok('los cambios entran en el histórico de la colección', (select sum(delta) = 9 from public.collection_moves));
select prueba.ok('no se aplica dos veces', prueba.falla($q$select public.archivist_apply((select id from v where k = 'c1'))$q$, 'ya no está pendiente') and (select sum(quantity) = 9 from public.collection_items));
select public.archivist_undo((select id from v where k = 'c1'));
select prueba.ok('deshacer deja todo como estaba', (select status = 'undone' from public.archivist_changes where id = (select id from v where k = 'c1')) and (select sum(quantity) = 6 and count(*) = 2 from public.collection_items) and (select sum(delta) = 6 from public.collection_moves));
select prueba.ok('no se deshace dos veces', prueba.falla($q$select public.archivist_undo((select id from v where k = 'c1'))$q$, 'no se puede deshacer'));
-- Datos que cambian entre medias
insert into v select 'c2', (public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000005","finish":"nonfoil","language":"es","condition":"NM","after":3},{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":5}]')).id;
select public.change_quantity('40000000-0000-0000-0000-000000000001', 1, 'nonfoil', 'es', 'NM');
select public.archivist_apply((select id from v where k = 'c2'));
select prueba.ok('si algo ha cambiado no se aplica nada', (select x.status = 'stale' and x.result = 'Old Thrush: había 4 y ahora hay 5.' from public.archivist_changes x where id = (select id from v where k = 'c2')) and (select sum(quantity) = 7 and count(*) = 2 from public.collection_items));
insert into v select 'c3', (public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":0}]')).id;
select public.archivist_apply((select id from v where k = 'c3')); select public.change_quantity('40000000-0000-0000-0000-000000000001', 1, 'nonfoil', 'es', 'NM');
select prueba.ok('no deshace encima de un cambio posterior', prueba.falla($q$select public.archivist_undo((select id from v where k = 'c3'))$q$, 'había 0 y ahora hay 1') and (select quantity = 1 from public.collection_items where card_id = '40000000-0000-0000-0000-000000000001'));
select prueba.ok('las copias con coste no cuentan ni se tocan', prueba.falla($q$select public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000003","finish":"nonfoil","language":"es","condition":"NM","after":0}]')$q$, 'nada que cambiar') and (select quantity = 2 from public.collection_items where purchase_price = 5));
select prueba.ok('cantidades imposibles', prueba.falla($q$select public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":-1}]')$q$, 'no válida') and prueba.falla($q$select public.archivist_propose('collection', null, '[]')$q$, 'entre 1 y 60'));
-- Mazos
insert into v select 'd1', (public.archivist_propose('deck', (select id from v where k = 'mazo'), '[{"card":"40000000-0000-0000-0000-000000000002","board":"main","after":1},{"card":"40000000-0000-0000-0000-000000000006","board":"main","after":3},{"card":"40000000-0000-0000-0000-000000000004","board":"main","after":0}]')).id;
select prueba.ok('en un mazo, otra edición cuenta en la misma línea', (select ops @> '[{"card":"40000000-0000-0000-0000-000000000001","before":4,"after":1}]' and deck_name = 'Pájaros' from public.archivist_changes where id = (select id from v where k = 'd1')));
create temp table antes_arch as select card_id, quantity from public.collection_items;
select public.archivist_apply((select id from v where k = 'd1'));
select prueba.ok('aplicar en un mazo no toca la colección', (select status = 'applied' from public.archivist_changes where id = (select id from v where k = 'd1')) and (select sum(quantity) = 4 and count(*) = 2 from public.deck_cards) and not exists (select card_id, quantity from public.collection_items except select * from antes_arch));
select public.archivist_undo((select id from v where k = 'd1'));
select prueba.ok('deshacer en un mazo recupera las cartas quitadas', (select status = 'undone' from public.archivist_changes where id = (select id from v where k = 'd1')) and (select sum(quantity) = 6 and count(*) = 2 from public.deck_cards));
insert into v select 'n1', (public.archivist_propose('new_deck', null, '[{"name":" Nuevo ","format":"modern","cards":[{"card":"40000000-0000-0000-0000-000000000001","board":"main","quantity":2}]}]')).id;
select prueba.ok('proponer un mazo no lo crea', (select count(*) = 1 from public.decks));
select public.archivist_apply((select id from v where k = 'n1'));
select prueba.ok('al aplicarlo se crea con sus cartas', (select x.status = 'applied' and x.deck_id is not null from public.archivist_changes x where id = (select id from v where k = 'n1')) and (select count(*) = 1 from public.decks where name = 'Nuevo'));
update public.decks set description = 'Lo he tocado' where name = 'Nuevo';
select prueba.ok('un mazo nuevo que has tocado no se borra al deshacer', prueba.falla($q$select public.archivist_undo((select id from v where k = 'n1'))$q$, 'Has cambiado ese mazo') and (select count(*) = 2 from public.decks));
update public.decks set description = '' where name = 'Nuevo';
select public.archivist_undo((select id from v where k = 'n1'));
select prueba.ok('si no lo has tocado, se quita', (select status = 'undone' from public.archivist_changes where id = (select id from v where k = 'n1')) and (select count(*) = 1 from public.decks));
insert into v select 'd2', (public.archivist_propose('deck', (select id from v where k = 'mazo'), '[{"card":"40000000-0000-0000-0000-000000000006","board":"side","after":1}]')).id;
select public.archivist_discard((select id from v where k = 'd2'));
select prueba.ok('descartar cierra la propuesta', (select status = 'discarded' from public.archivist_changes where id = (select id from v where k = 'd2')) and prueba.falla($q$select public.archivist_apply((select id from v where k = 'd2'))$q$, 'ya no está pendiente'));
-- Permisos, en la base de datos
insert into v select 'd3', (public.archivist_propose('deck', (select id from v where k = 'mazo'), '[{"card":"40000000-0000-0000-0000-000000000006","board":"side","after":1}]')).id;
insert into public.archivist_settings (propose_decks) values (false);
select prueba.ok('sin permiso no se propone', prueba.falla($q$select public.archivist_propose('deck', (select id from v where k = 'mazo'), '[{"card":"40000000-0000-0000-0000-000000000006","board":"side","after":1}]')$q$, 'permiso de proponer cambios en tus mazos') and prueba.falla($q$select public.archivist_propose('new_deck', null, '[{"name":"x"}]')$q$, 'permiso de proponer'));
select prueba.ok('ni se aplica lo que estaba pendiente', prueba.falla($q$select public.archivist_apply((select id from v where k = 'd3'))$q$, 'permiso de proponer') and (select count(*) = 0 from public.deck_cards where board = 'side'));
select prueba.ok('cada zona va por su lado', (public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":9}]')).status = 'pending');
update public.archivist_settings set enabled = false;
select prueba.ok('desactivado, no hace nada', prueba.falla($q$select public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","finish":"nonfoil","language":"es","condition":"NM","after":9}]')$q$, 'desactivado'));
select prueba.ok('no se puede proponer donde no se lee', prueba.falla($q$update public.archivist_settings set read_collection = false$q$, 'check constraint'));
select prueba.ok('el registro no se puede escribir a mano', prueba.falla($q$update public.archivist_changes set status = 'pending'$q$, 'permission denied') and prueba.falla($q$delete from public.archivist_changes$q$, 'permission denied') and prueba.falla($q$insert into public.archivist_changes (area, ops) values ('collection', '[]')$q$, 'permission denied'));
-- Otra cuenta
select set_config('request.uid', '00000000-0000-0000-0000-00000000000f', false);
select prueba.ok('otra cuenta no ve ni toca nada', (select count(*) = 0 from public.archivist_changes) and (select count(*) = 0 from public.archivist_settings) and prueba.falla($q$select public.archivist_apply((select id from v where k = 'd3'))$q$, 'no existe')
  and prueba.falla($q$select public.archivist_undo((select id from v where k = 'c1'))$q$, 'no se puede') and prueba.falla($q$select public.archivist_propose('deck', (select id from v where k = 'mazo'), '[{"card":"40000000-0000-0000-0000-000000000006","board":"side","after":1}]')$q$, 'ya no existe'));
reset role;
select set_config('request.uid', '', false);
set role authenticated;
select prueba.ok('sin sesión no se propone', prueba.falla($q$select public.archivist_propose('collection', null, '[{"card":"40000000-0000-0000-0000-000000000001","after":1}]')$q$, 'sesión ha caducado'));
reset role;
\echo NOTICE:  TODO CORRECTO (archivista)
