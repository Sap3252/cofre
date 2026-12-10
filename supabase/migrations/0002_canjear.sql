-- Canje atómico de invitaciones (lo usa la Edge Function canjear_invitacion).
--
-- Una sola sentencia SQL: el delete ... returning y el insert corren en la misma
-- transacción. Si el insert falla (por ejemplo, el usuario ya es miembro del equipo),
-- se revierte también el borrado y la invitación sigue disponible.
-- Si el token no existe o venció, no devuelve filas (la Edge Function responde 410).
--
-- security definer: corre como el dueño de la función y no pasa por RLS.
-- Por eso NO se expone a anon ni a authenticated: solo service_role (la Edge Function).

create function canjear_invitacion_sql(p_token_hash text, p_usuario uuid)
returns table (equipo_id uuid, rol rol)
language sql volatile security definer set search_path = public as $$
  with borrada as (
    delete from invitaciones i
    where i.token_hash = p_token_hash and i.vence > now()
    returning i.equipo_id, i.rol
  ), nuevo as (
    insert into miembros (equipo_id, usuario_id, rol, estado)
    select b.equipo_id, p_usuario, b.rol, 'pendiente' from borrada b
    returning miembros.equipo_id, miembros.rol
  )
  select n.equipo_id, n.rol from nuevo n
$$;

-- Supabase da EXECUTE por defecto a public, anon y authenticated sobre las funciones
-- nuevas del esquema public. Se lo sacamos y lo dejamos solo para service_role.
revoke all on function canjear_invitacion_sql(text, uuid) from public, anon, authenticated;
grant execute on function canjear_invitacion_sql(text, uuid) to service_role;
