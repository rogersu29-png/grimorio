-- Fuerza y resistencia de las cartas.
reset role;
do $$
declare
  o uuid := 'fa000000-0000-4000-8000-000000000001'; r record; antes text; veces int;
  carta jsonb := jsonb_build_object('id', 'fa000000-0000-4000-8000-000000000002', 'oracle_id', 'fa000000-0000-4000-8000-000000000001', 'set_code', (select code from public.sets limit 1),
    'collector_number', '9991', 'sort_key', '009991-', 'lang', 'en', 'name', 'Oso de prueba', 'rarity', 'common', 'layout', 'normal', 'mana_cost', '{1}{G}', 'cmc', 2, 'type_line', 'Creature — Bear',
    'colors', '["G"]'::jsonb, 'finishes', '["nonfoil"]'::jsonb, 'has_image', true, 'has_back', false, 'promo', false, 'oracle_text', '', 'color_identity', '["G"]'::jsonb, 'keywords', '[]'::jsonb, 'legalities', '{}'::jsonb);
begin
  perform public.ingest_cards(jsonb_build_array(carta));
  select power, toughness into r from public.oracles where oracle_id = o;
  if r.power is not null then raise exception 'partida: sin dato debería quedar vacío'; end if;
  raise notice 'bien: partida: una descarga antigua sin fuerza ni resistencia sigue valiendo';
  perform public.ingest_cards(jsonb_build_array(carta || '{"power":"2","toughness":"2"}'));
  select power, toughness into r from public.oracles where oracle_id = o;
  if (r.power, r.toughness) is distinct from ('2', '2') then raise exception 'partida: no se guarda la fuerza: %', r; end if;
  raise notice 'bien: partida: se rellena en una carta que ya estaba';
  select xmin::text into antes from public.oracles where oracle_id = o;
  perform public.ingest_cards(jsonb_build_array(carta || '{"power":"2","toughness":"2"}'));
  perform public.ingest_cards(jsonb_build_array(carta));
  select power, toughness, xmin::text as x into r from public.oracles where oracle_id = o;
  if (r.power, r.toughness, r.x) is distinct from ('2', '2', antes) then raise exception 'partida: se borra o se reescribe sin cambios'; end if;
  raise notice 'bien: partida: repetir la descarga no reescribe nada, y si faltan los datos se conservan';
  perform public.ingest_cards(jsonb_build_array(carta || '{"power":"*","toughness":"1+*"}'));
  select power, toughness into r from public.oracles where oracle_id = o;
  if (r.power, r.toughness) is distinct from ('*', '1+*') then raise exception 'partida: valores que no son números: %', r; end if;
  raise notice 'bien: partida: se guardan los valores que no son un número';
  select count(*) into veces from public.cards where oracle_id = o;
  if veces <> 1 then raise exception 'partida: la carta se ha duplicado'; end if;
  raise notice 'bien: partida: la carta no se duplica';
  if has_table_privilege('anon', 'public.oracles', 'select') or not has_column_privilege('authenticated', 'public.oracles', 'power', 'select') or has_column_privilege('authenticated', 'public.oracles', 'power', 'update')
    or has_function_privilege('authenticated', 'public.ingest_cards(jsonb)', 'execute') then raise exception 'partida: permisos'; end if;
  raise notice 'bien: partida: con sesión se lee, nadie lo cambia desde la app';
end $$;
