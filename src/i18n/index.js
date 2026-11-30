// @ts-check
/**
 * Traducciones. Idioma por defecto: español.
 * Los textos están en es.js / en.js / de.js (mismas claves en los tres).
 */
import es from './es.js';
import en from './en.js';
import de from './de.js';

export const LANGS = {
  es: { label: 'Español', flag: '🇪🇸', locale: 'es-ES' },
  en: { label: 'English', flag: '🇬🇧', locale: 'en-GB' },
  de: { label: 'Deutsch', flag: '🇩🇪', locale: 'de-DE' },
};

/** @type {Record<string, Record<string, string>>} */
const dict = { es, en, de };

// Mensajes de error que devuelve la base de datos (en español) → clave de traducción
/** @type {Record<string, string>} */
const SERVER_ERRORS = {};
for (const [key, text] of Object.entries(es)) {
  if (key.startsWith('srv.')) SERVER_ERRORS[text] = key;
}

let lang = 'es';
try {
  const saved = localStorage.getItem('lang');
  if (saved && saved in LANGS) lang = saved;
} catch (_) { /* localStorage no disponible */ }
document.documentElement.lang = lang;

/**
 * Texto traducido. Las variables {nombre} se sustituyen por vars.nombre.
 * @param {string} key
 * @param {Record<string, string | number>} [vars]
 */
export function t(key, vars) {
  let s = dict[lang][key] ?? dict.es[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
}

/** @param {string} l código de idioma (es, en, de) */
export function setLang(l) {
  if (!(l in LANGS)) return;
  lang = l;
  document.documentElement.lang = l;
  try { localStorage.setItem('lang', l); } catch (_) { /* nada */ }
}

/** Idioma actual: "es", "en" o "de" */
export const idioma = () => lang;

/** Locale para fechas y números: "es-ES", "en-GB" o "de-DE" */
export const locale = () => LANGS[/** @type {keyof typeof LANGS} */ (lang)].locale;

/**
 * Traduce un mensaje de error del servidor si lo conocemos; si no, null.
 * @param {string} msg
 */
export function server(msg) {
  const key = SERVER_ERRORS[msg];
  return key ? t(key) : null;
}
