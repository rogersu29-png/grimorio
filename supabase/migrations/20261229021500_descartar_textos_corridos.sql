-- Tierras básicas con solo «G» como texto, y cartas partidas con los campos corridos (se notan porque el tipo lleva una frase con punto).
create or replace function public.ingest_es(p_set text, p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.cards c set name_es = r.name_es, id_es = r.id_es,
    search = lower(extensions.unaccent(c.name || coalesce(' ' || r.name_es, '')))
  from jsonb_to_recordset(p) r(collector_number text, name_es text, id_es uuid)
  where c.set_code = p_set and c.collector_number = r.collector_number;
  get diagnostics n = row_count;
  -- Con una llave suelta el símbolo está roto: mejor otra edición, o el inglés.
  update public.oracles o set text_es = r.t, es_set = p_set, es_released = r.released
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_symbols(x.text_es) t
        from jsonb_to_recordset(p) x(oracle_id uuid, text_es text, type_es text, released date)
        where x.oracle_id is not null and x.text_es ~ '[[:alpha:]]{3}' and coalesce(x.type_es, '') !~ '\.' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and (o.es_released is null or r.released >= o.es_released)
    and regexp_replace(r.t, '\{[^{}]*\}', '', 'g') !~ '[{}]' and not private.is_english(r.t, o.oracle_text);
  update public.oracles o set type_es = r.t, type_released = r.released
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_type(x.type_es) t from jsonb_to_recordset(p) x(oracle_id uuid, type_es text, released date)
        where x.oracle_id is not null and x.type_es <> '' and x.type_es !~ '\.|\m(Creature|Instant|Sorcery|Enchantment|Artifact|Land|Legendary|Basic|Snow|Token)\M' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and r.t is not null and (o.type_released is null or r.released > o.type_released);
  return n;
end $$;

update public.oracles set text_es = null, es_set = null, es_released = null where text_es !~ '[[:alpha:]]{3}' or type_es ~ '\.';
update public.oracles set type_es = null, type_released = null where type_es ~ '\.';
select private.fill_types();
