-- Cardmarket publica de madrugada: antes de las tres solo se descargaría otra vez el archivo de la víspera.
create or replace function private.kick_prices() returns void language plpgsql security definer set search_path to '' as $$
begin
  if extract(hour from now() at time zone 'Europe/Madrid') < 3 or exists (select 1 from public.price_readings where day >= public.today()) then return; end if;
  perform net.http_post(
    url := 'https://tqtzesrqrrsszcpwszkg.supabase.co/functions/v1/sync-cardmarket',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'grimorio_sync')),
    timeout_milliseconds := 110000);
end $$;
