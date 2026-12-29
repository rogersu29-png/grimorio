# Grimorio

Colección de Magic para Android y PC (app web instalable). Los datos están en Supabase, proyecto `grimorio` (Fráncfort).

- `npm install` y `npm run dev`: abrir en local.
- `npm run build`: genera `dist/`, que es lo que se publica en el alojamiento web.
- `supabase/`: tablas, permisos y función que descarga cartas y precios de Scryfall. La base de datos la lanza cada minuto mientras quede algo pendiente y refresca cada expansión una vez al día.
- La clave que aparece en `src/lib/api.ts` es pública. Los permisos por usuario están en la base de datos.
- `escaner/`: prepara lo que el escáner sabe reconocer. GitHub lo ejecuta cada sábado, lo guarda en la rama `escaner-datos` y vuelve a publicar la app si hay cartas nuevas. Los modelos y sus licencias están en el `LEEME.txt` de esa rama.
