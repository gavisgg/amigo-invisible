-- =====================================================================
--  DESPLIEGUE · Paso previo (se ejecuta ANTES de schema.sql, en la MISMA transacción).
--  Apunta cuántos datos hay para comprobar después que no se ha perdido nada.
--  Solo crea una tabla TEMPORAL: desaparece sola al terminar la conexión.
-- =====================================================================
create temp table _verificacion_antes (tabla text primary key, filas bigint) on commit drop;

do $$
declare
  t text;
  n bigint;
begin
  foreach t in array array['profiles', 'groups', 'group_members', 'assignments', 'messages',
                           'contacts', 'invitaciones', 'user_emails'] loop
    -- En el primer despliegue alguna tabla puede no existir todavía: se cuenta como 0
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
    else
      n := 0;
    end if;
    insert into _verificacion_antes values (t, n);
  end loop;
end $$;
