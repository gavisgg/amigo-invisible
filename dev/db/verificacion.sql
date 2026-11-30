-- =====================================================================
--  DESPLIEGUE · Verificación (se ejecuta DESPUÉS de schema.sql, en la MISMA transacción).
--
--  Si CUALQUIER comprobación falla, lanza un error → PostgreSQL deshace TODA la
--  transacción (también los cambios de schema.sql) → la base de datos queda en la
--  versión anterior. No crea nada permanente.
--
--  También se ejecuta en los tests (npm run test:db): debe pasar con el esquema
--  correcto y fallar con un esquema saboteado.
-- =====================================================================
do $$
declare
  fallos text[] := '{}';
  r record;
  -- Funciones que la web, la Edge Function o el registro necesitan
  necesarias text[] := array[
    'handle_new_user', 'es_admin', 'es_miembro', 'comparte_grupo', 'es_contacto', '_sortear', 'crear_grupo',
    '_exigir_admin', 'admin_repetir_sorteo', 'admin_add_member', 'admin_remove_member', 'admin_eliminar_grupo',
    'admin_eliminar_usuario', 'consultar_sorteo', 'editar_grupo', 'username_disponible', '_validar_token_admin',
    'verificar_token_admin', 'reclamar_admin', '_nuevo_codigo', '_conectar_contactos', 'obtener_invitacion',
    'info_invitacion', 'aceptar_invitacion', 'guardar_email', 'preparar_verificacion', 'confirmar_email',
    'preparar_recuperacion'];
  -- Las ÚNICAS funciones que se pueden usar sin sesión
  publicas text[] := array['username_disponible', 'verificar_token_admin', 'info_invitacion', 'confirmar_email'];
  -- Funciones internas o solo para la Edge Function: NUNCA al alcance de la web
  solo_servidor text[] := array['_sortear', '_exigir_admin', '_validar_token_admin', '_nuevo_codigo',
    '_conectar_contactos', 'handle_new_user', 'preparar_verificacion', 'preparar_recuperacion'];
  n bigint;
begin
  -- 1. Todas las tablas de public tienen RLS activado
  for r in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    fallos := fallos || format('la tabla %s NO tiene RLS activado', r.relname);
  end loop;

  -- 2. Sin sesión (anon) no se puede leer ni modificar ninguna tabla
  for r in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind in ('r', 'v')
             and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT')
                  or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE')) loop
    fallos := fallos || format('el rol sin sesión (anon) tiene acceso a la tabla %s', r.relname);
  end loop;

  -- 3. Sin sesión solo se pueden ejecutar las 4 funciones públicas
  for r in select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
             and not (p.proname = any (publicas)) loop
    fallos := fallos || format('el rol sin sesión (anon) puede ejecutar %s()', r.proname);
  end loop;

  -- 4. Las funciones internas no están al alcance de los usuarios con sesión
  for r in select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname = any (solo_servidor)
             and has_function_privilege('authenticated', p.oid, 'EXECUTE') loop
    fallos := fallos || format('los usuarios con sesión pueden ejecutar la función interna %s()', r.proname);
  end loop;

  -- 5. Existen todas las funciones necesarias
  for r in select f from unnest(necesarias) f
           where not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                             where s.nspname = 'public' and p.proname = f) loop
    fallos := fallos || format('falta la función %s()', r.f);
  end loop;

  -- 6. El registro sigue creando perfiles (trigger en auth.users)
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and not tgisinternal) then
    fallos := fallos || 'falta el trigger on_auth_user_created (el registro dejaría de crear perfiles)'::text;
  end if;

  -- 7. Ni el token de confirmación ni la clave maestra se pueden leer desde la web
  if has_column_privilege('authenticated', 'public.user_emails', 'token_hash', 'SELECT') then
    fallos := fallos || 'los usuarios pueden leer user_emails.token_hash'::text;
  end if;
  if has_table_privilege('authenticated', 'public.admin_secret', 'SELECT') then
    fallos := fallos || 'los usuarios pueden leer admin_secret'::text;
  end if;
  if has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'UPDATE') then
    fallos := fallos || 'los usuarios pueden modificar profiles.is_admin (cualquiera podría hacerse admin)'::text;
  end if;

  -- 8. No se ha perdido ningún dato
  for r in select tabla, filas from _verificacion_antes loop
    execute format('select count(*) from public.%I', r.tabla) into n;
    if n < r.filas then
      fallos := fallos || format('la tabla %s tenía %s filas y ahora tiene %s (se habrían perdido datos)', r.tabla, r.filas, n);
    end if;
  end loop;

  if array_length(fallos, 1) > 0 then
    raise exception 'VERIFICACIÓN FALLIDA — no se aplica nada. Motivos: %', array_to_string(fallos, ' | ');
  end if;

  raise notice 'Verificación correcta: RLS, permisos, funciones, trigger y datos OK';
end $$;
