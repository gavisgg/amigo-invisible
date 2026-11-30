/**
 * Tabla de rutas: decide qué vista pintar según el "#" de la URL.
 * Para añadir una pantalla nueva: crea su archivo en views/ y añádela aquí.
 */
import { state } from './core/state.js';
import { INVITACION_RE } from './lib/validacion.js';
import { errMsg } from './lib/errores.js';
import { cargarPerfil } from './api/auth.js';
import { limpiarCanal } from './api/chat.js';
import { invPendiente } from './api/invitaciones.js';
import { closeModal, pantallaError } from './components/ui.js';
import { renderTopbar } from './components/topbar.js';
import { viewLogin } from './views/auth/login.js';
import { viewRegistro } from './views/auth/registro.js';
import { viewRecuperar } from './views/auth/recuperar.js';
import { viewNuevaPassword } from './views/auth/nuevaPassword.js';
import { viewVerificar } from './views/auth/verificar.js';
import { viewDashboard } from './views/dashboard.js';
import { viewGrupo } from './views/grupo/index.js';
import { viewAdmin } from './views/admin.js';

/** @param {import('./core/router.js').Destino} destino */
export async function resolverRuta({ ruta, params }) {
  // Al cambiar de vista: cerrar el chat en tiempo real y cualquier ventana abierta
  limpiarCanal();
  closeModal();

  // ?inv=CODIGO en cualquier ruta: se guarda la invitación para usarla al registrarse o al entrar
  const inv = params.get('inv');
  if (inv && INVITACION_RE.test(inv)) invPendiente.set(inv.toLowerCase());

  try {
    // --- Rutas que funcionan con o sin sesión ---
    if (ruta === '/verificar') {
      if (state.session && !state.me) await cargarPerfil();
      renderTopbar();
      return await viewVerificar(params.get('token'));
    }
    if (ruta === '/nueva-password') {
      renderTopbar();
      return viewNuevaPassword();
    }

    // --- Sin sesión ---
    if (!state.session) {
      renderTopbar();
      if (ruta === '/recuperar') return viewRecuperar();
      return ruta === '/registro' ? viewRegistro() : viewLogin();
    }

    // --- Con sesión ---
    if (!state.me) await cargarPerfil();
    renderTopbar();
    if (ruta === '/recuperar' || ruta === '/login' || ruta === '/registro') { location.hash = '#/'; return; }
    if (ruta.startsWith('/grupo/')) return await viewGrupo(ruta.split('/')[2]);
    if (ruta === '/admin') {
      if (!state.me.is_admin) { location.hash = '#/'; return; }
      return await viewAdmin();
    }
    return await viewDashboard();
  } catch (e) {
    console.error(e);
    if (!state.session) { renderTopbar(); viewLogin(errMsg(e)); return; }
    pantallaError(e);
  }
}
