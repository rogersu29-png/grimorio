-- La descarga entra como service_role y necesita estas dos funciones.
grant usage on schema private to service_role;
grant execute on function private.clean_symbols(text), private.is_english(text, text) to service_role;
revoke execute on function private.fill_types() from public;
update public.oracles set text_es = null, type_es = null, es_set = null, es_released = null, type_released = null where text_es is not null or type_es is not null;
update public.sets set es_synced_at = null, sync_failed_at = null, sync_error = null where not digital and total > 0;
