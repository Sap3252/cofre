// IMPLEMENTACION FALSA (solo para desarrollar el frontend). No es criptografia real.
// Se reemplaza por el src/crypto.ts verdadero al integrar.
const te = new TextEncoder();
const td = new TextDecoder();

function aB64(b: Uint8Array): string {
  let s = '';
  b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s);
}
function deB64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
function xor(datos: Uint8Array, clave: Uint8Array): Uint8Array {
  return datos.map((x, i) => x ^ clave[i % clave.length]);
}
function azar(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}
const demora = () => new Promise<void>((r) => setTimeout(r, 40));

const CLAVE_PRIVADA = 'cofre.falso.privada';
if (typeof localStorage !== 'undefined' && !localStorage.getItem(CLAVE_PRIVADA)) {
  localStorage.setItem(CLAVE_PRIVADA, 'si');
}

export async function generarClaves(): Promise<{ publica: string }> {
  await demora();
  localStorage.setItem(CLAVE_PRIVADA, 'si');
  return { publica: aB64(azar(32)) };
}

export async function tieneClavePrivada(): Promise<boolean> {
  return localStorage.getItem(CLAVE_PRIVADA) === 'si';
}

export function nuevaClaveEquipo(): Uint8Array {
  return azar(32);
}

export async function envolverClave(claveEquipo: Uint8Array, clavePublica: string) {
  await demora();
  return {
    kem_ct: aB64(te.encode('kem:' + clavePublica)),
    nonce: aB64(azar(12)),
    clave_envuelta: aB64(xor(claveEquipo, te.encode(clavePublica))),
  };
}

export async function abrirClave(e: { kem_ct: string; nonce: string; clave_envuelta: string }): Promise<Uint8Array> {
  await demora();
  const publica = td.decode(deB64(e.kem_ct)).slice(4);
  return xor(deB64(e.clave_envuelta), te.encode(publica));
}

export async function cifrarVariable(claveEquipo: Uint8Array, v: { nombre: string; valor: string }) {
  const nonce = azar(12);
  const texto = te.encode(JSON.stringify(v));
  return { nonce: aB64(nonce), cifrado: aB64(xor(texto, new Uint8Array([...claveEquipo, ...nonce]))) };
}

export async function descifrarVariable(claveEquipo: Uint8Array, c: { nonce: string; cifrado: string }) {
  try {
    const nonce = deB64(c.nonce);
    const texto = xor(deB64(c.cifrado), new Uint8Array([...claveEquipo, ...nonce]));
    return JSON.parse(td.decode(texto)) as { nombre: string; valor: string };
  } catch {
    throw new Error('No se pudo descifrar');
  }
}

const EMOJIS = ['🦊', '🐙', '🌵', '🚀', '🔥', '🍄', '🐢', '🌈', '🎲', '🧊', '🍋', '🐝', '🌙', '⚡', '🍩', '🦉'];
export async function huella(clavePublica: string): Promise<string> {
  let h = 2166136261;
  for (let i = 0; i < clavePublica.length; i++) h = Math.imul(h ^ clavePublica.charCodeAt(i), 16777619) >>> 0;
  return [0, 1, 2, 3].map((i) => EMOJIS[(h >>> (i * 4)) & 15]).join('');
}

export function aEnv(vars: { nombre: string; valor: string }[]): string {
  return vars.map((v) => `${v.nombre}=${/[\s#"']/.test(v.valor) ? JSON.stringify(v.valor) : v.valor}`).join('\n') + '\n';
}
