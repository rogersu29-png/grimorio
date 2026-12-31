-- Traducción propia del texto vigente, para las cartas que no tienen texto oficial en español (text_es). Nunca lo sustituye: si llega el oficial, vale ese.
alter table public.oracles add column own_es text;

-- Si las reglas de la carta cambian, la traducción deja de valer y se vuelve a ver el original hasta que haya otra.
create function private.drop_own_es() returns trigger language plpgsql set search_path = '' as $$
begin
  new.own_es := null;
  return new;
end $$;
create trigger own_es_vigente before update of oracle_text on public.oracles
  for each row when (old.oracle_text is distinct from new.oracle_text and old.own_es is not null) execute function private.drop_own_es();
