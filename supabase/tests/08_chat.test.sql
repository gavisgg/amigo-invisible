-- 08 · CHAT: solo los miembros, y nadie escribe en nombre de otro.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

do $$ begin
  perform tests.crear_usuario(u) from unnest(array['ana', 'beto', 'carla', 'extra']) u;
  perform tests.crear_usuario('jefa', true);
  perform tests.crear_grupo('ana', array['beto', 'carla'], 'Grupo');
end $$;

select is(tests.ejecutar_como('beto', format($q$insert into public.messages (group_id, user_id, contenido)
                                               values (%L, auth.uid(), 'Hola grupo')$q$, tests.grupo('Grupo'))), 'ok',
          'un miembro puede escribir en su grupo');
select is(tests.contar_como(u, 'select * from public.messages'), 1::bigint, format('%s (miembro) lee el chat', u))
from unnest(array['ana', 'carla']) as u;
select is(tests.contar_como('jefa', 'select * from public.messages'), 1::bigint, 'el super admin puede leer el chat');

select is(tests.contar_como('extra', 'select * from public.messages'), 0::bigint, 'alguien de fuera NO lee el chat');
select matches(tests.ejecutar_como('extra', format($q$insert into public.messages (group_id, user_id, contenido)
                                                    values (%L, auth.uid(), 'Me cuelo')$q$, tests.grupo('Grupo'))), '^42501',
               'alguien de fuera NO puede escribir');
select matches(tests.ejecutar_como('beto', format($q$insert into public.messages (group_id, user_id, contenido)
                                                   values (%L, %L, 'Soy Carla (mentira)')$q$,
                                                  tests.grupo('Grupo'), tests.id('carla'))), '^42501',
               'NADIE puede escribir en nombre de otro');
select matches(tests.ejecutar_como('beto', $q$update public.messages set contenido = 'editado'$q$), '^42501',
               'no se pueden editar mensajes');
select matches(tests.ejecutar_como('beto', $q$delete from public.messages$q$), '^42501', 'ni borrarlos');

select * from finish();
rollback;
