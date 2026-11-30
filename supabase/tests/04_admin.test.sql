-- 04 · SUPER ADMIN ⭐: nadie puede hacerse admin ni usar sus funciones sin serlo.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario(u) from unnest(array['ana', 'beto', 'carla', 'nuevo', 'nueva2', 'nueva3', 'nueva4']) u;
  perform tests.crear_usuario('jefa', true);
  perform tests.crear_grupo('ana', array['beto', 'carla'], 'Grupo');
  insert into public.admin_secret (id, secret) values (1, 'clave-maestra-de-test');
end $$;

-- ---------------------------------------------------------------------
-- Un usuario normal NO puede usar funciones de admin
-- ---------------------------------------------------------------------
select matches(tests.ejecutar_como('ana', format(sentencia, tests.grupo('Grupo'), tests.id('beto'))),
               'Solo el super admin puede hacer esto',
               format('usuario normal NO puede: %s', split_part(sentencia, '(', 1)))
from unnest(array[
  'select public.admin_repetir_sorteo(%L)',
  'select public.admin_add_member(%L, %L)',
  'select public.admin_remove_member(%L, %L)',
  'select public.admin_eliminar_grupo(%L)'
]) as sentencia;
select matches(tests.ejecutar_como('ana', format('select public.admin_eliminar_usuario(%L)', tests.id('beto'))),
               'Solo el super admin puede hacer esto', 'usuario normal NO puede eliminar usuarios');
select ok((select count(*) from public.profiles where username = 'beto') = 1, 'beto sigue existiendo');

-- NO puede hacerse admin a sí mismo ni leer los secretos
select matches(tests.ejecutar_como('ana', 'update public.profiles set is_admin = true where id = auth.uid()'), '^42501',
               'NO puede ponerse is_admin = true');
select is((select is_admin from public.profiles where username = 'ana'), false, 'sigue sin ser admin');
select matches(tests.ejecutar_como('ana', 'select * from public.admin_secret'), '^42501', 'NO puede leer la clave maestra');
select matches(tests.ejecutar_como('ana', 'select * from public.admin_tokens_usados'), '^42501', 'NO puede leer los ficheros usados');
select is(tests.ejecutar_como('ana', $q$update public.profiles set nombre = 'Ana Nueva' where id = auth.uid()$q$), 'ok',
          'SÍ puede cambiar su propio nombre');
select is(tests.contar_como('ana', $q$select 1 from public.profiles where nombre = 'Ana Nueva'$q$), 1::bigint,
          'y el cambio se guarda');
select is(tests.ejecutar_como('ana', format($q$update public.profiles set nombre = 'Hackeado' where id = %L$q$, tests.id('beto'))), 'ok',
          'intentar cambiar el nombre de otro no da error…');
select is((select nombre from public.profiles where username = 'beto'), 'Beto', '…pero no cambia nada');

-- ---------------------------------------------------------------------
-- El admin SÍ puede (salvo eliminarse a sí mismo)
-- ---------------------------------------------------------------------
select is(tests.ejecutar_como('jefa', format('select public.admin_repetir_sorteo(%L)', tests.grupo('Grupo'))), 'ok',
          'el admin repite un sorteo');
select is(tests.contar_como('jefa', 'select * from public.profiles'), 8::bigint, 'el admin ve todos los usuarios');
select matches(tests.ejecutar_como('jefa', format('select public.admin_eliminar_usuario(%L)', tests.id('jefa'))),
               'No puedes eliminarte a ti mismo', 'el admin NO puede eliminarse a sí mismo');
select is(tests.ejecutar_como('jefa', format('select public.admin_eliminar_usuario(%L)', tests.id('carla'))), 'ok',
          'el admin elimina a un usuario');
select is((select count(*) from auth.users where email like 'carla@%'), 0::bigint, 'su cuenta desaparece');
select is((select count(*) from public.group_members where group_id = tests.grupo('Grupo')), 2::bigint,
          'y sale de sus grupos');

-- ---------------------------------------------------------------------
-- Fichero de super admin
-- ---------------------------------------------------------------------
select is(tests.ejecutar_como('nuevo', format('select public.reclamar_admin(%L)', tests.token_admin('nuevo'))), 'ok',
          'un fichero válido convierte en admin');
select is((select is_admin from public.profiles where username = 'nuevo'), true, 'ahora es admin');

select matches(tests.ejecutar_como('nueva2', format('select public.reclamar_admin(%L)', tests.token_admin('nueva2', -60))),
               'El fichero de admin ha caducado', 'un fichero caducado se rechaza');
select matches(tests.ejecutar_como('nueva2', format('select public.reclamar_admin(%L)', tests.token_admin('otra_persona'))),
               'Este fichero de admin es para otro username', 'un fichero para otro username se rechaza');
select matches(tests.ejecutar_como('nueva2', format('select public.reclamar_admin(%L)',
                                                    tests.token_admin('nueva2', 3600, 'id-x', 'clave-falsa'))),
               'Fichero de admin no válido', 'un fichero firmado con otra clave (manipulado) se rechaza');
select matches(tests.ejecutar_como('nueva2', $q$select public.reclamar_admin('esto no es un fichero')$q$),
               'Fichero de admin no válido', 'un fichero basura se rechaza');

-- Un mismo fichero solo vale una vez
select is(tests.ejecutar_como('nueva3', format('select public.reclamar_admin(%L)', tests.token_admin('nueva3', 3600, 'unico'))),
          'ok', 'primer uso de un fichero: válido');
select is(tests.ejecutar_como('nueva3', format('select public.reclamar_admin(%L)', tests.token_admin('nueva3', 3600, 'unico'))),
          'P0001: Este fichero de admin ya se ha usado', 'segundo uso del mismo fichero: rechazado');

select is((select count(*) from public.profiles where is_admin and username in ('nueva2', 'nueva4')), 0::bigint,
          'los intentos fallidos no han creado ningún admin');

select * from finish();
rollback;
