// errMsg(): cualquier error → mensaje claro y traducido.
import { describe, it, expect, afterEach } from 'vitest';
import { errMsg } from '../../../src/lib/errores.js';
import { t, setLang } from '../../../src/i18n/index.js';

afterEach(() => setLang('es'));

describe('errMsg()', () => {
  it.each([
    ['Invalid login credentials', 'err.badLogin'],
    ['User already registered', 'err.usernameTaken'],
    ['Password should be at least 8 characters', 'err.weakPass'],
    ['Database error saving new user', 'err.dbUser'],
    ['Email address "x@y" is invalid', 'err.email'],
    ['email rate limit exceeded', 'err.rate'],
    ['Failed to fetch', 'err.network'],
  ])('traduce "%s"', (mensaje, clave) => {
    expect(errMsg({ message: mensaje })).toBe(t(clave));
  });

  it('traduce los errores de la base de datos al idioma actual', () => {
    setLang('de');
    expect(errMsg({ message: 'Solo el super admin puede hacer esto' })).toBe('Nur der Super-Admin darf das');
  });

  it('acepta errores con otros formatos (error_description, msg, texto)', () => {
    expect(errMsg({ error_description: 'Invalid login credentials' })).toBe(t('err.badLogin'));
    expect(errMsg({ msg: 'Failed to fetch' })).toBe(t('err.network'));
    expect(errMsg('algo raro')).toBe('algo raro');
  });

  it('deja tal cual un mensaje desconocido', () => {
    expect(errMsg(new Error('Mensaje desconocido'))).toBe('Mensaje desconocido');
  });
});
