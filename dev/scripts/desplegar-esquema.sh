#!/usr/bin/env bash
# =====================================================================
#  Despliegue del ESQUEMA en el Supabase real (lo ejecuta GitHub Actions, workflow "Despliegue").
#
#  TODO O NADA: verificacion_antes.sql + schema.sql + verificacion.sql en UNA sola transacción.
#  Si falla cualquier línea o cualquier comprobación → PostgreSQL deshace TODO
#  y la base de datos queda exactamente en la versión anterior.
#
#  Necesita: SUPABASE_DB_URL (URI del Session pooler, secreto del environment "produccion").
#  Escribe un resumen en Markdown en $RESUMEN.
# =====================================================================
set -uo pipefail
RESUMEN="${RESUMEN:-${RUNNER_TEMP:-/tmp}/resumen.md}"
LOG="$(mktemp)"

: "${SUPABASE_DB_URL:?Falta el secreto SUPABASE_DB_URL en el environment "produccion"}"

echo "### 🗄️ Esquema (\`supabase/schema.sql\`)" >> "$RESUMEN"
echo "Aplicando schema.sql en Supabase (una sola transacción + verificación)…"

if psql "$SUPABASE_DB_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction \
     -f dev/db/verificacion_antes.sql -f supabase/schema.sql -f dev/db/verificacion.sql > "$LOG" 2>&1; then
  echo "✅ Esquema aplicado y verificado."
  {
    echo "✅ **Aplicado y verificado.** RLS, permisos, funciones, trigger y datos comprobados antes de confirmar."
    echo
  } >> "$RESUMEN"
  exit 0
fi

# --- Ha fallado: PostgreSQL ya ha deshecho la transacción entera ---
cat "$LOG"
# Primera línea de error, del tipo "psql:supabase/schema.sql:412: ERROR: …"
ERROR="$(grep -m1 -E 'ERROR|FATAL|could not|error:' "$LOG" | sed 's/^psql://')"
DETALLE="$(grep -E 'ERROR|FATAL|DETAIL|HINT|CONTEXT|LINE|could not|error:' "$LOG" | head -8)"
echo "::error title=Despliegue del esquema fallido::${ERROR:-error desconocido} → NO se ha aplicado nada (la base de datos sigue en la versión anterior)."
{
  echo "❌ **Ha fallado → NO se ha aplicado nada.** La base de datos sigue **exactamente en la versión anterior** (la transacción se ha deshecho)."
  echo
  echo "**Error:**"
  echo '```'
  echo "${DETALLE:-$(tail -5 "$LOG")}"
  echo '```'
  echo
} >> "$RESUMEN"
exit 1
