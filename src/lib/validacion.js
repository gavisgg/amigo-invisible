// @ts-check
/** Reglas de validación (las mismas que comprueba la base de datos). */

/** Username: 3–20 caracteres, minúsculas, números, _ . - */
export const USERNAME_RE = /^[a-z0-9_.-]{3,20}$/;

/** Correo electrónico (comprobación básica) */
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Código de invitación (hexadecimal) */
export const INVITACION_RE = /^[a-f0-9]{6,64}$/i;

/** Longitud mínima de contraseña */
export const PASSWORD_MIN = 8;
