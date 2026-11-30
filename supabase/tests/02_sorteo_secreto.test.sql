-- 02 · SECRETO DEL SORTEO ⭐
-- Cada participante ve solo a quién le regala él. El creador solo puede consultarlo con consultar_sorteo.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario('ana');     -- creadora del grupo
  perform tests.crear_usuario('beto');
  perform tests.crear_usuario('carla');
  perform tests.crear_usuario('dani');
  perform tests.crear_usuario('extra');   -- NO está en el grupo
  perform tests.crear_usuario('jefa', true);  -- super admin
  perform tests.crear_grupo('ana', array['beto', 'carla', 'dani'], 'Navidad');
end $$;

-- ---------------------------------------------------------------------
-- La tabla assignments: cada uno solo ve SU fila
-- ---------------------------------------------------------------------
select is(tests.contar_como(u, 'select * from public.assignments'), 1::bigint,
          format('%s solo ve 1 asignación (la suya)', u))
from unnest(array['ana', 'beto', 'carla', 'dani']) as u;

select is(tests.contar_como(u, 'select * from public.assignments where giver_id <> auth.uid()'), 0::bigint,
          format('%s NO ve ninguna asignación ajena', u))
from unnest(array['ana', 'beto', 'carla', 'dani']) as u;

select is(tests.contar_como('ana', 'select * from public.assignments'), 1::bigint,
          'la CREADORA tampoco puede leer la tabla completa directamente');

select is(tests.contar_como('extra', 'select * from public.assignments'), 0::bigint,
          'alguien de fuera no ve ninguna asignación');

select is(tests.contar_como('jefa', 'select * from public.assignments'), 4::bigint,
          'el super admin ve la tabla completa');

-- Nadie puede modificar el sorteo a mano
select matches(tests.ejecutar_como('beto', $q$update public.assignments set receiver_id = auth.uid()$q$), '^42501',
               'un participante NO puede modificar el sorteo');
select matches(tests.ejecutar_como('beto', $q$delete from public.assignments$q$), '^42501',
               'un participante NO puede borrar el sorteo');

-- ---------------------------------------------------------------------
-- consultar_sorteo: solo admin o creador
-- ---------------------------------------------------------------------
select is(tests.contar_como('ana', format($q$select * from public.consultar_sorteo(%L, %L, 'regala')$q$,
                                         tests.grupo('Navidad'), tests.id('beto'))), 1::bigint,
          'la creadora consulta "¿a quién regala beto?" → exactamente 1 fila');
select is(tests.contar_como('ana', format($q$select * from public.consultar_sorteo(%L, %L, 'recibe')$q$,
                                         tests.grupo('Navidad'), tests.id('beto'))), 1::bigint,
          'la creadora consulta "¿quién regala a beto?" → exactamente 1 fila');
select is(tests.contar_como('ana', format($q$select * from public.consultar_sorteo(%L, null, 'todo')$q$,
                                         tests.grupo('Navidad'))), 4::bigint,
          'la creadora consulta la tabla completa → 4 filas');
select is(tests.contar_como('jefa', format($q$select * from public.consultar_sorteo(%L, null, 'todo')$q$,
                                          tests.grupo('Navidad'))), 4::bigint,
          'el super admin consulta la tabla completa → 4 filas');

select matches(tests.ejecutar_como(u, format($q$select * from public.consultar_sorteo(%L, null, 'todo')$q$,
                                             tests.grupo('Navidad'))),
               'Solo el creador del grupo o el super admin pueden consultar el sorteo',
               format('%s (no creador) NO puede consultar el sorteo', u))
from unnest(array['beto', 'carla', 'dani', 'extra']) as u;

select matches(tests.ejecutar_como('ana', format($q$select * from public.consultar_sorteo(%L, %L, 'regala')$q$,
                                                tests.grupo('Navidad'), tests.id('extra'))),
               'Esa persona no participa en este grupo',
               'no se puede consultar a alguien que no está en el grupo');
select matches(tests.ejecutar_como('ana', format($q$select * from public.consultar_sorteo(%L, null, 'hackear')$q$,
                                                tests.grupo('Navidad'))),
               'Tipo de consulta no válido', 'un modo de consulta inventado se rechaza');

-- ---------------------------------------------------------------------
-- Alguien de fuera no ve nada del grupo
-- ---------------------------------------------------------------------
select is(tests.contar_como('extra', 'select * from public.groups'), 0::bigint, 'alguien de fuera no ve el grupo');
select is(tests.contar_como('extra', 'select * from public.group_members'), 0::bigint, 'ni sus participantes');
select is(tests.contar_como('extra', $q$select * from public.profiles where username in ('beto', 'carla', 'dani')$q$),
          0::bigint, 'ni los perfiles de gente con la que no comparte grupo ni es contacto');
select is(tests.contar_como('beto', 'select * from public.groups'), 1::bigint, 'un participante sí ve su grupo');

select * from finish();
rollback;
