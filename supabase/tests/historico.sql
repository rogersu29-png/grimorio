-- Prueba los dos históricos con días simulados. Cualquier fallo detiene el guion.
\set ON_ERROR_STOP on
create or replace function public.today() returns date language sql stable as $$ select current_setting('prueba.hoy')::date $$;
create schema prueba; grant usage on schema prueba to authenticated;
create function prueba.ok(que text, bien boolean) returns void language plpgsql as $$ begin if bien is not true then raise exception 'FALLO: %', que; end if; raise notice 'bien: %', que; end $$;
create function prueba.lee(d date, ids int[], t int[], f int[]) returns void language sql as $$ select public.ingest_prices(d, 0, 2147483647, ids, t, f); select public.finish_prices(d, d::timestamptz) $$;
create function prueba.fecha(d date) returns void language sql as $$ update public.collection_moves set at = (d + time '12:00') at time zone 'Europe/Madrid' where at > now() - interval '1 hour' and at <= now() $$;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
insert into public.sets (code, name, set_type) values ('aaa', 'Prueba A', 'expansion'), ('bbb', 'Prueba B', 'expansion');
-- Bosque en dos expansiones (dos impresiones con el mismo nombre), una solo foil, una sin precio en Cardmarket y otra que nadie tiene.
insert into public.cards (id, set_code, collector_number, sort_key, name, rarity, finishes, cardmarket_id) values
 ('10000000-0000-0000-0000-000000000001', 'aaa', '1', '000001-', 'Bosque', 'common', '{nonfoil,foil}', 101),
 ('10000000-0000-0000-0000-000000000002', 'bbb', '1', '000001-', 'Bosque', 'common', '{nonfoil}', 102),
 ('10000000-0000-0000-0000-000000000003', 'aaa', '2', '000002-', 'Dragón', 'mythic', '{foil}', 103),
 ('10000000-0000-0000-0000-000000000004', 'aaa', '3', '000003-', 'Rareza', 'rare', '{nonfoil}', null),
 ('10000000-0000-0000-0000-000000000005', 'aaa', '4', '000004-', 'Ajena', 'rare', '{nonfoil}', 105);


-- Día 1: precios y primeras cartas
set prueba.hoy = '2027-01-10';
select prueba.lee('2027-01-10', '{101,102,103,105}', '{100,500,2000,300}', '{250,999,0,0}');
select prueba.ok('solo foil sin precio foil usa la tendencia', (select eur is null and eur_foil = 20 from public.cards where cardmarket_id = 103));
select prueba.ok('una normal no recibe precio foil', (select eur = 5 and eur_foil is null from public.cards where cardmarket_id = 102));
select prueba.ok('se guarda también la carta que nadie tiene', (select count(*) = 4 from public.card_prices));
select set_config('request.uid', '00000000-0000-0000-0000-00000000000a', false);
set role authenticated;
select public.change_quantity('10000000-0000-0000-0000-000000000001', 3, 'nonfoil', 'es', 'NM'), public.change_quantity('10000000-0000-0000-0000-000000000001', 1, 'foil', 'en', 'NM'),
       public.change_quantity('10000000-0000-0000-0000-000000000002', 2, 'nonfoil', 'es', 'NM'), public.change_quantity('10000000-0000-0000-0000-000000000004', 1, 'nonfoil', 'es', 'NM');
reset role;
select prueba.fecha('2027-01-10');
set role authenticated;
select prueba.ok('valor de hoy: 3x1 + 2,5 + 2x5 = 15,50 con 7 copias y 1 sin precio', (select total_eur = 15.50 and copies = 7 and unpriced = 1 and price_change is null from public.my_valuation()));
reset role;
-- Dos lecturas el mismo día: la primera manda
select prueba.lee('2027-01-10', '{101,102,103,105}', '{900,900,900,900}', '{0,0,0,0}');
select prueba.ok('una segunda lectura del día no cambia nada', (select eur = 1 from public.cards where cardmarket_id = 101) and (select count(*) = 4 from public.card_prices));

-- Día 2: sube el Bosque A un 10 %, el resto igual
set prueba.hoy = '2027-01-11';
select private.take_snapshots();
select prueba.lee('2027-01-11', '{101,102,103,105}', '{110,500,2000,300}', '{250,0,0,0}');
select prueba.ok('solo se escribe la carta que cambia', (select changed = 1 from public.price_readings where day = '2027-01-11'));
select prueba.ok('el día 10 queda guardado con 15,50', (select total_eur = 15.50 from public.valuation_snapshots where day = '2027-01-10'));
set role authenticated;
select prueba.ok('hoy 15,80: 0,30 por precios y 0 por cartas', (select total_eur = 15.80 and price_change = 0.30 and moved = 0 from public.my_valuation() where day = '2027-01-11'));
select prueba.ok('cambio diario por carta', (select prev_eur = 1 and prev_day = '2027-01-10' from public.price_changes() where card_id = '10000000-0000-0000-0000-000000000001'));
select prueba.ok('sin lecturas de hace 30 días no hay cambio mensual', (select count(*) = 0 from public.price_changes(30)));
-- Compra: el total sube, pero no por precios
select public.change_quantity('10000000-0000-0000-0000-000000000003', 1, 'foil', 'es', 'NM');
reset role;
select prueba.fecha('2027-01-11');
set role authenticated;
select prueba.ok('comprar 20 € no cuenta como subida', (select total_eur = 35.80 and price_change = 0.30 and moved = 20 from public.my_valuation() where day = '2027-01-11'));
reset role;

-- Día 3: no hay lectura (fallo de la fuente). Día 4: baja el Dragón y se vende un Bosque B
set prueba.hoy = '2027-01-13';
select prueba.lee('2027-01-13', '{101,102,103,105}', '{110,500,1500,300}', '{250,0,0,0}');
select private.take_snapshots();
select prueba.ok('el día 12 vale lo mismo y dice que sus precios son del 11', (select total_eur = 35.80 and price_change = 0 and price_day = '2027-01-11' from public.valuation_snapshots where day = '2027-01-12'));
set role authenticated;
select public.change_quantity('10000000-0000-0000-0000-000000000002', -2, 'nonfoil', 'es', 'NM');
reset role;
select prueba.fecha('2027-01-13');
set role authenticated;
select prueba.ok('vender 10 € no cuenta como bajada', (select total_eur = 20.80 and price_change = -5 and moved = -10 from public.my_valuation() where day = '2027-01-13'));
select prueba.ok('la carta vendida conserva su histórico', (select count(*) = 3 and min(eur) = 5 from public.card_history('10000000-0000-0000-0000-000000000002')));
select prueba.ok('el día sin lectura no aparece en el histórico', (select count(*) = 0 from public.card_history('10000000-0000-0000-0000-000000000001') where day = '2027-01-12'));
select prueba.ok('dos impresiones con el mismo nombre no se mezclan', (select array_agg(eur order by day) = '{1,1.1,1.1}' from public.card_history('10000000-0000-0000-0000-000000000001')));
select prueba.ok('la carta sin precio no tiene histórico', (select count(*) = 0 from public.card_history('10000000-0000-0000-0000-000000000004')));
-- Cambiar idioma o acabado de una copia
select public.edit_copies(id, '{"finish":"foil"}', 1) from public.collection_items where finish = 'nonfoil' and card_id = '10000000-0000-0000-0000-000000000001';
reset role;
select prueba.fecha('2027-01-13');
set role authenticated;
select prueba.ok('pasar una copia a foil es un movimiento de 1,40 €', (select total_eur = 22.20 and moved = -8.60 and copies = 6 from public.my_valuation() where day = '2027-01-13'));
select prueba.ok('los movimientos cuadran con la colección', (select sum(delta) from public.collection_moves) = (select sum(quantity) from public.collection_items));

-- Otra cuenta
reset role; select set_config('request.uid', '00000000-0000-0000-0000-00000000000b', false); set role authenticated;
select prueba.ok('otra cuenta no ve movimientos ni valor', (select count(*) = 0 from public.collection_moves) and (select count(*) = 0 from public.my_valuation()) and (select count(*) = 0 from public.valuation_snapshots));
select prueba.ok('tampoco pidiendo el valor de la otra', (select total = 0 and copies = 0 from public.value_day('00000000-0000-0000-0000-00000000000a', '2027-01-13', null)));
select prueba.ok('pero sí el histórico de mercado', (select count(*) = 3 from public.card_history('10000000-0000-0000-0000-000000000005')));
do $$ begin begin insert into public.collection_moves (user_id, card_id, finish, language, condition, delta) values (auth.uid(), '10000000-0000-0000-0000-000000000001', 'foil', 'es', 'NM', 5); raise exception 'FALLO: deja escribir movimientos'; exception when insufficient_privilege then null; end;
 begin update public.card_prices set eur = 1; raise exception 'FALLO: deja cambiar precios'; exception when insufficient_privilege then null; end;
 begin perform public.ingest_prices('2027-02-01', 0, 1, '{1}', '{1}', '{1}'); raise exception 'FALLO: deja importar'; exception when insufficient_privilege then null; end; end $$;
reset role;

-- La fuente deja de dar el precio del Dragón: aguanta 7 días y luego queda sin precio
set prueba.hoy = '2027-01-19';
select prueba.lee(d::date, '{101,102,105}', '{110,500,300}', '{250,0,0}') from generate_series('2027-01-14'::date, '2027-01-19', '1 day') d;
select prueba.ok('a los 5 días sigue con el último precio', (select eur_foil = 15 and foil_missing = '2027-01-14' from public.cards where cardmarket_id = 103));
select prueba.lee(d::date, '{101,102,105}', '{110,500,300}', '{250,0,0}') from generate_series('2027-01-20'::date, '2027-01-22', '1 day') d;
select prueba.ok('después queda sin precio desde el día 21', (select eur_foil is null and foil_missing is null from public.cards where cardmarket_id = 103) and (select foil is null from public.card_prices p join public.cards c on c.n = p.card where cardmarket_id = 103 and day = '2027-01-21'));

-- Compactar: pasan 100 días. La ajena cambia cada día.
select prueba.lee('2027-01-22'::date + i, '{101,102,105}', array[110, 500 + i, 300 + i], '{250,0,0}') from generate_series(1, 100) i;
set prueba.hoy = '2027-05-02';
create temp table antes as select c.n, h.* from public.cards c cross join lateral public.card_history(c.id) h;
select private.compact_prices(35);
create temp table despues as select c.n, h.* from public.cards c cross join lateral public.card_history(c.id) h;
select prueba.ok('compactar no cambia ningún precio', (select count(*) = 0 from despues d join antes a using (n, day) where (d.eur, d.foil) is distinct from (a.eur, a.foil)) and (select count(*) = 0 from despues d where not exists (select 1 from antes a where a.n = d.n and a.day = d.day)));
select prueba.ok('las cartas que alguien tuvo siguen día a día', (select count(*) from despues d join public.cards c using (n) where cardmarket_id in (101, 102, 103)) = (select count(*) from antes d join public.cards c using (n) where cardmarket_id in (101, 102, 103)));
select prueba.ok('la ajena queda semanal en lo antiguo y diaria en 35 días', (select count(*) filter (where weekly) between 9 and 12 and count(*) filter (where not weekly) between 35 and 43 from despues d join public.cards c using (n) where cardmarket_id = 105));
select prueba.ok('consultar una fecha antigua da el precio de esa semana', (select o.eur = 300 + ('2027-02-15'::date - '2027-01-22'::date) from public.cards c cross join lateral public.price_on(c.n, '2027-02-17') o where cardmarket_id = 105));
select prueba.ok('compactar otra vez no hace nada', private.compact_prices(35) = 0);

-- Cierre de los días que faltaban y colección vacía
select private.take_snapshots();
select prueba.ok('no falta ningún día guardado', (select count(*) = '2027-05-02'::date - '2027-01-10'::date from public.valuation_snapshots));
select prueba.ok('los cambios encadenados cuadran con el total', (select abs(sum(coalesce(price_change, 0) + coalesce(moved, 0)) + (select total_eur from public.valuation_snapshots order by day limit 1) - (select total_eur from public.valuation_snapshots order by day desc limit 1)) < 0.01 from public.valuation_snapshots));
select set_config('request.uid', '00000000-0000-0000-0000-00000000000a', false); set role authenticated;
delete from public.collection_items;
reset role; select prueba.fecha('2027-05-02'); set role authenticated;
select prueba.ok('colección vacía: hoy vale 0 y el pasado sigue', (select total_eur = 0 and copies = 0 from public.my_valuation() where day = '2027-05-02') and (select count(*) > 100 from public.my_valuation()));
reset role;
select prueba.ok('ningún precio existe sin una lectura de ese día', (select count(*) = 0 from public.card_prices p where not exists (select 1 from public.price_readings r where r.day = p.day)));
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select prueba.ok('borrar la cuenta borra lo suyo y deja el mercado', (select count(*) = 0 from public.collection_moves) and (select count(*) > 100 from public.card_prices));
-- Texto en español: gana la edición más reciente y no se acepta el inglés repetido
insert into public.oracles (oracle_id, name, oracle_text) values ('20000000-0000-0000-0000-000000000001', 'Forest', 'Flying {G}'), ('20000000-0000-0000-0000-000000000002', 'Vanilla', '');
set role service_role; -- la misma cuenta que usa la descarga
select public.ingest_es('aaa', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Vuela {G}","type_es":"Criatura","released":"2020-01-01"},{"collector_number":"2","name_es":"Dragón","oracle_id":"20000000-0000-0000-0000-000000000002","text_es":null,"type_es":"Criatura — Dragón","released":"2020-01-01"}]');
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Viejo","type_es":"Criatura","released":"2010-01-01"}]');
reset role;
select prueba.ok('una carta en español tiene imagen, salvo que se diga que no', (select bool_and(es_image) from public.cards where set_code = 'aaa'));
set role service_role;
select public.ingest_es('aaa', '[{"collector_number":"1","name_es":"Bosque","id_es":"20000000-0000-0000-0000-0000000000e1","es_image":false,"oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Vuela {G}","type_es":"Criatura","released":"2020-01-01"}]');
reset role;
select prueba.ok('sin imagen en español se sabe', (select not es_image and id_es is not null from public.cards where set_code = 'aaa' and collector_number = '1'));
select prueba.ok('se queda el texto español más reciente', (select text_es = 'Vuela {G}' and es_set = 'aaa' from public.oracles where name = 'Forest'));
select prueba.ok('una carta sin texto guarda su tipo en español', (select text_es is null and type_es = 'Criatura — Dragón' from public.oracles where name = 'Vanilla'));
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Flying {G}","type_es":"Creature","released":"2030-01-01"},{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":null,"type_es":"Criatura","released":"2030-01-01"}]');
select prueba.ok('el inglés no sustituye a la traducción', (select text_es = 'Vuela {G}' from public.oracles where name = 'Forest'));
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Infiltración {6WW}. {2(g/w)}, {10}, {W/B}, {CHAOS}, {(}u/p)}: Roba una carta.","type_es":"Tierra","released":"2031-01-01"}]');
select prueba.ok('los símbolos pegados se separan', (select text_es = 'Infiltración {6}{W}{W}. {2}{g/w}, {10}, {W/B}, {CHAOS}, {u/p}: Roba una carta.' from public.oracles where name = 'Forest'));
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":null,"type_es":"Tierra básica — Bosque","released":"2032-01-01"}]');
select prueba.ok('el tipo cambia sin perder el texto', (select text_es like 'Infiltración%' and type_es = 'Tierra básica — Bosque' from public.oracles where name = 'Forest'));
update public.oracles set own_es = 'Traducción propia' where name = 'Forest';
update public.oracles set oracle_text = oracle_text, edhrec_rank = 7 where name = 'Forest';
select prueba.ok('la traducción propia se queda si el texto no cambia', (select own_es = 'Traducción propia' from public.oracles where name = 'Forest'));
begin;
update public.oracles set oracle_text = oracle_text || ' Draw a card.' where name = 'Forest';
select prueba.ok('y se quita si cambian las reglas, sin tocar el texto oficial', (select own_es is null and text_es like 'Infiltración%' from public.oracles where name = 'Forest'));
rollback;
select prueba.ok('líneas pegadas y números partidos', private.clean_symbols('Vacío. (Sin color.)Cuando entre, roba.Ciclo {1}2. {T}: Agrega {C}.{T}: Gira a S.H.I.E.L.D. y al Sr. Fantástico.') = E'Vacío. (Sin color.)\nCuando entre, roba.\nCiclo {12}. {T}: Agrega {C}.\n{T}: Gira a S.H.I.E.L.D. y al Sr. Fantástico.');
select prueba.ok('se cierran las exclamaciones que la fuente deja abiertas', private.clean_symbols(E'¡Enciende el motor (Si no tienes velocidad, empieza en 1.)\n1 | ¡Hay una trampa — Pierdes 3 vidas.\n¡Por Mirrodin\nVuela.') = E'¡Enciende el motor! (Si no tienes velocidad, empieza en 1.)\n1 | ¡Hay una trampa! — Pierdes 3 vidas.\n¡Por Mirrodin!\nVuela.');
select prueba.ok('también las del nombre de la carta, sin repetirlas', private.clean_symbols(private.name_mark('¡Sangre y fuego hace 8 puntos de daño. Exilia ¡Sangre y fuego!', '¡Sangre y fuego!')) = '¡Sangre y fuego! hace 8 puntos de daño. Exilia ¡Sangre y fuego!' and private.name_mark('¡Cuidado! Roba.', 'Bosque') = '¡Cuidado! Roba.' and private.name_mark('Roba.', null) = 'Roba.');
select prueba.ok('el recordatorio de la otra cara no es una regla', private.clean_symbols(E'Obtienen -2/-0.\nTierra\n{T}: Agrega {U}.\n//\nEntra girada.\n{T}: Agrega {U}.\nInstantáneo\n{1}{U}') = E'Obtienen -2/-0.\n//\nEntra girada.\n{T}: Agrega {U}.');
select prueba.ok('tipos repetidos de las cartas partidas', private.clean_type('Conjuro // Instantáneo // Conjuro // Instantáneo') = 'Conjuro // Instantáneo' and private.clean_type('Criatura — Elfo') = 'Criatura — Elfo');
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"G","type_es":null,"released":"2033-01-01"}]');
select public.ingest_es('bbb', '[{"collector_number":"1","name_es":"Bosque","oracle_id":"20000000-0000-0000-0000-000000000001","text_es":"Roba una carta. Franz","type_es":"Instantáneo // Gira el permanente objetivo.","released":"2033-01-01"}]');
select prueba.ok('no entran textos de una letra ni con los campos corridos', (select text_es like 'Infiltración%' and type_es = 'Tierra básica — Bosque' from public.oracles where name = 'Forest'));
select prueba.ok('se distingue el inglés del español', private.is_english('Vigilance', 'Vigilance (Attacking doesn''t cause this creature to tap.)') and private.is_english('{3}{G}: Return this card to your hand.', 'Otra cosa') and not private.is_english('Vigilancia, alcance.', 'Vigilance, reach') and not private.is_english('Roba dos cartas.', 'Draw two cards.') and not private.is_english('{T}', null));
update public.cards set type_line = 'Creature — Dragon', oracle_id = ('20000000-0000-0000-0000-00000000000' || collector_number)::uuid where set_code = 'aaa' and collector_number in ('1', '2');
update public.oracles set type_es = null, type_released = null where name = 'Forest';
select private.fill_types();
select prueba.ok('el tipo que falta se toma de otra carta con la misma línea', (select type_es = 'Criatura — Dragón' and type_released is null from public.oracles where name = 'Forest'));
\echo TODO CORRECTO
