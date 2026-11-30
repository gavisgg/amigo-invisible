-- 03 · El sorteo es CORRECTO: un único círculo, nadie se regala a sí mismo, nadie recibe dos veces.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario(u) from unnest(array['ana', 'beto', 'carla', 'dani', 'eva', 'fede', 'gala', 'hugo']) u;
  perform tests.crear_usuario('jefa', true);
end $$;

-- Grupos de distintos tamaños
do $$ begin
  perform tests.crear_grupo('ana', array['beto', 'carla'], 'De 3');
  perform tests.crear_grupo('ana', array['beto', 'carla', 'dani'], 'De 4');
  perform tests.crear_grupo('ana', array['beto', 'carla', 'dani', 'eva', 'fede', 'gala'], 'De 7');
end $$;

select ok(tests.sorteo_valido(tests.grupo(g)), format('grupo "%s": sorteo válido (un único círculo)', g))
from unnest(array['De 3', 'De 4', 'De 7']) as g;

-- El sorteo es aleatorio pero SIEMPRE válido: se repite 30 veces sobre el grupo de 7
select is(tests.repetir_sorteo_y_validar(tests.grupo('De 7'), 'jefa', 30), 0,
          'el sorteo es válido en las 30 repeticiones');

-- Mínimo 3 participantes
select matches(tests.ejecutar_como('ana', format($q$select public.crear_grupo('Pareja', '', 20, current_date + 5, %L::uuid[], true)$q$,
                                                array[tests.id('beto')])),
               'Hacen falta al menos 3 participantes', 'no se puede crear un grupo de 2');

-- Un usuario normal solo puede crear grupos con SUS contactos
select matches(tests.ejecutar_como('hugo', format($q$select public.crear_grupo('Sin contactos', '', 20, current_date + 5, %L::uuid[], true)$q$,
                                                 array[tests.id('ana'), tests.id('beto')])),
               'Solo puedes añadir a personas de tus contactos', 'NO se puede crear un grupo con desconocidos');
select matches(tests.ejecutar_como('ana', format($q$select public.crear_grupo('Pasado', '', 20, current_date - 1, %L::uuid[], true)$q$,
                                                array[tests.id('beto'), tests.id('carla')])),
               'La fecha no puede estar en el pasado', 'no se puede crear un grupo con fecha pasada');

-- Añadir y quitar personas (admin) repite el sorteo y sigue siendo válido
select is(tests.ejecutar_como('jefa', format('select public.admin_add_member(%L, %L)', tests.grupo('De 4'), tests.id('hugo'))),
          'ok', 'el admin añade a una persona');
select is((select count(*) from public.group_members where group_id = tests.grupo('De 4')), 5::bigint, 'ahora son 5');
select ok(tests.sorteo_valido(tests.grupo('De 4')), 'tras añadir: sorteo repetido y válido con 5');
select ok(exists (select 1 from public.assignments where group_id = tests.grupo('De 4') and giver_id = tests.id('hugo')),
          'la persona añadida ya tiene a quién regalar');

select is(tests.ejecutar_como('jefa', format('select public.admin_remove_member(%L, %L)', tests.grupo('De 4'), tests.id('beto'))),
          'ok', 'el admin quita a una persona');
select ok(tests.sorteo_valido(tests.grupo('De 4')), 'tras quitar: sorteo repetido y válido con 4');
select ok(not exists (select 1 from public.assignments where group_id = tests.grupo('De 4')
                      and tests.id('beto') in (giver_id, receiver_id)),
          'la persona quitada ya no aparece en el sorteo');

-- Si quedan menos de 3, el grupo se queda sin sorteo
select is(tests.ejecutar_como('jefa', format('select public.admin_remove_member(%L, %L)', tests.grupo('De 3'), tests.id('carla'))),
          'ok', 'el admin deja un grupo con 2 personas');
select is((select count(*) from public.assignments where group_id = tests.grupo('De 3')), 0::bigint,
          'con menos de 3 personas no hay sorteo');
select matches(tests.ejecutar_como('jefa', format('select public.admin_repetir_sorteo(%L)', tests.grupo('De 3'))),
               'Hacen falta al menos 3 participantes para sortear', 'y no se puede repetir el sorteo');

select * from finish();
rollback;
