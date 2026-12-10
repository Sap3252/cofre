// IMPLEMENTACION FALSA en memoria con la interfaz de db.ts. Se reemplaza por la real al integrar.
import {
  demora, emitirMiembro, emitirVariable, equipos, invitaciones, listo, miembros,
  sesion, suscribir, uid, usuarioPorId, usuarios, variables,
} from './estado';

export type Rol = 'dueno' | 'editor' | 'lector';
export type Estado = 'pendiente' | 'activo';
export type Envuelta = { kem_ct: string; nonce: string; clave_envuelta: string };
export type Usuario = { id: string; email: string };
export type Equipo = { id: string; nombre: string; creado_por: string };
export type Miembro = {
  equipo_id: string; usuario_id: string; email: string; clave_publica: string;
  rol: Rol; estado: Estado; kem_ct: string | null; nonce: string | null; clave_envuelta: string | null;
};
export type VariableCifrada = {
  id: string; equipo_id: string; nonce: string; cifrado: string;
  actualizado_por: string | null; updated_at: string;
};
export type EventoRealtime = 'INSERT' | 'UPDATE' | 'DELETE';
export type Callbacks = {
  variable?: (evento: EventoRealtime, fila: VariableCifrada | { id: string }) => void;
  miembro?: (evento: EventoRealtime, fila: Partial<Miembro> & { usuario_id: string }) => void;
};

async function preparar() {
  await listo;
  await demora();
}
function yo(): string {
  if (!sesion.usuarioId) throw new Error('No hay sesión');
  return sesion.usuarioId;
}
function entrar(id: string): Usuario {
  sesion.usuarioId = id;
  sessionStorage.setItem('cofre.falso.sesion', id);
  const u = usuarioPorId(id)!;
  return { id: u.id, email: u.email };
}
function rolActivo(equipoId: string): Rol | null {
  const m = miembros.find((x) => x.equipo_id === equipoId && x.usuario_id === sesion.usuarioId && x.estado === 'activo');
  return m ? m.rol : null;
}
function exigirEscritura(equipoId: string) {
  const r = rolActivo(equipoId);
  if (r !== 'dueno' && r !== 'editor') throw new Error('No tenés permiso para editar variables');
}
function exigirDueno(equipoId: string) {
  if (rolActivo(equipoId) !== 'dueno') throw new Error('Solo el dueño puede hacer esto');
}

export async function registrar(email: string, password: string, clavePublica: string): Promise<Usuario> {
  await preparar();
  if (usuarios.some((u) => u.email === email)) throw new Error('Ese email ya está registrado');
  const u = { id: uid(), email, password, clave_publica: clavePublica };
  usuarios.push(u);
  return entrar(u.id);
}

export async function login(email: string, password: string): Promise<Usuario> {
  await preparar();
  const u = usuarios.find((x) => x.email === email && x.password === password);
  if (!u) throw new Error('Email o contraseña incorrectos');
  return entrar(u.id);
}

export async function cerrarSesion(): Promise<void> {
  sesion.usuarioId = null;
  sessionStorage.removeItem('cofre.falso.sesion');
}

export async function usuarioActual(): Promise<Usuario | null> {
  await listo;
  const u = sesion.usuarioId ? usuarioPorId(sesion.usuarioId) : null;
  return u ? { id: u.id, email: u.email } : null;
}

export async function listarEquipos() {
  await preparar();
  const id = yo();
  return miembros
    .filter((m) => m.usuario_id === id)
    .map((m) => ({ ...equipos.find((e) => e.id === m.equipo_id)!, rol: m.rol, estado: m.estado }));
}

export async function crearEquipo(nombre: string, kem_ct: string, nonce: string, clave_envuelta: string): Promise<Equipo> {
  await preparar();
  const id = yo();
  const u = usuarioPorId(id)!;
  const e = { id: uid(), nombre, creado_por: id };
  equipos.push(e);
  miembros.push({
    equipo_id: e.id, usuario_id: id, email: u.email, clave_publica: u.clave_publica,
    rol: 'dueno', estado: 'activo', kem_ct, nonce, clave_envuelta,
  });
  return e;
}

export async function crearInvitacion(equipoId: string, rol: Rol): Promise<string> {
  await preparar();
  exigirDueno(equipoId);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  invitaciones.set(token, { equipo_id: equipoId, rol });
  return token;
}

export async function canjearInvitacion(token: string): Promise<{ equipo_id: string; rol: Rol }> {
  await preparar();
  const id = yo();
  const inv = invitaciones.get(token);
  if (!inv) throw new Error('Esta invitación ya se usó o venció');
  invitaciones.delete(token);
  const u = usuarioPorId(id)!;
  if (!miembros.some((m) => m.equipo_id === inv.equipo_id && m.usuario_id === id)) {
    miembros.push({
      equipo_id: inv.equipo_id, usuario_id: id, email: u.email, clave_publica: u.clave_publica,
      rol: inv.rol, estado: 'pendiente', kem_ct: null, nonce: null, clave_envuelta: null,
    });
    emitirMiembro(inv.equipo_id, 'INSERT', { usuario_id: id });
  }
  return inv;
}

export async function listarMiembros(equipoId: string): Promise<Miembro[]> {
  await preparar();
  return miembros.filter((m) => m.equipo_id === equipoId).map((m) => ({ ...m }));
}

export async function activarMiembro(equipoId: string, usuarioId: string, envuelta: Envuelta): Promise<void> {
  await preparar();
  exigirDueno(equipoId);
  const m = miembros.find((x) => x.equipo_id === equipoId && x.usuario_id === usuarioId);
  if (!m) throw new Error('Miembro inexistente');
  Object.assign(m, { estado: 'activo', ...envuelta });
  emitirMiembro(equipoId, 'UPDATE', { usuario_id: usuarioId, estado: 'activo' });
}

export async function cambiarRol(equipoId: string, usuarioId: string, rol: Rol): Promise<void> {
  await preparar();
  exigirDueno(equipoId);
  const m = miembros.find((x) => x.equipo_id === equipoId && x.usuario_id === usuarioId);
  if (!m) throw new Error('Miembro inexistente');
  m.rol = rol;
  emitirMiembro(equipoId, 'UPDATE', { usuario_id: usuarioId, rol });
}

export async function sacarMiembro(equipoId: string, usuarioId: string): Promise<void> {
  await preparar();
  exigirDueno(equipoId);
  const i = miembros.findIndex((x) => x.equipo_id === equipoId && x.usuario_id === usuarioId);
  if (i >= 0) miembros.splice(i, 1);
  emitirMiembro(equipoId, 'DELETE', { usuario_id: usuarioId });
}

export async function listarVariables(equipoId: string): Promise<VariableCifrada[]> {
  await preparar();
  if (!rolActivo(equipoId)) throw new Error('No tenés acceso a este equipo');
  return variables.filter((v) => v.equipo_id === equipoId).map((v) => ({ ...v }));
}

export async function guardarVariable(
  equipoId: string,
  v: { id?: string; nonce: string; cifrado: string },
): Promise<VariableCifrada> {
  await preparar();
  exigirEscritura(equipoId);
  const ahora = new Date().toISOString();
  const actual = v.id ? variables.find((x) => x.id === v.id && x.equipo_id === equipoId) : undefined;
  if (actual) {
    Object.assign(actual, { nonce: v.nonce, cifrado: v.cifrado, actualizado_por: yo(), updated_at: ahora });
    emitirVariable(equipoId, 'UPDATE', { ...actual });
    return { ...actual };
  }
  const nueva: VariableCifrada = {
    id: v.id ?? uid(), equipo_id: equipoId, nonce: v.nonce, cifrado: v.cifrado, actualizado_por: yo(), updated_at: ahora,
  };
  variables.push(nueva);
  emitirVariable(equipoId, 'INSERT', { ...nueva });
  return { ...nueva };
}

export async function borrarVariable(id: string): Promise<void> {
  await preparar();
  const i = variables.findIndex((x) => x.id === id);
  if (i < 0) return;
  const equipoId = variables[i].equipo_id;
  exigirEscritura(equipoId);
  variables.splice(i, 1);
  emitirVariable(equipoId, 'DELETE', { id });
}

export function escuchar(equipoId: string, callbacks: Callbacks): () => void {
  return suscribir(equipoId, callbacks);
}
