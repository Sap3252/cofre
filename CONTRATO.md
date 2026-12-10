# CONTRATO.md — Cofre

Este archivo fija las tablas, los permisos por rol, la Edge Function y la interfaz del módulo de cripto.
Los tres agentes (cripto, supabase y frontend) lo leen antes de empezar. Nadie cambia este contrato sin avisar.

## Qué es Cofre

El `.env` compartido de un equipo, cifrado de punta a punta. Cada miembro ve, edita y descarga las variables;
Supabase solo guarda texto ilegible. La clave del equipo se reparte con ML-KEM + X25519 (híbrido, post-cuántico)
y los cambios llegan en vivo a todos.

## Roles

| Rol    | Ver y descargar | Editar variables | Invitar y sacar gente |
|--------|-----------------|------------------|-----------------------|
| dueno  | sí              | sí               | sí                    |
| editor | sí              | sí               | no                    |
| lector | sí              | no               | no                    |

## Tablas

```sql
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
```

## Función auxiliar y políticas

```sql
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
```

## Flujos

**Registro:** el navegador genera un par de claves `ml_kem768_x25519`. La pública va a `perfiles`; la privada
queda en IndexedDB y nunca sale del dispositivo.

**Crear equipo:** el navegador del dueño genera la clave del equipo (32 bytes), la envuelve con su propia clave
pública, crea el equipo y se inserta en `miembros` como `dueno` y `activo`, con su copia envuelta.

**Invitación de un solo uso:**
1. El dueño crea una invitación con un rol. Se genera un token aleatorio; en la base va solo su SHA-256.
   El link es `cofre.app/invitar/TOKEN`.
2. El invitado abre el link, crea su cuenta y genera sus claves.
3. La Edge Function `canjear_invitacion` borra la invitación y lo agrega como `pendiente`, en un solo paso.
4. El navegador del dueño se entera por Realtime, muestra la huella del nuevo miembro y, al confirmar,
   le envuelve la clave del equipo con su clave pública. El miembro pasa a `activo`.

## Edge Function `canjear_invitacion`

Recibe `{ token }` con el JWT del usuario. Calcula el SHA-256 del token y ejecuta
`delete from invitaciones where token_hash = $1 and vence > now() returning equipo_id, rol`.
Si no devuelve nada, responde 410 ("Esta invitación ya se usó o venció").
Si devuelve una fila, inserta al usuario en `miembros` como `pendiente` con ese rol.
Usa la clave de servicio, que solo vive en la función. Maneja CORS.

## Realtime

Cada cliente escucha:
- `variables` filtrado por `equipo_id`, para el aviso "Juan cambió STRIPE_KEY".
- `miembros` filtrado por `equipo_id`, para que el dueño vea llegar a los pendientes.

## Módulo `src/crypto.ts`

```ts
generarClaves(): Promise<{ publica: string }>                   // privada en IndexedDB
nuevaClaveEquipo(): Uint8Array                                  // 32 bytes
envolverClave(claveEquipo: Uint8Array, clavePublica: string):
  Promise<{ kem_ct: string; nonce: string; clave_envuelta: string }>
abrirClave(e: { kem_ct: string; nonce: string; clave_envuelta: string }): Promise<Uint8Array>
cifrarVariable(claveEquipo: Uint8Array, v: { nombre: string; valor: string }):
  Promise<{ nonce: string; cifrado: string }>
descifrarVariable(claveEquipo: Uint8Array, c: { nonce: string; cifrado: string }):
  Promise<{ nombre: string; valor: string }>
huella(clavePublica: string): Promise<string>                   // 4 emojis
aEnv(vars: { nombre: string; valor: string }[]): string          // texto .env
```

## Módulo `src/db.ts`

```ts
registrar, login,
crearEquipo(nombre, kem_ct, nonce, clave_envuelta),
crearInvitacion(equipoId, rol)  // devuelve el token
canjearInvitacion(token),
listarMiembros, activarMiembro(equipoId, usuarioId, envuelta), cambiarRol, sacarMiembro,
listarVariables, guardarVariable, borrarVariable,
escuchar(equipoId, callbacks)   // variables y miembros
```

## Reglas para los agentes

- Solo el agente `supabase` usa el MCP de Supabase.
- Todo lo binario viaja en base64.
- Nada de criptografía propia: solo @noble/post-quantum y WebCrypto.
- El frontend importa `crypto.ts` y `db.ts` con esta interfaz, aunque al principio use datos falsos.
