/**
 * Módulo de cripto de Cofre (ver CONTRATO.md).
 *
 * - Reparto de la clave del equipo: KEM híbrido ML-KEM-768 + X25519
 *   (`ml_kem768_x25519` de @noble/post-quantum). Cada envoltura hace una
 *   encapsulación nueva y usa el sharedSecret (32 bytes) como clave AES-256-GCM
 *   para cifrar la clave del equipo.
 * - Variables: AES-256-GCM de WebCrypto sobre el JSON `{nombre, valor}`,
 *   con nonce aleatorio de 12 bytes por cada cifrado.
 * - La clave privada vive en IndexedDB y nunca sale del dispositivo.
 * - Todo lo binario se expone en base64.
 *
 * No hay criptografía propia: solo @noble/post-quantum y WebCrypto.
 */
import { ml_kem768_x25519 } from '@noble/post-quantum/hybrid.js';

const KEM = ml_kem768_x25519;
const LARGO_CLAVE = 32; // AES-256
const LARGO_NONCE = 12; // recomendado para AES-GCM

// ---------------------------------------------------------------------------
// base64
// ---------------------------------------------------------------------------

function aBase64(bytes: Uint8Array): string {
  let bin = '';
  const PASO = 0x8000;
  for (let i = 0; i < bytes.length; i += PASO) {
    bin += String.fromCharCode(...bytes.subarray(i, i + PASO));
  }
  return btoa(bin);
}

function deBase64(texto: string): Uint8Array {
  let bin: string;
  try {
    bin = atob(texto);
  } catch {
    throw new Error('Base64 inválido');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------------------------------------------------------------------------
// IndexedDB (clave privada)
// ---------------------------------------------------------------------------

const NOMBRE_DB = 'cofre';
const ALMACEN = 'claves';
const ID_PRIVADA = 'privada';

function abrirDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NOMBRE_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(ALMACEN)) {
        req.result.createObjectStore(ALMACEN);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function operar<T>(
  modo: IDBTransactionMode,
  fn: (almacen: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await abrirDB();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(ALMACEN, modo);
      const req = fn(tx.objectStore(ALMACEN));
      let resultado: T;
      req.onsuccess = () => {
        resultado = req.result as T;
      };
      tx.oncomplete = () => resolve(resultado);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function guardarPrivada(secretKey: Uint8Array): Promise<void> {
  await operar('readwrite', (s) => s.put(secretKey, ID_PRIVADA));
}

async function leerPrivada(): Promise<Uint8Array> {
  const valor = await operar<unknown>('readonly', (s) => s.get(ID_PRIVADA));
  if (!(valor instanceof Uint8Array)) {
    throw new Error('No hay clave privada en este dispositivo');
  }
  return valor;
}

/** Extra (fuera del contrato): indica si este dispositivo ya tiene clave privada. */
export async function tieneClavePrivada(): Promise<boolean> {
  const valor = await operar<unknown>('readonly', (s) => s.get(ID_PRIVADA));
  return valor instanceof Uint8Array;
}

/** Extra (fuera del contrato): borra la clave privada de este dispositivo. */
export async function borrarClavePrivada(): Promise<void> {
  await operar('readwrite', (s) => s.delete(ID_PRIVADA));
}

// ---------------------------------------------------------------------------
// AES-256-GCM (WebCrypto)
// ---------------------------------------------------------------------------

function validarClave(clave: Uint8Array): void {
  if (!(clave instanceof Uint8Array) || clave.length !== LARGO_CLAVE) {
    throw new Error(`La clave debe tener ${LARGO_CLAVE} bytes`);
  }
}

function importarClaveAES(clave: Uint8Array): Promise<CryptoKey> {
  validarClave(clave);
  return crypto.subtle.importKey('raw', clave as BufferSource, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function cifrarAES(
  clave: Uint8Array,
  datos: Uint8Array,
): Promise<{ nonce: Uint8Array; cifrado: Uint8Array }> {
  const k = await importarClaveAES(clave);
  const nonce = crypto.getRandomValues(new Uint8Array(LARGO_NONCE));
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, k, datos as BufferSource),
  );
  return { nonce, cifrado };
}

async function descifrarAES(
  clave: Uint8Array,
  nonce: Uint8Array,
  cifrado: Uint8Array,
): Promise<Uint8Array> {
  if (nonce.length !== LARGO_NONCE) throw new Error(`El nonce debe tener ${LARGO_NONCE} bytes`);
  const k = await importarClaveAES(clave);
  try {
    return new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, k, cifrado as BufferSource),
    );
  } catch {
    throw new Error('No se pudo descifrar: clave incorrecta o datos alterados');
  }
}

// ---------------------------------------------------------------------------
// Interfaz del contrato
// ---------------------------------------------------------------------------

/** Genera el par ml_kem768_x25519, guarda la privada en IndexedDB y devuelve la pública en base64. */
export async function generarClaves(): Promise<{ publica: string }> {
  const { publicKey, secretKey } = KEM.keygen();
  await guardarPrivada(secretKey);
  return { publica: aBase64(publicKey) };
}

/**
 * Extra (fuera del contrato), solo para la cuenta de demostración: guarda en IndexedDB una clave
 * privada conocida (la semilla de 32 bytes en base64) y devuelve su pública. Pisa la clave que hubiera.
 */
export async function importarClavePrivada(privada: string): Promise<{ publica: string }> {
  const semilla = deBase64(privada);
  if (semilla.length !== 32) throw new Error('Clave privada inválida');
  const { publicKey, secretKey } = KEM.keygen(semilla);
  await guardarPrivada(secretKey);
  return { publica: aBase64(publicKey) };
}

/** Extra: la pública que corresponde a la privada guardada en este dispositivo, o null si no hay. */
export async function miPublicaLocal(): Promise<string | null> {
  if (!(await tieneClavePrivada())) return null;
  return aBase64(KEM.keygen(await leerPrivada()).publicKey);
}

/** Clave del equipo: 32 bytes aleatorios. */
export function nuevaClaveEquipo(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(LARGO_CLAVE));
}

/** Envuelve la clave del equipo para una clave pública (encapsulación nueva cada vez). */
export async function envolverClave(
  claveEquipo: Uint8Array,
  clavePublica: string,
): Promise<{ kem_ct: string; nonce: string; clave_envuelta: string }> {
  validarClave(claveEquipo);
  const pub = deBase64(clavePublica);
  if (pub.length !== KEM.lengths.publicKey) throw new Error('Clave pública inválida');
  const { cipherText, sharedSecret } = KEM.encapsulate(pub);
  try {
    const { nonce, cifrado } = await cifrarAES(sharedSecret, claveEquipo);
    return { kem_ct: aBase64(cipherText), nonce: aBase64(nonce), clave_envuelta: aBase64(cifrado) };
  } finally {
    sharedSecret.fill(0);
  }
}

/** Abre una clave del equipo envuelta, usando la clave privada guardada en IndexedDB. */
export async function abrirClave(e: {
  kem_ct: string;
  nonce: string;
  clave_envuelta: string;
}): Promise<Uint8Array> {
  const ct = deBase64(e.kem_ct);
  if (ct.length !== KEM.lengths.cipherText) throw new Error('kem_ct inválido');
  const privada = await leerPrivada();
  const sharedSecret = KEM.decapsulate(ct, privada);
  try {
    const clave = await descifrarAES(sharedSecret, deBase64(e.nonce), deBase64(e.clave_envuelta));
    validarClave(clave);
    return clave;
  } finally {
    sharedSecret.fill(0);
  }
}

/** Cifra `{nombre, valor}` como JSON con AES-256-GCM. */
export async function cifrarVariable(
  claveEquipo: Uint8Array,
  v: { nombre: string; valor: string },
): Promise<{ nonce: string; cifrado: string }> {
  const datos = new TextEncoder().encode(JSON.stringify({ nombre: v.nombre, valor: v.valor }));
  const { nonce, cifrado } = await cifrarAES(claveEquipo, datos);
  return { nonce: aBase64(nonce), cifrado: aBase64(cifrado) };
}

/** Descifra una variable y valida que sea `{nombre: string, valor: string}`. */
export async function descifrarVariable(
  claveEquipo: Uint8Array,
  c: { nonce: string; cifrado: string },
): Promise<{ nombre: string; valor: string }> {
  const datos = await descifrarAES(claveEquipo, deBase64(c.nonce), deBase64(c.cifrado));
  let obj: unknown;
  try {
    obj = JSON.parse(new TextDecoder().decode(datos));
  } catch {
    throw new Error('Variable con formato inválido');
  }
  if (
    typeof obj !== 'object' ||
    obj === null ||
    typeof (obj as { nombre?: unknown }).nombre !== 'string' ||
    typeof (obj as { valor?: unknown }).valor !== 'string'
  ) {
    throw new Error('Variable con formato inválido');
  }
  const { nombre, valor } = obj as { nombre: string; valor: string };
  return { nombre, valor };
}

// 256 emojis distintos (uno por valor de byte). Lista fija: no depende de la
// versión de Unicode del motor, así la huella es igual en todos los navegadores.
const EMOJIS = Array.from(
  '🐀🐁🐂🐃🐄🐅🐆🐇🐈🐉🐊🐋🐌🐍🐎🐏🐐🐑🐒🐓🐔🐕🐖🐗🐘🐙🐚🐛🐜🐝🐞🐟🐠🐡🐢🐣🐤🐥🐦🐧🐨🐩🐪🐫🐬🐭🐮🐯🐰🐱🐲🐳🐴🐵🐶🐷🐸🐹🐺🐻🐼🐽🐾' +
    '🌭🌮🌯🌰🌱🌲🌳🌴🌵🌷🌸🌹🌺🌻🌼🌽🌾🌿🍀🍁🍂🍃🍄🍅🍆🍇🍈🍉🍊🍋🍌🍍🍎🍏🍐🍑🍒🍓🍔🍕🍖🍗🍘🍙🍚🍛🍜🍝🍞🍟🍠🍡🍢🍣🍤🍥🍦🍧🍨🍩🍪🍫🍬🍭🍮🍯🍰🍱🍲🍳🍴🍵🍶🍷🍸🍹🍺🍻🍼🍾🍿' +
    '🎀🎁🎂🎃🎄🎅🎆🎇🎈🎉🎊🎋🎌🎍🎎🎏🎐🎑🎒🎓🎠🎡🎢🎣🎤🎥🎦🎧🎨🎩🎪🎫🎬🎭🎮🎯🎰🎱🎲🎳🎴🎵🎶🎷🎸🎹🎺🎻🎼🎽🎾🎿' +
    '🏀🏁🏂🏃🏄🏅🏆🏇🏈🏉🏊🏏🏐🏑🏒🏓🏠🏡🏢🏣🏤🏥🏦🏧🏨🏩🏪🏫🏬🏭🏮🏯🏰' +
    '🚀🚁🚂🚃🚄🚅🚆🚇🚈🚉🚊🚋🚌🚍🚎🚏🚐🚑🚒🚓🚔🚕🚖🚗🚘🚙🚚',
);

/** Exportado solo para tests. */
export const _EMOJIS_HUELLA: readonly string[] = EMOJIS;

/** 4 emojis derivados de SHA-256(clave pública). */
export async function huella(clavePublica: string): Promise<string> {
  const pub = deBase64(clavePublica);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', pub as BufferSource));
  return Array.from(hash.subarray(0, 4), (b) => EMOJIS[b]).join('');
}

/** Arma un texto .env. Entrecomilla los valores con espacios, #, comillas, barras o saltos de línea. */
export function aEnv(vars: { nombre: string; valor: string }[]): string {
  return vars
    .map(({ nombre, valor }) => {
      if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(nombre)) {
        throw new Error(`Nombre de variable inválido: ${JSON.stringify(nombre)}`);
      }
      const necesitaComillas = /[\s#"'`\\]/.test(valor);
      if (!necesitaComillas) return `${nombre}=${valor}`;
      const escapado = valor
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\n/g, '\\n')
        .replace(/\r/g, '\\r');
      return `${nombre}="${escapado}"`;
    })
    .map((linea) => linea + '\n')
    .join('');
}
