-- Nombres en español tomados de otra edición y foils que comparten producto. Va al final.
reset role;
insert into public.sets (code, name, set_type, released_at) values ('nes', 'Con español', 'expansion', '2020-01-01'), ('nev', 'Español más viejo', 'expansion', '2010-01-01'), ('npr', 'Promos', 'promo', '2021-01-01'), ('nar', 'Arte', 'memorabilia', '2020-01-01');
insert into public.oracles (oracle_id, name) select ('9b000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'Prueba ' || n from unnest('{1,4,5,6,8,10}'::int[]) n;
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, name, name_es, id_es, rarity, finishes, cardmarket_id, search) values
 ('9a000000-0000-0000-0000-000000000001', '9b000000-0000-0000-0000-000000000001', 'nes', '1', '000001-', 'Island Fox', 'Zorro isleño', gen_random_uuid(), 'common', '{nonfoil}', 9001, 'island fox zorro isleno'),
 ('9a000000-0000-0000-0000-000000000002', '9b000000-0000-0000-0000-000000000001', 'nev', '1', '000001-', 'Island Fox', 'Zorro de la isla', gen_random_uuid(), 'common', '{nonfoil}', 9002, 'island fox zorro de la isla'),
 ('9a000000-0000-0000-0000-000000000003', '9b000000-0000-0000-0000-000000000001', 'npr', '1', '000001-', 'Island Fox', null, null, 'rare', '{nonfoil}', 9003, 'island fox'),
 ('9a000000-0000-0000-0000-000000000004', '9b000000-0000-0000-0000-000000000004', 'nar', '1', '000001-', 'Island Fox // Island Fox', null, null, 'common', '{nonfoil}', null, 'island fox // island fox'),
 ('9a000000-0000-0000-0000-000000000005', '9b000000-0000-0000-0000-000000000005', 'npr', '2', '000002-', 'Never Printed', null, null, 'rare', '{nonfoil}', 9005, 'never printed'),
 ('9a000000-0000-0000-0000-000000000006', '9b000000-0000-0000-0000-000000000006', 'nes', '6', '000006-', 'Bird', 'Ave', gen_random_uuid(), 'rare', '{nonfoil}', 9006, 'bird ave'),
 ('9a000000-0000-0000-0000-000000000007', '9b000000-0000-0000-0000-000000000006', 'nes', '6★', '000006-★', 'Bird', 'Ave', null, 'rare', '{foil}', null, 'bird ave'),
 ('9a000000-0000-0000-0000-000000000008', '9b000000-0000-0000-0000-000000000008', 'nes', '8', '000008-', 'Fish', 'Pez', gen_random_uuid(), 'rare', '{nonfoil,foil}', 9008, 'fish pez'),
 ('9a000000-0000-0000-0000-000000000009', '9b000000-0000-0000-0000-000000000008', 'nes', '8★', '000008-★', 'Fish', 'Pez', null, 'rare', '{foil}', null, 'fish pez'),
 ('9a000000-0000-0000-0000-000000000010', '9b000000-0000-0000-0000-000000000010', 'nes', '9', '000009-', 'Ox', 'Buey', gen_random_uuid(), 'rare', '{nonfoil}', 9010, 'ox buey'),
 ('9a000000-0000-0000-0000-000000000011', '9b000000-0000-0000-0000-000000000010', 'nes', '9★', '000009-★', 'Ox', 'Buey', null, 'rare', '{foil}', null, 'ox buey');
select private.fill_names();
create function prueba.carta(p_n int) returns public.cards language sql as $$ select c.* from public.cards c where id = ('9a000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid $$;
select prueba.ok('nombres: la promo toma el de la edición española más nueva', (prueba.carta(3)).name_es = 'Zorro isleño');
select prueba.ok('nombres: y se encuentra por él', (prueba.carta(3)).search = 'island fox zorro isleno');
select prueba.ok('nombres: sigue sin imagen española', (prueba.carta(3)).id_es is null);
select prueba.ok('nombres: lo impreso en español no se toca', (prueba.carta(2)).name_es = 'Zorro de la isla');
select prueba.ok('nombres: la carta de arte repite el nombre', (prueba.carta(4)).name_es = 'Zorro isleño // Zorro isleño');
select prueba.ok('nombres: lo que nunca salió en español se queda en inglés', (prueba.carta(5)).name_es is null);
select prueba.ok('nombres: repetirlo no cambia nada', private.fill_names() = 0);

select prueba.ok('foils: se enlazan las dos que no tienen foil propio', private.link_foils() = 2);
select prueba.ok('foils: con el producto de la normal', (prueba.carta(7)).cardmarket_id = 9006 and (prueba.carta(7)).market_shared);
select prueba.ok('foils: si la normal ya existe en foil, no', (prueba.carta(9)).cardmarket_id is null);
select prueba.ok('foils: repetirlo no cambia nada', private.link_foils() = 0);
update public.cards set cardmarket_id = null where id = '9a000000-0000-0000-0000-000000000007';
select prueba.ok('foils: la descarga diaria no borra el enlace', (prueba.carta(7)).cardmarket_id = 9006);
create temp table dia_n as select max(day) + 1 as d from public.price_readings;
select set_config('prueba.hoy', (select d::text from dia_n), false);
select public.ingest_prices((select d from dia_n), 9000, 9100, '{9006,9010}', '{844,300}', '{2500,0}');
select public.ingest_quotes(9000, 9100, '{9006,9010}', '{700,250}', '{2000,0}', '{800,280}', '{2400,0}');
select prueba.ok('foils: toma el precio foil', (prueba.carta(7)).eur_foil = 25 and (prueba.carta(7)).eur is null and (prueba.carta(6)).eur = 8.44);
select prueba.ok('foils: y su oferta y su media', (select low is null and low_foil = 2000 and avg30_foil = 2400 from public.card_quotes where card_id = '9a000000-0000-0000-0000-000000000007'));
select prueba.ok('foils: sin precio foil no hereda el normal', (prueba.carta(11)).eur_foil is null and (prueba.carta(10)).eur = 3 and not exists (select 1 from public.card_quotes where card_id = '9a000000-0000-0000-0000-000000000011' and coalesce(low_foil, avg30_foil) is not null));
update public.cards set cardmarket_id = 9777 where id = '9a000000-0000-0000-0000-000000000007';
select prueba.ok('foils: si llega su producto propio, manda ese', (prueba.carta(7)).cardmarket_id = 9777 and not (prueba.carta(7)).market_shared);
select prueba.ok('nombres y foils: nadie los puede lanzar desde la app', not has_function_privilege('authenticated', 'private.fill_names(integer)', 'execute') and not has_function_privilege('authenticated', 'private.link_foils()', 'execute'));
