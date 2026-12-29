-- Portal: suben, bajan y al azar, titulares, torneos y permisos. Va después de copias.sql.
reset role;
insert into public.sets (code, name, set_type) values ('pra', 'Portal A', 'expansion'), ('prb', 'Portal B', 'expansion'), ('lea', 'Alfa', 'core') on conflict do nothing;
insert into public.cards (id, oracle_id, set_code, collector_number, sort_key, name, rarity, finishes, cardmarket_id)
select ('80000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, null, case when i = 7 then 'lea' when i in (2, 8, 9) then 'prb' else 'pra' end, i::text, lpad(i::text, 6, '0') || '-', 'Portal ' || i, 'rare', case when i = 6 then '{foil}' else '{nonfoil}' end::text[], 800 + i from generate_series(1, 12) i;
-- La 1 y la 2 son la misma carta en dos expansiones.
insert into public.oracles (oracle_id, name) values ('81000000-0000-0000-0000-000000000001', 'Portal 1');
update public.cards set oracle_id = '81000000-0000-0000-0000-000000000001' where cardmarket_id in (801, 802);
create temp table hoy_p as select max(day) + 1 as d from public.price_readings;
create function prueba.portal(n int, t int[]) returns void language plpgsql as $$
declare x date := (select d from hoy_p) + n; begin perform set_config('prueba.hoy', x::text, false); perform prueba.lee(x, '{801,802,803,804,805,806,807,808,809,810,811,812}', t, array_fill(0, '{12}')); end $$;
select prueba.portal(0, '{1000,1000,1000,1000,300,1000,1000,1000,1000,1000,1000,1000}');
select public.finish_quotes((select d from hoy_p));
select prueba.ok('portal: sin una lectura de hace una semana no calcula nada', private.refresh_movers() = 0);
--                                       1    2    3    4   5    6    7    8   9    10   11   12
select prueba.portal(7, '{1500,1300,1400,1200,450,2000,3000,700,1010,1900,800,1000}');
select prueba.ok('portal: espera a que estén también las ofertas del día', private.refresh_movers() = 0);
-- Desde y media: la 10 sube con una oferta suelta de 1 € y no cuenta.
select public.ingest_quotes(800, 813, '{801,802,803,804,805,806,807,808,809,810,811,812}', '{1200,1100,1200,1000,400,1800,2500,600,900,100,700,900}', array_fill(0, '{12}'), '{1200,1100,1200,1100,400,1500,2000,900,1000,1500,950,1000}', array_fill(0, '{12}'));
select public.finish_quotes((select d + 7 from hoy_p));
select prueba.ok('portal: calcula al llegar precios y ofertas', private.refresh_movers() > 0);
create temp table pm as select m.kind, m.pos, c.cardmarket_id - 800 as c, m.price, m.prev, m.day, m.prev_day from public.market_movers m join public.cards c on c.id = m.card_id;
select prueba.ok('portal: suben por orden, una versión por carta y dos por expansión', (select array_agg(c order by pos) from pm where kind = 'up') = '{1,3}');
select prueba.ok('portal: bajan por orden', (select array_agg(c order by pos) from pm where kind = 'down') = '{8,11}');
select prueba.ok('portal: guarda el precio de ahora y el de hace siete días', (select price = 15 and prev = 10 and day - prev_day = 7 from pm where kind = 'up' and pos = 1));
select prueba.ok('portal: fuera las de menos de 5 €, las solo foil, Alfa y las de una oferta suelta', (select count(*) = 0 from pm where c in (5, 6, 7, 10)));
select prueba.ok('portal: al azar no repite carta', (select count(*) = count(distinct case when c = 2 then 1 else c end) and count(*) >= 6 from pm where kind = 'random'));
select prueba.ok('portal: repetir el mismo día no hace nada', private.refresh_movers() = 0);
-- Al día siguiente solo sube una: la fila que sobra se queda con la fecha vieja.
select prueba.portal(14, '{1500,1300,1700,1200,450,2000,3000,700,1010,1900,800,1000}');
select public.finish_quotes((select d + 14 from hoy_p)), private.refresh_movers();
select prueba.ok('portal: las filas que sobran no llevan la fecha del día', (select count(*) = 1 from public.market_movers where kind = 'up' and day = (select d + 14 from hoy_p)) and (select count(*) = 2 from public.market_movers where kind = 'up'));

-- Titulares
set role service_role;
select prueba.ok('portal: entran los titulares', public.ingest_news('godcards', '[{"title":"Uno nuevo","url":"https://godcards.es/a/","rumor":true,"published_at":"2026-12-01T10:00:00Z"},{"title":"Otro más","url":"https://godcards.es/b/","published_at":"2026-12-02T10:00:00Z"},{"title":"Del futuro","url":"https://godcards.es/c/","published_at":"2999-01-01T10:00:00Z"}]') = 2);
select prueba.ok('portal: repetirlos no los duplica', public.ingest_news('godcards', '[{"title":"Uno nuevo","url":"https://godcards.es/a/","rumor":true,"published_at":"2026-12-01T10:00:00Z"}]') = 0);
select prueba.ok('portal: si cambian el título, se corrige', public.ingest_news('godcards', '[{"title":"Uno corregido","url":"https://godcards.es/a/","rumor":false,"published_at":"2026-12-01T10:00:00Z"}]') = 1);
select prueba.ok('portal: y queda el nuevo', (select title = 'Uno corregido' and not rumor from public.news where url = 'https://godcards.es/a/'));
select prueba.ok('portal: no entra un enlace a otra página', prueba.falla($q$select public.ingest_news('godcards', '[{"title":"Malo","url":"https://godcards.es.otra.com/","published_at":"2026-12-01T10:00:00Z"}]')$q$, 'check constraint'));
select prueba.ok('portal: ni uno que ejecute algo', prueba.falla($q$select public.ingest_news('godcards', '[{"title":"Malo","url":"javascript:alert(1)","published_at":"2026-12-01T10:00:00Z"}]')$q$, 'check constraint'));
reset role;

-- Permisos
select set_config('request.uid', '00000000-0000-0000-0000-000000000011', false);
set role authenticated;
select prueba.ok('portal: con sesión se lee todo', (select count(*) > 0 from public.market_movers) and (select count(*) = 2 from public.news) and (select count(*) = 5 from public.events));
select prueba.ok('portal: pero no se escribe', prueba.falla($q$insert into public.news (source, title, url, published_at) values ('godcards', 'Mío', 'https://godcards.es/z/', now())$q$, 'permission denied') and prueba.falla($q$update public.events set url = 'https://otra.com'$q$, 'permission denied') and prueba.falla($q$update public.market_movers set price = 1$q$, 'permission denied'));
select prueba.ok('portal: ni se lanzan las tareas', prueba.falla($q$select public.ingest_news('godcards', '[]')$q$, 'permission denied') and prueba.falla($q$select private.refresh_movers()$q$, 'permission denied'));
reset role; set role anon;
select prueba.ok('portal: sin sesión no se ve nada', prueba.falla($q$select * from public.news$q$, 'permission denied') and prueba.falla($q$select * from public.events$q$, 'permission denied') and prueba.falla($q$select * from public.market_movers$q$, 'permission denied'));
reset role;
