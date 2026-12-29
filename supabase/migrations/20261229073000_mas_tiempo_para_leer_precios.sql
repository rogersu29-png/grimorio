-- La madrugada del 29 dic, cerrar la lectura pasó de 8 s justo después de actualizar 30.000 cartas y hubo que repetirla una hora más tarde.
-- Solo afecta a estas dos tareas internas; la app sigue con su límite de 8 s.
alter function public.finish_prices(date, timestamptz) set statement_timeout = '60s';
alter function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]) set statement_timeout = '30s';
