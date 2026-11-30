// Tipos de las variables globales que se cargan con <script> normales en index.html
// (solo los usa el editor para autocompletar y comprobar; el navegador no lee este archivo).
interface Window {
  /** Configuración pública, definida en /config.js */
  APP_CONFIG: { SUPABASE_URL: string; SUPABASE_KEY: string; EMAIL_DOMAIN: string };
  /** Librería de Supabase, cargada desde /vendor/supabase.js */
  supabase: { createClient: (url: string, key: string) => any };
}
