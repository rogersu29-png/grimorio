-- Mercado: «desde» y media, seguimiento, avisos y separación entre cuentas. Va después de archivista.sql.
reset role;
grant usage on schema prueba to anon, service_role;
insert into auth.users values ('00000000-0000-0000-0000-000000000011'), ('00000000-0000-0000-0000-000000000012');
insert into public.sets (code, name, set_type) values ('mer', 'Mercado', 'expansion');
insert into public.cards (id, set_code, collector_number, sort_key, name, name_es, rarity, finishes, cardmarket_id) values
 ('70000000-0000-0000-0000-000000000001', 'mer', '1', '000001-', 'Opt', 'Optar', 'common', '{nonfoil,foil}', 901),
 ('70000000-0000-0000-0000-000000000002', 'mer', '2', '000002-', 'Adopt a Beast', null, 'common', '{nonfoil}', 902),
 ('70000000-0000-0000-0000-000000000003', 'mer', '3', '000003-', 'Optical Dragon', null, 'mythic', '{foil}', 903),
 ('70000000-0000-0000-0000-000000000004', 'mer', '4', '000004-', 'Sin número', null, 'rare', '{nonfoil}', null),
 ('70000000-0000-0000-0000-000000000005', 'mer', '5', '000005-', 'Grabada', null, 'rare', '{etched}', 905);
update public.cards set search = lower(extensions.unaccent(name || ' ' || coalesce(name_es, ''))) where set_code = 'mer';
create temp table hoy_m as select max(day) + 1 as d from public.price_readings; grant select on hoy_m to authenticated, service_role;
create function prueba.dia(n int, t1 int, t2 int, f3 int) returns void language plpgsql as $$
declare x date := (select d from hoy_m) + n;
begin perform set_config('prueba.hoy', x::text, false); perform prueba.lee(x, '{901,902,903,905}', array[t1, t2, 0, 700], array[t1 * 2, 0, f3, 0]); end $$;
select prueba.dia(0, 100, 500, 2000);

-- «Desde» y media
select prueba.ok('falta todo lo del día siguiente', (select prices and quotes from public.price_work((select d + 1 from hoy_m))));
select prueba.ok('los precios de hoy están y las ofertas no', (select not prices and quotes from public.price_work((select d from hoy_m))));
select prueba.ok('se guardan cuatro cartas', public.ingest_quotes(900, 910, '{901,902,903,905}', '{60,300,0,650}', '{150,999,1500,0}', '{95,480,0,690}', '{210,0,1900,0}') = 4);
select prueba.ok('normal y foil no se mezclan', (select (low, low_foil, avg30, avg30_foil) = (60, 150, 95, 210) from public.card_quotes where card_id = '70000000-0000-0000-0000-000000000001'));
select prueba.ok('una carta que no existe en foil no recibe oferta foil', (select low = 300 and low_foil is null from public.card_quotes where card_id = '70000000-0000-0000-0000-000000000002'));
select prueba.ok('una carta solo foil no tiene oferta normal', (select low is null and low_foil = 1500 and avg30_foil = 1900 from public.card_quotes where card_id = '70000000-0000-0000-0000-000000000003'));
select prueba.ok('si solo existe en un acabado especial, el precio del producto es el suyo', (select low is null and low_foil = 650 and avg30_foil = 690 from public.card_quotes where card_id = '70000000-0000-0000-0000-000000000005'));
select prueba.ok('repetir la misma parte no escribe nada', public.ingest_quotes(900, 910, '{901,902,903,905}', '{60,300,0,650}', '{150,999,1500,0}', '{95,480,0,690}', '{210,0,1900,0}') = 0);
select public.ingest_quotes(900, 910, '{901,903,905}', '{60,0,650}', '{150,1500,0}', '{95,0,690}', '{210,1900,0}');
select prueba.ok('lo que deja de tener ofertas se queda vacío, no con el último dato', (select low is null and avg30 is null from public.card_quotes where card_id = '70000000-0000-0000-0000-000000000002'));
select public.finish_quotes((select d from hoy_m));
select prueba.ok('y el día queda completo', (select not prices and not quotes from public.price_work((select d from hoy_m))));

-- Buscador: la que se llama justo así va delante, en español y en inglés
select prueba.ok('buscar «opt» pone Opt primero y luego las que empiezan igual', (select array_agg(name) = '{Opt,Optical Dragon,Adopt a Beast}' from (select name from public.search_cards('opt', 250)) x));
select prueba.ok('también por el nombre en español', (select name = 'Opt' from public.search_cards('OPTAR') limit 1));

-- Seguimiento
select set_config('request.uid', '00000000-0000-0000-0000-000000000011', false);
set role authenticated;
insert into public.price_follows (card_id, finish, target) values ('70000000-0000-0000-0000-000000000001', 'nonfoil', 0.80), ('70000000-0000-0000-0000-000000000002', 'nonfoil', 6);
insert into public.price_follows (card_id, finish, direction, target) values ('70000000-0000-0000-0000-000000000001', 'foil', 'up', 3);
insert into public.price_follows (card_id, finish) values ('70000000-0000-0000-0000-000000000003', 'foil');
select prueba.ok('si ya cumple al ponerlo, consta y no avisa', (select hit_price = 5 and seen and hit_day = (select d from hoy_m) from public.price_follows where target = 6));
select prueba.ok('los demás esperan', (select count(*) = 3 from public.price_follows where hit_day is null));
select prueba.ok('no se sigue un acabado que no existe', prueba.falla($q$insert into public.price_follows (card_id, finish) values ('70000000-0000-0000-0000-000000000002', 'foil')$q$, 'no existe en ese acabado'));
select prueba.ok('ni dos veces lo mismo', prueba.falla($q$insert into public.price_follows (card_id, finish) values ('70000000-0000-0000-0000-000000000003', 'foil')$q$, 'duplicate'));
select prueba.ok('ni con un precio imposible', prueba.falla($q$update public.price_follows set target = 0$q$, 'check constraint'));
select prueba.ok('el aviso no se puede escribir a mano', prueba.falla($q$update public.price_follows set hit_price = 1$q$, 'permission denied') and prueba.falla($q$insert into public.price_follows (card_id, finish, hit_day) values ('70000000-0000-0000-0000-000000000005', 'etched', '2027-01-01')$q$, 'permission denied'));
reset role;
select prueba.dia(1, 80, 700, 2000);
set role authenticated;
select prueba.ok('avisa al llegar justo al precio', (select hit_price = 0.80 and not seen and hit_day = (select d + 1 from hoy_m) from public.price_follows where target = 0.80));
select prueba.ok('la foil va por su lado', (select hit_day is null from public.price_follows where finish = 'foil' and target = 3));
select prueba.ok('la que ya se había visto y se aleja queda lista para otra vez', (select hit_day is null from public.price_follows where target = 6));
select prueba.ok('hay cambio de precio aunque no se tenga la carta', (select prev_eur = 1 from public.price_changes() where card_id = '70000000-0000-0000-0000-000000000001'));
reset role;
select prueba.dia(2, 160, 550, 2000);
set role authenticated;
select prueba.ok('un aviso sin ver no se pierde aunque el precio se aleje', (select hit_price = 0.80 and not seen from public.price_follows where target = 0.80));
select prueba.ok('avisa también al subir', (select hit_price = 3.20 and not seen from public.price_follows where target = 3));
select prueba.ok('y otra vez a la que volvió a bajar', (select hit_price = 5.50 and not seen from public.price_follows where target = 6));
update public.price_follows set seen = true;
select prueba.ok('marcar como visto no borra el aviso', (select count(*) = 3 from public.price_follows where hit_day is not null and seen));
update public.price_follows set target = 1 where target = 0.80;
select prueba.ok('cambiar el precio empieza de cero', (select hit_day is null from public.price_follows where target = 1));
reset role;
-- Cardmarket deja de dar el precio: el último conocido no avisa
select set_config('prueba.hoy', ((select d from hoy_m) + 3)::text, false);
select prueba.lee((select d + 3 from hoy_m), '{902,903}', '{550,0}', '{0,2000}');
set role authenticated;
update public.price_follows set target = 5 where target = 1;
select prueba.ok('un precio antiguo no avisa', (select hit_day is null from public.price_follows where target = 5));
-- Otra cuenta
select set_config('request.uid', '00000000-0000-0000-0000-000000000012', false);
delete from public.price_follows; update public.price_follows set target = 9;
select prueba.ok('otra cuenta no ve el seguimiento', (select count(*) = 0 from public.price_follows));
reset role;
select prueba.ok('ni lo cambia ni lo borra', (select count(*) = 4 and count(*) filter (where target = 9) = 0 from public.price_follows));
set role anon;
select prueba.ok('sin sesión no se ve nada', prueba.falla('select * from public.price_follows', 'permission denied') and prueba.falla('select * from public.card_quotes', 'permission denied'));
reset role; set role authenticated;
select prueba.ok('nadie puede escribir precios', prueba.falla($q$insert into public.card_quotes (card_id, low) values ('70000000-0000-0000-0000-000000000004', 1)$q$, 'permission denied') and prueba.falla($q$select public.ingest_quotes(1, 2, '{}', '{}', '{}', '{}', '{}')$q$, 'permission denied'));
reset role;
-- La descarga entra con el papel de servicio
set role service_role;
select prueba.ok('la descarga puede guardar', public.ingest_quotes(900, 910, '{901}', '{70}', '{160}', '{95}', '{210}') >= 1);
select public.finish_quotes((select d + 3 from hoy_m));
reset role;
-- Compactar: las que se siguen conservan el detalle diario
select set_config('prueba.hoy', ((select d from hoy_m) + 90)::text, false);
select private.compact_prices();
select prueba.ok('una carta que se sigue guarda cada día', (select count(*) >= 3 from public.card_prices p join public.cards c on c.n = p.card where c.cardmarket_id = 901));
do $$ begin raise notice 'TODO CORRECTO (mercado)'; end $$;
