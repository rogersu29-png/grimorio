-- El precio de hoy de todas las cartas que se pueden proponer, en una sola respuesta de unos 430 KB. La pide el creador de mazos, una vez al día por dispositivo.
-- Diez bytes por carta: los seis primeros de su identificador y el precio de la edición más barata en céntimos (-1 si no tiene).
create function public.staple_prices() returns text language sql stable set search_path to '' as $$
  select coalesce(replace(encode(string_agg(decode(left(replace(s.oracle_id::text, '-', ''), 12), 'hex') || int4send(coalesce(s.low, -1)), ''::bytea order by s.oracle_id), 'base64'), E'\n', ''), '') from public.staples s
$$;
revoke all on function public.staple_prices() from public, anon;
grant execute on function public.staple_prices() to authenticated, service_role;
