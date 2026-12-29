-- Más defectos de origen: «{1}2» por «{12}», líneas pegadas («color.)Cuando») y, en las cartas de dos caras,
-- el recordatorio de la otra cara («Tierra / {T}: Agrega {W}.») metido entre las reglas.
create or replace function private.clean_symbols(t text) returns text language plpgsql immutable set search_path = '' as $$
declare r text := regexp_replace(replace(t, '{(}', '{('), '\{(\d+)\}(\d+)', '{\1\2}', 'g'); p text;
begin
  -- El reparto de símbolos es lo que más tarda: solo si hay alguno de varias letras.
  while r ~ '\{[^{}]*[^{}0-9][^{}]*[^{}]\}|\{[0-9(][^{}]*[^{}0-9]' loop
    p := r;
    r := regexp_replace(r, '\{(\d+|[WUBRGCXYZST]|\([^{}()]+\))(?=([WUBRGCXYZST]|\([^{}()]+\))+\})', '{\1}{', 'g');
    exit when r = p;
  end loop;
  r := regexp_replace(r, '\{\(([^{}()]+)\)\}', '{\1}', 'g');
  r := regexp_replace(r, '([.)])(?=[A-ZÁÉÍÓÚÑ¿¡][a-záéíóúñ])', E'\\1\n', 'g');
  r := regexp_replace(r, '\.(?=\{)', E'.\n', 'g');
  if r like E'%\n//\n%' then
    r := regexp_replace(r, '\n(Tierra|Conjuro|Instantáneo|Criatura|Artefacto|Encantamiento|Planeswalker)[^\n.:]*\n\{[^\n]*(?=\n//\n|$)', '', 'g');
  end if;
  return r;
end $$;

-- Las cartas partidas traen a veces los dos tipos en cada mitad.
create function private.clean_type(t text) returns text language sql immutable set search_path = '' as $$
  select case cardinality(string_to_array(t, ' // ')) when 4 then split_part(t, ' // ', 1) || ' // ' || split_part(t, ' // ', 2) when 3 then null else t end;
$$;
grant execute on function private.clean_type(text) to service_role;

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
        from jsonb_to_recordset(p) x(oracle_id uuid, text_es text, released date) where x.oracle_id is not null and x.text_es <> '' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and (o.es_released is null or r.released >= o.es_released)
    and regexp_replace(r.t, '\{[^{}]*\}', '', 'g') !~ '[{}]' and not private.is_english(r.t, o.oracle_text);
  update public.oracles o set type_es = r.t, type_released = r.released
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_type(x.type_es) t from jsonb_to_recordset(p) x(oracle_id uuid, type_es text, released date)
        where x.oracle_id is not null and x.type_es <> '' and x.type_es !~ '\m(Creature|Instant|Sorcery|Enchantment|Artifact|Land|Legendary|Basic|Snow|Token)\M' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and r.t is not null and (o.type_released is null or r.released > o.type_released);
  return n;
end $$;

-- También cuando al tipo impreso le faltan palabras porque las reglas lo ampliaron después («Planeswalker — Ajani», ahora legendario).
create or replace function private.fill_types() returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  with line as (select distinct on (oracle_id) oracle_id, type_line from public.cards where oracle_id is not null and type_line is not null order by oracle_id, id),
  pairs as (select l.type_line, regexp_replace(o.type_es, '\s+[-–—]\s+', ' — ', 'g') type_es, count(*) c
            from public.oracles o join line l using (oracle_id)
            where o.type_released >= '2008-01-01' and cardinality(string_to_array(o.type_es, ' ')) >= cardinality(string_to_array(l.type_line, ' ')) group by 1, 2),
  best as (select distinct on (type_line) type_line, type_es, c, sum(c) over (partition by type_line) total from pairs order by type_line, c desc, type_es)
  update public.oracles o set type_es = b.type_es
  from line l join best b using (type_line)
  where l.oracle_id = o.oracle_id and b.c >= 0.8 * b.total and o.type_es is distinct from b.type_es
    and (o.type_released is null or cardinality(string_to_array(o.type_es, ' ')) < cardinality(string_to_array(l.type_line, ' ')));
  get diagnostics n = row_count;
  return n;
end $$;

-- Lo ya descargado se arregla sin volver a leerlo, salvo los símbolos rotos.
update public.oracles set text_es = private.clean_symbols(text_es)
where text_es ~ '\}[0-9]|\.\{|[.)][A-ZÁÉÍÓÚÑ¿¡][a-záéíóúñ]' or (text_es like E'%\n//\n%' and text_es ~ '\n(Tierra|Conjuro|Instantáneo|Criatura|Artefacto|Encantamiento|Planeswalker)[^\n.:]*\n\{');
update public.oracles set type_es = private.clean_type(type_es) where type_es like '% // % // %';
update public.oracles set type_released = null where type_es is null;
with rotas as (update public.oracles set text_es = null, es_set = null, es_released = null where regexp_replace(text_es, '\{[^{}]*\}', '', 'g') ~ '[{}]' returning oracle_id)
update public.sets set es_synced_at = null where code in (select c.set_code from public.cards c join rotas using (oracle_id)) and not digital;
