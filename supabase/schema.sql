-- =====================================================================
--  AMIGO INVISIBLE – Esquema de base de datos para Supabase
--  Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run
--  Se puede volver a ejecutar sin romper nada (es idempotente).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------

-- Perfil público de cada usuario (1 a 1 con auth.users)
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9_.-]{3,20}$'),
  nombre      text not null check (char_length(nombre) between 1 and 60),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- Contactos (unidireccional: owner tiene agregado a contact)
create table if not exists public.contacts (
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  contact_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (owner_id, contact_id),
  check (owner_id <> contact_id)
);

-- Grupos de amigo invisible
create table if not exists public.groups (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null check (char_length(nombre) between 1 and 80),
  descripcion    text not null default '' check (char_length(descripcion) <= 2000),
  limite_dinero  numeric(10,2) not null check (limite_dinero > 0),
  fecha          date not null,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

-- Participantes de cada grupo
create table if not exists public.group_members (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user_idx on public.group_members(user_id);

-- Resultado del sorteo: giver regala a receiver
create table if not exists public.assignments (
  group_id     uuid not null references public.groups(id) on delete cascade,
  giver_id     uuid not null references public.profiles(id) on delete cascade,
  receiver_id  uuid not null references public.profiles(id) on delete cascade,
  primary key (group_id, giver_id),
  unique (group_id, receiver_id),
  check (giver_id <> receiver_id)
);

-- Chat de cada grupo
create table if not exists public.messages (
  id          bigint generated always as identity primary key,
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete set null,
  contenido   text not null check (char_length(contenido) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index if not exists messages_group_idx on public.messages(group_id, created_at);

-- Clave maestra para validar los ficheros de admin (NADIE puede leerla desde la web)
create table if not exists public.admin_secret (
  id      int primary key check (id = 1),
  secret  text not null
);

-- Ficheros de admin ya usados (cada fichero es de un solo uso)
create table if not exists public.admin_tokens_usados (
  token_id  text primary key,
  user_id   uuid references public.profiles(id) on delete set null,
  used_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. CREAR PERFIL AUTOMÁTICAMENTE AL REGISTRARSE
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  invitador uuid;
begin
  insert into public.profiles (id, username, nombre)
  values (
    new.id,
    lower(new.raw_user_meta_data->>'username'),
    coalesce(nullif(trim(new.raw_user_meta_data->>'nombre'), ''), new.raw_user_meta_data->>'username')
  );

  -- Registro desde un enlace de invitación: contactos en los dos sentidos.
  -- Protegido: si algo falla, el registro sigue adelante igualmente.
  begin
    if coalesce(new.raw_user_meta_data->>'invitacion', '') <> '' then
      select i.user_id into invitador from public.invitaciones i
       where i.code = lower(trim(new.raw_user_meta_data->>'invitacion'));
      if invitador is not null then
        perform public._conectar_contactos(new.id, invitador);
      end if;
    end if;
  exception when others then
    null;
  end;

  -- Correo real indicado en el registro (queda pendiente de confirmar).
  -- Protegido: si algo falla, el registro sigue adelante igualmente.
  begin
    if coalesce(new.raw_user_meta_data->>'email_real', '') <> '' then
      insert into public.user_emails (user_id, email)
      values (new.id, lower(trim(new.raw_user_meta_data->>'email_real')))
      on conflict (user_id) do nothing;
    end if;
  exception when others then
    null;
  end;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 3. FUNCIONES AUXILIARES (usadas por las reglas de seguridad)
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.es_miembro(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members where group_id = gid and user_id = auth.uid());
$$;

create or replace function public.comparte_grupo(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members a
    join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id = uid
  );
$$;

create or replace function public.es_contacto(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contacts where owner_id = auth.uid() and contact_id = uid);
$$;

-- ---------------------------------------------------------------------
-- 4. SEGURIDAD: ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.contacts            enable row level security;
alter table public.groups              enable row level security;
alter table public.group_members       enable row level security;
alter table public.assignments         enable row level security;
alter table public.messages            enable row level security;
alter table public.admin_secret        enable row level security;
alter table public.admin_tokens_usados enable row level security;

-- Permisos de tabla: se quitan todos y se dan solo los necesarios
revoke all on public.profiles, public.contacts, public.groups, public.group_members,
              public.assignments, public.messages, public.admin_secret,
              public.admin_tokens_usados
  from anon, authenticated;

grant select                 on public.profiles      to authenticated;
grant update (nombre)        on public.profiles      to authenticated;  -- solo el nombre, nunca is_admin
grant select, insert, delete on public.contacts      to authenticated;
grant select                 on public.groups        to authenticated;
grant select                 on public.group_members to authenticated;
grant select                 on public.assignments   to authenticated;
grant select, insert         on public.messages      to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- admin_secret y admin_tokens_usados: sin permisos para nadie de la web

-- PROFILES: te ves a ti, a tus contactos, a quien comparte grupo contigo; el admin ve a todos
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.es_admin() or public.comparte_grupo(id) or public.es_contacto(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- CONTACTS: solo los tuyos; solo puedes agregar a gente con la que compartes grupo
drop policy if exists contacts_select on public.contacts;
create policy contacts_select on public.contacts for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists contacts_insert on public.contacts;
create policy contacts_insert on public.contacts for insert to authenticated
  with check (owner_id = auth.uid() and contact_id <> auth.uid()
              and (public.comparte_grupo(contact_id) or public.es_admin()));

drop policy if exists contacts_delete on public.contacts;
create policy contacts_delete on public.contacts for delete to authenticated
  using (owner_id = auth.uid());

-- GROUPS / GROUP_MEMBERS: los miembros del grupo y el admin
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated
  using (public.es_miembro(id) or public.es_admin());

drop policy if exists group_members_select on public.group_members;
create policy group_members_select on public.group_members for select to authenticated
  using (public.es_miembro(group_id) or public.es_admin());

-- ASSIGNMENTS: CADA UNO SOLO VE A QUIÉN LE REGALA ÉL; el admin ve la tabla completa
drop policy if exists assignments_select on public.assignments;
create policy assignments_select on public.assignments for select to authenticated
  using (giver_id = auth.uid() or public.es_admin());

-- MESSAGES: leer y escribir solo en tus grupos (el admin puede leer todos)
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.es_miembro(group_id) or public.es_admin());

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (user_id = auth.uid() and public.es_miembro(group_id));

-- ---------------------------------------------------------------------
-- 5. SORTEO (se ejecuta en el servidor: nadie ve el resultado al crearlo)
-- ---------------------------------------------------------------------
-- Baraja a los participantes y forma un único círculo: cada uno regala al siguiente.
-- Así nadie se regala a sí mismo y no hay "parejas cerradas".
create or replace function public._sortear(gid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  n   int;
begin
  delete from public.assignments where group_id = gid;
  select array_agg(user_id order by random()) into ids
    from public.group_members where group_id = gid;
  n := coalesce(array_length(ids, 1), 0);
  if n < 3 then
    return;  -- con menos de 3 personas no hay sorteo
  end if;
  for i in 1..n loop
    insert into public.assignments (group_id, giver_id, receiver_id)
    values (gid, ids[i], ids[(i % n) + 1]);
  end loop;
end $$;

-- Crear grupo + sorteo. Usuarios normales: solo con sus contactos (y ellos dentro).
-- Admin: con cualquier usuario y puede elegir si participa.
create or replace function public.crear_grupo(
  p_nombre text, p_descripcion text, p_limite numeric, p_fecha date,
  p_miembros uuid[], p_incluirme boolean default true
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid      uuid := auth.uid();
  admin    boolean := public.es_admin();
  miembros uuid[];
  gid      uuid;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'El grupo necesita un nombre'; end if;
  if p_limite is null or p_limite <= 0 then raise exception 'El límite de dinero debe ser mayor que 0'; end if;
  if p_fecha is null then raise exception 'Indica la fecha del amigo invisible'; end if;
  if p_fecha < current_date then raise exception 'La fecha no puede estar en el pasado'; end if;

  miembros := array(select distinct x from unnest(coalesce(p_miembros, '{}'::uuid[])) x
                    where x is not null and x <> uid);

  if admin then
    if exists (select 1 from unnest(miembros) x
               where not exists (select 1 from public.profiles p where p.id = x)) then
      raise exception 'Algún usuario seleccionado no existe';
    end if;
  else
    p_incluirme := true;
    if exists (select 1 from unnest(miembros) x
               where not exists (select 1 from public.contacts c
                                 where c.owner_id = uid and c.contact_id = x)) then
      raise exception 'Solo puedes añadir a personas de tus contactos';
    end if;
  end if;

  if p_incluirme then miembros := miembros || uid; end if;
  if coalesce(array_length(miembros, 1), 0) < 3 then
    raise exception 'Hacen falta al menos 3 participantes';
  end if;

  insert into public.groups (nombre, descripcion, limite_dinero, fecha, created_by)
  values (trim(p_nombre), coalesce(trim(p_descripcion), ''), p_limite, p_fecha, uid)
  returning id into gid;

  insert into public.group_members (group_id, user_id)
  select gid, x from unnest(miembros) x;

  perform public._sortear(gid);
  return gid;
end $$;

-- ---------------------------------------------------------------------
-- 6. FUNCIONES DE SUPER ADMIN
-- ---------------------------------------------------------------------
create or replace function public._exigir_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el super admin puede hacer esto';
  end if;
end $$;

create or replace function public.admin_repetir_sorteo(gid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin();
  if (select count(*) from public.group_members where group_id = gid) < 3 then
    raise exception 'Hacen falta al menos 3 participantes para sortear';
  end if;
  perform public._sortear(gid);
end $$;

create or replace function public.admin_add_member(gid uuid, uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin();
  insert into public.group_members (group_id, user_id) values (gid, uid)
  on conflict do nothing;
  perform public._sortear(gid);
end $$;

create or replace function public.admin_remove_member(gid uuid, uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin();
  delete from public.group_members where group_id = gid and user_id = uid;
  perform public._sortear(gid);  -- si quedan menos de 3, el grupo se queda sin sorteo
end $$;

create or replace function public.admin_eliminar_grupo(gid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_admin();
  delete from public.groups where id = gid;
end $$;

create or replace function public.admin_eliminar_usuario(uid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  grupos uuid[];
  g      uuid;
begin
  perform public._exigir_admin();
  if uid = auth.uid() then raise exception 'No puedes eliminarte a ti mismo'; end if;
  select array_agg(group_id) into grupos from public.group_members where user_id = uid;
  delete from auth.users where id = uid;  -- borra en cascada perfil, membresías, sorteos...
  foreach g in array coalesce(grupos, '{}'::uuid[]) loop
    perform public._sortear(g);  -- se repite el sorteo de los grupos afectados
  end loop;
end $$;

-- Consultar el sorteo bajo demanda (super admin o creador del grupo).
--   p_modo = 'regala' -> ¿a quién le regala p_user?
--   p_modo = 'recibe' -> ¿quién le regala a p_user?
--   p_modo = 'todo'   -> tabla completa (p_user se ignora)
-- Devuelve SOLO las parejas pedidas, para que no haya spoilers en el navegador.
create or replace function public.consultar_sorteo(p_group uuid, p_user uuid, p_modo text)
returns table (giver_id uuid, receiver_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid     uuid := auth.uid();
  creador uuid;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;

  select g.created_by into creador from public.groups g where g.id = p_group;
  if not found or not (public.es_admin() or creador = uid) then
    raise exception 'Solo el creador del grupo o el super admin pueden consultar el sorteo';
  end if;

  if p_modo is null or p_modo not in ('regala', 'recibe', 'todo') then
    raise exception 'Tipo de consulta no válido';
  end if;

  if not exists (select 1 from public.assignments a where a.group_id = p_group) then
    raise exception 'Este grupo no tiene sorteo';
  end if;

  if p_modo <> 'todo' and not exists (
       select 1 from public.group_members m where m.group_id = p_group and m.user_id = p_user) then
    raise exception 'Esa persona no participa en este grupo';
  end if;

  return query
    select a.giver_id, a.receiver_id
    from public.assignments a
    where a.group_id = p_group
      and (p_modo = 'todo'
           or (p_modo = 'regala' and a.giver_id = p_user)
           or (p_modo = 'recibe' and a.receiver_id = p_user));
end $$;

-- Editar los datos de un grupo (super admin o creador del grupo).
-- Solo cambia nombre, descripción, límite y fecha: NO toca participantes ni el sorteo.
create or replace function public.editar_grupo(
  p_group uuid, p_nombre text, p_descripcion text, p_limite numeric, p_fecha date
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid          uuid := auth.uid();
  creador      uuid;
  fecha_actual date;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;

  select g.created_by, g.fecha into creador, fecha_actual from public.groups g where g.id = p_group;
  if not found or not (public.es_admin() or creador = uid) then
    raise exception 'Solo el creador del grupo o el super admin pueden editarlo';
  end if;

  if coalesce(trim(p_nombre), '') = '' then raise exception 'El grupo necesita un nombre'; end if;
  if p_limite is null or p_limite <= 0 then raise exception 'El límite de dinero debe ser mayor que 0'; end if;
  if p_fecha is null then raise exception 'Indica la fecha del amigo invisible'; end if;
  -- Una fecha nueva no puede estar en el pasado (pero se puede editar un grupo ya pasado sin cambiar su fecha)
  if p_fecha <> fecha_actual and p_fecha < current_date then
    raise exception 'La fecha no puede estar en el pasado';
  end if;

  update public.groups
     set nombre = trim(p_nombre),
         descripcion = coalesce(trim(p_descripcion), ''),
         limite_dinero = p_limite,
         fecha = p_fecha
   where id = p_group;
end $$;

-- ---------------------------------------------------------------------
-- 7. REGISTRO: USERNAME LIBRE Y FICHERO DE SUPER ADMIN
-- ---------------------------------------------------------------------
create or replace function public.username_disponible(p_username text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;

-- Valida un fichero admin.key (base64 de un JSON firmado con HMAC-SHA256).
-- Devuelve el id del fichero si es válido; si no, lanza un error. Esto es una prueba1
create or replace function public._validar_token_admin(p_token text, p_username text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  j       jsonb;
  secreto text;
  firma   text;
begin
  select secret into secreto from public.admin_secret where id = 1;
  if secreto is null then
    raise exception 'El sistema de super admin no está inicializado';
  end if;

  begin
    j := convert_from(decode(regexp_replace(coalesce(p_token, ''), '\s', '', 'g'), 'base64'), 'UTF8')::jsonb;
  exception when others then
    raise exception 'Fichero de admin no válido';
  end;

  if j->>'v' is null or j->>'username' is null or j->>'exp' is null
     or j->>'id' is null or j->>'sig' is null then
    raise exception 'Fichero de admin no válido';
  end if;

  firma := encode(extensions.hmac(
             (j->>'v') || '|' || (j->>'username') || '|' || (j->>'exp') || '|' || (j->>'id'),
             secreto, 'sha256'), 'hex');
  if firma <> (j->>'sig') then
    raise exception 'Fichero de admin no válido';
  end if;
  if lower(j->>'username') <> lower(trim(p_username)) then
    raise exception 'Este fichero de admin es para otro username';
  end if;
  if (j->>'exp')::bigint < extract(epoch from now()) then
    raise exception 'El fichero de admin ha caducado';
  end if;
  if exists (select 1 from public.admin_tokens_usados where token_id = j->>'id') then
    raise exception 'Este fichero de admin ya se ha usado';
  end if;
  return j->>'id';
end $$;

-- Comprobación previa (antes de crear la cuenta). No consume el fichero.
create or replace function public.verificar_token_admin(p_token text, p_username text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._validar_token_admin(p_token, p_username);
  return true;
end $$;

-- Convierte al usuario actual en super admin si el fichero es válido. Consume el fichero.
create or replace function public.reclamar_admin(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid := auth.uid();
  usr  text;
  tid  text;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  select username into usr from public.profiles where id = uid;
  tid := public._validar_token_admin(p_token, usr);
  insert into public.admin_tokens_usados (token_id, user_id) values (tid, uid);
  update public.profiles set is_admin = true where id = uid;
end $$;

-- ---------------------------------------------------------------------
-- 7b. ENLACES DE INVITACIÓN
--   Cada usuario tiene un código reutilizable hasta que lo renueve.
--   Registrarse con él, o aceptarlo si ya tienes cuenta, os hace
--   contactos en los dos sentidos.
-- ---------------------------------------------------------------------
create table if not exists public.invitaciones (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  code        text not null unique,
  created_at  timestamptz not null default now()
);
alter table public.invitaciones enable row level security;
revoke all on public.invitaciones from anon, authenticated;  -- solo se usa a través de funciones

-- Código aleatorio de 12 caracteres (no adivinable)
create or replace function public._nuevo_codigo()
returns text language sql volatile set search_path = '' as $$
  select encode(extensions.gen_random_bytes(6), 'hex');
$$;

-- A y B pasan a ser contactos el uno del otro (si ya lo eran, no pasa nada)
create or replace function public._conectar_contactos(a uuid, b uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if a is null or b is null or a = b then return; end if;
  insert into public.contacts (owner_id, contact_id) values (a, b) on conflict do nothing;
  insert into public.contacts (owner_id, contact_id) values (b, a) on conflict do nothing;
end $$;

-- Devuelve mi código de invitación (lo crea la primera vez). Con p_regenerar = true lo renueva.
create or replace function public.obtener_invitacion(p_regenerar boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c   text;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  if not p_regenerar then
    select i.code into c from public.invitaciones i where i.user_id = uid;
    if c is not null then return c; end if;
  end if;
  insert into public.invitaciones (user_id, code) values (uid, public._nuevo_codigo())
  on conflict (user_id) do update set code = excluded.code, created_at = now()
  returning code into c;
  return c;
end $$;

-- Quién invita (para el aviso de bienvenida). Se puede usar sin sesión.
create or replace function public.info_invitacion(p_code text)
returns table (id uuid, nombre text, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nombre, p.username
  from public.invitaciones i join public.profiles p on p.id = i.user_id
  where i.code = lower(trim(p_code));
$$;

-- Usuario ya registrado que abre un enlace y acepta la invitación
create or replace function public.aceptar_invitacion(p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid       uuid := auth.uid();
  invitador uuid;
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  select i.user_id into invitador from public.invitaciones i where i.code = lower(trim(p_code));
  if invitador is null then raise exception 'Invitación no válida'; end if;
  if invitador = uid then raise exception 'No puedes aceptar tu propia invitación'; end if;
  perform public._conectar_contactos(uid, invitador);
end $$;

-- ---------------------------------------------------------------------
-- 7c. CORREO REAL DE LOS USUARIOS (confirmación y recuperar contraseña)
--   El inicio de sesión sigue siendo con username (email interno).
--   Este correo solo sirve para recuperar la contraseña.
--   Lo ve su dueño y el super admin. Los correos los envía la
--   Edge Function "correos" (supabase/functions/correos).
-- ---------------------------------------------------------------------
create table if not exists public.user_emails (
  user_id       uuid primary key references public.profiles(id) on delete cascade,
  email         text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  verificado    boolean not null default false,
  token_hash    text,           -- hash del enlace de confirmación pendiente
  token_expira  timestamptz,
  ultimo_envio  timestamptz,    -- anti-abuso: último correo de confirmación
  ultimo_reset  timestamptz,    -- anti-abuso: último correo de recuperación
  updated_at    timestamptz not null default now()
);
alter table public.user_emails enable row level security;
revoke all on public.user_emails from anon, authenticated;
grant select (user_id, email, verificado) on public.user_emails to authenticated;  -- nunca el token

drop policy if exists user_emails_select on public.user_emails;
create policy user_emails_select on public.user_emails for select to authenticated
  using (user_id = auth.uid() or public.es_admin());

-- Guardar o cambiar mi correo. Si cambia, vuelve a quedar sin confirmar.
create or replace function public.guardar_email(p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e   text := lower(trim(coalesce(p_email, '')));
begin
  if uid is null then raise exception 'No has iniciado sesión'; end if;
  if char_length(e) > 254 or e !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Correo no válido';
  end if;
  insert into public.user_emails (user_id, email) values (uid, e)
  on conflict (user_id) do update
    set email = excluded.email, verificado = false, token_hash = null,
        token_expira = null, updated_at = now()
    where public.user_emails.email is distinct from excluded.email;
end $$;

-- [Solo Edge Function] Prepara el correo de confirmación: crea un enlace de un solo uso (24 h).
-- En la base de datos solo se guarda el hash del enlace.
create or replace function public.preparar_verificacion(p_user uuid)
returns table (email text, token text)
language plpgsql security definer set search_path = '' as $$
declare
  r  public.user_emails%rowtype;
  tk text;
begin
  select * into r from public.user_emails u where u.user_id = p_user for update;
  if not found then raise exception 'No tienes ningún correo registrado'; end if;
  if r.verificado then raise exception 'Tu correo ya está confirmado'; end if;
  if r.ultimo_envio is not null and r.ultimo_envio > now() - interval '60 seconds' then
    raise exception 'Espera un minuto antes de pedir otro correo';
  end if;
  tk := encode(extensions.gen_random_bytes(24), 'hex');
  update public.user_emails u
     set token_hash = encode(extensions.digest(tk, 'sha256'), 'hex'),
         token_expira = now() + interval '24 hours',
         ultimo_envio = now()
   where u.user_id = p_user;
  return query select r.email, tk;
end $$;

-- Confirmar el correo desde el enlace recibido (funciona con o sin sesión)
create or replace function public.confirmar_email(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e text;
begin
  update public.user_emails u
     set verificado = true, token_hash = null, token_expira = null, updated_at = now()
   where u.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
     and u.token_expira > now()
  returning u.email into e;
  if e is null then raise exception 'Enlace de confirmación no válido o caducado'; end if;
  return e;
end $$;

-- [Solo Edge Function] ¿A qué correo confirmado se envía la recuperación de este username?
-- Como mucho 1 correo cada 5 minutos por usuario. Si no procede, no devuelve nada (sin pistas).
create or replace function public.preparar_recuperacion(p_username text)
returns table (user_id uuid, email text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  e   text;
begin
  select p.id into uid from public.profiles p where p.username = lower(trim(coalesce(p_username, '')));
  if uid is null then return; end if;
  select u.email into e from public.user_emails u
   where u.user_id = uid and u.verificado
     and (u.ultimo_reset is null or u.ultimo_reset < now() - interval '5 minutes')
   for update;
  if e is null then return; end if;
  update public.user_emails u set ultimo_reset = now() where u.user_id = uid;
  return query select uid, e;
end $$;

-- ---------------------------------------------------------------------
-- 8. PERMISOS DE EJECUCIÓN DE FUNCIONES
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.es_admin()                    to authenticated;
grant execute on function public.es_miembro(uuid)              to authenticated;
grant execute on function public.comparte_grupo(uuid)          to authenticated;
grant execute on function public.es_contacto(uuid)             to authenticated;
grant execute on function public.crear_grupo(text, text, numeric, date, uuid[], boolean) to authenticated;
grant execute on function public.admin_repetir_sorteo(uuid)    to authenticated;
grant execute on function public.admin_add_member(uuid, uuid)  to authenticated;
grant execute on function public.admin_remove_member(uuid, uuid) to authenticated;
grant execute on function public.admin_eliminar_grupo(uuid)    to authenticated;
grant execute on function public.admin_eliminar_usuario(uuid)  to authenticated;
grant execute on function public.consultar_sorteo(uuid, uuid, text) to authenticated;
grant execute on function public.editar_grupo(uuid, text, text, numeric, date) to authenticated;
grant execute on function public.reclamar_admin(text)          to authenticated;
grant execute on function public.username_disponible(text)     to anon, authenticated;
grant execute on function public.verificar_token_admin(text, text) to anon, authenticated;
grant execute on function public.obtener_invitacion(boolean)   to authenticated;
grant execute on function public.aceptar_invitacion(text)      to authenticated;
grant execute on function public.info_invitacion(text)         to anon, authenticated;
grant execute on function public.guardar_email(text)           to authenticated;
grant execute on function public.confirmar_email(text)         to anon, authenticated;
-- Solo para la Edge Function "correos" (usa la clave secreta del servidor, nunca la web):
grant execute on function public.preparar_verificacion(uuid)   to service_role;
grant execute on function public.preparar_recuperacion(text)   to service_role;
grant select on public.profiles to service_role;  -- la Edge Function lee el nombre para el saludo
-- _sortear, _exigir_admin, _validar_token_admin, _nuevo_codigo, _conectar_contactos
-- y handle_new_user: internas, sin acceso desde la web

-- ---------------------------------------------------------------------
-- 9. CHAT EN TIEMPO REAL
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
