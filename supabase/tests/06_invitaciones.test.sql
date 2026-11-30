-- 06 · CONTACTOS E INVITACIONES
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario(u) from unnest(array['ana', 'beto', 'carla', 'extra']) u;
  perform tests.crear_grupo('ana', array['beto', 'carla'], 'Grupo');
end $$;

-- La tabla de invitaciones no se puede leer desde la web (ni siquiera tu propio código)
select matches(tests.ejecutar_como('ana', 'select * from public.invitaciones'), '^42501',
               'NO se puede leer la tabla invitaciones directamente');

-- Mi código: se crea la primera vez y se mantiene hasta renovarlo
create temp table cod as select tests.valor_como('ana', 'select public.obtener_invitacion(false)') as c1;
select ok((select c1 from cod) ~ '^[0-9a-f]{12}$', 'el código tiene 12 caracteres aleatorios');
select is(tests.valor_como('ana', 'select public.obtener_invitacion(false)'), (select c1 from cod),
          'pedirlo otra vez devuelve el mismo código (reutilizable)');
select is((select count(*) from public.info_invitacion((select c1 from cod))), 1::bigint,
          'info_invitacion reconoce el código');

-- Registrarse con un código válido → contactos en los dos sentidos
do $$ begin
  perform tests.crear_usuario('nuevo', false, jsonb_build_object('invitacion', (select c1 from cod)));
end $$;
select ok(exists (select 1 from public.contacts where owner_id = tests.id('nuevo') and contact_id = tests.id('ana')),
          'registrarse con el enlace: nuevo tiene a ana como contacto');
select ok(exists (select 1 from public.contacts where owner_id = tests.id('ana') and contact_id = tests.id('nuevo')),
          'y ana tiene a nuevo como contacto');

-- Un código inválido no bloquea el registro
do $$ begin
  perform tests.crear_usuario('sincodigo', false, jsonb_build_object('invitacion', 'codigo-inventado'));
end $$;
select ok(exists (select 1 from public.profiles where username = 'sincodigo'), 'con un código inválido el registro funciona igual');
select is((select count(*) from public.contacts where tests.id('sincodigo') in (owner_id, contact_id)), 0::bigint,
          'pero sin contactos');

-- Aceptar una invitación ya registrado
select is(tests.ejecutar_como('extra', format('select public.aceptar_invitacion(%L)', (select c1 from cod))), 'ok',
          'un usuario ya registrado acepta la invitación');
select ok(exists (select 1 from public.contacts where owner_id = tests.id('extra') and contact_id = tests.id('ana'))
          and exists (select 1 from public.contacts where owner_id = tests.id('ana') and contact_id = tests.id('extra')),
          'aceptar crea los contactos en los dos sentidos');
select matches(tests.ejecutar_como('ana', format('select public.aceptar_invitacion(%L)', (select c1 from cod))),
               'No puedes aceptar tu propia invitación', 'no se puede aceptar la propia invitación');
select matches(tests.ejecutar_como('extra', $q$select public.aceptar_invitacion('000000000000')$q$),
               'Invitación no válida', 'un código inexistente se rechaza');

-- Renovar invalida el anterior
select isnt(tests.valor_como('ana', 'select public.obtener_invitacion(true)'), (select c1 from cod), 'renovar da un código nuevo');
select is((select count(*) from public.info_invitacion((select c1 from cod))), 0::bigint, 'y el anterior deja de valer');

-- Agregar contactos a mano: solo con quien compartes grupo
select is(tests.ejecutar_como('beto', format($q$insert into public.contacts (owner_id, contact_id) values (auth.uid(), %L)$q$,
                                            tests.id('carla'))), 'ok',
          'se puede agregar a alguien con quien compartes grupo');
select matches(tests.ejecutar_como('beto', format($q$insert into public.contacts (owner_id, contact_id) values (auth.uid(), %L)$q$,
                                                 tests.id('sincodigo'))), '^42501',
               'NO se puede agregar a un desconocido');
select matches(tests.ejecutar_como('beto', format($q$insert into public.contacts (owner_id, contact_id) values (%L, %L)$q$,
                                                 tests.id('carla'), tests.id('extra'))), '^42501',
               'NO se pueden crear contactos en nombre de otro');
select is(tests.contar_como('beto', 'select * from public.contacts where owner_id <> auth.uid()'), 0::bigint,
          'cada uno solo ve sus propios contactos');

select * from finish();
rollback;
