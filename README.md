<div align="center">

<img src="public/icon-512.png" alt="Cofre" width="96" />

# Cofre

### El `.env` de tu equipo, cifrado de punta a punta.

Compartí las variables de entorno con tu equipo sin que el servidor pueda leerlas.<br/>
Ni Supabase, ni nadie más: **la base de datos solo guarda texto ilegible**.

[![Probar Cofre](https://img.shields.io/badge/Probar_Cofre-cofre--ten--sigma.vercel.app-3fb950?style=for-the-badge&labelColor=0d1117)](https://cofre-ten-sigma.vercel.app)

![React](https://img.shields.io/badge/React_18-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres_RLS-4169E1?logo=postgresql&logoColor=white)
![Deno](https://img.shields.io/badge/Edge_Functions-000?logo=deno&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000?logo=vercel&logoColor=white)

<sub>Hecho en Supabase Builder Day · Rosario · 10 de diciembre de 2026</sub>

</div>

---

## El problema

Todo equipo tiene un `.env` con claves de Stripe, URLs de bases de datos y tokens de APIs. Y casi siempre termina en un mensaje de Slack, en un documento compartido o en un gestor que puede leer todo lo que guarda. Cuando alguien se va del equipo, nadie sabe bien qué secretos vio.

## La solución

**Cofre** es el `.env` compartido de un equipo, cifrado en el navegador antes de salir. Cada miembro ve, edita y descarga las variables según su rol, y los cambios llegan en vivo a todos. El servidor guarda solo un nonce y texto cifrado: aunque alguien tuviera acceso completo a la base, no podría leer ni un nombre de variable.

> [!TIP]
> En la página hay un botón **«Probar la demo»** que entra con una cuenta compartida de ejemplo, lectora del equipo *Acme API (demo)*. Activá **«Ver como lo ve el servidor»** para comparar lo que ves vos con lo que guarda Supabase.

---

## Qué lo hace distinto

| | |
|---|---|
| **Cifrado de punta a punta** | Las variables se cifran como `{nombre, valor}` con AES-256-GCM en el navegador. Supabase nunca ve ni los nombres ni los valores. |
| **Claves post-cuánticas** | La clave del equipo se reparte con un KEM híbrido **ML-KEM-768 + X25519**. Cada miembro tiene su par de claves, y la privada nunca sale de su dispositivo. |
| **Invitaciones de un solo uso** | El link lleva un token aleatorio y la base guarda solo su SHA-256. Una Edge Function lo canjea y lo borra en una sola operación: no sirve dos veces. |
| **Confirmación por huella** | El invitado entra como *pendiente*. El dueño ve su huella de 4 emojis, la compara por otro canal y recién ahí le envuelve la clave del equipo. |
| **Roles que impone la base** | Dueño, editor y lector, controlados con Row Level Security en Postgres, no solo en la interfaz. |
| **En vivo** | Con Supabase Realtime, si alguien cambia una variable el resto ve *«ana@equipo.dev cambió STRIPE_KEY»* y la fila resaltada. |
| **Ver como lo ve el servidor** | Un interruptor muestra la tabla tal como está en la base: nonce y texto cifrado en base64. |
| **En tres idiomas** | Español, English y Português, con el idioma del navegador por defecto. |

---

## Funcionalidades

### Variables

- Tabla con nombre y valor oculto, con botón para mostrarlo.
- Crear, editar y borrar variables (solo dueño y editor).
- **Copiar como .env** y **Descargar .env**, con comillas y escapes cuando el valor tiene espacios, `#` o comillas.
- Aviso en vivo con la fila resaltada cuando otra persona cambia algo.

### Miembros e invitaciones

- Lista de miembros con su rol y su estado (`pendiente` o `activo`).
- **Invitar** con un rol: genera un link `/invitar/TOKEN` de un solo uso que vence en 24 horas.
- Los pendientes aparecen al instante para el dueño, con su huella de 4 emojis y un botón **Confirmar**.
- El dueño puede cambiar roles y sacar gente.

### Cuentas

- Registro e inicio de sesión con email y contraseña (Supabase Auth).
- Al registrarte, el navegador genera tu par de claves. La pública va a la base; la privada queda en IndexedDB.

### Roles

| Rol | Ver y descargar | Editar variables | Invitar y sacar gente |
|---|:---:|:---:|:---:|
| `dueno` | ✓ | ✓ | ✓ |
| `editor` | ✓ | ✓ | |
| `lector` | ✓ | | |

---

## Cómo funciona

### Qué guarda el servidor

| Dato | Qué hay en la base |
|---|---|
| Tu clave pública | `perfiles.clave_publica`, en base64 |
| Tu clave privada | Nada: vive solo en el IndexedDB de tu navegador |
| La clave del equipo | Una copia envuelta por miembro: `kem_ct`, `nonce` y `clave_envuelta` |
| Cada variable | `nonce` y `cifrado`, con el JSON `{nombre, valor}` cifrado adentro |
| Una invitación | Solo el SHA-256 del token, su rol y su vencimiento |

### Los flujos

1. **Registro:** el navegador genera un par `ml_kem768_x25519`. La pública va a `perfiles` y la privada queda en IndexedDB.
2. **Crear un equipo:** el navegador genera la clave del equipo (32 bytes), la envuelve con la propia clave pública y crea el equipo con el creador como `dueno` activo.
3. **Invitar:** el dueño crea una invitación con un rol. Se genera un token aleatorio, y en la base va solo su hash.
4. **Aceptar:** el invitado abre el link, crea su cuenta y la Edge Function `canjear_invitacion` borra la invitación y lo agrega como `pendiente`, en un solo paso.
5. **Confirmar:** el dueño se entera por Realtime, compara la huella y le envuelve la clave del equipo con su clave pública. El miembro pasa a `activo`.

Para envolver la clave del equipo se hace una encapsulación nueva cada vez, y el secreto compartido se usa como clave AES-256-GCM. No hay criptografía propia: solo [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) y WebCrypto.

---

## Stack

| Capa | Tecnologías |
|---|---|
| Frontend | React 18, Vite, TypeScript, React Router, CSS propio |
| Criptografía | `@noble/post-quantum` (ML-KEM-768 + X25519) y WebCrypto (AES-256-GCM, SHA-256) |
| Base de datos | Supabase Postgres con Row Level Security |
| Autenticación | Supabase Auth con email y contraseña |
| Tiempo real | Supabase Realtime (`postgres_changes` sobre `variables` y `miembros`) |
| Backend | Supabase Edge Function `canjear_invitacion` (Deno) |
| Tests | Vitest, `fake-indexeddb` y PGlite (Postgres en WebAssembly) |
| Despliegue | Vercel (frontend) y Supabase (base y función) |

## Estructura

```
Cofre/
├── src/
│   ├── crypto.ts          Claves, envoltura de la clave del equipo, cifrado de variables, huella y .env
│   ├── db.ts              Acceso a Supabase: auth, equipos, miembros, invitaciones, variables y Realtime
│   ├── i18n.tsx           Textos en español, inglés y portugués
│   ├── useEquipo.ts       Abre la clave del equipo, descifra y escucha los cambios en vivo
│   └── paginas/           Login, equipos, variables, miembros e invitación
├── supabase/
│   ├── migrations/        Tablas, función mi_rol, políticas RLS y publicación de Realtime
│   ├── functions/         Edge Function canjear_invitacion
│   └── tests/             Políticas probadas con PGlite
├── e2e/                   Prueba de punta a punta contra el Supabase real
└── CONTRATO.md            Tablas, permisos e interfaces acordadas
```

### Tablas

| Tabla | Para qué |
|---|---|
| `perfiles` | Email y clave pública de cada usuario |
| `equipos` | Nombre y creador |
| `miembros` | Rol, estado y la copia envuelta de la clave del equipo de cada miembro |
| `variables` | Nonce y texto cifrado de cada variable |
| `invitaciones` | Hash del token, rol y vencimiento |

El detalle completo de columnas y políticas está en [`CONTRATO.md`](CONTRATO.md) y en [`supabase/migrations`](supabase/migrations).

---

## Correrlo localmente

Necesitás Node 20 o más y un proyecto de Supabase.

```bash
npm install
```

Creá `.env.local` en la raíz:

```
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu-publishable-key
```

Desplegá la base y la función (los pasos completos están en [`supabase/README.md`](supabase/README.md)):

```bash
npx supabase link --project-ref TU_REF
npx supabase db push --remote
npx supabase functions deploy canjear_invitacion
```

En el dashboard de Supabase, apagá **Authentication → Email → Confirm email**: el registro necesita la sesión al instante para guardar la clave pública.

```bash
npm run dev
```

## Tests

| Comando | Qué prueba |
|---|---|
| `npm test` | 42 tests sin red: el módulo de cripto (14) y las políticas RLS con PGlite (28) |
| `npm run test:e2e` | El flujo completo contra el Supabase real: registro, invitaciones de un solo uso, confirmación por huella, Realtime y permisos por rol |

Entre otras cosas, comprueban que el lector no puede editar, que el editor no puede invitar, que un pendiente no ve variables, que una invitación no sirve dos veces y que en la base no aparece ningún nombre ni valor en texto plano.

---

## Limitaciones conocidas

- **Una clave privada por navegador y sin respaldo.** Si se borran los datos del navegador, se pierde el acceso a los equipos y hay que volver a invitar a esa persona.
- **La huella de 4 emojis tiene 32 bits.** Alcanza para detectar errores o un cambio de clave, pero no frena a un atacante que controle el servidor y pueda generar claves hasta coincidir.
- **Sacar a alguien no rota la clave del equipo.** Deja de tener acceso por RLS, pero ya conoce la clave del equipo.
- **El servidor podría intercambiar cifrados** entre variables del mismo equipo, porque el cifrado no está atado a la fila.
- **La cuenta demo es pública a propósito**: su clave privada está en `src/demo.ts`. No guardes nada real ahí.
