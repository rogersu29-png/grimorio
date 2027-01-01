-- De casi todas las cartas antiguas no hay imagen en español: Scryfall da la inglesa con un cartel encima («Localized Image Not Available»).
-- es_image dice si la hay de verdad. Si no, la app enseña la inglesa, limpia.
alter table public.cards add column es_image boolean not null default true;

create or replace function public.ingest_es(p_set text, p jsonb) returns integer language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.cards c set name_es = r.name_es, id_es = r.id_es, es_image = coalesce(r.es_image, true),
    search = lower(extensions.unaccent(c.name || coalesce(' ' || r.name_es, '')))
  from jsonb_to_recordset(p) r(collector_number text, name_es text, id_es uuid, es_image boolean)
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

-- Las que no la tienen el 1 ene 2027, según los datos de Scryfall. Así no hay que volver a leerlas todas.
update public.cards set es_image = false where id_es is not null and (
  set_code = any (string_to_array('4ed 5dn 5ed 6ed 7ed 8ed 9ed all apc bok csp cst ddf dst exo hml ice inv itp jud lgn m11 mir mmq mrd nem ody ohop ons p02 pcy pls por s00 scg sok sth tmp tor tsp uds ulg usg vis wth', ' '))
  or (set_code = '4bb' and collector_number not in ('50', '180')) or (set_code = 'chk' and collector_number <> '74')
  or (set_code, collector_number) in (('10e', '365'), ('dci', '41'), ('dmu', '372'), ('dmu', '373'), ('dmu', '374'), ('dmu', '375'), ('dmu', '376'), ('fut', '174'), ('shm', '278★'), ('snc', '245')));
