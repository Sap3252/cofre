// Estado en memoria de la base falsa. Se borra junto con src/falsos/ al integrar.
import type { Callbacks, EventoRealtime, Miembro, Rol, VariableCifrada } from './db';
import { cifrarVariable, envolverClave } from './crypto';

export type UsuarioFalso = { id: string; email: string; password: string; clave_publica: string };

export const usuarios: UsuarioFalso[] = [
  { id: 'u-demo', email: 'demo@cofre.dev', password: 'demo1234', clave_publica: 'cGstZGVtbw==' },
  { id: 'u-juan', email: 'juan@cofre.dev', password: 'x', clave_publica: 'cGstanVhbg==' },
  { id: 'u-ana', email: 'ana@cofre.dev', password: 'x', clave_publica: 'cGstYW5h' },
  { id: 'u-luis', email: 'luis@cofre.dev', password: 'x', clave_publica: 'cGstbHVpcw==' },
];

export const equipos = [
  { id: 'e-backend', nombre: 'Backend', creado_por: 'u-demo' },
  { id: 'e-mobile', nombre: 'Mobile', creado_por: 'u-ana' },
];

export const miembros: Miembro[] = [];
export const variables: VariableCifrada[] = [];
export const invitaciones = new Map<string, { equipo_id: string; rol: Rol }>();
export const sesion: { usuarioId: string | null } = { usuarioId: sessionStorage.getItem('cofre.falso.sesion') };

const clavesEquipo: Record<string, Uint8Array> = {
  'e-backend': Uint8Array.from({ length: 32 }, (_, i) => i + 1),
  'e-mobile': Uint8Array.from({ length: 32 }, (_, i) => 200 - i),
};

export const demora = () => new Promise<void>((r) => setTimeout(r, 80));
export const uid = () => crypto.randomUUID();
export function usuarioPorId(id: string) {
  return usuarios.find((u) => u.id === id);
}

async function agregarMiembro(equipo_id: string, usuario_id: string, rol: Rol, activo: boolean) {
  const u = usuarioPorId(usuario_id)!;
  const env = activo ? await envolverClave(clavesEquipo[equipo_id], u.clave_publica) : null;
  miembros.push({
    equipo_id, usuario_id, email: u.email, clave_publica: u.clave_publica, rol,
    estado: activo ? 'activo' : 'pendiente',
    kem_ct: env?.kem_ct ?? null, nonce: env?.nonce ?? null, clave_envuelta: env?.clave_envuelta ?? null,
  });
}

async function agregarVariable(equipo_id: string, nombre: string, valor: string, por: string) {
  const c = await cifrarVariable(clavesEquipo[equipo_id], { nombre, valor });
  variables.push({ id: uid(), equipo_id, ...c, actualizado_por: por, updated_at: new Date().toISOString() });
}

export const listo: Promise<void> = (async () => {
  await agregarMiembro('e-backend', 'u-demo', 'dueno', true);
  await agregarMiembro('e-backend', 'u-juan', 'editor', true);
  await agregarMiembro('e-backend', 'u-ana', 'lector', true);
  await agregarMiembro('e-backend', 'u-luis', 'editor', false);
  await agregarMiembro('e-mobile', 'u-ana', 'dueno', true);
  await agregarMiembro('e-mobile', 'u-demo', 'lector', true);
  await agregarMiembro('e-mobile', 'u-juan', 'editor', true);
  await agregarVariable('e-backend', 'STRIPE_KEY', 'sk_test_51NfakeKeyNoEsReal', 'u-juan');
  await agregarVariable('e-backend', 'DATABASE_URL', 'postgres://app:secreto@db.interna:5432/app', 'u-demo');
  await agregarVariable('e-backend', 'JWT_SECRET', 'un-secreto-largo-de-mentira', 'u-demo');
  await agregarVariable('e-backend', 'SENTRY_DSN', 'https://abc123@o0.ingest.sentry.io/1', 'u-ana');
  await agregarVariable('e-mobile', 'API_BASE_URL', 'https://api.ejemplo.dev', 'u-ana');
  await agregarVariable('e-mobile', 'FIREBASE_KEY', 'AIzaSyFalsa-000000000000', 'u-juan');
  invitaciones.set('invitacion-demo', { equipo_id: 'e-backend', rol: 'lector' });
})();

// Realtime falso
const oyentes = new Map<string, Set<Callbacks>>();
export function suscribir(equipoId: string, cb: Callbacks): () => void {
  if (!oyentes.has(equipoId)) oyentes.set(equipoId, new Set());
  oyentes.get(equipoId)!.add(cb);
  return () => oyentes.get(equipoId)?.delete(cb);
}
export function emitirVariable(equipoId: string, ev: EventoRealtime, fila: VariableCifrada | { id: string }) {
  setTimeout(() => oyentes.get(equipoId)?.forEach((c) => c.variable?.(ev, fila)), 60);
}
export function emitirMiembro(equipoId: string, ev: EventoRealtime, fila: Partial<Miembro> & { usuario_id: string }) {
  setTimeout(() => oyentes.get(equipoId)?.forEach((c) => c.miembro?.(ev, fila)), 60);
}

// Solo para el boton de simulacion: la clave de los equipos sembrados (un servidor real no la tiene).
export function claveDeEquipo(id: string): Uint8Array | undefined {
  return clavesEquipo[id];
}
