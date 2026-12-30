#!/bin/bash
# Pruebas de pantalla en Chrome, con los datos simulados de comun.py. Uso: bash pruebas/pasar.sh menu mercado buscar expansiones ficha simulador propios escaner caja conexion copias cola creador
# Hace falta: npm install, npm run build y pip install playwright pillow (y playwright install chromium si no hay Chrome).
# «copias» usa además un Postgres local con PGHOST, PGPORT y PGUSER puestos: crea ahí la base copias_ui.
AQUI="$(cd "$(dirname "$0")" && pwd)"; cd "$AQUI/.."; mkdir -p "$AQUI/salida"; bien=0
npx vite preview --port 4173 --strictPort >"$AQUI/salida/servidor.txt" 2>&1 & S=$!; trap 'kill $S 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:4173/ && break; sleep .5; done
for p in "$@"; do
  if [ "$p" = copias ]; then
    psql -q -d postgres -c 'drop database if exists copias_ui' -c 'create database copias_ui' 2>/dev/null
    { cat supabase/tests/simular.sql; for f in supabase/migrations/*.sql; do sed 's/create extension if not exists pg_net;//; s/create extension if not exists pg_cron;//' "$f"; echo; done; } | psql -q -d copias_ui -v ON_ERROR_STOP=1 >"$AQUI/salida/base.txt" 2>&1 || { tail -5 "$AQUI/salida/base.txt"; bien=1; continue; }
  fi
  # Una prueba de pantalla puede fallar por lentitud del equipo: se da una segunda oportunidad. Un fallo de verdad falla las dos.
  for vez in 1 2; do
    if (cd "$AQUI/salida" && PYTHONPATH="$AQUI" timeout 900 python3 "$AQUI/$p.py") >"$AQUI/salida/$p.txt" 2>&1; then echo "$p: correcto ($(grep -c 'bien' "$AQUI/salida/$p.txt") comprobaciones, intento $vez)"; break
    else echo "$p: falla (intento $vez)"; grep -a "MAL:\|Error\|FALLAN" "$AQUI/salida/$p.txt" | head -20; [ $vez = 2 ] && bien=1; fi
  done
done
exit $bien
