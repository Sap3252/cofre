// Crea la cuenta de demostración contra el Supabase real. Solo corre con CREAR_DEMO=1:
//   $env:CREAR_DEMO=1; npx vitest run --config vitest.e2e.config.ts e2e/crear-demo
//
// - Un dueño privado (credenciales en e2e/.credenciales-demo.json, ignorado por git).
// - Un equipo de ejemplo con variables falsas.
// - Una cuenta "demo" como EDITORA de ese equipo, cuya clave privada se publica a propósito en src/demo.ts
//   para que cualquiera pueda entrar con el botón "Probar la demo". No guardes nada real ahí.

import { IDBFactory } from 'fake-indexeddb';
import { writeFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as cripto from '../src/crypto';
import type * as DB from '../src/db';

const activo = process.env.CREAR_DEMO === '1';
const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
const sello = Date.now().toString(36);

async function cuenta(): Promise<{ db: typeof DB; idb: IDBFactory }> {
  vi.resetModules();
  return { db: await import('../src/db'), idb: new IDBFactory() };
}
const usar = (idb: IDBFactory) => ((globalThis as { indexedDB: IDBFactory }).indexedDB = idb);

describe.skipIf(!activo)('crear cuenta demo', () => {
  it('crea dueño, equipo de ejemplo y cuenta demo editora', async () => {
    const dueno = await cuenta();
    const demo = await cuenta();
    const passDueno = b64(crypto.getRandomValues(new Uint8Array(18)));
    const passDemo = `demo-${b64(crypto.getRandomValues(new Uint8Array(6))).replace(/[+/=]/g, '')}`;
    const emailDueno = `cofre.demo.owner.${sello}@example.com`;
    const emailDemo = `demo.${sello}@cofre.example.com`;
    const semillaDemo = b64(crypto.getRandomValues(new Uint8Array(32)));

    usar(dueno.idb);
    const { publica: pubDueno } = await cripto.generarClaves();
    await dueno.db.registrar(emailDueno, passDueno, pubDueno);
    const clave = cripto.nuevaClaveEquipo();
    const env = await cripto.envolverClave(clave, pubDueno);
    const equipo = await dueno.db.crearEquipo('Acme API (demo)', env.kem_ct, env.nonce, env.clave_envuelta);
    for (const [nombre, valor] of [
      ['DATABASE_URL', 'postgres://acme:not-a-real-password@db.acme.example:5432/acme'],
      ['STRIPE_KEY', 'sk_test_51DemoNotARealKey00000000000000'],
      ['OPENAI_API_KEY', 'sk-demo-0000000000000000000000000000'],
      ['NEXT_PUBLIC_APP_URL', 'https://acme.example'],
      ['JWT_SECRET', 'demo secret with spaces # and hash'],
    ]) {
      await dueno.db.guardarVariable(equipo.id, await cripto.cifrarVariable(clave, { nombre, valor }));
    }
    const token = await dueno.db.crearInvitacion(equipo.id, 'editor');

    usar(demo.idb);
    const { publica: pubDemo } = await cripto.importarClavePrivada(semillaDemo);
    await demo.db.registrar(emailDemo, passDemo, pubDemo);
    await demo.db.canjearInvitacion(token);

    usar(dueno.idb);
    await dueno.db.activarMiembro(equipo.id, (await demo.db.usuarioActual())!.id, await cripto.envolverClave(clave, pubDemo));

    usar(demo.idb);
    const yo = (await demo.db.listarMiembros(equipo.id)).find((m) => m.email === emailDemo)!;
    expect(yo).toMatchObject({ rol: 'editor', estado: 'activo' });
    const k = await cripto.abrirClave({ kem_ct: yo.kem_ct!, nonce: yo.nonce!, clave_envuelta: yo.clave_envuelta! });
    expect(await demo.db.listarVariables(equipo.id)).toHaveLength(5);
    expect(Buffer.from(k).equals(Buffer.from(clave))).toBe(true);

    writeFileSync(
      new URL('./.credenciales-demo.json', import.meta.url),
      JSON.stringify({ dueno: { email: emailDueno, password: passDueno, equipo: equipo.id } }, null, 2),
    );
    writeFileSync(
      new URL('../src/demo.ts', import.meta.url),
      `// Cuenta de demostración PÚBLICA (la genera e2e/crear-demo.e2e.test.ts).
// La clave privada está acá a propósito para que cualquiera pueda probar Cofre: no guardes nada real en esta cuenta.
export const DEMO = {
  email: ${JSON.stringify(emailDemo)},
  password: ${JSON.stringify(passDemo)},
  clavePrivada: ${JSON.stringify(semillaDemo)},
};
`,
    );
    await dueno.db.cerrarSesion();
    await demo.db.cerrarSesion();
  });
});
