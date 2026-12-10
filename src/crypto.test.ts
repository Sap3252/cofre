import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  _EMOJIS_HUELLA,
  abrirClave,
  aEnv,
  borrarClavePrivada,
  cifrarVariable,
  descifrarVariable,
  envolverClave,
  generarClaves,
  huella,
  nuevaClaveEquipo,
  tieneClavePrivada,
} from './crypto';

beforeEach(async () => {
  await borrarClavePrivada();
});

describe('claves', () => {
  it('generarClaves guarda la privada en IndexedDB y devuelve la pública en base64', async () => {
    expect(await tieneClavePrivada()).toBe(false);
    const { publica } = await generarClaves();
    expect(await tieneClavePrivada()).toBe(true);
    expect(atob(publica).length).toBe(1216);
  });

  it('nuevaClaveEquipo devuelve 32 bytes aleatorios', () => {
    const a = nuevaClaveEquipo();
    const b = nuevaClaveEquipo();
    expect(a).toBeInstanceOf(Uint8Array);
    expect(a.length).toBe(32);
    expect(a).not.toEqual(b);
  });
});

describe('envolver y abrir', () => {
  it('envolver y abrir devuelve la misma clave', async () => {
    const { publica } = await generarClaves();
    const clave = nuevaClaveEquipo();
    const env = await envolverClave(clave, publica);
    expect(atob(env.nonce).length).toBe(12);
    expect(await abrirClave(env)).toEqual(clave);
  });

  it('cada envoltura usa una encapsulación nueva', async () => {
    const { publica } = await generarClaves();
    const clave = nuevaClaveEquipo();
    const a = await envolverClave(clave, publica);
    const b = await envolverClave(clave, publica);
    expect(a.kem_ct).not.toBe(b.kem_ct);
    expect(a.clave_envuelta).not.toBe(b.clave_envuelta);
  });

  it('abrir con otra clave privada falla', async () => {
    const { publica: publicaA } = await generarClaves();
    const env = await envolverClave(nuevaClaveEquipo(), publicaA);
    await generarClaves(); // reemplaza la privada de A por la de B
    await expect(abrirClave(env)).rejects.toThrow();
  });

  it('abrir sin clave privada falla', async () => {
    const { publica } = await generarClaves();
    const env = await envolverClave(nuevaClaveEquipo(), publica);
    await borrarClavePrivada();
    await expect(abrirClave(env)).rejects.toThrow(/clave privada/);
  });

  it('abrir una envoltura alterada falla', async () => {
    const { publica } = await generarClaves();
    const env = await envolverClave(nuevaClaveEquipo(), publica);
    const bytes = Uint8Array.from(atob(env.clave_envuelta), (c) => c.charCodeAt(0));
    bytes[0] ^= 1;
    const alterada = { ...env, clave_envuelta: btoa(String.fromCharCode(...bytes)) };
    await expect(abrirClave(alterada)).rejects.toThrow();
  });
});

describe('variables', () => {
  it('cifrar y descifrar una variable devuelve el original', async () => {
    const clave = nuevaClaveEquipo();
    const v = { nombre: 'STRIPE_KEY', valor: 'sk_test_ñandú "con" comillas # y espacios\n' };
    const c = await cifrarVariable(clave, v);
    expect(atob(c.nonce).length).toBe(12);
    expect(await descifrarVariable(clave, c)).toEqual(v);
  });

  it('dos cifrados iguales dan resultados distintos', async () => {
    const clave = nuevaClaveEquipo();
    const v = { nombre: 'A', valor: 'b' };
    const c1 = await cifrarVariable(clave, v);
    const c2 = await cifrarVariable(clave, v);
    expect(c1.nonce).not.toBe(c2.nonce);
    expect(c1.cifrado).not.toBe(c2.cifrado);
  });

  it('descifrar con otra clave de equipo falla', async () => {
    const c = await cifrarVariable(nuevaClaveEquipo(), { nombre: 'A', valor: 'b' });
    await expect(descifrarVariable(nuevaClaveEquipo(), c)).rejects.toThrow();
  });
});

describe('huella', () => {
  it('la lista tiene 256 emojis distintos', () => {
    expect(_EMOJIS_HUELLA.length).toBe(256);
    expect(new Set(_EMOJIS_HUELLA).size).toBe(256);
  });

  it('devuelve 4 emojis, determinista y distinta entre claves', async () => {
    const { publica: a } = await generarClaves();
    const { publica: b } = await generarClaves();
    const ha = await huella(a);
    expect(Array.from(ha).length).toBe(4);
    expect(await huella(a)).toBe(ha);
    expect(await huella(b)).not.toBe(ha);
  });
});

describe('aEnv', () => {
  it('arma un .env y entrecomilla cuando hace falta', () => {
    expect(
      aEnv([
        { nombre: 'SIMPLE', valor: 'abc123' },
        { nombre: 'URL', valor: 'postgres://u:p@h:5432/db?x=1' },
        { nombre: 'ESPACIOS', valor: 'hola mundo' },
        { nombre: 'NUMERAL', valor: 'a#b' },
        { nombre: 'COMILLAS', valor: 'di "hola"' },
        { nombre: 'LINEAS', valor: 'a\nb' },
        { nombre: 'VACIA', valor: '' },
      ]),
    ).toBe(
      [
        'SIMPLE=abc123',
        'URL=postgres://u:p@h:5432/db?x=1',
        'ESPACIOS="hola mundo"',
        'NUMERAL="a#b"',
        'COMILLAS="di \\"hola\\""',
        'LINEAS="a\\nb"',
        'VACIA=',
        '',
      ].join('\n'),
    );
  });

  it('rechaza nombres inválidos', () => {
    expect(() => aEnv([{ nombre: 'MAL NOMBRE', valor: 'x' }])).toThrow();
  });
});
