// Seguridad (XSS): un nombre, descripción o correo malicioso NUNCA se convierte en HTML real.
import { describe, it, expect, afterEach } from 'vitest';
import { esc } from '../../../src/lib/dom.js';
import { avatar } from '../../../src/components/ui.js';
import { tarjetaGrupo } from '../../../src/components/tarjetaGrupo.js';
import { bannerCorreo } from '../../../src/components/bannerCorreo.js';
import { participantesHtml } from '../../../src/views/grupo/participantes.js';
import { state } from '../../../src/core/state.js';
import { montar } from '../utils.js';

const ATAQUE = `<img src=x onerror="alert('xss')"><script>alert(1)</script>"'&`;

/** ¿Hay algún elemento o atributo peligroso en lo pintado? */
function inyectado(raiz) {
  const peligrosos = raiz.querySelectorAll('img, script, iframe, svg, [onerror], [onload], [onclick]');
  return peligrosos.length > 0;
}

afterEach(() => { state.email = null; });

describe('esc()', () => {
  it('escapa los 5 caracteres especiales de HTML', () => {
    expect(esc(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });
  it('acepta null, undefined y números', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
    expect(esc(42)).toBe('42');
  });
});

describe('componentes con datos maliciosos', () => {
  it('tarjetaGrupo: nombre y descripción', () => {
    const raiz = montar(tarjetaGrupo({ id: 'g1', nombre: ATAQUE, descripcion: ATAQUE, fecha: '2030-01-01', limite_dinero: 20 }, 3));
    expect(inyectado(raiz)).toBe(false);
    expect(raiz.textContent).toContain(ATAQUE);
  });

  it('avatar: la inicial de un nombre malicioso', () => {
    const raiz = montar(avatar({ username: 'x', nombre: ATAQUE }));
    expect(inyectado(raiz)).toBe(false);
    expect(raiz.textContent).toBe('<');
  });

  it('participantes del grupo: nombre y username', () => {
    const malo = { id: 'u2', nombre: ATAQUE, username: ATAQUE };
    const ctx = { me: { id: 'u1', is_admin: true }, miembros: [malo], contactos: new Set(), soyMiembro: true };
    const raiz = montar(participantesHtml(ctx));
    expect(inyectado(raiz)).toBe(false);
    expect(raiz.textContent).toContain(ATAQUE);
  });

  it('franja del correo: un correo malicioso sin confirmar', () => {
    state.email = { email: ATAQUE, verificado: false };
    const raiz = montar(bannerCorreo());
    expect(inyectado(raiz)).toBe(false);
    expect(raiz.textContent).toContain(ATAQUE);
  });
});
