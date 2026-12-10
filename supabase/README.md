# Supabase de Cofre

```
supabase/
  config.toml                         configuración mínima del CLI (auth email+password, función)
  migrations/0001_cofre.sql           tipo, 5 tablas, mi_rol, RLS, políticas, Realtime (copia de CONTRATO.md)
  migrations/0002_canjear.sql         canjear_invitacion_sql: delete...returning + insert atómico (solo service_role)
  functions/canjear_invitacion/       Edge Function (Deno): index.ts + handler.ts + token.ts
  tests/politicas.test.ts             verificación local con PGlite (corre con `npm test`)
```

## Desplegar

Requisitos: [Supabase CLI](https://supabase.com/docs/guides/cli) (`npm i -g supabase` o `scoop install supabase`)
y un proyecto creado en el dashboard. No hace falta Docker para lo que sigue.

```bash
# 1. Login y link al proyecto (el ref está en la URL del dashboard: https://supabase.com/dashboard/project/<REF>)
supabase login
supabase link --project-ref <REF>          # pide la contraseña de la base

# 2. Esquema, políticas, Realtime y la función SQL de canje
supabase db push --remote                  # aplica migrations/0001_cofre.sql y 0002_canjear.sql
                                           # (CLI v3: sin --remote apunta a la base local en Docker)

# 3. Edge Function
supabase functions deploy canjear_invitacion
#    SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las inyecta Supabase solo: no hay que crear secretos.

# 4. Auth (email + contraseña, sin confirmación de email)
supabase config push                       # sube [auth] de config.toml
```

Si preferís el dashboard para el paso 4: **Authentication → Sign In / Providers → Email**:
`Enable Email provider` activado, `Confirm email` **desactivado**. (Si se deja activado, `registrar()` falla con un
mensaje claro: sin sesión no se puede insertar el perfil con la clave pública.)
En **Authentication → URL Configuration** poné el `Site URL` de la app (por ejemplo `http://localhost:5173`).

Comprobá en **Database → Publications → supabase_realtime** que estén `variables` y `miembros`
(lo hace la migración).

## Variables del frontend

Copiá `.env.example` a `.env.local` (está en `.gitignore`) y completá con **Project Settings → API Keys**:

```
VITE_SUPABASE_URL=https://<REF>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

La `service_role` key **nunca** va al frontend: solo la usa la Edge Function.

## Probar localmente

```bash
npm test        # aplica las migraciones en PGlite y prueba RLS + canje + Edge Function (handler)
```

## Contrato de la Edge Function

`POST /functions/v1/canjear_invitacion` con `Authorization: Bearer <access_token>` y `{ "token": "<43 chars base64url>" }`.

| Estado | Cuerpo | Cuándo |
|--------|--------|--------|
| 200 | `{ equipo_id, rol }` | canjeada: el usuario quedó como `pendiente` |
| 410 | `{ error: "Esta invitación ya se usó o venció" }` | no existe, ya se usó, venció o token mal formado |
| 409 | `{ error: "Ya sos miembro de este equipo" }` | ya es miembro; la invitación **no** se consume |
| 401 | `{ error }` | sin JWT o JWT inválido |
| 400 / 405 / 500 | `{ error }` | cuerpo inválido / método / error inesperado |

El hash del token es SHA-256 del texto del token en hex minúsculas, igual en `src/db.ts` y en `token.ts`.
