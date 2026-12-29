#!/bin/bash
# Pasa las migraciones y las pruebas en un Postgres local (PGHOST, PGPORT y PGUSER ya puestos, con permiso para crear bases).
set -e; cd "$(dirname "$0")/.."; B=grimorio_prueba_$(date +%s); createdb "$B"
{ cat tests/simular.sql; for f in migrations/*.sql; do sed 's/create extension if not exists pg_net;//; s/create extension if not exists pg_cron;//' "$f"; echo; done; cat tests/historico.sql tests/mazos.sql tests/archivista.sql tests/mercado.sql tests/escaner.sql tests/copias.sql tests/portal.sql tests/repetir.sql; } | psql -q -d "$B" -v ON_ERROR_STOP=1 2>&1 | grep "NOTICE: *bien\|ERROR\|TODO" | sed 's/^.*NOTICE: *//'
