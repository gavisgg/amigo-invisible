// @ts-check
/** Convierte cualquier error (Supabase, red, servidor…) en un mensaje traducido para el usuario. */
import { t, server } from '../i18n/index.js';

/** @param {any} e */
export function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  const traducido = server(m);
  if (traducido) return traducido;
  if (/Invalid login credentials/i.test(m)) return t('err.badLogin');
  if (/already registered|already exists/i.test(m)) return t('err.usernameTaken');
  if (/Password should|weak.?password/i.test(m)) return t('err.weakPass');
  if (/Database error saving new user/i.test(m)) return t('err.dbUser');
  if (/email.*invalid|invalid.*email/i.test(m)) return t('err.email');
  if (/rate limit|too many/i.test(m)) return t('err.rate');
  if (/Failed to fetch|NetworkError/i.test(m)) return t('err.network');
  return m;
}
