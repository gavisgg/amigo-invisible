-- 05 · EDITAR GRUPO: solo creador o admin, y NO cambia el sorteo.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario(u) from unnest(array['ana', 'beto', 'carla', 'extra']) u;
  perform tests.crear_usuario('jefa', true);
  perform tests.crear_grupo('ana', array['beto', 'carla'], 'Original');
end $$;

-- Foto del sorteo antes de editar
create temp table antes as select tests.foto_sorteo(tests.grupo('Original')) as foto, tests.grupo('Original') as gid;
grant select on antes to authenticated;

-- La creadora edita todo
select is(tests.ejecutar_como('ana', format($q$select public.editar_grupo(%L, 'Editado', 'Nueva descripción', 35.5, %L::date)$q$,
                                           (select gid from antes), current_date + 60)), 'ok',
          'la creadora puede editar el grupo');
select results_eq(
  format('select nombre, descripcion, limite_dinero, fecha from public.groups where id = %L', (select gid from antes)),
  format($q$values ('Editado'::text, 'Nueva descripción'::text, 35.50::numeric(10,2), %L::date)$q$, current_date + 60),
  'los datos se han guardado');
select is(tests.foto_sorteo((select gid from antes)), (select foto from antes),
          '⭐ editar NO cambia el sorteo (la tabla de asignaciones es idéntica)');
select is((select count(*) from public.group_members where group_id = (select gid from antes)), 3::bigint,
          'ni los participantes');

-- El admin también puede
select is(tests.ejecutar_como('jefa', format($q$select public.editar_grupo(%L, 'Por el admin', '', 10, %L::date)$q$,
                                            (select gid from antes), current_date + 60)), 'ok',
          'el super admin puede editar cualquier grupo');
select is(tests.foto_sorteo((select gid from antes)), (select foto from antes), 'y el sorteo sigue igual');

-- Nadie más
select matches(tests.ejecutar_como(u, format($q$select public.editar_grupo(%L, 'Hackeado', '', 10, %L::date)$q$,
                                            (select gid from antes), current_date + 60)),
               'Solo el creador del grupo o el super admin pueden editarlo',
               format('%s NO puede editar el grupo', u))
from unnest(array['beto', 'carla', 'extra']) as u;
select matches(tests.ejecutar_como('beto', $q$update public.groups set nombre = 'Hackeado'$q$), '^42501',
               'tampoco con un update directo a la tabla');
select is((select nombre from public.groups where id = (select gid from antes)), 'Por el admin', 'el nombre no ha cambiado');

-- Validaciones
select matches(tests.ejecutar_como('ana', format($q$select public.editar_grupo(%L, '  ', '', 10, current_date + 5)$q$,
                                                (select gid from antes))),
               'El grupo necesita un nombre', 'el nombre no puede quedar vacío');
select matches(tests.ejecutar_como('ana', format($q$select public.editar_grupo(%L, 'X', '', 0, current_date + 5)$q$,
                                                (select gid from antes))),
               'El límite de dinero debe ser mayor que 0', 'el límite debe ser mayor que 0');
select matches(tests.ejecutar_como('ana', format($q$select public.editar_grupo(%L, 'X', '', 10, current_date - 1)$q$,
                                                (select gid from antes))),
               'La fecha no puede estar en el pasado', 'no se puede poner una fecha nueva en el pasado');

-- Un grupo que ya pasó se puede editar si no se cambia su fecha
update public.groups set fecha = current_date - 10 where id = (select gid from antes);
select is(tests.ejecutar_como('ana', format($q$select public.editar_grupo(%L, 'Ya pasó', 'Fotos de la cena', 10, %L::date)$q$,
                                           (select gid from antes), current_date - 10)), 'ok',
          'se puede editar un grupo pasado manteniendo su fecha');

select * from finish();
rollback;
