-- La tabla del Escáner se creó con los permisos que Supabase da por defecto. Se quedan los que usa la app.
revoke truncate, references, trigger on public.scan_batches from authenticated;
