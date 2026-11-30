-- =====================================================================
--  Funciones auxiliares SOLO PARA TESTS (esquema "tests").
--  Se cargan únicamente en el Supabase LOCAL de `npm run test:db`.
--  ⛔ NUNCA se pegan en el Supabase real (no forman parte de schema.sql).
--
--  Idea clave: los tests se ejecutan como "postgres" (sin restricciones) y,
--  para comprobar la seguridad, cada consulta se lanza "como" un usuario:
--  se cambia al rol authenticated/anon/service_role y a su identidad (JWT),
--  igual que hace Supabase con una sesión real. Así auth.uid() y las reglas
--  RLS se comportan exactamente como en producción.
-- =====================================================================

create schema if not exists tests;

-- ---------------------------------------------------------------------
-- Usuarios y grupos de prueba
-- ---------------------------------------------------------------------

-- Crea un usuario falso (como si se hubiera registrado). Devuelve su id.
-- El trigger real de schema.sql crea su perfil (y su correo / contactos si van en p_meta).
create or replace function tests.crear_usuario(p_username text, p_admin boolean default false, p_meta jsonb default '{}')
returns uuid language plpgsql as $$
declare
  uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
          p_username || '@amigo-invisible.local', '', now(), '{}'::jsonb,
          jsonb_build_object('username', p_username, 'nombre', initcap(p_username)) || p_meta, now(), now());
  if p_admin then
    update public.profiles set is_admin = true where id = uid;
  end if;
  return uid;
end $$;

-- Id de un usuario de prueba por su username
create or replace function tests.id(p_username text)
returns uuid language sql stable as $$
  select id from public.profiles where username = p_username;
$$;

-- Id de un grupo de prueba por su nombre
create or replace function tests.grupo(p_nombre text)
returns uuid language sql stable as $$
  select id from public.groups where nombre = p_nombre;
$$;

-- Hace contactos a dos usuarios (en los dos sentidos), saltándose las reglas
create or replace function tests.hacer_contactos(a text, b text)
returns void language sql as $$
  insert into public.contacts (owner_id, contact_id)
  values (tests.id(a), tests.id(b)), (tests.id(b), tests.id(a))
  on conflict do nothing;
$$;

-- Crea un grupo COMO su creador (con la función real crear_grupo, que hace el sorteo).
-- Antes hace contactos al creador con los miembros. Devuelve el id del grupo.
create or replace function tests.crear_grupo(p_creador text, p_miembros text[], p_nombre text default 'Grupo de prueba',
                                             p_fecha date default current_date + 30)
returns uuid language plpgsql as $$
declare
  m   text;
  ids uuid[] := '{}';
begin
  foreach m in array p_miembros loop
    perform tests.hacer_contactos(p_creador, m);
    ids := ids || tests.id(m);
  end loop;
  return tests.valor_como(p_creador,
    format('select public.crear_grupo(%L, %L, 20, %L::date, %L::uuid[], true)', p_nombre, 'Descripción', p_fecha, ids))::uuid;
end $$;

-- ---------------------------------------------------------------------
-- "Actuar como" un usuario
-- ---------------------------------------------------------------------

-- Cambia el rol y la identidad hasta el final de la transacción (o hasta tests._volver()).
--   p_username = nombre de un usuario de prueba  → rol authenticated
--   p_username = null                           → visitante sin sesión (anon)
--   p_username = 'service_role'                 → la Edge Function (service_role)
create or replace function tests._ponerse(p_username text)
returns void language plpgsql as $$
begin
  if p_username is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  elsif p_username = 'service_role' then
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
    execute 'set local role service_role';
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', tests.id(p_username), 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

create or replace function tests._volver()
returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Ejecuta una sentencia COMO ese usuario. Devuelve 'ok' o 'CODIGO: mensaje de error'
-- (por ejemplo '42501: permission denied for table assignments').
create or replace function tests.ejecutar_como(p_username text, p_sentencia text)
returns text language plpgsql as $$
declare
  res text := 'ok';
begin
  begin
    perform tests._ponerse(p_username);
    execute p_sentencia;
  exception when others then
    res := sqlstate || ': ' || sqlerrm;
  end;
  perform tests._volver();
  return res;
end $$;

-- Número de filas que ve ese usuario con esa consulta (si da error, lo lanza)
create or replace function tests.contar_como(p_username text, p_consulta text)
returns bigint language plpgsql as $$
declare
  n bigint;
begin
  perform tests._ponerse(p_username);
  execute format('select count(*) from (%s) q', p_consulta) into n;
  perform tests._volver();
  return n;
end $$;

-- Primer valor (como texto) de una consulta hecha por ese usuario (si da error, lo lanza)
create or replace function tests.valor_como(p_username text, p_consulta text)
returns text language plpgsql as $$
declare
  v text;
begin
  perform tests._ponerse(p_username);
  execute p_consulta into v;
  perform tests._volver();
  return v;
end $$;

-- ---------------------------------------------------------------------
-- Comprobaciones del sorteo
-- ---------------------------------------------------------------------

-- ¿El sorteo del grupo es válido? = cada participante regala exactamente a otro,
-- nadie se regala a sí mismo, nadie recibe dos veces y forman UN ÚNICO círculo.
create or replace function tests.sorteo_valido(p_group uuid)
returns boolean language plpgsql stable as $$
declare
  n        int;
  inicio   uuid;
  actual   uuid;
  pasos    int := 0;
begin
  select count(*) into n from public.group_members where group_id = p_group;
  if n < 3 then return false; end if;
  if (select count(*) from public.assignments where group_id = p_group) <> n then return false; end if;
  if exists (select 1 from public.assignments where group_id = p_group and giver_id = receiver_id) then return false; end if;
  if (select count(distinct receiver_id) from public.assignments where group_id = p_group) <> n then return false; end if;
  if exists (select 1 from public.group_members m where m.group_id = p_group
             and not exists (select 1 from public.assignments a where a.group_id = p_group and a.giver_id = m.user_id)) then
    return false;
  end if;
  -- Recorre el círculo desde un participante: debe volver al inicio tras exactamente n pasos
  select giver_id into inicio from public.assignments where group_id = p_group limit 1;
  actual := inicio;
  loop
    select receiver_id into actual from public.assignments where group_id = p_group and giver_id = actual;
    pasos := pasos + 1;
    exit when actual = inicio or pasos > n;
  end loop;
  return actual = inicio and pasos = n;
end $$;

-- Repite el sorteo N veces (como admin) y cuenta cuántas veces sale un sorteo NO válido (debe ser 0)
create or replace function tests.repetir_sorteo_y_validar(p_group uuid, p_admin text, p_veces int)
returns int language plpgsql as $$
declare
  fallos int := 0;
begin
  for i in 1..p_veces loop
    if tests.ejecutar_como(p_admin, format('select public.admin_repetir_sorteo(%L)', p_group)) <> 'ok'
       or not tests.sorteo_valido(p_group) then
      fallos := fallos + 1;
    end if;
  end loop;
  return fallos;
end $$;

-- Foto de la tabla del sorteo de un grupo (para comparar antes / después)
create or replace function tests.foto_sorteo(p_group uuid)
returns text language sql stable as $$
  select coalesce(string_agg(giver_id || '>' || receiver_id, ',' order by giver_id), '')
  from public.assignments where group_id = p_group;
$$;

-- ---------------------------------------------------------------------
-- Fichero de super admin (mismo formato que dev: generar_admin.py)
-- ---------------------------------------------------------------------
create or replace function tests.token_admin(p_username text, p_segundos int default 3600,
                                             p_id text default md5(random()::text),
                                             p_secreto text default 'clave-maestra-de-test')
returns text language plpgsql volatile as $$
declare
  exp   bigint := extract(epoch from now())::bigint + p_segundos;
  firma text   := encode(extensions.hmac('1|' || p_username || '|' || exp || '|' || p_id, p_secreto, 'sha256'), 'hex');
begin
  return encode(convert_to(json_build_object('v', 1, 'username', p_username, 'exp', exp, 'id', p_id, 'sig', firma)::text,
                           'UTF8'), 'base64');
end $$;

-- ---------------------------------------------------------------------
-- Permisos: mientras un test "actúa como" un usuario, ese rol tiene que poder
-- volver a llamar a estos ayudantes (p. ej. tests._volver()). Solo existe en el Supabase LOCAL.
-- ---------------------------------------------------------------------
grant usage on schema tests to anon, authenticated, service_role;
grant execute on all functions in schema tests to anon, authenticated, service_role;
