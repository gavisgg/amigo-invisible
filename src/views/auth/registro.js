/** Pantalla "Registrarse" (usuario normal o super admin con fichero). */
import { t } from '../../i18n/index.js';
import { navegar } from '../../core/router.js';
import { setTitle, setBusy, showFormError } from '../../lib/dom.js';
import { errMsg } from '../../lib/errores.js';
import { USERNAME_RE, EMAIL_RE, PASSWORD_MIN } from '../../lib/validacion.js';
import { usernameDisponible, verificarTokenAdmin, registrar, reclamarAdmin } from '../../api/auth.js';
import { invPendiente, invitadorEnCache } from '../../api/invitaciones.js';
import { enviarConfirmacion } from '../../api/correos.js';
import { toast } from '../../components/ui.js';
import { authShell } from './shell.js';

export function viewRegistro() {
  setTitle(t('auth.register'));
  authShell('registro', `<form id="f-reg" novalidate>
    <div class="segmented">
      <label><input type="radio" name="modo" value="normal" checked> ${t('auth.modeUser')}</label>
      <label><input type="radio" name="modo" value="admin"> ${t('auth.modeAdmin')}</label>
    </div>
    <label for="r-nombre">${t('auth.name')}</label>
    <input id="r-nombre" name="nombre" type="text" maxlength="60" autocomplete="name" required>
    <label for="r-user">${t('auth.username')}</label>
    <input id="r-user" name="username" type="text" maxlength="20" autocomplete="username" autocapitalize="none" required>
    <div class="help">${t('auth.usernameHelp')}</div>
    <label for="r-email">${t('email.label')}</label>
    <input id="r-email" name="email" type="email" maxlength="254" autocomplete="email" required>
    <div class="help">${t('email.help')}</div>
    <label for="r-pass">${t('auth.password')}</label>
    <input id="r-pass" name="password" type="password" autocomplete="new-password" required>
    <div class="help">${t('auth.passwordHelp')}</div>
    <label for="r-pass2">${t('auth.password2')}</label>
    <input id="r-pass2" name="password2" type="password" autocomplete="new-password" required>
    <div id="admin-file" hidden>
      <label for="r-file">${t('auth.adminFile')}</label>
      <div class="file-box">
        <input id="r-file" name="fichero" type="file" accept=".key,text/plain">
        <div class="help">${t('auth.adminFileHelp')}</div>
      </div>
    </div>
    <p class="form-error" hidden></p>
    <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('auth.createAccount')}</button>
  </form>`);

  const f = /** @type {HTMLFormElement} */ (document.getElementById('f-reg'));
  const campo = (/** @type {string} */ n) => /** @type {HTMLInputElement} */ (f.elements.namedItem(n));
  const boxAdmin = /** @type {HTMLElement} */ (document.getElementById('admin-file'));
  const modo = () => /** @type {RadioNodeList} */ (f.elements.namedItem('modo')).value;
  f.querySelectorAll('input[name=modo]').forEach((r) =>
    r.addEventListener('change', () => { boxAdmin.hidden = modo() !== 'admin'; }));
  campo('username').addEventListener('input', () => { campo('username').value = campo('username').value.toLowerCase(); });

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    showFormError(f, '');
    const esAdmin = modo() === 'admin';
    const nombre = campo('nombre').value.trim();
    const username = campo('username').value.trim().toLowerCase();
    const emailReal = campo('email').value.trim().toLowerCase();
    const password = campo('password').value;

    if (!nombre) return showFormError(f, t('auth.errName'));
    if (!USERNAME_RE.test(username)) return showFormError(f, t('auth.errUsername'));
    if (!EMAIL_RE.test(emailReal) || emailReal.length > 254) return showFormError(f, t('email.errInvalid'));
    if (password.length < PASSWORD_MIN) return showFormError(f, t('auth.errPassLen'));
    if (password !== campo('password2').value) return showFormError(f, t('auth.errPassMatch'));

    let token = '';
    if (esAdmin) {
      const file = campo('fichero').files?.[0];
      if (!file) return showFormError(f, t('auth.errNoFile'));
      if (file.size > 10000) return showFormError(f, t('auth.errBadFile'));
      token = (await file.text()).trim();
    }

    const btn = /** @type {HTMLButtonElement} */ (f.querySelector('button'));
    setBusy(btn, true, t('auth.creating'));
    try {
      if (!(await usernameDisponible(username))) throw new Error(t('err.usernameTaken'));
      if (esAdmin) await verificarTokenAdmin(token, username);

      // Si viene de un enlace de invitación, el servidor crea los contactos al registrarse.
      // email_real: el correo de verdad (el de inicio de sesión sigue siendo el interno).
      const invitacion = invPendiente.get();
      /** @type {Record<string, string>} */
      const metadata = { username, nombre, email_real: emailReal };
      if (invitacion) metadata.invitacion = invitacion;

      await registrar(username, password, metadata);
      const invitador = invitadorEnCache(invitacion);
      invPendiente.clear();

      if (esAdmin) {
        try { await reclamarAdmin(token); toast(t('auth.welcomeAdmin')); }
        catch (err) { toast(t('auth.adminFailed', { msg: errMsg(err) }), 'error'); }
      } else if (invitador) {
        toast(t('invite.joined', { name: invitador.nombre }));
      } else {
        toast(t('auth.welcome'));
      }

      // Correo de confirmación (si falla, la cuenta ya está creada y se puede reenviar después)
      try {
        await enviarConfirmacion();
        setTimeout(() => toast(t('email.sent', { email: emailReal })), 4200);
      } catch (err) {
        setTimeout(() => toast(t('email.sendFailed', { msg: errMsg(err) }), 'error'), 4200);
      }
      navegar('#/');
    } catch (err) {
      showFormError(f, errMsg(err));
    } finally {
      setBusy(btn, false);
    }
  });
}
