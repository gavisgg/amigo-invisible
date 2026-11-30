// =====================================================================
//  Edge Function "correos" – Amigo Invisible
//  Envía, desde Gmail:
//    - el correo de CONFIRMACIÓN del correo del usuario (accion: "verificar")
//    - el correo de RECUPERAR CONTRASEÑA            (accion: "recuperar")
//
//  Secrets necesarios (Edge Functions → Secrets):
//    SMTP_USER  → la cuenta de Gmail
//    SMTP_PASS  → la contraseña de aplicación de Gmail (sin espacios)
//    SITE_URL   → https://gavisgg.github.io/amigo-invisible/
//  SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen de serie.
//
//  Importante: desplegar con "Verify JWT" DESACTIVADO
//  (recuperar contraseña se usa sin sesión; la función comprueba la sesión
//  ella misma cuando hace falta).
//  Este archivo NO contiene secretos: se puede subir a GitHub.
// =====================================================================
// Versión fija: con "@2" a secas se intenta usar la última, y puede fallar al desplegar
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import nodemailer from 'npm:nodemailer@6.9.16';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const SITE_URL = (Deno.env.get('SITE_URL') ?? '').replace(/\/?$/, '/');
const SMTP_USER = Deno.env.get('SMTP_USER') ?? '';

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Gmail por SMTP con TLS (puerto 465; Supabase bloquea el 25 y el 587)
const mailer = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: { user: SMTP_USER, pass: Deno.env.get('SMTP_PASS') ?? '' },
});

type Lang = 'es' | 'en' | 'de';
const TEXTOS: Record<Lang, Record<string, string>> = {
  es: {
    app: 'Amigo Invisible',
    verifAsunto: 'Confirma tu correo – Amigo Invisible',
    verifTitulo: 'Confirma tu correo',
    verifTexto: 'Hola {nombre}: pulsa el botón para confirmar que este es tu correo. Lo usaremos solo para que puedas recuperar tu contraseña.',
    verifBoton: 'Confirmar correo',
    verifPie: 'El enlace caduca en 24 horas. Si no has sido tú, ignora este mensaje.',
    resetAsunto: 'Recupera tu contraseña – Amigo Invisible',
    resetTitulo: 'Recupera tu contraseña',
    resetTexto: 'Hola {nombre} (@{username}): has pedido crear una contraseña nueva. Pulsa el botón para elegirla.',
    resetBoton: 'Crear contraseña nueva',
    resetPie: 'El enlace caduca en 1 hora y solo se puede usar una vez. Si no lo has pedido tú, ignora este mensaje: tu contraseña no cambiará.',
    alternativo: 'Si el botón no funciona, copia este enlace en el navegador:',
  },
  en: {
    app: 'Secret Santa',
    verifAsunto: 'Confirm your email – Secret Santa',
    verifTitulo: 'Confirm your email',
    verifTexto: 'Hi {nombre}: click the button to confirm this is your email. We will only use it so you can recover your password.',
    verifBoton: 'Confirm email',
    verifPie: "The link expires in 24 hours. If this wasn't you, ignore this message.",
    resetAsunto: 'Reset your password – Secret Santa',
    resetTitulo: 'Reset your password',
    resetTexto: 'Hi {nombre} (@{username}): you asked to create a new password. Click the button to choose it.',
    resetBoton: 'Create new password',
    resetPie: "The link expires in 1 hour and can only be used once. If you didn't request it, ignore this message: your password won't change.",
    alternativo: "If the button doesn't work, copy this link into your browser:",
  },
  de: {
    app: 'Wichteln',
    verifAsunto: 'Bestätige deine E-Mail – Wichteln',
    verifTitulo: 'Bestätige deine E-Mail',
    verifTexto: 'Hallo {nombre}: Klicke auf den Button, um zu bestätigen, dass dies deine E-Mail-Adresse ist. Wir verwenden sie nur zur Wiederherstellung deines Passworts.',
    verifBoton: 'E-Mail bestätigen',
    verifPie: 'Der Link ist 24 Stunden gültig. Wenn du das nicht warst, ignoriere diese Nachricht.',
    resetAsunto: 'Passwort wiederherstellen – Wichteln',
    resetTitulo: 'Passwort wiederherstellen',
    resetTexto: 'Hallo {nombre} (@{username}): Du hast ein neues Passwort angefordert. Klicke auf den Button, um es festzulegen.',
    resetBoton: 'Neues Passwort festlegen',
    resetPie: 'Der Link ist 1 Stunde gültig und nur einmal verwendbar. Wenn du das nicht angefordert hast, ignoriere diese Nachricht: Dein Passwort bleibt unverändert.',
    alternativo: 'Falls der Button nicht funktioniert, kopiere diesen Link in deinen Browser:',
  },
};

const esc = (s: string) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const rellenar = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? esc(v[k]) : m));

// Solo se aceptan como destino la web publicada o Live Server en local
function baseSegura(b: unknown): string {
  if (typeof b === 'string') {
    if (SITE_URL && b.startsWith(SITE_URL)) return b;
    if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(b)) return b;
  }
  return SITE_URL;
}

async function enviar(to: string, T: Record<string, string>, tipo: 'verif' | 'reset', enlace: string, vars: Record<string, string>) {
  const html = `<!doctype html><html><body style="margin:0;background:#f7f3ee;font-family:Arial,sans-serif;color:#2a2522">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;padding:28px">
      <tr><td style="font-size:30px;text-align:center">🎁</td></tr>
      <tr><td style="font-size:22px;font-weight:bold;text-align:center;padding:8px 0 16px">${esc(T[tipo + 'Titulo'])}</td></tr>
      <tr><td style="font-size:15px;line-height:1.5">${rellenar(T[tipo + 'Texto'], vars)}</td></tr>
      <tr><td align="center" style="padding:24px 0">
        <a href="${esc(enlace)}" style="background:#b8322a;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;display:inline-block">${esc(T[tipo + 'Boton'])}</a>
      </td></tr>
      <tr><td style="font-size:13px;color:#7a706a;line-height:1.5">${esc(T[tipo + 'Pie'])}</td></tr>
      <tr><td style="font-size:12px;color:#7a706a;padding-top:16px;word-break:break-all">${esc(T.alternativo)}<br>${esc(enlace)}</td></tr>
    </table>
  </td></tr></table></body></html>`;
  const texto = `${T[tipo + 'Titulo']}\n\n${rellenar(T[tipo + 'Texto'], vars)}\n\n${enlace}\n\n${T[tipo + 'Pie']}`;
  await mailer.sendMail({ from: `"${T.app}" <${SMTP_USER}>`, to, subject: T[tipo + 'Asunto'], text: texto, html });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Petición no válida' }, 400); }

  const lang: Lang = (['es', 'en', 'de'] as const).includes(body.lang as Lang) ? (body.lang as Lang) : 'es';
  const T = TEXTOS[lang];
  const base = baseSegura(body.base);

  try {
    // ------------------------------------------------------------------
    // Confirmación del correo (requiere sesión iniciada)
    // ------------------------------------------------------------------
    if (body.accion === 'verificar') {
      const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      const { data: u, error: eu } = await admin.auth.getUser(jwt);
      if (eu || !u?.user) return json({ error: 'No has iniciado sesión' }, 401);

      const { data, error } = await admin.rpc('preparar_verificacion', { p_user: u.user.id });
      if (error) return json({ error: error.message }, 400);
      const fila = data?.[0];
      if (!fila) return json({ ok: true });

      const { data: perfil } = await admin.from('profiles').select('nombre').eq('id', u.user.id).maybeSingle();
      const enlace = `${base}#/verificar?token=${fila.token}`;
      await enviar(fila.email, T, 'verif', enlace, { nombre: perfil?.nombre ?? '' });
      return json({ ok: true });
    }

    // ------------------------------------------------------------------
    // Recuperar contraseña (sin sesión). Siempre responde lo mismo.
    // ------------------------------------------------------------------
    if (body.accion === 'recuperar') {
      const username = String(body.username ?? '').trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,20}$/.test(username)) return json({ ok: true });

      const { data, error } = await admin.rpc('preparar_recuperacion', { p_username: username });
      if (error) { console.error('preparar_recuperacion', error); return json({ ok: true }); }
      const fila = data?.[0];
      if (!fila) return json({ ok: true });

      // Email interno de inicio de sesión (usuario@amigo-invisible.local)
      const { data: au, error: ea } = await admin.auth.admin.getUserById(fila.user_id);
      if (ea || !au?.user?.email) { console.error('getUserById', ea); return json({ ok: true }); }

      // Enlace oficial de recuperación de Supabase (no envía nada por sí mismo)
      const { data: link, error: el } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email: au.user.email,
        options: { redirectTo: base },
      });
      if (el || !link?.properties?.action_link) { console.error('generateLink', el); return json({ ok: true }); }

      const { data: perfil } = await admin.from('profiles').select('nombre').eq('id', fila.user_id).maybeSingle();
      await enviar(fila.email, T, 'reset', link.properties.action_link, { nombre: perfil?.nombre ?? '', username });
      return json({ ok: true });
    }

    return json({ error: 'Acción no válida' }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: 'No se pudo enviar el correo' }, 500);
  }
});
