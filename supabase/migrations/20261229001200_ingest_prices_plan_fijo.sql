-- Cada parte se planifica con su tamaño real. Con partes de 4.000 productos tarda menos de un segundo.
alter function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]) reset enable_nestloop;
alter function public.ingest_prices(date, integer, integer, integer[], integer[], integer[]) set plan_cache_mode = force_custom_plan;
