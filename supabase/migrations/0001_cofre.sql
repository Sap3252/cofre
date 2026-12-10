-- Cofre: esquema, función auxiliar, RLS, políticas y Realtime.
-- Copia literal de CONTRATO.md (secciones "Tablas" y "Función auxiliar y políticas").
-- No cambiar sin avisar a los otros agentes.

create type rol as enum ('dueno', 'editor', 'lector');

create table perfiles (
  id uuid primary key references auth.users,
  email text unique not null,
  clave_publica text not null                      -- base64
);

create table equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  creado_por uuid not null references auth.users
);

create table miembros (
  equipo_id uuid references equipos on delete cascade,
  usuario_id uuid references auth.users,
  rol rol not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'activo')),
  kem_ct text, nonce text, clave_envuelta text,     -- null mientras está pendiente
  primary key (equipo_id, usuario_id)
);

create table variables (
  id uuid primary key default gen_random_uuid(),
  equipo_id uuid not null references equipos on delete cascade,
  nonce text not null,
  cifrado text not null,                           -- {nombre, valor} cifrado
  actualizado_por uuid references auth.users,
  updated_at timestamptz default now()
);

create table invitaciones (
  token_hash text primary key,                     -- SHA-256 del token
  equipo_id uuid not null references equipos on delete cascade,
  rol rol not null,
  creada_por uuid not null references auth.users,
  vence timestamptz not null default now() + interval '24 hours'
);

create function mi_rol(e uuid) returns rol
language sql stable security definer set search_path = public as $$
  select rol from miembros
  where equipo_id = e and usuario_id = auth.uid() and estado = 'activo'
$$;

alter table perfiles enable row level security;
alter table equipos enable row level security;
alter table miembros enable row level security;
alter table variables enable row level security;
alter table invitaciones enable row level security;

-- perfiles: todos los usuarios ven claves públicas; cada uno crea el suyo
create policy p_ver on perfiles for select to authenticated using (true);
create policy p_crear on perfiles for insert to authenticated with check (id = auth.uid());

-- equipos
create policy e_ver on equipos for select to authenticated using (mi_rol(id) is not null or creado_por = auth.uid());
create policy e_crear on equipos for insert to authenticated with check (creado_por = auth.uid());

-- miembros: se ven entre miembros; solo el dueño activa, cambia roles y saca gente
create policy m_ver on miembros for select to authenticated using (mi_rol(equipo_id) is not null or usuario_id = auth.uid());
create policy m_crear_dueno on miembros for insert to authenticated with check (
  usuario_id = auth.uid() and rol = 'dueno' and estado = 'activo'
  and exists (select 1 from equipos where id = equipo_id and creado_por = auth.uid()));
create policy m_dueno_edita on miembros for update to authenticated using (mi_rol(equipo_id) = 'dueno');
create policy m_dueno_saca on miembros for delete to authenticated using (mi_rol(equipo_id) = 'dueno');

-- variables: todos los activos leen; dueño y editor escriben
create policy v_ver on variables for select to authenticated using (mi_rol(equipo_id) is not null);
create policy v_crear on variables for insert to authenticated with check (mi_rol(equipo_id) in ('dueno', 'editor'));
create policy v_editar on variables for update to authenticated using (mi_rol(equipo_id) in ('dueno', 'editor'));
create policy v_borrar on variables for delete to authenticated using (mi_rol(equipo_id) in ('dueno', 'editor'));

-- invitaciones: solo el dueño
create policy i_dueno on invitaciones for all to authenticated
  using (mi_rol(equipo_id) = 'dueno') with check (mi_rol(equipo_id) = 'dueno');

alter publication supabase_realtime add table variables, miembros;
