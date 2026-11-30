// @ts-check
/**
 * Estado global de la app.
 * @type {{
 *   session: any,                 // sesión de Supabase Auth (o null)
 *   me: any,                      // mi perfil (tabla profiles) o null
 *   email: { email: string, verificado: boolean } | null,  // mi correo real
 *   channel: any,                 // canal de tiempo real del chat abierto
 *   recuperando: boolean,         // se ha entrado con un enlace de recuperar contraseña
 *   enlaceCaducado: boolean,      // el enlace de recuperación no era válido
 * }}
 */
export const state = {
  session: null,
  me: null,
  email: null,
  channel: null,
  recuperando: false,
  enlaceCaducado: false,
};

/** Borra los datos del usuario al cerrar sesión */
export function limpiarSesion() {
  state.session = null;
  state.me = null;
  state.email = null;
}
