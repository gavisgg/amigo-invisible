/**
 * =====================================================================
 *  Amigo Invisible – "Cartero" en Google Apps Script
 *
 *  Envía correos desde la cuenta de Gmail del amigo invisible cuando se
 *  lo pide la Edge Function "correos" de Supabase.
 *
 *  - Se publica como Aplicación web (Ejecutar como: Yo; Acceso: Cualquier usuario).
 *  - Está protegido con una clave secreta (TOKEN) guardada en
 *    Configuración del proyecto → Propiedades del script. NO va en el código.
 *  - Este archivo no contiene secretos: se puede subir a GitHub.
 *  - Límite de Google para cuentas gratuitas: 100 destinatarios al día.
 * =====================================================================
 */

/** Punto de entrada: la Edge Function hace un POST con JSON. */
function doPost(e) {
  try {
    var datos = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || datos.token !== token) {
      return responder({ ok: false, error: 'No autorizado' });
    }
    if (!datos.to || !datos.subject) {
      return responder({ ok: false, error: 'Faltan datos (to, subject)' });
    }

    MailApp.sendEmail(datos.to, datos.subject, datos.text || '', {
      htmlBody: datos.html || undefined,
      name: datos.fromName || 'Amigo Invisible',
    });

    return responder({ ok: true, restantesHoy: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return responder({ ok: false, error: String(err) });
  }
}

/** Respuesta en JSON. */
function responder(objeto) {
  return ContentService.createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Ejecútala UNA VEZ desde el editor (botón "Ejecutar") para:
 *   1) dar permiso al script para enviar correos, y
 *   2) comprobar que funciona: te llega un correo de prueba a esta misma cuenta.
 */
function probar() {
  var yo = Session.getEffectiveUser().getEmail();
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  MailApp.sendEmail(yo, 'Prueba – Amigo Invisible', 'Si lees esto, el cartero funciona. 🎁', {
    name: 'Amigo Invisible',
  });
  Logger.log('Correo de prueba enviado a ' + yo);
  Logger.log(token ? 'TOKEN configurado (' + token.length + ' caracteres).' : '⚠️ Falta la propiedad TOKEN.');
  Logger.log('Correos que quedan hoy: ' + MailApp.getRemainingDailyQuota());
}
