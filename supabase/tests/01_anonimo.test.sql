-- 01 · Acceso SIN sesión (visitante anónimo con la clave pública)
-- Sin iniciar sesión no se puede leer ninguna tabla y solo funcionan las 4 funciones públicas.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Datos de prueba (aunque existan, un anónimo no debe ver nada)
do $$ begin
  perform tests.crear_usuario('ana');
  perform tests.crear_usuario('beto');
  perform tests.crear_usuario('carla');
  perform tests.crear_grupo('ana', array['beto', 'carla']);
end $$;

-- Ninguna tabla es legible sin sesión (permiso denegado = 42501)
select matches(tests.ejecutar_como(null, format('select * from public.%I', tabla)), '^42501',
               format('anónimo NO puede leer la tabla %s', tabla))
from unnest(array['profiles', 'contacts', 'groups', 'group_members', 'assignments', 'messages',
                  'admin_secret', 'admin_tokens_usados', 'invitaciones', 'user_emails']) as tabla;

-- Ni escribir
select matches(tests.ejecutar_como(null, $q$insert into public.messages (group_id, user_id, contenido)
                                         select id, null, 'hola' from public.groups limit 1$q$), '^42501',
               'anónimo NO puede escribir mensajes');

-- Solo las 4 funciones públicas se pueden usar sin sesión
select is(tests.ejecutar_como(null, $q$select public.username_disponible('nadie')$q$), 'ok',
          'anónimo SÍ puede usar username_disponible');
select is(tests.ejecutar_como(null, $q$select * from public.info_invitacion('abc')$q$), 'ok',
          'anónimo SÍ puede usar info_invitacion');
select matches(tests.ejecutar_como(null, $q$select public.confirmar_email('token-falso')$q$),
               'Enlace de confirmación no válido o caducado',
               'anónimo puede llamar a confirmar_email (y falla con un token falso)');
select matches(tests.ejecutar_como(null, $q$select public.verificar_token_admin('falso', 'ana')$q$),
               '^P0001',
               'anónimo puede llamar a verificar_token_admin (y falla con un fichero falso)');

select matches(tests.ejecutar_como(null, format('select public.%s', f)), '^42501',
               format('anónimo NO puede usar %s', split_part(f, '(', 1)))
from unnest(array[
  $f$crear_grupo('x', '', 10, current_date, '{}', true)$f$,
  $f$obtener_invitacion(false)$f$,
  $f$aceptar_invitacion('abc')$f$,
  $f$guardar_email('a@b.com')$f$,
  $f$reclamar_admin('x')$f$,
  $f$editar_grupo(gen_random_uuid(), 'x', '', 10, current_date)$f$,
  $f$consultar_sorteo(gen_random_uuid(), null, 'todo')$f$,
  $f$admin_repetir_sorteo(gen_random_uuid())$f$,
  $f$admin_eliminar_usuario(gen_random_uuid())$f$,
  $f$preparar_verificacion(gen_random_uuid())$f$,
  $f$preparar_recuperacion('ana')$f$,
  $f$_sortear(gen_random_uuid())$f$,
  $f$_validar_token_admin('x', 'ana')$f$,
  $f$_conectar_contactos(gen_random_uuid(), gen_random_uuid())$f$
]) as f;

select * from finish();
rollback;
