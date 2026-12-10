// Prueba de punta a punta contra el proyecto Supabase real (lee .env.local).
// No corre con `npm test`: se corre a mano con `npm run test:e2e`.
//
// Usa los módulos reales src/crypto.ts y src/db.ts. Cada usuario tiene su propia instancia de db.ts
// (su propia sesión) y su propio IndexedDB (su propia clave privada), como si fueran tres navegadores.
// Crea tres cuentas descartables y guarda sus contraseñas en e2e/.credenciales.json (ignorado por git).

import { IDBFactory } from 'fake-indexeddb';
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it, vi } from 'vitest';
import * as cripto from '../src/crypto';
import type * as DB from '../src/db';

type Persona = { nombre: string; email: string; password: string; idb: IDBFactory; db: typeof DB; id?: string; publica?: string };

const sello = Date.now().toString(36);
const personas: Record<'dueno' | 'editor' | 'lector', Persona> = {} as never;

async function nuevaPersona(nombre: string): Promise<Persona> {
  vi.resetModules(); // instancia nueva de db.ts => cliente de Supabase y sesión propios
  const db = await import('../src/db');
  const password = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString('base64url');
  return { nombre, email: `cofre.e2e.${nombre}.${sello}@example.com`, password, idb: new IDBFactory(), db };
}

/** Ejecuta fn "en el navegador" de p: su IndexedDB queda como global para crypto.ts. */
async function en<T>(p: Persona, fn: (db: typeof DB) => Promise<T>): Promise<T> {
  (globalThis as { indexedDB: IDBFactory }).indexedDB = p.idb;
  return fn(p.db);
}

async function esperar(cond: () => boolean, ms = 15000, que = 'condición'): Promise<void> {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error(`Tiempo agotado esperando: ${que}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}

const iguales = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

describe.sequential('Cofre de punta a punta (Supabase real)', () => {
  let equipoId = '';
  let claveEquipo: Uint8Array;
  let tokenEditor = '';
  let tokenLector = '';
  let varId = '';
  const eventosMiembroDueno: string[] = [];
  const eventosVariableLector: { evento: string; fila: { id: string; actualizado_por?: string | null } }[] = [];
  const desuscribir: (() => void)[] = [];

  afterAll(async () => {
    desuscribir.forEach((f) => f());
    writeFileSync(
      new URL('./.credenciales.json', import.meta.url),
      JSON.stringify(Object.values(personas).map(({ nombre, email, password, id }) => ({ nombre, email, password, id })), null, 2),
    );
    for (const p of Object.values(personas)) await p.db.cerrarSesion().catch(() => {});
  });

  it('registra a dueño, editor y lector, cada uno con su clave en su dispositivo', async () => {
    for (const nombre of ['dueno', 'editor', 'lector'] as const) {
      const p = await nuevaPersona(nombre);
      personas[nombre] = p;
      await en(p, async (db) => {
        const { publica } = await cripto.generarClaves();
        const u = await db.registrar(p.email, p.password, publica);
        p.id = u.id;
        p.publica = publica;
        expect(await cripto.tieneClavePrivada()).toBe(true);
      });
    }
  });

  it('el dueño crea el equipo con su copia envuelta de la clave', async () => {
    const d = personas.dueno;
    await en(d, async (db) => {
      claveEquipo = cripto.nuevaClaveEquipo();
      const env = await cripto.envolverClave(claveEquipo, d.publica!);
      const eq = await db.crearEquipo(`e2e-${sello}`, env.kem_ct, env.nonce, env.clave_envuelta);
      equipoId = eq.id;
      const equipos = await db.listarEquipos();
      expect(equipos.find((e) => e.id === equipoId)).toMatchObject({ rol: 'dueno', estado: 'activo' });
      const [yo] = await db.listarMiembros(equipoId);
      expect(iguales(await cripto.abrirClave(yo as Required<typeof yo> & { kem_ct: string; nonce: string; clave_envuelta: string }), claveEquipo)).toBe(true);
      desuscribir.push(db.escuchar(equipoId, { miembro: (ev, fila) => eventosMiembroDueno.push(`${ev}:${fila.usuario_id}`) }));
    });
    await new Promise((r) => setTimeout(r, 2500)); // que el canal de Realtime termine de suscribirse
  });

  it('el dueño crea invitaciones; en la base solo queda el hash', async () => {
    await en(personas.dueno, async (db) => {
      tokenEditor = await db.crearInvitacion(equipoId, 'editor');
      tokenLector = await db.crearInvitacion(equipoId, 'lector');
      const { data } = await db.cliente().from('invitaciones').select('token_hash').eq('equipo_id', equipoId);
      expect(data).toHaveLength(2);
      expect(data!.map((f) => f.token_hash)).toContain(await db.hashToken(tokenEditor));
      expect(JSON.stringify(data)).not.toContain(tokenEditor);
    });
  });

  it('canjear un link funciona una sola vez (Edge Function)', async () => {
    await en(personas.editor, async (db) => {
      expect(await db.canjearInvitacion(tokenEditor)).toEqual({ equipo_id: equipoId, rol: 'editor' });
      await expect(db.canjearInvitacion(tokenEditor)).rejects.toThrow('Esta invitación ya se usó o venció');
    });
    await en(personas.lector, async (db) => {
      await expect(db.canjearInvitacion(tokenEditor)).rejects.toThrow('Esta invitación ya se usó o venció');
      expect(await db.canjearInvitacion(tokenLector)).toEqual({ equipo_id: equipoId, rol: 'lector' });
    });
  });

  it('el dueño ve llegar a los pendientes por Realtime', async () => {
    const { editor, lector } = personas;
    await esperar(
      () => eventosMiembroDueno.includes(`INSERT:${editor.id}`) && eventosMiembroDueno.includes(`INSERT:${lector.id}`),
      15000,
      'eventos INSERT de miembros pendientes',
    );
  });

  it('un pendiente no ve variables ni puede abrir la clave', async () => {
    await en(personas.dueno, async (db) => {
      const v = await cripto.cifrarVariable(claveEquipo, { nombre: 'STRIPE_KEY', valor: 'sk_test_original' });
      varId = (await db.guardarVariable(equipoId, v)).id;
    });
    await en(personas.editor, async (db) => {
      expect(await db.listarVariables(equipoId)).toEqual([]);
      const yo = (await db.listarMiembros(equipoId)).find((m) => m.usuario_id === personas.editor.id)!;
      expect(yo).toMatchObject({ estado: 'pendiente', kem_ct: null });
    });
  });

  it('el dueño confirma con la huella y les envuelve la clave', async () => {
    await en(personas.dueno, async (db) => {
      const pendientes = (await db.listarMiembros(equipoId)).filter((m) => m.estado === 'pendiente');
      expect(pendientes.map((m) => m.usuario_id).sort()).toEqual([personas.editor.id, personas.lector.id].sort());
      for (const m of pendientes) {
        const p = m.usuario_id === personas.editor.id ? personas.editor : personas.lector;
        expect(m.email).toBe(p.email);
        expect(await cripto.huella(m.clave_publica)).toBe(await cripto.huella(p.publica!));
        await db.activarMiembro(equipoId, m.usuario_id, await cripto.envolverClave(claveEquipo, m.clave_publica));
      }
    });
  });

  it('editor y lector abren la clave del equipo con su privada y descifran', async () => {
    for (const p of [personas.editor, personas.lector]) {
      await en(p, async (db) => {
        const yo = (await db.listarMiembros(equipoId)).find((m) => m.usuario_id === p.id)!;
        expect(yo.estado).toBe('activo');
        const k = await cripto.abrirClave({ kem_ct: yo.kem_ct!, nonce: yo.nonce!, clave_envuelta: yo.clave_envuelta! });
        expect(iguales(k, claveEquipo)).toBe(true);
        const [v] = await db.listarVariables(equipoId);
        expect(await cripto.descifrarVariable(k, v)).toEqual({ nombre: 'STRIPE_KEY', valor: 'sk_test_original' });
      });
    }
    // Un tercero con otra privada no puede abrir la copia del editor.
    const intruso = await nuevaPersona('intruso-sin-registrar');
    await en(intruso, async () => {
      await cripto.generarClaves();
      const filaEditor = (await personas.dueno.db.listarMiembros(equipoId)).find((m) => m.usuario_id === personas.editor.id)!;
      await expect(
        cripto.abrirClave({ kem_ct: filaEditor.kem_ct!, nonce: filaEditor.nonce!, clave_envuelta: filaEditor.clave_envuelta! }),
      ).rejects.toThrow();
    });
  });

  it('el servidor solo guarda texto ilegible', async () => {
    await en(personas.dueno, async (db) => {
      const { data } = await db.cliente().from('variables').select('*').eq('id', varId).single();
      expect(JSON.stringify(data)).not.toMatch(/STRIPE_KEY|sk_test_original/);
    });
  });

  it('el lector recibe en vivo el cambio del editor ("editor cambió STRIPE_KEY")', async () => {
    await en(personas.lector, async (db) => {
      desuscribir.push(db.escuchar(equipoId, { variable: (evento, fila) => eventosVariableLector.push({ evento, fila }) }));
    });
    await new Promise((r) => setTimeout(r, 2500));
    await en(personas.editor, async (db) => {
      const v = await cripto.cifrarVariable(claveEquipo, { nombre: 'STRIPE_KEY', valor: 'sk_test_nuevo' });
      await db.guardarVariable(equipoId, { id: varId, ...v });
    });
    await esperar(() => eventosVariableLector.some((e) => e.evento === 'UPDATE' && e.fila.id === varId), 15000, 'UPDATE por Realtime');
    const ev = eventosVariableLector.find((e) => e.evento === 'UPDATE')!;
    expect(ev.fila.actualizado_por).toBe(personas.editor.id);
    expect(await cripto.descifrarVariable(claveEquipo, ev.fila as DB.VariableCifrada)).toEqual({ nombre: 'STRIPE_KEY', valor: 'sk_test_nuevo' });
  });

  it('el lector no puede editar, borrar ni invitar', async () => {
    await en(personas.lector, async (db) => {
      const v = await cripto.cifrarVariable(claveEquipo, { nombre: 'OTRA', valor: 'x' });
      await expect(db.guardarVariable(equipoId, v)).rejects.toThrow();
      await expect(db.guardarVariable(equipoId, { id: varId, ...v })).rejects.toThrow();
      await expect(db.borrarVariable(varId)).rejects.toThrow();
      await expect(db.crearInvitacion(equipoId, 'lector')).rejects.toThrow();
    });
  });

  it('el editor no puede invitar, cambiar roles ni sacar gente', async () => {
    await en(personas.editor, async (db) => {
      await expect(db.crearInvitacion(equipoId, 'lector')).rejects.toThrow();
      await expect(db.cambiarRol(equipoId, personas.lector.id!, 'editor')).rejects.toThrow();
      await expect(db.sacarMiembro(equipoId, personas.lector.id!)).rejects.toThrow();
    });
  });

  it('el aEnv descarga lo que ve el editor', async () => {
    await en(personas.editor, async (db) => {
      const vars = await Promise.all((await db.listarVariables(equipoId)).map((v) => cripto.descifrarVariable(claveEquipo, v)));
      expect(cripto.aEnv(vars)).toBe('STRIPE_KEY=sk_test_nuevo\n');
    });
  });

  it('el dueño saca al lector y deja de ver variables', async () => {
    await en(personas.dueno, (db) => db.sacarMiembro(equipoId, personas.lector.id!));
    await en(personas.lector, async (db) => {
      expect(await db.listarVariables(equipoId)).toEqual([]);
      expect((await db.listarEquipos()).find((e) => e.id === equipoId)).toBeUndefined();
    });
  });
});
