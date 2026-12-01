#!/usr/bin/env bash
# =====================================================================
#  Despliegue de la Edge Function "correos" en el Supabase real (lo ejecuta GitHub Actions).
#
#   1. Guarda la versión que está desplegada AHORA (supabase functions download).
#   2. Despliega la nueva (siempre con Verify JWT desactivado).
#   3. Prueba de salud: una acción inventada debe responder 400 "Acción no válida"
#      (demuestra que arranca y responde; NO envía ningún correo).
#   4. Si 2 o 3 fallan → vuelve a desplegar la versión guardada y la comprueba.
#
#  Necesita: SUPABASE_ACCESS_TOKEN y SUPABASE_PROJECT_REF (secretos del environment "produccion").
#  Escribe un resumen en Markdown en $RESUMEN.
# =====================================================================
set -uo pipefail
RESUMEN="${RESUMEN:-${RUNNER_TEMP:-/tmp}/resumen.md}"
FUNCION="correos"

: "${SUPABASE_ACCESS_TOKEN:?Falta el secreto SUPABASE_ACCESS_TOKEN en el environment "produccion"}"
: "${SUPABASE_PROJECT_REF:?Falta el secreto SUPABASE_PROJECT_REF en el environment "produccion"}"
URL="https://${SUPABASE_PROJECT_REF}.supabase.co/functions/v1/${FUNCION}"
ANTERIOR="$(mktemp -d)"   # aquí se guarda la versión desplegada actualmente

echo "### ✉️ Edge Function \`${FUNCION}\`" >> "$RESUMEN"

# --- Prueba de salud: reintenta unos segundos (el despliegue tarda en propagarse) ---
salud() {
  local codigo
  for _ in 1 2 3 4 5 6; do
    sleep 5
    codigo="$(curl -s -o /tmp/salud.json -w '%{http_code}' -X POST "$URL" \
               -H 'Content-Type: application/json' -d '{"accion":"comprobacion-de-salud"}')"
    if [ "$codigo" = "400" ] && grep -q 'Acción no válida' /tmp/salud.json; then return 0; fi
  done
  echo "Prueba de salud fallida: HTTP ${codigo}, respuesta: $(head -c 300 /tmp/salud.json)"
  return 1
}

# --yes: en GitHub no hay nadie para confirmar (sin él, la CLI v3 no despliega: "Nothing was changed")
desplegar() { # $1 = carpeta que contiene supabase/functions/correos
  npx supabase functions deploy "$FUNCION" --remote="$SUPABASE_PROJECT_REF" --yes \
    --no-verify-jwt --use-api --workdir "$1" 2>&1
}

# 1. Guardar la versión actual
HAY_ANTERIOR=0
mkdir -p "$ANTERIOR/supabase/functions"
if npx supabase functions download "$FUNCION" --remote="$SUPABASE_PROJECT_REF" --yes --use-api \
     --workdir "$ANTERIOR" > /tmp/descarga.log 2>&1 && [ -n "$(ls -A "$ANTERIOR/supabase/functions/$FUNCION" 2>/dev/null)" ]; then
  HAY_ANTERIOR=1
  echo "✅ Versión anterior guardada."
else
  cat /tmp/descarga.log
  echo "::warning title=Edge Function::No se pudo guardar la versión anterior (¿primer despliegue?). Si falla, no habrá vuelta atrás automática."
fi

# 2. Desplegar la nueva
echo "Desplegando la Edge Function ${FUNCION}…"
if SALIDA="$(desplegar "$PWD")"; then DESPLEGADA=1; else DESPLEGADA=0; fi
echo "$SALIDA"

# 2b. El despliegue NO ha llegado a hacerse: la versión anterior sigue activa → no hay nada que restaurar
if [ "$DESPLEGADA" = "0" ] && printf '%s' "$SALIDA" | grep -qi 'Nothing was changed'; then
  MOTIVO="$(printf '%s\n' "$SALIDA" | grep -m2 -iE 'error|required|denied|unauthorized|failed|Nothing was changed')"
  echo "::error title=Edge Function NO desplegada::No se ha desplegado la versión nueva (no ha cambiado nada en Supabase). ${MOTIVO%%$'\n'*}"
  {
    echo "❌ **No se ha desplegado la versión nueva** → en Supabase **no ha cambiado nada**."
    echo '```'
    echo "$MOTIVO"
    echo '```'
  } >> "$RESUMEN"
  if salud; then
    { echo "✅ La versión anterior **sigue activa y responde correctamente** (los correos funcionan)."; echo; } >> "$RESUMEN"
  else
    { echo "⚠️ La versión activa **no responde** a la prueba de salud: revísala en *Edge Functions → ${FUNCION} → Logs*."; echo; } >> "$RESUMEN"
  fi
  exit 1
fi

# 3. Desplegada → prueba de salud
if [ "$DESPLEGADA" = "1" ] && salud; then
  echo "✅ Edge Function desplegada y respondiendo."
  { echo "✅ **Desplegada y comprobada** (responde correctamente; Verify JWT desactivado)."; echo; } >> "$RESUMEN"
  exit 0
fi

# --- La nueva ha fallado (no responde, o el despliegue falló a medias) ---
if [ "$DESPLEGADA" = "1" ]; then
  MOTIVO="Se ha desplegado, pero NO responde correctamente (prueba de salud fallida). Mira Edge Functions → ${FUNCION} → Logs."
else
  MOTIVO="$(printf '%s\n' "$SALIDA" | grep -m3 -iE 'error|failed|unauthorized|denied' || true)"
  [ -z "$MOTIVO" ] && MOTIVO="El despliegue ha fallado (detalle en el registro de este paso)."
fi
echo "::error title=Despliegue de la Edge Function fallido::${MOTIVO%%$'\n'*}"
{
  echo "❌ **La versión nueva ha fallado.**"
  echo '```'
  echo "$MOTIVO"
  echo '```'
} >> "$RESUMEN"

# 4. Vuelta atrás
if [ "$HAY_ANTERIOR" = "1" ]; then
  echo "↩️ Restaurando la versión anterior…"
  if desplegar "$ANTERIOR" > /tmp/restaurar.log 2>&1 && salud; then
    echo "::warning title=Edge Function restaurada::Se ha vuelto a desplegar la versión anterior y responde correctamente."
    { echo "↩️ **Se ha restaurado la versión anterior ✅** (responde correctamente; los correos siguen funcionando)."; echo; } >> "$RESUMEN"
  else
    cat /tmp/restaurar.log
    echo "::error title=🚨 ACCIÓN MANUAL NECESARIA::La restauración de la versión anterior TAMBIÉN ha fallado. Despliega a mano el index.ts de la última versión buena."
    { echo "🚨 **La restauración TAMBIÉN ha fallado. ACCIÓN MANUAL NECESARIA:** despliega a mano el \`index.ts\` de la última versión buena (*Edge Functions → ${FUNCION} → Code → Deploy*)."; echo; } >> "$RESUMEN"
  fi
else
  { echo "⚠️ **No había versión anterior guardada**: no se ha podido restaurar automáticamente."; echo; } >> "$RESUMEN"
fi
exit 1
