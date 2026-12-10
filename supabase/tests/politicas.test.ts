// Verificación local de las migraciones de Cofre con PGlite (Postgres en WASM).
//
// Se arma un esquema `auth` mínimo parecido al de Supabase (auth.users, auth.uid() leyendo
// request.jwt.claim.sub, roles anon/authenticated/service_role con los privilegios por defecto
// que Supabase da en el esquema public, y la publicación supabase_realtime vacía), se aplican
// las migraciones TAL CUAL y se prueba como cada usuario con `set local role authenticated`.

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { generarToken, hashToken as hashDb } from '../../src/db';
import { hashToken as hashEdge, tokenValido } from '../functions/canjear_invitacion/token';
import { crearHandler, MENSAJE_410, CORS_HEADERS, type FilaCanje } from '../functions/canjear_invitacion/handler';

const leer = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const HARNESS_AUTH = `
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;

  -- Lo mismo que hace Supabase: todo lo nuevo en public queda con grants para los tres roles.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

  create publication supabase_realtime;
`;

const U = {
  dueno: '00000000-0000-4000-8000-000000000001',
  editor: '00000000-0000-4000-8000-000000000002',
  lector: '00000000-0000-4000-8000-000000000003',
  pendiente: '00000000-0000-4000-8000-000000000004',
  extrano: '00000000-0000-4000-8000-000000000005',
} as const;
type Quien = keyof typeof U;

let pg: PGlite;
let equipo: string;
let variable: string;

type RolPg = 'authenticated' | 'anon' | 'service_role';

/** Ejecuta `sql` como `quien` (rol authenticated + claim sub) en su propia transacción. */
async function como<T = Record<string, unknown>>(
  quien: Quien | null,
  sql: string,
  params: unknown[] = [],
  rolPg: RolPg = 'authenticated',
): Promise<T[]> {
  return pg.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role ${rolPg}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [quien ? U[quien] : '']);
    const r = await tx.query<T>(sql, params);
    return r.rows;
  });
}

/** Igual que `como`, pero devuelve la cantidad de filas afectadas (update/delete). */
async function afectadas(quien: Quien, sql: string, params: unknown[] = []): Promise<number> {
  return pg.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role authenticated`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [U[quien]]);
    const r = await tx.query(sql, params);
    return r.affectedRows ?? 0;
  });
}

/** Canje con la función SQL, como lo hace la Edge Function (service_role). */
async function canjearSql(tokenHash: string, usuario: string): Promise<FilaCanje[]> {
  return como<FilaCanje>(null, `select * from canjear_invitacion_sql($1, $2)`, [tokenHash, usuario], 'service_role');
}

/** Handler real de la Edge Function, conectado a PGlite en lugar de Supabase. */
const handler = crearHandler({
  async usuarioDelJwt(jwt) {
    // En el test el "JWT" es directamente el nombre del usuario.
    return (U as Record<string, string>)[jwt] ?? null;
  },
  async canjear(tokenHash, usuarioId) {
    try {
      return { filas: await canjearSql(tokenHash, usuarioId), error: null };
    } catch (e) {
      const err = e as { code?: string; message: string };
      return { filas: null, error: { code: err.code, message: err.message } };
    }
  },
});

function pedirCanje(quien: Quien | null, token: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (quien) headers.Authorization = `Bearer ${quien}`;
  return handler(new Request('http://localhost/canjear_invitacion', { method: 'POST', headers, body: JSON.stringify({ token }) }));
}

async function invitar(rol: 'dueno' | 'editor' | 'lector', vence?: string): Promise<string> {
  const token = generarToken();
  const h = await hashDb(token);
  if (vence) {
    await como('dueno', `insert into invitaciones (token_hash, equipo_id, rol, creada_por, vence) values ($1, $2, $3, $4, $5)`, [
      h, equipo, rol, U.dueno, vence,
    ]);
  } else {
    await como('dueno', `insert into invitaciones (token_hash, equipo_id, rol, creada_por) values ($1, $2, $3, $4)`, [
      h, equipo, rol, U.dueno,
    ]);
  }
  return token;
}

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(HARNESS_AUTH);
  await pg.exec(leer('../migrations/0001_cofre.sql'));
  await pg.exec(leer('../migrations/0002_canjear.sql'));

  for (const [nombre, id] of Object.entries(U)) {
    await pg.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${nombre}@cofre.test`]);
    // registrar(): cada uno inserta su perfil
    await como(nombre as Quien, `insert into perfiles (id, email, clave_publica) values ($1, $2, $3)`, [
      id, `${nombre}@cofre.test`, `pub-${nombre}`,
    ]);
  }

  // crearEquipo(): el dueño crea el equipo y se agrega como dueño activo
  equipo = (await como<{ id: string }>('dueno', `insert into equipos (nombre, creado_por) values ('Equipo', $1) returning id`, [U.dueno]))[0].id;
  await como('dueno', `insert into miembros (equipo_id, usuario_id, rol, estado, kem_ct, nonce, clave_envuelta)
    values ($1, $2, 'dueno', 'activo', 'kd', 'nd', 'cd')`, [equipo, U.dueno]);

  // Invitaciones y canje por la Edge Function (handler real + función SQL real)
  for (const [quien, rol] of [['editor', 'editor'], ['lector', 'lector'], ['pendiente', 'lector']] as const) {
    const token = await invitar(rol);
    const res = await pedirCanje(quien, token);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ equipo_id: equipo, rol });
  }

  // activarMiembro(): el dueño activa a editor y lector; "pendiente" queda pendiente
  for (const quien of ['editor', 'lector'] as const) {
    const n = await afectadas('dueno', `update miembros set estado = 'activo', kem_ct = 'k', nonce = 'n', clave_envuelta = 'c'
      where equipo_id = $1 and usuario_id = $2`, [equipo, U[quien]]);
    expect(n).toBe(1);
  }

  variable = (await como<{ id: string }>('dueno', `insert into variables (equipo_id, nonce, cifrado, actualizado_por)
    values ($1, 'n0', 'c0', $2) returning id`, [equipo, U.dueno]))[0].id;
});

describe('estructura', () => {
  it('RLS activado en las 5 tablas', async () => {
    const r = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    );
    expect(r.rows).toEqual(
      ['equipos', 'invitaciones', 'miembros', 'perfiles', 'variables'].map((relname) => ({ relname, relrowsecurity: true })),
    );
  });

  it('Realtime publica variables y miembros', async () => {
    const r = await pg.query<{ tablename: string }>(
      `select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename`,
    );
    expect(r.rows.map((x) => x.tablename)).toEqual(['miembros', 'variables']);
  });

  it('mi_rol devuelve el rol activo, o null para pendientes y extraños', async () => {
    const rol = async (q: Quien) => (await como<{ r: string | null }>(q, `select mi_rol($1) as r`, [equipo]))[0].r;
    expect(await rol('dueno')).toBe('dueno');
    expect(await rol('editor')).toBe('editor');
    expect(await rol('lector')).toBe('lector');
    expect(await rol('pendiente')).toBeNull();
    expect(await rol('extrano')).toBeNull();
  });
});

describe('el lector no puede editar', () => {
  it('ve las variables', async () => {
    const filas = await como('lector', `select id from variables where equipo_id = $1`, [equipo]);
    expect(filas).toHaveLength(1);
  });

  it('no puede insertar', async () => {
    await expect(
      como('lector', `insert into variables (equipo_id, nonce, cifrado) values ($1, 'n', 'c')`, [equipo]),
    ).rejects.toThrow(/row-level security/);
  });

  it('no puede actualizar ni borrar (0 filas afectadas)', async () => {
    expect(await afectadas('lector', `update variables set cifrado = 'hack' where id = $1`, [variable])).toBe(0);
    expect(await afectadas('lector', `delete from variables where id = $1`, [variable])).toBe(0);
    const r = await pg.query<{ cifrado: string }>(`select cifrado from variables where id = $1`, [variable]);
    expect(r.rows[0].cifrado).toBe('c0');
  });

  it('el editor y el dueño sí pueden editar', async () => {
    expect(await afectadas('editor', `update variables set cifrado = 'c1', actualizado_por = $2 where id = $1`, [variable, U.editor])).toBe(1);
    expect(await afectadas('dueno', `update variables set cifrado = 'c0' where id = $1`, [variable])).toBe(1);
    const nueva = await como<{ id: string }>('editor', `insert into variables (equipo_id, nonce, cifrado) values ($1, 'n', 'c') returning id`, [equipo]);
    expect(await afectadas('editor', `delete from variables where id = $1`, [nueva[0].id])).toBe(1);
  });
});

describe('el editor no puede invitar', () => {
  it('no puede crear invitaciones', async () => {
    await expect(
      como('editor', `insert into invitaciones (token_hash, equipo_id, rol, creada_por) values ('x', $1, 'lector', $2)`, [equipo, U.editor]),
    ).rejects.toThrow(/row-level security/);
  });

  it('el lector tampoco', async () => {
    await expect(
      como('lector', `insert into invitaciones (token_hash, equipo_id, rol, creada_por) values ('y', $1, 'lector', $2)`, [equipo, U.lector]),
    ).rejects.toThrow(/row-level security/);
  });

  it('no ve las invitaciones del dueño', async () => {
    await invitar('lector');
    expect(await como('editor', `select * from invitaciones`)).toHaveLength(0);
    expect((await como('dueno', `select * from invitaciones`)).length).toBeGreaterThan(0);
  });

  it('no puede activar, cambiar roles ni sacar gente', async () => {
    expect(await afectadas('editor', `update miembros set estado = 'activo' where usuario_id = $1`, [U.pendiente])).toBe(0);
    expect(await afectadas('editor', `update miembros set rol = 'dueno' where usuario_id = $1`, [U.editor])).toBe(0);
    expect(await afectadas('editor', `delete from miembros where usuario_id = $1`, [U.lector])).toBe(0);
  });

  it('no puede autoagregarse como dueño de un equipo ajeno', async () => {
    await expect(
      como('editor', `insert into miembros (equipo_id, usuario_id, rol, estado) values ($1, $2, 'dueno', 'activo')`, [equipo, U.editor]),
    ).rejects.toThrow(/row-level security|duplicate key/);
    await expect(
      como('extrano', `insert into miembros (equipo_id, usuario_id, rol, estado) values ($1, $2, 'dueno', 'activo')`, [equipo, U.extrano]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('un pendiente no ve variables', () => {
  it('no ve variables', async () => {
    expect(await como('pendiente', `select * from variables`)).toHaveLength(0);
  });

  it('no puede escribir variables', async () => {
    await expect(
      como('pendiente', `insert into variables (equipo_id, nonce, cifrado) values ($1, 'n', 'c')`, [equipo]),
    ).rejects.toThrow(/row-level security/);
    expect(await afectadas('pendiente', `update variables set cifrado = 'x'`)).toBe(0);
  });

  it('solo ve su propia fila de miembros y no ve el equipo', async () => {
    const filas = await como<{ usuario_id: string; estado: string }>('pendiente', `select usuario_id, estado from miembros`);
    expect(filas).toEqual([{ usuario_id: U.pendiente, estado: 'pendiente' }]);
    expect(await como('pendiente', `select * from equipos`)).toHaveLength(0);
  });

  it('no puede activarse solo', async () => {
    expect(await afectadas('pendiente', `update miembros set estado = 'activo' where usuario_id = $1`, [U.pendiente])).toBe(0);
  });

  it('un extraño no ve nada del equipo', async () => {
    expect(await como('extrano', `select * from variables`)).toHaveLength(0);
    expect(await como('extrano', `select * from miembros`)).toHaveLength(0);
    expect(await como('extrano', `select * from equipos`)).toHaveLength(0);
  });

  it('cuando el dueño lo activa, ve las variables', async () => {
    expect(await afectadas('dueno', `update miembros set estado = 'activo' where usuario_id = $1`, [U.pendiente])).toBe(1);
    expect(await como('pendiente', `select * from variables`)).toHaveLength(1);
    // lo devolvemos a pendiente para no afectar otros tests
    expect(await afectadas('dueno', `update miembros set estado = 'pendiente' where usuario_id = $1`, [U.pendiente])).toBe(1);
    expect(await como('pendiente', `select * from variables`)).toHaveLength(0);
  });
});

describe('una invitación no sirve dos veces', () => {
  it('la función SQL devuelve fila la primera vez y nada la segunda', async () => {
    const token = await invitar('editor');
    const h = await hashDb(token);
    const nuevo = '00000000-0000-4000-8000-0000000000a1';
    await pg.query(`insert into auth.users (id, email) values ($1, 'a1@cofre.test')`, [nuevo]);

    expect(await canjearSql(h, nuevo)).toEqual([{ equipo_id: equipo, rol: 'editor' }]);
    expect(await canjearSql(h, nuevo)).toEqual([]);
    expect(await canjearSql(h, U.extrano)).toEqual([]);

    const m = await pg.query(`select rol, estado, kem_ct from miembros where usuario_id = $1`, [nuevo]);
    expect(m.rows).toEqual([{ rol: 'editor', estado: 'pendiente', kem_ct: null }]);
    expect((await pg.query(`select 1 from invitaciones where token_hash = $1`, [h])).rows).toHaveLength(0);
  });

  it('la Edge Function responde 410 la segunda vez', async () => {
    const token = await invitar('lector');
    const r1 = await pedirCanje('extrano', token);
    expect(r1.status).toBe(200);
    const r2 = await pedirCanje('extrano', token);
    expect(r2.status).toBe(410);
    expect(await r2.json()).toEqual({ error: MENSAJE_410 });
    await pg.query(`delete from miembros where usuario_id = $1`, [U.extrano]);
  });

  it('una invitación vencida no sirve (410) y no agrega a nadie', async () => {
    const token = await invitar('editor', new Date(Date.now() - 60_000).toISOString());
    expect(await canjearSql(await hashDb(token), U.extrano)).toEqual([]);
    const r = await pedirCanje('extrano', token);
    expect(r.status).toBe(410);
    expect((await pg.query(`select 1 from miembros where usuario_id = $1`, [U.extrano])).rows).toHaveLength(0);
  });

  it('un token inexistente o mal formado da 410', async () => {
    expect((await pedirCanje('extrano', generarToken())).status).toBe(410);
    expect((await pedirCanje('extrano', 'basura')).status).toBe(410);
    expect((await pedirCanje('extrano', 123)).status).toBe(410);
  });

  it('si ya es miembro: 409 y la invitación NO se consume (atómico)', async () => {
    const token = await invitar('editor');
    const h = await hashDb(token);
    const r = await pedirCanje('lector', token);
    expect(r.status).toBe(409);
    expect((await pg.query(`select 1 from invitaciones where token_hash = $1`, [h])).rows).toHaveLength(1);
    const m = await pg.query<{ rol: string }>(`select rol from miembros where usuario_id = $1 and equipo_id = $2`, [U.lector, equipo]);
    expect(m.rows[0].rol).toBe('lector');
  });

  it('authenticated y anon no pueden llamar a canjear_invitacion_sql directamente', async () => {
    const token = await invitar('dueno');
    const h = await hashDb(token);
    await expect(como('extrano', `select * from canjear_invitacion_sql($1, $2)`, [h, U.extrano])).rejects.toThrow(/permission denied/);
    await expect(como(null, `select * from canjear_invitacion_sql($1, $2)`, [h, U.extrano], 'anon')).rejects.toThrow(/permission denied/);
    expect((await pg.query(`select 1 from invitaciones where token_hash = $1`, [h])).rows).toHaveLength(1);
  });
});

describe('dueño administra miembros', () => {
  it('cambia roles y saca gente', async () => {
    expect(await afectadas('dueno', `update miembros set rol = 'editor' where equipo_id = $1 and usuario_id = $2`, [equipo, U.lector])).toBe(1);
    expect(await afectadas('dueno', `update miembros set rol = 'lector' where equipo_id = $1 and usuario_id = $2`, [equipo, U.lector])).toBe(1);
    const nuevo = '00000000-0000-4000-8000-0000000000a1';
    expect(await afectadas('dueno', `delete from miembros where equipo_id = $1 and usuario_id = $2`, [equipo, nuevo])).toBe(1);
  });
});

describe('Edge Function: CORS, sesión y hash', () => {
  it('OPTIONS responde con CORS', async () => {
    const r = await handler(new Request('http://localhost/x', { method: 'OPTIONS' }));
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(r.headers.get('Access-Control-Allow-Headers')).toBe(CORS_HEADERS['Access-Control-Allow-Headers']);
  });

  it('sin JWT o con JWT inválido: 401 (con CORS)', async () => {
    const r = await pedirCanje(null, generarToken());
    expect(r.status).toBe(401);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const r2 = await handler(new Request('http://localhost/x', {
      method: 'POST', headers: { Authorization: 'Bearer nadie' }, body: '{}',
    }));
    expect(r2.status).toBe(401);
  });

  it('el hash de db.ts y el de la Edge Function coinciden (SHA-256 hex minúsculas)', async () => {
    for (let i = 0; i < 20; i++) {
      const t = generarToken();
      expect(tokenValido(t)).toBe(true);
      const esperado = createHash('sha256').update(t, 'utf8').digest('hex');
      expect(await hashDb(t)).toBe(esperado);
      expect(await hashEdge(t)).toBe(esperado);
    }
    expect(await hashDb('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
