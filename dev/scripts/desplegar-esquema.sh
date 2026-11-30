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


echo "### 🗄️ Esquema (\`supabase/schema.sql\`)" >> "$RESUMEN"

# Comprobar la dirección ANTES de conectar (sin mostrarla nunca)
if ! PROBLEMA="$(node dev/scripts/ocultar-conexion.js --validar)"; then
  echo "::error title=Despliegue del esquema fallido::${PROBLEMA} → NO se ha aplicado nada."
  { echo "❌ **No se ha conectado → NO se ha aplicado nada.** ${PROBLEMA}"; echo; } >> "$RESUMEN"
  exit 1
fi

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
# ⚠️ El repositorio es público: NUNCA se muestra el error en bruto (podría contener la cadena de
# conexión o un trozo de la contraseña). Siempre pasa antes por ocultar-conexion.js.
LIMPIO="$(node dev/scripts/ocultar-conexion.js < "$LOG")"
echo "$LIMPIO"
# Primera línea de error, del tipo "supabase/schema.sql:412: ERROR: …"
ERROR="$(printf '%s\n' "$LIMPIO" | grep -m1 -E 'ERROR|FATAL|could not|error:|SUPABASE_DB_URL|conectar' | sed 's/^psql://')"
DETALLE="$(printf '%s\n' "$LIMPIO" | grep -E 'ERROR|FATAL|DETAIL|HINT|CONTEXT|LINE|could not|error:|SUPABASE_DB_URL|conectar' | head -8)"
echo "::error title=Despliegue del esquema fallido::${ERROR:-error desconocido} → NO se ha aplicado nada (la base de datos sigue en la versión anterior)."
{
  echo "❌ **Ha fallado → NO se ha aplicado nada.** La base de datos sigue **exactamente en la versión anterior** (la transacción se ha deshecho)."
  echo
  echo "**Error:**"
  echo '```'
  echo "${DETALLE:-$(printf '%s\n' "$LIMPIO" | tail -5)}"
  echo '```'
  echo
} >> "$RESUMEN"
exit 1
