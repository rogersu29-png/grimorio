#!/bin/bash
# Pasa las migraciones y las pruebas en un Postgres local (PGHOST, PGPORT y PGUSER ya puestos, con permiso para crear bases).
# Escribe una línea «bien» por comprobación. Termina con error si alguna falla.
cd "$(dirname "$0")/.."; B=grimorio_prueba_$(date +%s); createdb "$B" || exit 1; S=$(mktemp)
{ cat tests/simular.sql; for f in migrations/*.sql; do sed 's/create extension if not exists pg_net;//; s/create extension if not exists pg_cron;//' "$f"; echo; done; for t in historico mazos archivista mercado escaner copias portal repetir; do cat tests/$t.sql; done; } | psql -q -d "$B" -v ON_ERROR_STOP=1 >"$S" 2>&1; R=$?
grep "NOTICE: *bien\|ERROR\|TODO" "$S" | sed 's/^.*NOTICE: *//'; [ $R = 0 ] && echo "$(grep -c 'NOTICE: *bien' "$S") comprobaciones, todas correctas"; exit $R
