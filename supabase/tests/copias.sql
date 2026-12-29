-- Copias de seguridad: lo que se restaura es idéntico, no se tocan otras cuentas y nada se queda a medias. Va después de escaner.sql.
reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000031'), ('00000000-0000-0000-0000-000000000032'), ('00000000-0000-0000-0000-000000000033');
create table prueba.guardado (n text primary key, j jsonb); grant all on prueba.guardado to authenticated, anon;
create function prueba.copia(k text) returns jsonb language sql stable as $$ select j from prueba.guardado where n = k $$; grant execute on function prueba.copia(text) to authenticated, anon;
-- Quién es quién: el mensaje que recibe el usuario cuando algo no vale.
create function prueba.dice(q text) returns text language plpgsql as $$ begin execute q; return null; exception when others then return sqlerrm; end $$; grant execute on function prueba.dice(text) to authenticated, anon;
select set_config('request.uid', '00000000-0000-0000-0000-000000000031', false);
set role authenticated;
insert into public.collection_items (card_id, quantity, finish, language, condition, purchase_price, location, notes, created_at) values
  ('70000000-0000-0000-0000-000000000001', 3, 'nonfoil', 'es', 'NM', null, null, null, '2025-01-02 10:00:00.123456+00'),
  ('70000000-0000-0000-0000-000000000001', 1, 'nonfoil', 'es', 'NM', 2.50, 'Caja 1', E'Con «comillas», "dobles"\ny salto', '2025-01-03'),
  ('70000000-0000-0000-0000-000000000001', 1, 'foil', 'en', 'EX', 0, null, null, '2025-01-04'),
  ('70000000-0000-0000-0000-000000000002', 2, 'nonfoil', 'en', 'NM', 10, 'Carpeta', null, '2025-01-05');
insert into public.decks (id, name, format, description, built_at) values ('d0000000-0000-0000-0000-000000000001', 'Uno', 'modern', 'Mi primer mazo', now()), ('d0000000-0000-0000-0000-000000000002', 'Dos', 'libre', '', null), ('d0000000-0000-0000-0000-000000000003', 'Vacío', 'libre', '', null);
insert into public.deck_cards (deck_id, card_id, board, quantity, pinned) values ('d0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'main', 4, true), ('d0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000002', 'side', 2, false), ('d0000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000002', 'main', 1, false);
insert into public.price_follows (card_id, finish, direction, target) values ('70000000-0000-0000-0000-000000000001', 'foil', 'down', 1.50), ('70000000-0000-0000-0000-000000000002', 'nonfoil', 'up', null);
insert into prueba.guardado values ('a', public.backup_data());
select prueba.ok('copias: lleva las cuatro líneas, los tres mazos y los dos seguimientos', jsonb_array_length(prueba.copia('a')->'items') = 4 and jsonb_array_length(prueba.copia('a')->'decks') = 3 and jsonb_array_length(prueba.copia('a')->'follows') = 2);
select prueba.ok('copias: sin cambios, dice que es igual', (public.restore_data(prueba.copia('a'))->>'same')::boolean);
select prueba.ok('copias: aplicar una igual no guarda nada', public.restore_data(prueba.copia('a'), null, true)->>'saved' is null and (select count(*) = 0 from public.backups));

-- La automática.
reset role; select private.take_backups(); select private.take_backups(); set role authenticated;
select prueba.ok('copias: una sola diaria si nada cambia', (select count(*) = 1 from public.backups where kind = 'daily'));
select prueba.ok('copias: con 7 cartas y 3 mazos', (select copies = 7 and decks = 3 from public.backups where kind = 'daily'));
select prueba.ok('copias: la diaria es idéntica', (select content = prueba.copia('a') from public.backups where kind = 'daily'));

-- Se borra todo y se restaura.
delete from public.collection_items; delete from public.decks; delete from public.price_follows;
select prueba.ok('copias: el resumen dice qué vuelve', (select r->'cards'->>'now' = '0' and r->'cards'->>'after' = '7' and r->'cards'->>'gain' = '7' and r->'cards'->>'loss' = '0' and r->'decks'->'new' = '["Dos", "Uno", "Vacío"]' and r->>'follows' = '2' and not (r->>'same')::boolean from public.restore_data(prueba.copia('a')) r));
select prueba.ok('copias: mirar el resumen no cambia nada', (select count(*) = 0 from public.collection_items) and (select count(*) = 0 from public.decks));
insert into prueba.guardado values ('r', public.restore_data(null, (select id from public.backups where kind = 'daily'), true));
select prueba.ok('copias: tras borrar todo y restaurar, línea a línea es idéntico', public.backup_data() = prueba.copia('a'));
select prueba.ok('copias: el mazo vuelve con su identificador', (select count(*) = 3 from public.decks where id::text like 'd0000000%'));
select prueba.ok('copias: restaurar otra vez no hace nada', (public.restore_data(prueba.copia('a'), null, true)->>'same')::boolean);

-- Cambios sueltos: solo se toca lo distinto.
insert into prueba.guardado select 'mov', to_jsonb(count(*)) from public.collection_moves;
insert into prueba.guardado select 'ids', jsonb_agg(id order by id) from public.collection_items where card_id = '70000000-0000-0000-0000-000000000001';
update public.collection_items set quantity = 5 where card_id = '70000000-0000-0000-0000-000000000002';
insert into public.collection_items (card_id, quantity, finish, language) values ('70000000-0000-0000-0000-000000000002', 1, 'nonfoil', 'es');
update public.decks set name = 'Dos cambiado' where name = 'Dos'; insert into public.decks (name) values ('Nuevo'); update public.deck_cards set quantity = 1 where board = 'side';
update public.price_follows set target = 9 where finish = 'foil';
insert into prueba.guardado values ('b', public.backup_data());
select prueba.ok('copias: cuenta lo que entra y lo que sale', (select r->'cards'->>'gain' = '0' and r->'cards'->>'loss' = '4' and r->'cards'->>'moved' = '0' and r->'decks'->'gone' = '["Nuevo"]' and r->'decks'->'new' = '[]' and r->'decks'->'changed' = '["Dos", "Uno"]' and r->>'follows' = '1' from public.restore_data(prueba.copia('a')) r));
insert into prueba.guardado values ('r2', public.restore_data(prueba.copia('a'), null, true));
select prueba.ok('copias: vuelve a estar como en la copia', public.backup_data() = prueba.copia('a'));
select prueba.ok('copias: el histórico solo anota los dos cambios y su vuelta', (select count(*) = (prueba.copia('mov'))::int + 4 from public.collection_moves));
select prueba.ok('copias: las líneas que no cambian son las mismas', (select jsonb_agg(id order by id) = prueba.copia('ids') from public.collection_items where card_id = '70000000-0000-0000-0000-000000000001'));
select prueba.ok('copias: antes de restaurar guarda cómo estaba', (select content = prueba.copia('b') from public.backups where id = (prueba.copia('r2')->>'saved')::uuid and kind = 'before'));
select public.restore_data(null, (prueba.copia('r2')->>'saved')::uuid, true);
select prueba.ok('copias: y se puede deshacer', public.backup_data() = prueba.copia('b'));
update public.collection_items set location = 'Otra caja' where location = 'Caja 1';
select prueba.ok('copias: un cambio de sitio no cuenta como carta perdida', (select r->'cards'->>'gain' = '0' and r->'cards'->>'loss' = '0' and r->'cards'->>'moved' = '1' from public.restore_data(prueba.copia('b')) r));
select public.restore_data(prueba.copia('a'), null, true);

-- El archivo pasa por el navegador: 2.50 llega como 2.5 y puede traer cosas de más.
select prueba.ok('copias: el coste vale igual con o sin ceros', (public.restore_data(replace(prueba.copia('a')::text, '"price": 2.5,', '"price": 2.500,')::jsonb || '{"made_at":"x","prefs":{"theme":"claro"}}')->>'same')::boolean);
select prueba.ok('copias: si cambia el identificador de una carta, la encuentra por expansión y número', (public.restore_data(replace(prueba.copia('a')::text, '70000000-0000-0000-0000-000000000001', '7fffffff-0000-0000-0000-000000000001')::jsonb)->>'same')::boolean);
select prueba.ok('copias: avisa de las que no existen', (select r->>'lost' = '9' and r->'cards'->>'loss' = '5' and jsonb_array_length(r->'lost_names') = 1 from public.restore_data(regexp_replace(replace(prueba.copia('a')::text, '70000000-0000-0000-0000-000000000001', '7fffffff-0000-0000-0000-000000000001'), '"set": "[^"]*"', '"set": "nada"', 'g')::jsonb) r));

-- Archivos que no valen: no entra nada.
select prueba.ok('copias: otro archivo', prueba.dice($q$select public.restore_data('{"hola":1}', null, true)$q$) = 'Este archivo no es una copia de Grimorio.');
select prueba.ok('copias: una lista', prueba.dice($q$select public.restore_data('[1,2]', null, true)$q$) = 'Este archivo no es una copia de Grimorio.');
select prueba.ok('copias: otra versión', prueba.dice($q$select public.restore_data(prueba.copia('a') || '{"version":2}', null, true)$q$) like 'Esta copia es de otra versión%');
select prueba.ok('copias: sin mazos', prueba.dice($q$select public.restore_data(prueba.copia('a') - 'decks', null, true)$q$) = 'La copia está dañada y no se puede leer.');
select prueba.ok('copias: cantidad imposible', prueba.dice($q$select public.restore_data(jsonb_set(prueba.copia('a'), '{items,0,quantity}', '-3'), null, true)$q$) = 'La copia está dañada y no se puede leer.');
select prueba.ok('copias: cantidad con letras', prueba.dice($q$select public.restore_data(jsonb_set(prueba.copia('a'), '{items,0,quantity}', '"tres"'), null, true)$q$) = 'La copia está dañada y no se puede leer.');
select prueba.ok('copias: estado que no existe, y ni la primera línea cambia', prueba.dice($q$select public.restore_data(jsonb_set(jsonb_set(prueba.copia('a'), '{items,0,quantity}', '9'), '{items,1,condition}', '"XX"'), null, true)$q$) = 'La copia está dañada y no se puede leer.' and public.backup_data() = prueba.copia('a'));
select prueba.ok('copias: formato de mazo que no existe', prueba.dice($q$select public.restore_data(jsonb_set(prueba.copia('a'), '{decks,0,format}', '"parchís"'), null, true)$q$) = 'La copia está dañada y no se puede leer.' and public.backup_data() = prueba.copia('a'));
select prueba.ok('copias: mazo repetido', prueba.dice($q$select public.restore_data(jsonb_set(prueba.copia('a'), '{decks,0}', prueba.copia('a')->'decks'->1), null, true)$q$) = 'La copia está dañada y no se puede leer.');
select prueba.ok('copias: una copia que no existe', prueba.dice($q$select public.restore_data(null, gen_random_uuid(), true)$q$) = 'Esa copia ya no existe.');

-- Otra cuenta.
insert into prueba.guardado select 'id', to_jsonb(id) from public.backups where kind = 'daily' limit 1;
select set_config('request.uid', '00000000-0000-0000-0000-000000000032', false);
select prueba.ok('copias: otra cuenta no las ve', (select count(*) = 0 from public.backups));
select prueba.ok('copias: ni puede restaurarlas', prueba.dice($q$select public.restore_data(null, (prueba.copia('id')#>>'{}')::uuid, true)$q$) = 'Esa copia ya no existe.');
select prueba.ok('copias: ni sacar los datos pidiendo otro usuario', (select jsonb_array_length(x->'items') = 0 and jsonb_array_length(x->'decks') = 0 from public.backup_data('00000000-0000-0000-0000-000000000031') x));
select prueba.ok('copias: no puede guardar una a nombre de otro', prueba.falla($q$insert into public.backups (user_id, kind, content, copies, decks) values ('00000000-0000-0000-0000-000000000031', 'before', '{}', 0, 0)$q$));
select prueba.ok('copias: ni hacer pasar una suya por automática', prueba.falla($q$insert into public.backups (kind, content, copies, decks) values ('daily', '{}', 0, 0)$q$));
select prueba.ok('copias: ni borrar ni cambiar ninguna', prueba.falla('delete from public.backups') and prueba.falla('update public.backups set copies = 0') and prueba.falla('truncate public.backups'));
select public.restore_data(prueba.copia('a'), null, true);
select prueba.ok('copias: un archivo de otra cuenta entra en la suya, con mazos nuevos', (select count(*) = 3 from public.decks where user_id = auth.uid() and id::text not like 'd0000000%') and (select sum(quantity) = 7 from public.collection_items where user_id = auth.uid()));
reset role;
select prueba.ok('copias: y la primera cuenta sigue igual', public.backup_data('00000000-0000-0000-0000-000000000031') = prueba.copia('a'));
set role anon; select set_config('request.uid', '', false);
select prueba.ok('copias: sin entrar, nada', prueba.falla('select public.backup_data()') and prueba.falla($q$select public.restore_data('{}')$q$) and prueba.falla('select 1 from public.backups'));
reset role; set role authenticated;
select prueba.ok('copias: ni con la sesión vacía', prueba.dice($q$select public.restore_data(prueba.copia('a'), null, true)$q$) = 'Vuelve a entrar en tu cuenta.');
reset role;

-- Treinta días.
update public.backups set checked_at = now() - interval '31 days', made_at = now() - interval '40 days' where user_id = '00000000-0000-0000-0000-000000000031';
delete from public.collection_items where user_id = '00000000-0000-0000-0000-000000000031' and finish = 'foil';
select private.take_backups();
select prueba.ok('copias: caducan a los 30 días y queda la nueva', (select count(*) = 1 and min(copies) = 6 and min(kind) = 'daily' from public.backups where user_id = '00000000-0000-0000-0000-000000000031'));
update public.backups set checked_at = now() - interval '90 days', made_at = now() - interval '90 days' where user_id = '00000000-0000-0000-0000-000000000031';
delete from public.backups where user_id = '00000000-0000-0000-0000-000000000032'; select private.take_backups();
select prueba.ok('copias: la última diaria no se pierde nunca', (select count(*) = 1 from public.backups where user_id = '00000000-0000-0000-0000-000000000031' and kind = 'daily'));
select prueba.ok('copias: una cuenta vacía no guarda copias', (select count(*) = 0 from public.backups b where b.user_id = '00000000-0000-0000-0000-000000000033'));
delete from auth.users where id = '00000000-0000-0000-0000-000000000032';
select prueba.ok('copias: al borrar la cuenta se van con ella', (select count(*) = 0 from public.backups where user_id = '00000000-0000-0000-0000-000000000032'));
