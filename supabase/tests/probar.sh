#!/bin/bash
# Pasa las migraciones y las pruebas en un Postgres local (PGHOST, PGPORT y PGUSER ya puestos, con permiso para crear bases).
# Escribe una línea «bien» por comprobación. Termina con error si alguna falla.
cd "$(dirname "$0")/.."; B=grimorio_prueba_$(date +%s); createdb "$B" || exit 1; S=$(mktemp)
{ cat tests/simular.sql; for f in migrations/*.sql; do sed 's/create extension if not exists pg_net;//; s/create extension if not exists pg_cron;//' "$f"; echo; done; for t in historico mazos crear archivista mercado escaner copias portal repetir nombres partida catalogo; do cat tests/$t.sql; done; } | psql -q -d "$B" -v ON_ERROR_STOP=1 >"$S" 2>&1; R=$?
# Doce envíos a la vez con la misma clave, cada uno en su conexión: tiene que sumar una copia.
if [ $R = 0 ]; then
  U="select set_config('request.uid', '00000000-0000-0000-0000-000000000042', false); set role authenticated;"
  Q() { psql -qAt -d "$B" -c "$U select prueba.copias();" | tail -1; }; antes=$(Q); W=()
  for i in $(seq 12); do psql -q -d "$B" -v ON_ERROR_STOP=1 -c "$U select prueba.suma('cc000000-0000-4000-8000-000000000001');" >/dev/null 2>>"$S" & W+=($!); done; wait "${W[@]}"
  if [ "$(Q)" = $((antes + 1)) ]; then echo "NOTICE:  bien: repetir: doce envíos simultáneos con la misma clave suman una" >>"$S"; else echo "ERROR: doce envíos simultáneos: había $antes y hay $(Q)" >>"$S"; R=1; fi
fi
grep "NOTICE: *bien\|ERROR\|TODO" "$S" | sed 's/^.*NOTICE: *//'; [ $R = 0 ] && echo "$(grep -c 'NOTICE: *bien' "$S") comprobaciones, todas correctas"; exit $R
