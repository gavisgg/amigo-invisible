// Configuración pública de la app.
// Estos dos valores SON PÚBLICOS por diseño: la seguridad la imponen las reglas RLS de Supabase.
// NUNCA pongas aquí la "secret" / "service_role" key ni la contraseña de la base de datos.
window.APP_CONFIG = {
  SUPABASE_URL: "https://irdkmezqdzxktqjsohon.supabase.co",
  SUPABASE_KEY: "sb_publishable_5JWQwRBQIh2LU-70dWxd5Q_xOuxZLb-",
  // Los usuarios entran con username; por debajo se convierte en username@EMAIL_DOMAIN
  EMAIL_DOMAIN: "amigo-invisible.local",
};
