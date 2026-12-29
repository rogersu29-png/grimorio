-- Texto de reglas y tipo en español: los que vienen impresos en la edición española más reciente de cada carta. es_set dice cuál.
alter table public.oracles add column text_es text, add column type_es text, add column es_set text, add column es_released date;

create or replace function public.ingest_es(p_set text, p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.cards c set name_es = r.name_es, id_es = r.id_es,
    search = lower(extensions.unaccent(c.name || coalesce(' ' || r.name_es, '')))
  from jsonb_to_recordset(p) r(collector_number text, name_es text, id_es uuid)
  where c.set_code = p_set and c.collector_number = r.collector_number;
  get diagnostics n = row_count;
  -- Un texto igual al inglés no es una traducción.
  update public.oracles o set text_es = r.text_es, type_es = r.type_es, es_set = p_set, es_released = r.released
  from (select distinct on (x.oracle_id) x.* from jsonb_to_recordset(p) x(oracle_id uuid, text_es text, type_es text, released date)
        where x.oracle_id is not null and coalesce(x.text_es, x.type_es) is not null order by x.oracle_id, (x.text_es is null), (x.type_es is null)) r
  where o.oracle_id = r.oracle_id and (o.es_released is null or r.released >= o.es_released)
    and r.text_es is distinct from o.oracle_text and (r.text_es is not null or coalesce(o.oracle_text, '') = '');
  return n;
end $$;

-- Volver a leer las expansiones en español para llenar los textos.
update public.sets set es_synced_at = null where not digital and total > 0;
