-- La fuente quita el «!» de cierre de los textos en español («¡Enciende el motor (Si no tienes…»). Se pone al leerlos:
-- antes de un paréntesis, una raya o el fin de la línea y, si va en mitad de una frase, cuando es el nombre de la carta.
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
  if r like '%¡%' then r := regexp_replace(r, '(¡[^¡!.(—\n]*[^¡!.(—\s])(?=\s*(\(|—|\n|$))', '\1!', 'g'); end if;
  return r;
end $$;

create function private.name_mark(t text, name text) returns text language sql immutable set search_path = '' as $$
  select case when name like '%¡%!%' then replace(replace(t, name, translate(name, '!', '')), translate(name, '!', ''), name) else t end;
$$;
grant execute on function private.name_mark(text, text) to service_role;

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
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_symbols(private.name_mark(x.text_es, x.name_es)) t
        from jsonb_to_recordset(p) x(oracle_id uuid, name_es text, text_es text, type_es text, released date)
        where x.oracle_id is not null and x.text_es ~ '[[:alpha:]]{3}' and coalesce(x.type_es, '') !~ '\.' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and (o.es_released is null or r.released >= o.es_released)
    and regexp_replace(r.t, '\{[^{}]*\}', '', 'g') !~ '[{}]' and not private.is_english(r.t, o.oracle_text);
  update public.oracles o set type_es = r.t, type_released = r.released
  from (select distinct on (x.oracle_id) x.oracle_id, x.released, private.clean_type(x.type_es) t from jsonb_to_recordset(p) x(oracle_id uuid, type_es text, released date)
        where x.oracle_id is not null and x.type_es <> '' and x.type_es !~ '\.|\m(Creature|Instant|Sorcery|Enchantment|Artifact|Land|Legendary|Basic|Snow|Token)\M' order by x.oracle_id) r
  where o.oracle_id = r.oracle_id and r.t is not null and (o.type_released is null or r.released > o.type_released);
  return n;
end $$;

-- Lo ya descargado se arregla sin volver a leerlo.
update public.oracles o set text_es = private.clean_symbols(private.name_mark(o.text_es, n.name_es))
from (select distinct on (oracle_id) oracle_id, name_es from public.cards where oracle_id is not null order by oracle_id, (name_es like '%¡%!%') desc nulls last) n
where n.oracle_id = o.oracle_id and o.text_es like '%¡%' and o.text_es is distinct from private.clean_symbols(private.name_mark(o.text_es, n.name_es));
