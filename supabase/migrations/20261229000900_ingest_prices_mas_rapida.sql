-- El planificador cree que la lista de precios es corta y la recorre entera por cada carta. Sin bucles anidados tarda menos de un segundo.
alter function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]) set enable_nestloop = off;
