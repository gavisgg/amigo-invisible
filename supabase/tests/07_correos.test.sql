-- 07 · CORREOS ⭐: privacidad del correo, enlaces de un solo uso y límites anti-abuso.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario('ana', false, '{"email_real": "Ana@Correo.com"}');
  perform tests.crear_usuario('beto', false, '{"email_real": "beto@correo.com"}');
  perform tests.crear_usuario('sincorreo');
  perform tests.crear_usuario('jefa', true);
end $$;

-- ---------------------------------------------------------------------
-- Privacidad
-- ---------------------------------------------------------------------
select is((select email from public.user_emails where user_id = tests.id('ana')), 'ana@correo.com',
          'el correo del registro se guarda (en minúsculas) sin confirmar');
-- (Solo se pueden leer las columnas user_id, email y verificado: "select *" está prohibido a propósito)
select matches(tests.ejecutar_como('ana', 'select * from public.user_emails'), '^42501',
               'NO se puede hacer select * (incluiría el código secreto)');
select is(tests.contar_como('ana', 'select user_id, email, verificado from public.user_emails'), 1::bigint,
          'cada usuario ve solo su correo…');
select is(tests.contar_como('ana', 'select user_id from public.user_emails where user_id <> auth.uid()'), 0::bigint,
          '…y ninguno ajeno');
select is(tests.contar_como('jefa', 'select user_id, email, verificado from public.user_emails'), 2::bigint,
          'el super admin ve todos los correos');
select matches(tests.ejecutar_como(u, 'select token_hash from public.user_emails'), '^42501',
               format('%s NO puede leer el código secreto de confirmación', u))
from unnest(array['ana', 'jefa']) as u;
select matches(tests.ejecutar_como('ana', 'select token_expira, ultimo_envio, ultimo_reset from public.user_emails'), '^42501',
               'ni los contadores internos');
select matches(tests.ejecutar_como('ana', $q$update public.user_emails set verificado = true$q$), '^42501',
               'NO se puede marcar el correo como confirmado a mano');

-- ---------------------------------------------------------------------
-- Funciones solo para la Edge Function (service_role)
-- ---------------------------------------------------------------------
select matches(tests.ejecutar_como('ana', format('select * from public.preparar_verificacion(%L)', tests.id('ana'))), '^42501',
               'un usuario NO puede generar enlaces de confirmación');
select matches(tests.ejecutar_como('ana', $q$select * from public.preparar_recuperacion('beto')$q$), '^42501',
               'un usuario NO puede preparar la recuperación de otro');

-- ---------------------------------------------------------------------
-- Confirmación del correo
-- ---------------------------------------------------------------------
create temp table tk as
  select tests.valor_como('service_role', format('select token from public.preparar_verificacion(%L)', tests.id('ana'))) as token;
select ok(length((select token from tk)) = 48, 'la Edge Function obtiene un enlace de confirmación (48 caracteres)');
select isnt((select token_hash from public.user_emails where user_id = tests.id('ana')), (select token from tk),
            'en la base de datos se guarda el hash, NO el código');

select matches(tests.ejecutar_como('service_role', format('select * from public.preparar_verificacion(%L)', tests.id('ana'))),
               'Espera un minuto antes de pedir otro correo', 'límite: 1 correo de confirmación por minuto');

select matches(tests.ejecutar_como(null, $q$select public.confirmar_email('codigo-falso')$q$),
               'Enlace de confirmación no válido o caducado', 'un enlace falso no confirma nada');
select is(tests.ejecutar_como(null, format('select public.confirmar_email(%L)', (select token from tk))), 'ok',
          'el enlace correcto confirma el correo (sin necesidad de sesión)');
select is((select verificado from public.user_emails where user_id = tests.id('ana')), true, 'el correo queda confirmado');
select matches(tests.ejecutar_como(null, format('select public.confirmar_email(%L)', (select token from tk))),
               'Enlace de confirmación no válido o caducado', 'el mismo enlace NO sirve una segunda vez');
select matches(tests.ejecutar_como('service_role', format('select * from public.preparar_verificacion(%L)', tests.id('ana'))),
               'Tu correo ya está confirmado', 'no se envía confirmación a un correo ya confirmado');

-- Enlace caducado
update public.user_emails set ultimo_envio = null where user_id = tests.id('beto');
create temp table tk2 as
  select tests.valor_como('service_role', format('select token from public.preparar_verificacion(%L)', tests.id('beto'))) as token;
update public.user_emails set token_expira = now() - interval '1 minute' where user_id = tests.id('beto');
select matches(tests.ejecutar_como(null, format('select public.confirmar_email(%L)', (select token from tk2))),
               'Enlace de confirmación no válido o caducado', 'un enlace caducado (más de 24 h) no confirma');

-- ---------------------------------------------------------------------
-- Guardar / cambiar el correo
-- ---------------------------------------------------------------------
select matches(tests.ejecutar_como('ana', $q$select public.guardar_email('no-es-un-correo')$q$),
               'Correo no válido', 'se rechaza un correo con formato inválido');
select is(tests.ejecutar_como('ana', $q$select public.guardar_email('ana@correo.com')$q$), 'ok',
          'guardar el mismo correo…');
select is((select verificado from public.user_emails where user_id = tests.id('ana')), true, '…lo mantiene confirmado');
select is(tests.ejecutar_como('ana', $q$select public.guardar_email('ana.nueva@correo.com')$q$), 'ok', 'cambiar de correo…');
select is((select verificado from public.user_emails where user_id = tests.id('ana')), false, '…lo deja SIN confirmar');
select is(tests.ejecutar_como('sincorreo', $q$select public.guardar_email('nuevo@correo.com')$q$), 'ok',
          'un usuario sin correo puede registrar uno');

-- ---------------------------------------------------------------------
-- Recuperar contraseña
-- ---------------------------------------------------------------------
select is(tests.contar_como('service_role', $q$select * from public.preparar_recuperacion('beto')$q$), 0::bigint,
          'NO se envía recuperación a un correo sin confirmar');
select is(tests.contar_como('service_role', $q$select * from public.preparar_recuperacion('no-existe')$q$), 0::bigint,
          'un username inexistente no devuelve nada (sin dar pistas)');

update public.user_emails set verificado = true where user_id = tests.id('beto');
select is(tests.contar_como('service_role', $q$select * from public.preparar_recuperacion('beto')$q$), 1::bigint,
          'con el correo confirmado se prepara la recuperación');
select is(tests.contar_como('service_role', $q$select * from public.preparar_recuperacion('beto')$q$), 0::bigint,
          'límite: no se repite antes de 5 minutos');

select * from finish();
rollback;
