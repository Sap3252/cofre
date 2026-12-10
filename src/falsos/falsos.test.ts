import { beforeAll, describe, expect, it } from 'vitest';

beforeAll(() => {
  const mem = new Map<string, string>();
  const almacen = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  Object.assign(globalThis, { localStorage: almacen, sessionStorage: { ...almacen } });
});

describe('crypto falso', () => {
  it('cifra y descifra una variable, y envuelve la clave', async () => {
    const c = await import('./crypto');
    const clave = c.nuevaClaveEquipo();
    const cif = await c.cifrarVariable(clave, { nombre: 'A', valor: 'b c' });
    expect(cif.cifrado).not.toContain('b c');
    expect(await c.descifrarVariable(clave, cif)).toEqual({ nombre: 'A', valor: 'b c' });
    const { publica } = await c.generarClaves();
    const abierta = await c.abrirClave(await c.envolverClave(clave, publica));
    expect(Array.from(abierta)).toEqual(Array.from(clave));
    expect([...(await c.huella(publica))].length).toBeGreaterThanOrEqual(4);
  });
});

describe('db falsa', () => {
  it('login, variables y permisos de lector', async () => {
    const db = await import('./db');
    await db.login('demo@cofre.dev', 'demo1234');
    const eqs = await db.listarEquipos();
    expect(eqs.map((e) => e.nombre).sort()).toEqual(['Backend', 'Mobile']);
    const mobile = eqs.find((e) => e.nombre === 'Mobile')!;
    await expect(db.guardarVariable(mobile.id, { nonce: 'x', cifrado: 'y' })).rejects.toThrow();
    expect((await db.listarVariables(mobile.id)).length).toBeGreaterThan(0);
  });
});
