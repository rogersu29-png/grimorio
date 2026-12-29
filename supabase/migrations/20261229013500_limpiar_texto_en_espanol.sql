-- Dos defectos de origen: símbolos pegados («{6WW}», «{2(g/w)}») y ediciones con el inglés en el sitio del español.
-- El tipo va aparte del texto: las ediciones nuevas traen el texto pero casi nunca el tipo.
alter table public.oracles add column type_released date;

create function private.clean_symbols(t text) returns text language plpgsql immutable set search_path = '' as $$
declare r text := replace(t, '{(}', '{('); p text;
begin
  loop
    p := r;
    r := regexp_replace(r, '\{(\d+|[WUBRGCXYZST]|\([^{}()]+\))(?=([WUBRGCXYZST]|\([^{}()]+\))+\})', '{\1}{', 'g');
    exit when r = p;
  end loop;
  return regexp_replace(r, '\{\(([^{}()]+)\)\}', '{\1}', 'g');
end $$;

-- Inglés si dice lo mismo que el original (sin aclaraciones ni símbolos) o si tiene más palabras corrientes inglesas que españolas.
create function private.is_english(t text, original text) returns boolean language sql immutable set search_path = '' as $$
  with l as (select regexp_replace(lower(regexp_replace(t, '\([^)]*\)|\{[^}]*\}', '', 'g')), '[^a-záéíóúñü]', '', 'g') a,
                    regexp_replace(lower(regexp_replace(original, '\([^)]*\)|\{[^}]*\}', '', 'g')), '[^a-záéíóúñü]', '', 'g') b)
  select coalesce(a <> '' and a = b, false)
    or (select count(*) from regexp_matches(lower(t), '\m(the|of|your|this|you|when|whenever|with|from|and|or|to|target|creature|card|each|flying|add|put|gets|is|enters)\M', 'g'))
     > (select count(*) from regexp_matches(lower(t), '\m(el|la|los|las|de|del|tu|que|una|un|esta|este|con|cuando|siempre|por|y|al|en|criatura|carta|vuela|agrega|gana|obtiene|cada|si|su|se)\M', 'g'))
  from l;
$$;

create or replace function public.ingest_es(p_set text, p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.cards c set name_es = r.name_es, id_es = r.id_es,
    search = lower(extensions.unaccent(c.name || coalesce(' ' || r.name_es, '')))
  from jsonb_to_recordset(p) r(collector_number text, name_es text, id_es uuid)
  where c.set_code = p_set and c.collector_number = r.collector_number;
  get diagnostics n = row_count;
  update public.oracles o set text_es = r.t, es_set = p_set, es_released = r.released
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_symbols(x.text_es) t
        from jsonb_to_recordset(p) x(oracle_id uuid, text_es text, released date) where x.oracle_id is not null and x.text_es <> '' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and (o.es_released is null or r.released >= o.es_released) and not private.is_english(r.t, o.oracle_text);
  update public.oracles o set type_es = r.type_es, type_released = r.released
  from (select distinct on (x.oracle_id) x.* from jsonb_to_recordset(p) x(oracle_id uuid, type_es text, released date)
        where x.oracle_id is not null and x.type_es <> '' and x.type_es !~ '\m(Creature|Instant|Sorcery|Enchantment|Artifact|Land|Legendary|Basic|Snow|Token)\M' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and (o.type_released is null or r.released >= o.type_released);
  return n;
end $$;

-- Las cartas sin tipo impreso en español toman el oficial de otras con exactamente la misma línea de tipo, si casi todas coinciden.
-- Se reconocen porque type_released queda vacío. No se usan ediciones antiguas ni tipos a los que les falten palabras (cambios de reglas).
create function private.fill_types() returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  with line as (select distinct on (oracle_id) oracle_id, type_line from public.cards where oracle_id is not null and type_line is not null order by oracle_id, id),
  pairs as (select l.type_line, regexp_replace(o.type_es, '\s+[-–—]\s+', ' — ', 'g') type_es, count(*) c
            from public.oracles o join line l using (oracle_id) where o.type_released >= '2008-01-01' group by 1, 2),
  best as (select distinct on (type_line) type_line, type_es, c, sum(c) over (partition by type_line) total from pairs
           where cardinality(string_to_array(type_es, ' ')) >= cardinality(string_to_array(type_line, ' ')) order by type_line, c desc, type_es)
  update public.oracles o set type_es = b.type_es
  from line l join best b using (type_line)
  where l.oracle_id = o.oracle_id and o.type_released is null and b.c >= 0.8 * b.total and o.type_es is distinct from b.type_es;
  get diagnostics n = row_count;
  return n;
end $$;
select cron.schedule('grimorio-tipos', '25 4 * * *', 'select private.fill_types()');

update public.oracles set text_es = null, type_es = null, es_set = null, es_released = null where text_es is not null or type_es is not null;
update public.sets set es_synced_at = null where not digital and total > 0;
