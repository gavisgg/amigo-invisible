/* Amigo Invisible – lógica de la web (sin frameworks). Textos en i18n.js */
(() => {
  'use strict';

  const cfg = window.APP_CONFIG;
  const I18N = window.I18N;
  const t = I18N.t;
  // Enlace de "recuperar contraseña": hay que leerlo ANTES de crear el cliente,
  // porque Supabase lo procesa y limpia la URL al arrancar.
  const hashInicial = location.hash;
  const vieneDeRecuperacion = /[#&]type=recovery/.test(hashInicial);
  const errorEnlace = (() => {
    const m = hashInicial.match(/error_description=([^&]+)/);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  })();

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);

  const $app = document.getElementById('app');
  const $topbar = document.getElementById('topbar');
  const $modalRoot = document.getElementById('modal-root');
  const $toast = document.getElementById('toast');

  // email: { email, verificado } o null si el usuario no tiene correo registrado
  const state = { session: null, me: null, email: null, channel: null };
  const USERNAME_RE = /^[a-z0-9_.-]{3,20}$/;
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const emailDe = (username) => `${username.toLowerCase()}@${cfg.EMAIL_DOMAIN}`;
  const hoy = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  const diasHasta = (fecha) => Math.round((new Date(fecha + 'T00:00:00') - new Date(hoy() + 'T00:00:00')) / 86400000);
  const fmtFecha = (d) => new Date(d + 'T00:00:00').toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtDinero = (n) => Number(n).toLocaleString(I18N.locale, { style: 'currency', currency: 'EUR' });
  const fmtHora = (ts) => new Date(ts).toLocaleString(I18N.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fmtDia = (ts) => new Date(ts).toLocaleDateString(I18N.locale);
  const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, I18N.locale);
  const setTitle = (s) => { document.title = s ? `${s} · ${t('app.title')}` : t('app.title'); };

  const COLORES = ['#b8322a', '#1f7a57', '#2f5d9e', '#8a4fb0', '#c27a13', '#13808a', '#a33e72', '#5a6b2a'];
  function avatar(p) {
    const s = (p && p.username) || '?';
    let h = 0;
    for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const ini = ((p && p.nombre) || s).trim().charAt(0).toUpperCase();
    return `<span class="avatar" style="background:${COLORES[h % COLORES.length]}">${esc(ini)}</span>`;
  }

  function estadoFecha(fecha) {
    const d = diasHasta(fecha);
    if (d > 1) return `<span class="pill">${t('date.days', { n: d })}</span>`;
    if (d === 1) return `<span class="pill">${t('date.tomorrow')}</span>`;
    if (d === 0) return `<span class="pill today">${t('date.today')}</span>`;
    return `<span class="pill past">${t('date.past')}</span>`;
  }

  let toastTimer;
  function toast(msg, tipo = 'ok') {
    $toast.textContent = msg;
    $toast.className = 'toast' + (tipo === 'error' ? ' error' : '');
    $toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $toast.hidden = true; }, 4000);
  }

  function errMsg(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e);
    const traducido = I18N.server(m);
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

  function setBusy(btn, busy, texto = t('common.wait')) {
    if (!btn) return;
    if (busy) { btn.dataset.txt = btn.textContent; btn.textContent = texto; btn.disabled = true; }
    else { btn.textContent = btn.dataset.txt || btn.textContent; btn.disabled = false; }
  }

  function showFormError(form, msg) {
    const el = form.querySelector('.form-error');
    el.textContent = msg;
    el.hidden = !msg;
  }

  const loading = () => `<div class="loading">${t('common.loading')}</div>`;
  function pantallaError(e) {
    $app.innerHTML = `<div class="card"><h2>${t('common.errorTitle')}</h2><p class="muted">${esc(errMsg(e))}</p>
      <a href="#/" class="btn btn-secondary">${t('common.backHome')}</a></div>`;
  }

  // ------------------------------------------------------------------
  // Selector de idioma
  // ------------------------------------------------------------------
  function selectorIdioma() {
    const opts = Object.entries(I18N.LANGS).map(([code, l]) =>
      `<option value="${code}" ${code === I18N.lang ? 'selected' : ''}>${l.flag} ${l.label}</option>`).join('');
    return `<select class="lang-select" aria-label="${t('lang.label')}" title="${t('lang.label')}">${opts}</select>`;
  }

  // Al cambiar el idioma se vuelve a pintar la vista actual
  document.addEventListener('change', (e) => {
    if (!e.target.classList || !e.target.classList.contains('lang-select')) return;
    I18N.setLang(e.target.value);
    route();
  });

  // ------------------------------------------------------------------
  // Modal
  // ------------------------------------------------------------------
  function openModal(html) {
    $modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    const backdrop = $modalRoot.firstElementChild;
    backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) closeModal(); });
    backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
    return backdrop.querySelector('.modal');
  }
  function closeModal() { $modalRoot.innerHTML = ''; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ------------------------------------------------------------------
  // Sesión y navegación
  // ------------------------------------------------------------------
  async function cargarPerfil() {
    const { data, error } = await sb.from('profiles').select('*').eq('id', state.session.user.id).maybeSingle();
    if (error) throw error;
    if (!data) { // usuario borrado o sin perfil
      await sb.auth.signOut();
      state.session = null; state.me = null;
      throw new Error(t('err.accountGone'));
    }
    state.me = data;
    await cargarMiEmail();
  }

  async function cargarMiEmail() {
    const { data, error } = await sb.from('user_emails').select('email, verificado')
      .eq('user_id', state.me.id).maybeSingle();
    state.email = error ? state.email : (data || null);
  }

  // Llama a la Edge Function "correos" y devuelve el mensaje de error real si falla
  async function invocarCorreos(body) {
    const { data, error } = await sb.functions.invoke('correos', {
      body: { ...body, lang: I18N.lang, base: location.origin + location.pathname },
    });
    if (error) {
      let msg = error.message;
      try { const b = await error.context.json(); if (b && b.error) msg = b.error; } catch (_) { /* nada */ }
      if (/Failed to send a request|Failed to fetch|not found/i.test(msg)) msg = t('err.functions');
      throw new Error(msg);
    }
    return data;
  }

  function renderTopbar() {
    if (!state.me) { $topbar.hidden = true; $topbar.innerHTML = ''; return; }
    const h = location.hash || '#/';
    const me = state.me;
    $topbar.hidden = false;
    $topbar.innerHTML = `<div class="topbar-inner">
      <a class="brand" href="#/">🎁 ${t('app.title')}</a>
      <nav class="nav">
        <a href="#/" class="${!h.startsWith('#/admin') ? 'active' : ''}">${t('nav.myGroups')}</a>
        ${me.is_admin ? `<a href="#/admin" class="${h.startsWith('#/admin') ? 'active' : ''}">${t('nav.admin')}</a>` : ''}
        <button class="who who-btn" id="btn-cuenta" title="${t('email.modalTitle')}">${esc(me.nombre)} · @${esc(me.username)}${me.is_admin ? ' <span class="pill admin">admin</span>' : ''}</button>
        ${selectorIdioma()}
        <button class="btn-secondary btn-sm" id="btn-logout">${t('nav.logout')}</button>
      </nav></div>
      ${bannerEmail()}`;
    $topbar.querySelector('#btn-logout').addEventListener('click', async () => {
      await sb.auth.signOut();
      state.session = null; state.me = null; state.email = null;
      navegar('#/login');
    });
    $topbar.querySelector('#btn-cuenta').addEventListener('click', () => modalMiCorreo());
    $topbar.querySelectorAll('[data-email-accion]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.emailAccion !== 'reenviar') return modalMiCorreo();
      setBusy(b, true, '…');
      try {
        await invocarCorreos({ accion: 'verificar' });
        toast(t('email.sent', { email: state.email.email }));
      } catch (e) { toast(errMsg(e), 'error'); }
      setBusy(b, false);
    }));
  }

  // Franja de aviso bajo la barra superior: sin correo / correo sin confirmar
  function bannerEmail() {
    if (!state.email) {
      return `<div class="email-banner missing"><div class="email-banner-inner">
        <span>${t('email.bannerMissing')}</span>
        <button class="btn-primary btn-sm" data-email-accion="registrar">${t('email.add')}</button></div></div>`;
    }
    if (!state.email.verificado) {
      return `<div class="email-banner"><div class="email-banner-inner">
        <span>${t('email.bannerUnverified', { email: `<b>${esc(state.email.email)}</b>` })}</span>
        <span class="email-banner-actions">
          <button class="btn-secondary btn-sm" data-email-accion="reenviar">${t('email.resend')}</button>
          <button class="btn-secondary btn-sm" data-email-accion="cambiar">${t('email.change')}</button>
        </span></div></div>`;
    }
    return '';
  }

  // Ventana "Mi correo": ver estado, registrar o cambiar el correo
  function modalMiCorreo() {
    const e = state.email;
    const estado = !e ? `<span class="muted">${t('email.none')}</span>`
      : `<b>${esc(e.email)}</b> ${e.verificado ? `<span class="tag-ok">${t('email.verified')}</span>` : `<span class="pill past">${t('email.unverified')}</span>`}`;
    const modal = openModal(`
      <h2>${t('email.modalTitle')}</h2>
      <p class="small">${t('email.current')}: ${estado}</p>
      <form id="f-email" novalidate>
        <label for="m-email">${t('email.label')}</label>
        <input id="m-email" name="email" type="email" maxlength="254" autocomplete="email" value="${e ? esc(e.email) : ''}" required>
        <div class="help">${t('email.help')}</div>
        <p class="form-error" hidden></p>
        <div class="form-actions">
          <button type="button" class="btn-secondary" data-close>${t('common.cancel')}</button>
          <button type="submit" class="btn-primary">${t('email.save')}</button>
        </div>
      </form>`);
    const f = modal.querySelector('#f-email');
    f.email.focus();
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      showFormError(f, '');
      const email = f.email.value.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return showFormError(f, t('email.errInvalid'));
      const btn = f.querySelector('button[type=submit]');
      setBusy(btn, true);
      const { error } = await sb.rpc('guardar_email', { p_email: email });
      if (error) { setBusy(btn, false); return showFormError(f, errMsg(error)); }
      await cargarMiEmail();
      if (state.email && !state.email.verificado) {
        try { await invocarCorreos({ accion: 'verificar' }); toast(t('email.sent', { email })); }
        catch (err) { toast(t('email.sendFailed', { msg: errMsg(err) }), 'error'); }
      }
      closeModal();
      renderTopbar();
    });
  }

  // Cambia de vista; si ya estamos en esa ruta, vuelve a pintarla
  function navegar(hash) {
    if (location.hash === hash) route();
    else location.hash = hash;
  }

  function limpiarCanal() {
    if (state.channel) { sb.removeChannel(state.channel); state.channel = null; }
  }

  // ------------------------------------------------------------------
  // Invitación pendiente (?inv=CODIGO). Se guarda mientras dure la visita,
  // para no perderla al cambiar de pestaña o de idioma.
  // ------------------------------------------------------------------
  const invPendiente = {
    get() { try { return sessionStorage.getItem('invitacion'); } catch (_) { return null; } },
    set(c) { try { sessionStorage.setItem('invitacion', c); } catch (_) { /* nada */ } },
    clear() { try { sessionStorage.removeItem('invitacion'); } catch (_) { /* nada */ } },
  };
  let infoInvCache = null;
  async function infoInvitacion(code) {
    if (infoInvCache && infoInvCache.code === code) return infoInvCache.data;
    const { data, error } = await sb.rpc('info_invitacion', { p_code: code });
    if (error) throw error;
    infoInvCache = { code, data: (data && data[0]) || null };
    return infoInvCache.data;
  }

  async function route() {
    limpiarCanal();
    closeModal();
    const [h, qs] = (location.hash.slice(1) || '/').split('?');
    const inv = new URLSearchParams(qs || '').get('inv');
    if (inv && /^[a-f0-9]{6,64}$/i.test(inv)) invPendiente.set(inv.toLowerCase());
    try {
      // Rutas que funcionan con o sin sesión
      if (h === '/verificar') {
        if (state.session && !state.me) await cargarPerfil();
        renderTopbar();
        return await viewVerificar(new URLSearchParams(qs || '').get('token'));
      }
      if (h === '/nueva-password') {
        renderTopbar();
        return viewNuevaPassword();
      }
      if (!state.session) {
        renderTopbar();
        if (h === '/recuperar') return viewRecuperar();
        return h === '/registro' ? viewRegistro() : viewLogin();
      }
      if (!state.me) await cargarPerfil();
      renderTopbar();
      if (h === '/recuperar') { location.hash = '#/'; return; }
      if (h === '/login' || h === '/registro') { location.hash = '#/'; return; }
      if (h.startsWith('/grupo/')) return await viewGrupo(h.split('/')[2]);
      if (h === '/admin') {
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

  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(); });

  sb.auth.onAuthStateChange((event, session) => {
    // No hacer llamadas a Supabase aquí dentro (recomendación de supabase-js)
    if (event === 'SIGNED_OUT') { state.session = null; state.me = null; state.email = null; }
    else if (session) { state.session = session; }
    if (event === 'PASSWORD_RECOVERY') state.recuperando = true;
  });

  // ------------------------------------------------------------------
  // Login / Registro
  // ------------------------------------------------------------------
  function authShell(tab, inner) {
    $app.innerHTML = `<section class="auth">
      <div class="auth-lang">${selectorIdioma()}</div>
      <div class="auth-hero"><div class="logo">🎁</div><h1>${t('app.title')}</h1>
        <p class="muted">${t('app.tagline')}</p></div>
      <div class="card">
        <div class="tabs">
          <a href="#/login" class="tab ${tab === 'login' ? 'active' : ''}">${t('auth.login')}</a>
          <a href="#/registro" class="tab ${tab === 'registro' ? 'active' : ''}">${t('auth.register')}</a>
        </div>
        <div id="inv-banner"></div>
        ${inner}
      </div></section>`;
    pintarBannerInvitacion(tab);
  }

  // Aviso "X te ha invitado" en las pantallas de inicio de sesión y registro
  async function pintarBannerInvitacion(tab) {
    const code = invPendiente.get();
    const box = document.getElementById('inv-banner');
    if (!code || !box) return;
    try {
      const inv = await infoInvitacion(code);
      if (!document.body.contains(box)) return;
      if (!inv) {
        invPendiente.clear();
        box.innerHTML = `<div class="inv-banner invalid">${t('invite.invalid')}</div>`;
        return;
      }
      const name = `${esc(inv.nombre)} (@${esc(inv.username)})`;
      box.innerHTML = `<div class="inv-banner">${t(tab === 'login' ? 'invite.bannerLogin' : 'invite.bannerRegister', { name })}</div>`;
    } catch (_) { /* sin aviso si falla: el registro funciona igual */ }
  }

  function viewLogin(mensaje = '') {
    setTitle(t('auth.login'));
    authShell('login', `<form id="f-login" novalidate>
      <label for="l-user">${t('auth.username')}</label>
      <input id="l-user" name="username" type="text" autocomplete="username" autocapitalize="none" required>
      <label for="l-pass">${t('auth.password')}</label>
      <input id="l-pass" name="password" type="password" autocomplete="current-password" required>
      <p class="form-error" ${mensaje ? '' : 'hidden'}>${esc(mensaje)}</p>
      <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('auth.enter')}</button>
      <p class="small" style="text-align:center;margin:1rem 0 0"><a href="#/recuperar">${t('forgot.link')}</a></p>
    </form>`);

    const f = document.getElementById('f-login');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = f.username.value.trim().toLowerCase();
      const password = f.password.value;
      if (!username || !password) return showFormError(f, t('auth.fillLogin'));
      const btn = f.querySelector('button');
      setBusy(btn, true, t('auth.entering'));
      showFormError(f, '');
      const { data, error } = await sb.auth.signInWithPassword({ email: emailDe(username), password });
      setBusy(btn, false);
      if (error) return showFormError(f, errMsg(error));
      state.session = data.session;
      state.me = null;
      navegar('#/');
    });
  }

  function viewRegistro() {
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

    const f = document.getElementById('f-reg');
    const boxAdmin = document.getElementById('admin-file');
    f.querySelectorAll('input[name=modo]').forEach((r) =>
      r.addEventListener('change', () => { boxAdmin.hidden = f.modo.value !== 'admin'; }));
    f.username.addEventListener('input', () => { f.username.value = f.username.value.toLowerCase(); });

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(f, '');
      const esAdmin = f.modo.value === 'admin';
      const nombre = f.nombre.value.trim();
      const username = f.username.value.trim().toLowerCase();
      const password = f.password.value;

      if (!nombre) return showFormError(f, t('auth.errName'));
      if (!USERNAME_RE.test(username)) return showFormError(f, t('auth.errUsername'));
      const emailReal = f.email.value.trim().toLowerCase();
      if (!EMAIL_RE.test(emailReal) || emailReal.length > 254) return showFormError(f, t('email.errInvalid'));
      if (password.length < 8) return showFormError(f, t('auth.errPassLen'));
      if (password !== f.password2.value) return showFormError(f, t('auth.errPassMatch'));

      let token = null;
      if (esAdmin) {
        const file = f.fichero.files[0];
        if (!file) return showFormError(f, t('auth.errNoFile'));
        if (file.size > 10000) return showFormError(f, t('auth.errBadFile'));
        token = (await file.text()).trim();
      }

      const btn = f.querySelector('button');
      setBusy(btn, true, t('auth.creating'));
      try {
        const disp = await sb.rpc('username_disponible', { p_username: username });
        if (disp.error) throw disp.error;
        if (!disp.data) throw new Error(t('err.usernameTaken'));

        if (esAdmin) {
          const v = await sb.rpc('verificar_token_admin', { p_token: token, p_username: username });
          if (v.error) throw v.error;
        }

        // Si viene de un enlace de invitación, el servidor crea los contactos al registrarse
        const invitacion = invPendiente.get();
        // email_real: el correo de verdad (el de inicio de sesión sigue siendo el interno)
        const metadata = { username, nombre, email_real: emailReal };
        if (invitacion) metadata.invitacion = invitacion;

        const { data, error } = await sb.auth.signUp({
          email: emailDe(username), password,
          options: { data: metadata },
        });
        if (error) throw error;
        if (!data.session) throw new Error(t('auth.confirmEmail'));
        state.session = data.session;
        state.me = null;
        const invitador = invitacion && infoInvCache && infoInvCache.code === invitacion ? infoInvCache.data : null;
        invPendiente.clear();

        if (esAdmin) {
          const r = await sb.rpc('reclamar_admin', { p_token: token });
          if (r.error) toast(t('auth.adminFailed', { msg: errMsg(r.error) }), 'error');
          else toast(t('auth.welcomeAdmin'));
        } else if (invitador) {
          toast(t('invite.joined', { name: invitador.nombre }));
        } else {
          toast(t('auth.welcome'));
        }

        // Correo de confirmación (si falla, la cuenta ya está creada y se puede reenviar después)
        try {
          await invocarCorreos({ accion: 'verificar' });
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

  // ------------------------------------------------------------------
  // Correo: confirmar, recuperar contraseña y nueva contraseña
  // ------------------------------------------------------------------
  // Tarjeta sencilla centrada (para pantallas sin barra superior)
  function tarjetaSimple(titulo, cuerpo) {
    $app.innerHTML = `<section class="auth">
      <div class="auth-lang">${selectorIdioma()}</div>
      <div class="auth-hero"><div class="logo">🎁</div><h1>${t('app.title')}</h1></div>
      <div class="card"><h2>${titulo}</h2>${cuerpo}</div></section>`;
  }

  // Enlace del correo de confirmación: #/verificar?token=...
  async function viewVerificar(token) {
    setTitle(t('verify.title'));
    const destino = state.session ? '#/' : '#/login';
    const pintar = (html) => {
      const cuerpo = `${html}<a href="${destino}" class="btn btn-primary btn-block" style="margin-top:1rem;text-align:center">${t('verify.continue')}</a>`;
      if (state.session) $app.innerHTML = `<div class="card" style="max-width:480px;margin:2rem auto"><h2>${t('verify.title')}</h2>${cuerpo}</div>`;
      else tarjetaSimple(t('verify.title'), cuerpo);
    };
    pintar(`<p class="muted">${t('verify.checking')}</p>`);
    const { error } = await sb.rpc('confirmar_email', { p_token: token || '' });
    if (error) return pintar(`<p class="form-error">${esc(errMsg(error))}</p>`);
    if (state.session) { await cargarMiEmail(); renderTopbar(); }
    pintar(`<p>${t('verify.ok')}</p>`);
  }

  // "¿Has olvidado tu contraseña?"
  function viewRecuperar() {
    setTitle(t('forgot.title'));
    tarjetaSimple(t('forgot.title'), `<form id="f-recuperar" novalidate>
      <p class="muted small">${t('forgot.intro')}</p>
      <label for="rc-user">${t('auth.username')}</label>
      <input id="rc-user" name="username" type="text" autocomplete="username" autocapitalize="none" required>
      <p class="form-error" hidden></p>
      <div id="rc-ok" class="inv-banner" hidden></div>
      <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('forgot.send')}</button>
      <p class="help" style="margin-top:.75rem">${t('forgot.noEmail')}</p>
      <p class="small" style="text-align:center;margin:1rem 0 0"><a href="#/login">${t('forgot.back')}</a></p>
    </form>`);
    const f = document.getElementById('f-recuperar');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(f, '');
      const username = f.username.value.trim().toLowerCase();
      if (!USERNAME_RE.test(username)) return showFormError(f, t('auth.errUsername'));
      const btn = f.querySelector('button');
      setBusy(btn, true, t('forgot.sending'));
      try {
        await invocarCorreos({ accion: 'recuperar', username });
        const ok = document.getElementById('rc-ok');
        ok.textContent = t('forgot.done');
        ok.hidden = false;
      } catch (err) {
        showFormError(f, errMsg(err));
      } finally {
        setBusy(btn, false);
      }
    });
  }

  // Al abrir el enlace del correo de recuperación: elegir contraseña nueva
  function viewNuevaPassword() {
    setTitle(t('newpass.title'));
    if (!state.session || state.enlaceCaducado) {
      state.enlaceCaducado = false;
      tarjetaSimple(t('newpass.title'), `<p class="form-error">${t('newpass.expired')}</p>
        <a href="#/recuperar" class="btn btn-primary btn-block" style="margin-top:1rem;text-align:center">${t('forgot.title')}</a>`);
      return;
    }
    tarjetaSimple(t('newpass.title'), `<form id="f-newpass" novalidate>
      <label for="np-pass">${t('auth.password')}</label>
      <input id="np-pass" name="password" type="password" autocomplete="new-password" required>
      <div class="help">${t('auth.passwordHelp')}</div>
      <label for="np-pass2">${t('auth.password2')}</label>
      <input id="np-pass2" name="password2" type="password" autocomplete="new-password" required>
      <p class="form-error" hidden></p>
      <button class="btn-primary btn-block" style="margin-top:1.25rem">${t('newpass.save')}</button>
    </form>`);
    const f = document.getElementById('f-newpass');
    f.password.focus();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(f, '');
      if (f.password.value.length < 8) return showFormError(f, t('auth.errPassLen'));
      if (f.password.value !== f.password2.value) return showFormError(f, t('auth.errPassMatch'));
      const btn = f.querySelector('button');
      setBusy(btn, true);
      const { error } = await sb.auth.updateUser({ password: f.password.value });
      setBusy(btn, false);
      if (error) return showFormError(f, errMsg(error));
      state.recuperando = false;
      state.me = null;
      toast(t('newpass.done'));
      navegar('#/');
    });
  }

  // ------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------
  async function contarMiembros(ids) {
    if (!ids.length) return {};
    const { data, error } = await sb.from('group_members').select('group_id').in('group_id', ids);
    if (error) throw error;
    const c = {};
    data.forEach((r) => { c[r.group_id] = (c[r.group_id] || 0) + 1; });
    return c;
  }

  function ordenarGrupos(grupos) {
    const h = hoy();
    const futuros = grupos.filter((g) => g.fecha >= h).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const pasados = grupos.filter((g) => g.fecha < h).sort((a, b) => b.fecha.localeCompare(a.fecha));
    return [...futuros, ...pasados];
  }

  function tarjetaGrupo(g, n) {
    return `<a class="group-card" href="#/grupo/${g.id}">
      <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:start">
        <h3>${esc(g.nombre)}</h3>${estadoFecha(g.fecha)}
      </div>
      <p class="desc">${esc(g.descripcion) || `<i>${t('group.noDesc')}</i>`}</p>
      <div class="meta"><span>📅 ${fmtFecha(g.fecha)}</span><span>💶 ${fmtDinero(g.limite_dinero)}</span><span>👥 ${n || 0}</span></div>
    </a>`;
  }

  async function viewDashboard() {
    setTitle(t('nav.myGroups'));
    $app.innerHTML = loading();
    const me = state.me;
    const [gRes, mRes, cRes] = await Promise.all([
      sb.from('groups').select('*'),
      sb.from('group_members').select('group_id').eq('user_id', me.id),
      sb.from('contacts').select('contact:profiles!contacts_contact_id_fkey(id, username, nombre)').eq('owner_id', me.id),
    ]);
    for (const r of [gRes, mRes, cRes]) if (r.error) throw r.error;

    const mios = new Set(mRes.data.map((r) => r.group_id));
    const grupos = ordenarGrupos(gRes.data.filter((g) => mios.has(g.id) || g.created_by === me.id));
    const conteo = await contarMiembros(grupos.map((g) => g.id));
    const contactos = cRes.data.map((r) => r.contact).filter(Boolean).sort(porNombre);

    $app.innerHTML = `
      <div class="page-head">
        <h1>${t('dash.hello', { name: esc(me.nombre) })}</h1>
        <div class="page-actions">
          <button class="btn-secondary" id="btn-invitar">${t('invite.button')}</button>
          <button class="btn-primary" id="btn-crear">${t('dash.createGroup')}</button>
        </div>
      </div>
      <div class="grid-main">
        <section>
          <div class="section-title"><h2>${t('nav.myGroups')}</h2><span class="muted small">${grupos.length}</span></div>
          ${grupos.length
            ? `<div class="groups-grid">${grupos.map((g) => tarjetaGrupo(g, conteo[g.id])).join('')}</div>`
            : `<div class="empty">${t('dash.noGroups')}</div>`}
        </section>
        <section class="card">
          <div class="section-title"><h2>${t('dash.contacts')}</h2><span class="muted small">${contactos.length}</span></div>
          ${contactos.length
            ? `<ul class="list">${contactos.map((c) => `<li>${avatar(c)}
                <div class="grow"><div class="name">${esc(c.nombre)}</div><div class="user-tag">@${esc(c.username)}</div></div>
                <button class="btn-danger btn-sm" data-quitar="${c.id}" title="${t('dash.removeContactTitle')}">${t('common.remove')}</button></li>`).join('')}</ul>`
            : `<p class="muted small">${t('dash.noContacts')}</p>`}
        </section>
      </div>`;

    document.getElementById('btn-crear').addEventListener('click', () => modalCrearGrupo(contactos));
    document.getElementById('btn-invitar').addEventListener('click', () => modalInvitar());
    $app.querySelectorAll('[data-quitar]').forEach((b) => b.addEventListener('click', async () => {
      setBusy(b, true, '…');
      const { error } = await sb.from('contacts').delete().eq('owner_id', me.id).eq('contact_id', b.dataset.quitar);
      if (error) { setBusy(b, false); return toast(errMsg(error), 'error'); }
      toast(t('dash.contactRemoved'));
      viewDashboard().catch(pantallaError);
    }));

    revisarInvitacionPendiente();
  }

  // ------------------------------------------------------------------
  // Invitaciones
  // ------------------------------------------------------------------
  // Usuario ya registrado que ha abierto un enlace: "X te ha invitado — ¿Añadir como contacto?"
  async function revisarInvitacionPendiente() {
    const code = invPendiente.get();
    if (!code) return;
    let inv;
    try { inv = await infoInvitacion(code); } catch (_) { return; }
    if (!inv) { invPendiente.clear(); return toast(t('invite.invalid'), 'error'); }
    if (inv.id === state.me.id) { invPendiente.clear(); return toast(t('invite.own')); }

    const modal = openModal(`
      <h2>${t('invite.pendingTitle', { name: esc(inv.nombre) })}</h2>
      <p>${t('invite.pendingText', { name: esc(inv.nombre), username: esc(inv.username) })}</p>
      <div class="form-actions">
        <button class="btn-secondary" id="inv-ignorar">${t('invite.ignore')}</button>
        <button class="btn-primary" id="inv-aceptar">${t('invite.accept')}</button>
      </div>`);
    modal.querySelector('#inv-ignorar').addEventListener('click', () => { invPendiente.clear(); closeModal(); });
    modal.querySelector('#inv-aceptar').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      setBusy(btn, true);
      const { error } = await sb.rpc('aceptar_invitacion', { p_code: code });
      if (error) { setBusy(btn, false); return toast(errMsg(error), 'error'); }
      invPendiente.clear();
      closeModal();
      toast(t('invite.accepted', { name: inv.nombre }));
      viewDashboard().catch(pantallaError);
    });
  }

  // Ventana "Invitar amigos": enlace personal reutilizable hasta que se renueve
  async function modalInvitar() {
    const puedeCompartir = typeof navigator.share === 'function';
    const modal = openModal(`
      <h2>${t('invite.title')}</h2>
      <p class="muted small">${t('invite.intro')}</p>
      <div class="inline-form">
        <input type="text" id="inv-link" readonly value="${t('common.loading')}">
        <button class="btn-primary btn-sm" id="inv-copiar" disabled>${t('invite.copy')}</button>
      </div>
      <p class="help">${t('invite.reusable')}</p>
      <div class="form-actions" style="justify-content:space-between;flex-wrap:wrap">
        <button class="btn-secondary btn-sm" id="inv-renovar" disabled>${t('invite.renew')}</button>
        <span style="display:flex;gap:.5rem">
          ${puedeCompartir ? `<button class="btn-secondary btn-sm" id="inv-compartir" disabled>${t('invite.share')}</button>` : ''}
          <button class="btn-secondary btn-sm" data-close>${t('common.close')}</button>
        </span>
      </div>`);

    const input = modal.querySelector('#inv-link');
    const btnCopiar = modal.querySelector('#inv-copiar');
    const btnRenovar = modal.querySelector('#inv-renovar');
    const btnCompartir = modal.querySelector('#inv-compartir');
    const botones = [btnCopiar, btnRenovar, btnCompartir].filter(Boolean);
    const enlace = (code) => `${location.origin}${location.pathname}#/registro?inv=${code}`;

    const cargar = async (regenerar) => {
      botones.forEach((b) => { b.disabled = true; });
      const { data, error } = await sb.rpc('obtener_invitacion', { p_regenerar: regenerar });
      botones.forEach((b) => { b.disabled = false; });
      if (error) { toast(errMsg(error), 'error'); return false; }
      input.value = enlace(data);
      return true;
    };

    input.addEventListener('focus', () => input.select());
    btnCopiar.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(input.value); }
      catch (_) { input.select(); document.execCommand('copy'); }
      toast(t('invite.copied'));
    });
    if (btnCompartir) btnCompartir.addEventListener('click', () => {
      navigator.share({ title: t('app.title'), text: t('invite.shareText'), url: input.value }).catch(() => {});
    });
    btnRenovar.addEventListener('click', async () => {
      if (!confirm(t('invite.confirmRenew'))) return;
      if (await cargar(true)) toast(t('invite.renewed'));
    });

    await cargar(false);
  }

  // ------------------------------------------------------------------
  // Crear grupo (usuario: con sus contactos; admin: con cualquiera)
  // ------------------------------------------------------------------
  async function modalCrearGrupo(contactos) {
    const me = state.me;
    let candidatos = contactos;
    if (me.is_admin) {
      const { data, error } = await sb.from('profiles').select('id, username, nombre').neq('id', me.id);
      if (error) return toast(errMsg(error), 'error');
      candidatos = data.sort(porNombre);
    }

    const sinCandidatos = !candidatos.length;
    const modal = openModal(`
      <h2>${t('create.title')}</h2>
      <p class="muted small">${t('create.intro')}</p>
      <form id="f-grupo" novalidate>
        <label for="g-nombre">${t('create.name')}</label>
        <input id="g-nombre" name="nombre" type="text" maxlength="80" placeholder="${t('create.namePh')}" required>
        <label for="g-desc">${t('create.desc')}</label>
        <textarea id="g-desc" name="descripcion" maxlength="2000" placeholder="${t('create.descPh')}"></textarea>
        <div class="row">
          <div><label for="g-lim">${t('create.limit')}</label>
            <input id="g-lim" name="limite" type="number" min="1" step="0.01" placeholder="20" required></div>
          <div><label for="g-fecha">${t('create.date')}</label>
            <input id="g-fecha" name="fecha" type="date" min="${hoy()}" required></div>
        </div>
        <label>${me.is_admin ? t('create.participantsAll') : t('create.participantsContacts')}</label>
        ${me.is_admin ? `<label class="check-inline"><input type="checkbox" name="incluirme" checked> ${t('create.includeMe')}</label>` : `<div class="help">${t('create.autoMe')}</div>`}
        ${sinCandidatos
          ? `<div class="empty small">${me.is_admin ? t('create.noUsers') : t('create.noContacts')}</div>`
          : `<input type="search" id="g-buscar" placeholder="${t('common.search')}" style="margin-top:.5rem">
             <div class="pick-list">${candidatos.map((c) => `<label data-q="${esc((c.nombre + ' ' + c.username).toLowerCase())}">
               <input type="checkbox" name="miembro" value="${c.id}"> ${avatar(c)}
               <span><span class="name">${esc(c.nombre)}</span> <span class="user-tag">@${esc(c.username)}</span></span></label>`).join('')}</div>`}
        <div class="help" id="g-count">${t('create.min')}</div>
        <p class="form-error" hidden></p>
        <div class="form-actions">
          <button type="button" class="btn-secondary" data-close>${t('common.cancel')}</button>
          <button type="submit" class="btn-primary" ${sinCandidatos ? 'disabled' : ''}>${t('create.submit')}</button>
        </div>
      </form>`);

    const f = modal.querySelector('#f-grupo');
    const buscar = modal.querySelector('#g-buscar');
    const contador = modal.querySelector('#g-count');
    const total = () => {
      const sel = f.querySelectorAll('input[name=miembro]:checked').length;
      const yo = me.is_admin ? (f.incluirme.checked ? 1 : 0) : 1;
      return sel + yo;
    };
    const actualizar = () => { contador.textContent = t('create.count', { n: total() }); };
    f.addEventListener('change', actualizar);
    actualizar();
    if (buscar) buscar.addEventListener('input', () => {
      const q = buscar.value.trim().toLowerCase();
      modal.querySelectorAll('.pick-list label').forEach((l) => { l.hidden = q && !l.dataset.q.includes(q); });
    });
    f.nombre.focus();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      showFormError(f, '');
      const nombre = f.nombre.value.trim();
      const limite = parseFloat(f.limite.value);
      const fecha = f.fecha.value;
      const miembros = [...f.querySelectorAll('input[name=miembro]:checked')].map((i) => i.value);
      if (!nombre) return showFormError(f, t('create.errName'));
      if (!(limite > 0)) return showFormError(f, t('create.errLimit'));
      if (!fecha) return showFormError(f, t('create.errDate'));
      if (fecha < hoy()) return showFormError(f, t('srv.pastDate'));
      if (total() < 3) return showFormError(f, t('srv.min3'));

      const btn = f.querySelector('button[type=submit]');
      setBusy(btn, true, t('create.drawing'));
      const { data, error } = await sb.rpc('crear_grupo', {
        p_nombre: nombre, p_descripcion: f.descripcion.value.trim(), p_limite: limite, p_fecha: fecha,
        p_miembros: miembros, p_incluirme: me.is_admin ? f.incluirme.checked : true,
      });
      setBusy(btn, false);
      if (error) return showFormError(f, errMsg(error));
      closeModal();
      toast(t('create.done'));
      location.hash = `#/grupo/${data}`;
    });
  }

  // ------------------------------------------------------------------
  // Página de grupo
  // ------------------------------------------------------------------
  async function viewGrupo(id) {
    $app.innerHTML = loading();
    const me = state.me;

    const gRes = await sb.from('groups').select('*').eq('id', id).maybeSingle();
    if (gRes.error) throw gRes.error;
    const g = gRes.data;
    if (!g) {
      setTitle(t('group.notFound'));
      $app.innerHTML = `<div class="card"><h2>${t('group.notFound')}</h2><p class="muted">${t('group.notFoundText')}</p><a href="#/">${t('group.back')}</a></div>`;
      return;
    }
    setTitle(g.nombre);

    const peticiones = [
      sb.from('group_members').select('user_id, profiles(id, username, nombre)').eq('group_id', id),
      // Solo MI asignación (también para el admin): el resto se consulta bajo demanda
      sb.from('assignments').select('giver_id, receiver_id').eq('group_id', id).eq('giver_id', me.id),
      sb.from('contacts').select('contact_id').eq('owner_id', me.id),
      sb.from('messages').select('id, user_id, contenido, created_at').eq('group_id', id)
        .order('created_at', { ascending: false }).limit(200),
    ];
    if (me.is_admin) peticiones.push(sb.from('profiles').select('id, username, nombre'));
    const [mRes, aRes, cRes, msgRes, pRes] = await Promise.all(peticiones);
    for (const r of [mRes, aRes, cRes, msgRes, pRes]) if (r && r.error) throw r.error;

    const miembros = mRes.data.map((r) => r.profiles).filter(Boolean).sort(porNombre);
    const perfiles = new Map();
    (pRes ? pRes.data : []).forEach((p) => perfiles.set(p.id, p));
    miembros.forEach((p) => perfiles.set(p.id, p));
    perfiles.set(me.id, me);

    const soyMiembro = miembros.some((m) => m.id === me.id);
    const miAsignacion = aRes.data.find((a) => a.giver_id === me.id);
    const destinatario = miAsignacion ? perfiles.get(miAsignacion.receiver_id) : null;
    const contactos = new Set(cRes.data.map((c) => c.contact_id));
    const mensajes = msgRes.data.reverse();
    const creador = g.created_by ? perfiles.get(g.created_by) : null;
    const nombreDe = (uid) => {
      if (!uid) return t('user.deleted');
      const p = perfiles.get(uid);
      return p ? p.nombre : t('user.former');
    };

    // --- Bloque superior: a quién te ha tocado ---
    let reveal;
    if (destinatario) {
      reveal = `<div class="reveal">
        <div><div class="label">${t('group.youGiveTo')}</div>
          <div class="secret hidden" id="secreto">${esc(destinatario.nombre)} <span style="opacity:.8;font-size:1rem">@${esc(destinatario.username)}</span></div></div>
        <button class="btn-sm" id="btn-reveal">${t('group.show')}</button></div>`;
    } else if (soyMiembro) {
      reveal = `<div class="reveal neutral"><div><b>${t('group.noDraw')}</b>
        <div class="muted small">${t('srv.min3')}.</div></div></div>`;
    } else {
      reveal = `<div class="reveal neutral"><div><b>${t('group.notMember')}</b>
        <div class="muted small">${t('group.viewingAsAdmin')}</div></div></div>`;
    }

    // --- Participantes ---
    const listaMiembros = miembros.map((m) => {
      let accion = '';
      if (m.id === me.id) accion = `<span class="pill">${t('common.you')}</span>`;
      else if (contactos.has(m.id)) accion = `<span class="tag-ok">${t('group.contact')}</span>`;
      else if (soyMiembro) accion = `<button class="btn-secondary btn-sm" data-agregar="${m.id}">${t('group.addContact')}</button>`;
      const quitar = me.is_admin ? `<button class="btn-danger btn-sm" data-quitar-miembro="${m.id}" title="${t('group.removeFromGroup')}">${t('common.remove')}</button>` : '';
      return `<li>${avatar(m)}<div class="grow"><div class="name">${esc(m.nombre)}</div>
        <div class="user-tag">@${esc(m.username)}</div></div>${accion}${quitar}</li>`;
    }).join('');

    // --- Consultar sorteo bajo demanda (super admin o creador del grupo) ---
    const puedoConsultar = me.is_admin || g.created_by === me.id;
    const haySorteo = miembros.length >= 3;
    let consultaHtml = '';
    if (puedoConsultar) {
      const dis = haySorteo ? '' : 'disabled';
      const opciones = miembros.map((m) =>
        `<option value="${m.id}" data-q="${esc((m.nombre + ' ' + m.username).toLowerCase())}">${esc(m.nombre)} (@${esc(m.username)})</option>`).join('');
      const bloque = (modo, titulo) => `
        <div class="consulta" data-modo="${modo}">
          <h3>${titulo}</h3>
          <input type="search" class="consulta-filtro" placeholder="${t('common.search')}" ${dis}>
          <div class="inline-form">
            <select class="consulta-sel" ${dis}><option value="">${t('gadmin.chooseUser')}</option>${opciones}</select>
            <button class="btn-primary btn-sm consulta-btn" ${dis}>${t('consulta.btn')}</button>
          </div>
          <div class="consulta-res" hidden></div>
        </div>`;
      consultaHtml = `<section class="card consulta-card">
        <h2>${t('consulta.title')}</h2>
        <p class="help">${haySorteo ? t('consulta.help') : t('gadmin.noDraw')}</p>
        ${bloque('regala', t('consulta.gives'))}
        ${bloque('recibe', t('consulta.receives'))}
        <div class="admin-actions"><button class="btn-secondary" id="btn-tabla" ${dis}>${t('consulta.showAll')}</button></div>
        <div class="consulta-res" id="tabla-res" hidden></div>
      </section>`;
    }

    // --- Panel admin del grupo ---
    let adminHtml = '';
    if (me.is_admin) {
      const noMiembros = [...perfiles.values()].filter((p) => !miembros.some((m) => m.id === p.id)).sort(porNombre);
      adminHtml = `<section class="card admin-card">
        <h2>${t('gadmin.title')}</h2>
        <h3 style="margin-top:1rem">${t('gadmin.addPerson')}</h3>
        ${noMiembros.length ? `<div class="inline-form"><select id="sel-add"><option value="">${t('gadmin.chooseUser')}</option>
          ${noMiembros.map((p) => `<option value="${p.id}">${esc(p.nombre)} (@${esc(p.username)})</option>`).join('')}</select>
          <button class="btn-primary btn-sm" id="btn-add">${t('gadmin.addRedraw')}</button></div>`
          : `<p class="muted small">${t('gadmin.allIn')}</p>`}
        <div class="admin-actions">
          <button class="btn-secondary" id="btn-resortear">${t('gadmin.redraw')}</button>
          <button class="btn-danger" id="btn-borrar-grupo">${t('gadmin.deleteGroup')}</button>
        </div>
        <p class="help">${t('gadmin.help')}</p>
      </section>`;
    }

    $app.innerHTML = `
      <p><a href="#/">${t('group.backGroups')}</a></p>
      ${reveal}
      <div class="grid-main">
        <div class="stack">
          <section class="card">
            <div style="display:flex;justify-content:space-between;gap:.5rem;align-items:start">
              <h1 style="font-size:1.5rem">${esc(g.nombre)}</h1>${estadoFecha(g.fecha)}</div>
            ${creador ? `<div class="muted small">${t('group.createdBy', { name: esc(creador.nombre) })}</div>` : ''}
            <div class="info-grid">
              <div><b>${fmtFecha(g.fecha)}</b><span>${t('group.date')}</span></div>
              <div><b>${fmtDinero(g.limite_dinero)}</b><span>${t('group.limit')}</span></div>
              <div><b>${miembros.length}</b><span>${t('group.participants')}</span></div>
            </div>
            <div class="descripcion">${esc(g.descripcion) || `<span class="muted">${t('group.noDesc')}.</span>`}</div>
          </section>
          <section class="card chat">
            <div class="section-title"><h2>${t('chat.title')}</h2></div>
            <div class="chat-messages" id="chat-msgs"></div>
            ${soyMiembro ? `<form class="chat-form" id="f-chat">
              <input name="texto" type="text" maxlength="2000" placeholder="${t('chat.placeholder')}" autocomplete="off">
              <button class="btn-primary">${t('chat.send')}</button></form>`
              : `<p class="muted small">${t('chat.onlyMembers')}</p>`}
          </section>
        </div>
        <div class="stack">
          <section class="card">
            <div class="section-title"><h2>${t('group.participants')}</h2><span class="muted small">${miembros.length}</span></div>
            <ul class="list">${listaMiembros}</ul>
          </section>
          ${consultaHtml}
          ${adminHtml}
        </div>
      </div>`;

    // --- Revelar / ocultar ---
    const btnReveal = document.getElementById('btn-reveal');
    if (btnReveal) btnReveal.addEventListener('click', () => {
      const s = document.getElementById('secreto');
      const oculto = s.classList.toggle('hidden');
      btnReveal.textContent = oculto ? t('group.show') : t('group.hide');
    });

    // --- Agregar contactos ---
    $app.querySelectorAll('[data-agregar]').forEach((b) => b.addEventListener('click', async () => {
      setBusy(b, true, '…');
      const { error } = await sb.from('contacts').insert({ owner_id: me.id, contact_id: b.dataset.agregar });
      if (error) { setBusy(b, false); return toast(errMsg(error), 'error'); }
      b.outerHTML = `<span class="tag-ok">${t('group.contact')}</span>`;
      toast(t('group.contactAdded'));
    }));

    // --- Chat ---
    const $msgs = document.getElementById('chat-msgs');
    const pintados = new Set();
    const pintarMensaje = (m) => {
      if (pintados.has(m.id)) return;
      pintados.add(m.id);
      const mio = m.user_id === me.id;
      const div = document.createElement('div');
      div.className = 'msg' + (mio ? ' mine' : '');
      div.innerHTML = `<div class="who">${mio ? t('common.you') : esc(nombreDe(m.user_id))} · ${fmtHora(m.created_at)}</div>
        <div class="bubble">${esc(m.contenido)}</div>`;
      const abajo = $msgs.scrollHeight - $msgs.scrollTop - $msgs.clientHeight < 80;
      $msgs.appendChild(div);
      if (abajo || mio) $msgs.scrollTop = $msgs.scrollHeight;
    };
    if (!mensajes.length) $msgs.innerHTML = `<p class="muted small" id="chat-vacio" style="text-align:center;margin:auto">${t('chat.empty')}</p>`;
    mensajes.forEach(pintarMensaje);
    $msgs.scrollTop = $msgs.scrollHeight;
    const recibir = (m) => { document.getElementById('chat-vacio')?.remove(); pintarMensaje(m); };

    // Nombre único: al recargar la vista no se reutiliza un canal ya suscrito
    limpiarCanal();
    state.channel = sb.channel(`grupo-${id}-${Date.now()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${id}` },
        (payload) => recibir(payload.new))
      .subscribe();

    const fChat = document.getElementById('f-chat');
    if (fChat) fChat.addEventListener('submit', async (e) => {
      e.preventDefault();
      const texto = fChat.texto.value.trim();
      if (!texto) return;
      const btn = fChat.querySelector('button');
      btn.disabled = true;
      const { data, error } = await sb.from('messages')
        .insert({ group_id: id, user_id: me.id, contenido: texto }).select().single();
      btn.disabled = false;
      if (error) return toast(errMsg(error), 'error');
      fChat.texto.value = '';
      fChat.texto.focus();
      recibir(data);
    });

    // --- Consultar sorteo: cada consulta se pide al servidor en el momento ---
    if (puedoConsultar) {
      const persona = (uid) => {
        const p = perfiles.get(uid);
        return p ? `<b>${esc(p.nombre)}</b> <span class="user-tag">@${esc(p.username)}</span>` : `<b>${esc(nombreDe(uid))}</b>`;
      };
      const pareja = (a) => `<div class="pareja"><span>${persona(a.giver_id)}</span><span class="flecha">🎁→</span><span>${persona(a.receiver_id)}</span></div>`;
      // Al ocultar se borra del DOM, no solo se esconde
      const mostrar = (res, html) => {
        res.innerHTML = `${html}<button class="btn-secondary btn-sm consulta-ocultar">${t('group.hide')}</button>`;
        res.hidden = false;
        res.querySelector('.consulta-ocultar').addEventListener('click', () => { res.hidden = true; res.innerHTML = ''; });
      };

      $app.querySelectorAll('.consulta').forEach((box) => {
        const filtro = box.querySelector('.consulta-filtro');
        const sel = box.querySelector('.consulta-sel');
        const btn = box.querySelector('.consulta-btn');
        const res = box.querySelector('.consulta-res');
        filtro.addEventListener('input', () => {
          const q = filtro.value.trim().toLowerCase();
          let primera = null;
          [...sel.options].forEach((o) => {
            if (!o.value) return;
            const visible = !q || o.dataset.q.includes(q);
            o.hidden = !visible;
            if (visible && !primera) primera = o;
          });
          const actual = sel.selectedOptions[0];
          if (q && primera && (!actual || !actual.value || actual.hidden)) sel.value = primera.value;
        });
        btn.addEventListener('click', async () => {
          const uid = sel.value;
          if (!uid) return toast(t('gadmin.chooseFirst'), 'error');
          setBusy(btn, true, '…');
          const { data, error } = await sb.rpc('consultar_sorteo', { p_group: id, p_user: uid, p_modo: box.dataset.modo });
          setBusy(btn, false);
          if (error) return toast(errMsg(error), 'error');
          mostrar(res, data.length ? data.map(pareja).join('') : `<p class="muted small">${t('consulta.none')}</p>`);
        });
      });

      const btnTabla = document.getElementById('btn-tabla');
      btnTabla.addEventListener('click', async () => {
        if (!confirm(t('consulta.confirmAll'))) return;
        setBusy(btnTabla, true, '…');
        const { data, error } = await sb.rpc('consultar_sorteo', { p_group: id, p_user: null, p_modo: 'todo' });
        setBusy(btnTabla, false);
        if (error) return toast(errMsg(error), 'error');
        const nom = (uid) => (perfiles.get(uid)?.nombre || '');
        const filas = data.slice().sort((x, y) => nom(x.giver_id).localeCompare(nom(y.giver_id), I18N.locale));
        mostrar(document.getElementById('tabla-res'), `<h3>${t('gadmin.who')}</h3>
          <div class="table-wrap"><table><thead><tr><th>${t('gadmin.gives')}</th><th></th><th>${t('gadmin.to')}</th></tr></thead><tbody>
          ${filas.map((a) => `<tr><td>${persona(a.giver_id)}</td><td>🎁→</td><td>${persona(a.receiver_id)}</td></tr>`).join('')}
          </tbody></table></div>`);
      });
    }

    // --- Acciones de admin ---
    if (me.is_admin) {
      const recargar = () => viewGrupo(id).catch(pantallaError);
      const accion = async (btn, rpc, args, ok, textoBusy) => {
        setBusy(btn, true, textoBusy);
        const { error } = await sb.rpc(rpc, args);
        if (error) { setBusy(btn, false); return toast(errMsg(error), 'error'); }
        toast(ok);
        recargar();
      };

      document.getElementById('btn-resortear').addEventListener('click', (e) => {
        if (!confirm(t('gadmin.confirmRedraw'))) return;
        accion(e.currentTarget, 'admin_repetir_sorteo', { gid: id }, t('gadmin.redrawn'), t('create.drawing'));
      });
      document.getElementById('btn-borrar-grupo').addEventListener('click', async (e) => {
        if (!confirm(t('gadmin.confirmDelete', { name: g.nombre }))) return;
        const btn = e.currentTarget;
        setBusy(btn, true, t('gadmin.deleting'));
        const { error } = await sb.rpc('admin_eliminar_grupo', { gid: id });
        if (error) { setBusy(btn, false); return toast(errMsg(error), 'error'); }
        toast(t('gadmin.deleted'));
        location.hash = '#/admin';
      });
      const btnAdd = document.getElementById('btn-add');
      if (btnAdd) btnAdd.addEventListener('click', (e) => {
        const uid = document.getElementById('sel-add').value;
        if (!uid) return toast(t('gadmin.chooseFirst'), 'error');
        if (!confirm(t('gadmin.confirmAdd', { name: nombreDe(uid) }))) return;
        accion(e.currentTarget, 'admin_add_member', { gid: id, uid }, t('gadmin.added'), t('gadmin.adding'));
      });
      $app.querySelectorAll('[data-quitar-miembro]').forEach((b) => b.addEventListener('click', (e) => {
        const uid = b.dataset.quitarMiembro;
        const aviso = miembros.length - 1 < 3 ? '\n\n' + t('gadmin.warnFew') : '';
        if (!confirm(t('gadmin.confirmRemove', { name: nombreDe(uid) }) + aviso)) return;
        accion(e.currentTarget, 'admin_remove_member', { gid: id, uid }, t('gadmin.removed'), '…');
      }));
    }
  }

  // ------------------------------------------------------------------
  // Panel de super admin
  // ------------------------------------------------------------------
  async function viewAdmin() {
    setTitle(t('nav.admin'));
    $app.innerHTML = loading();
    const me = state.me;
    const [pRes, gRes, mRes, eRes] = await Promise.all([
      sb.from('profiles').select('*').order('created_at'),
      sb.from('groups').select('*'),
      sb.from('group_members').select('group_id, user_id'),
      sb.from('user_emails').select('user_id, email, verificado'),
    ]);
    for (const r of [pRes, gRes, mRes]) if (r.error) throw r.error;

    const usuarios = pRes.data;
    // Si la tabla de correos aún no existe (SQL sin actualizar), el panel funciona igual
    const correos = new Map((eRes.error ? [] : eRes.data).map((e) => [e.user_id, e]));
    const celdaCorreo = (uid) => {
      const e = correos.get(uid);
      if (!e) return `<span class="muted small">${t('email.none')}</span>`;
      return `${esc(e.email)} ${e.verificado ? `<span class="tag-ok" title="${t('email.verified')}">✓</span>`
        : `<span class="pill past">${t('email.unverified')}</span>`}`;
    };
    const grupos = ordenarGrupos(gRes.data);
    const porUsuario = {}, porGrupo = {};
    mRes.data.forEach((r) => {
      porUsuario[r.user_id] = (porUsuario[r.user_id] || 0) + 1;
      porGrupo[r.group_id] = (porGrupo[r.group_id] || 0) + 1;
    });

    $app.innerHTML = `
      <div class="page-head"><h1>${t('admin.title')}</h1>
        <button class="btn-primary" id="btn-crear">${t('dash.createGroup')}</button></div>
      <div class="stats">
        <div class="stat"><b>${usuarios.length}</b><span>${t('admin.statUsers')}</span></div>
        <div class="stat"><b>${grupos.length}</b><span>${t('admin.statGroups')}</span></div>
        <div class="stat"><b>${grupos.filter((g) => g.fecha >= hoy()).length}</b><span>${t('admin.statActive')}</span></div>
      </div>
      <div class="stack">
        <section class="card">
          <div class="section-title"><h2>${t('admin.users')}</h2></div>
          <input type="search" id="buscar-user" placeholder="${t('admin.searchUser')}" style="margin-bottom:.5rem">
          <div class="table-wrap"><table>
            <thead><tr><th>${t('auth.name')}</th><th>${t('auth.username')}</th><th>${t('email.short')}</th><th>${t('admin.colRole')}</th>
              <th>${t('admin.statGroups')}</th><th>${t('admin.colJoined')}</th><th></th></tr></thead>
            <tbody>${usuarios.map((u) => `<tr data-q="${esc((u.nombre + ' ' + u.username).toLowerCase())}">
              <td><div style="display:flex;align-items:center;gap:.5rem">${avatar(u)} ${esc(u.nombre)}</div></td>
              <td class="user-tag">@${esc(u.username)}</td>
              <td class="small">${celdaCorreo(u.id)}</td>
              <td>${u.is_admin ? `<span class="pill admin">${t('admin.roleAdmin')}</span>` : t('auth.modeUser')}</td>
              <td>${porUsuario[u.id] || 0}</td>
              <td class="small muted">${fmtDia(u.created_at)}</td>
              <td style="text-align:right">${u.id === me.id ? `<span class="muted small">${t('common.you')}</span>`
                : `<button class="btn-danger btn-sm" data-borrar="${u.id}" data-nombre="${esc(u.nombre)}">${t('common.delete')}</button>`}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </section>
        <section>
          <div class="section-title"><h2>${t('admin.allGroups')}</h2><span class="muted small">${grupos.length}</span></div>
          ${grupos.length ? `<div class="groups-grid">${grupos.map((g) => tarjetaGrupo(g, porGrupo[g.id])).join('')}</div>`
            : `<div class="empty">${t('admin.noGroups')}</div>`}
        </section>
      </div>`;

    document.getElementById('btn-crear').addEventListener('click', () => modalCrearGrupo([]));
    const buscar = document.getElementById('buscar-user');
    buscar.addEventListener('input', () => {
      const q = buscar.value.trim().toLowerCase();
      $app.querySelectorAll('tbody tr').forEach((tr) => { tr.hidden = q && !tr.dataset.q.includes(q); });
    });
    $app.querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm(t('admin.confirmDeleteUser', { name: b.dataset.nombre }))) return;
      setBusy(b, true, '…');
      const { error } = await sb.rpc('admin_eliminar_usuario', { uid: b.dataset.borrar });
      if (error) { setBusy(b, false); return toast(errMsg(error), 'error'); }
      toast(t('admin.userDeleted'));
      viewAdmin().catch(pantallaError);
    }));
  }

  // ------------------------------------------------------------------
  // Arranque
  // ------------------------------------------------------------------
  (async () => {
    $app.innerHTML = loading();
    const { data } = await sb.auth.getSession();
    state.session = data.session;
    // Llegada desde el enlace de "recuperar contraseña"
    if (state.session && (vieneDeRecuperacion || state.recuperando)) {
      history.replaceState(null, '', '#/nueva-password');
    } else if (errorEnlace && /[#&]error/.test(hashInicial)) {
      // Enlace caducado o ya usado
      state.enlaceCaducado = true;
      history.replaceState(null, '', '#/nueva-password');
    }
    route();
  })();
})();
