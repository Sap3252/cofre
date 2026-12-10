// Acceso a Supabase para Cofre. Interfaz fijada en CONTRATO.md (módulo src/db.ts).
// Todo lo que pasa por acá ya viene cifrado desde src/crypto.ts: la base solo ve base64 ilegible.
// Las reglas de quién puede qué las impone RLS en la base (supabase/migrations); acá solo
// traducimos los errores a mensajes entendibles.

import {
  createClient,
  FunctionsHttpError,
  type PostgrestError,
  type RealtimePostgresChangesPayload,
  type SupabaseClient,
} from '@supabase/supabase-js';

export type Rol = 'dueno' | 'editor' | 'lector';
export type Estado = 'pendiente' | 'activo';
export type Envuelta = { kem_ct: string; nonce: string; clave_envuelta: string };
export type Usuario = { id: string; email: string };
export type Equipo = { id: string; nombre: string; creado_por: string };
export type Miembro = {
  equipo_id: string;
  usuario_id: string;
  email: string;
  clave_publica: string;
  rol: Rol;
  estado: Estado;
  kem_ct: string | null;
  nonce: string | null;
  clave_envuelta: string | null;
};
export type VariableCifrada = {
  id: string;
  equipo_id: string;
  nonce: string;
  cifrado: string;
  actualizado_por: string | null;
  updated_at: string;
};
export type EventoRealtime = 'INSERT' | 'UPDATE' | 'DELETE';
export type Callbacks = {
  variable?: (evento: EventoRealtime, fila: VariableCifrada | { id: string }) => void;
  miembro?: (evento: EventoRealtime, fila: Partial<Miembro> & { usuario_id: string }) => void;
};

// ---------------------------------------------------------------------------
// Cliente (perezoso: importar este módulo no exige tener las variables de entorno)

let _cliente: SupabaseClient | null = null;

export function cliente(): SupabaseClient {
  if (_cliente) return _cliente;
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!url || !clave) {
    throw new Error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (ver .env.example)');
  }
  _cliente = createClient(url, clave);
  return _cliente;
}

// ---------------------------------------------------------------------------
// Utilidades

const MENSAJE_SIN_PERMISO = 'No tenés permiso para hacer esto en este equipo';

function fallar(error: PostgrestError | { message: string; code?: string }, contexto?: string): never {
  const code = (error as { code?: string }).code;
  let mensaje = error.message;
  if (code === '42501') mensaje = MENSAJE_SIN_PERMISO; // violación de RLS
  else if (code === '23505') mensaje = 'Ya existe';
  else if (code === 'PGRST116') mensaje = 'No existe o no tenés permiso';
  throw new Error(contexto ? `${contexto}: ${mensaje}` : mensaje);
}

async function uidActual(): Promise<string> {
  const { data } = await cliente().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('No hay sesión iniciada');
  return id;
}

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Token de invitación: 32 bytes aleatorios en base64url (43 caracteres). */
export function generarToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

/** SHA-256 del token en hex minúsculas. Igual que en supabase/functions/canjear_invitacion/token.ts. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Sesión

/** Crea la cuenta e inserta el perfil con la clave pública. Requiere confirmación de email desactivada. */
export async function registrar(email: string, password: string, clavePublica: string): Promise<Usuario> {
  const sb = cliente();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) fallar(error, 'No se pudo crear la cuenta');
  const user = data.user;
  if (!user) throw new Error('No se pudo crear la cuenta');
  if (!data.session) {
    throw new Error(
      'La cuenta se creó pero no hay sesión: desactivá "Confirm email" en Supabase Auth (ver supabase/README.md)',
    );
  }
  const { error: errPerfil } = await sb
    .from('perfiles')
    .insert({ id: user.id, email: user.email ?? email, clave_publica: clavePublica });
  if (errPerfil) fallar(errPerfil, 'No se pudo guardar el perfil');
  return { id: user.id, email: user.email ?? email };
}

export async function login(email: string, password: string): Promise<Usuario> {
  const { data, error } = await cliente().auth.signInWithPassword({ email, password });
  if (error) fallar(error, 'No se pudo iniciar sesión');
  return { id: data.user.id, email: data.user.email ?? email };
}

export async function cerrarSesion(): Promise<void> {
  const { error } = await cliente().auth.signOut();
  if (error) fallar(error);
}

export async function usuarioActual(): Promise<Usuario | null> {
  const { data } = await cliente().auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? '' } : null;
}

// ---------------------------------------------------------------------------
// Equipos

/**
 * Equipos donde soy miembro (activo o pendiente).
 * Ojo: por RLS (e_ver) un pendiente NO puede leer la fila de equipos, así que para
 * los equipos pendientes `nombre` y `creado_por` vienen vacíos.
 */
export async function listarEquipos(): Promise<(Equipo & { rol: Rol; estado: Estado })[]> {
  const sb = cliente();
  const uid = await uidActual();
  const { data: mias, error } = await sb.from('miembros').select('equipo_id, rol, estado').eq('usuario_id', uid);
  if (error) fallar(error);
  if (!mias || mias.length === 0) return [];
  const ids = mias.map((m) => m.equipo_id as string);
  const { data: equipos, error: errEq } = await sb.from('equipos').select('id, nombre, creado_por').in('id', ids);
  if (errEq) fallar(errEq);
  const porId = new Map((equipos ?? []).map((e) => [e.id as string, e as Equipo]));
  return mias.map((m) => {
    const e = porId.get(m.equipo_id as string);
    return {
      id: m.equipo_id as string,
      nombre: e?.nombre ?? '',
      creado_por: e?.creado_por ?? '',
      rol: m.rol as Rol,
      estado: m.estado as Estado,
    };
  });
}

/** Crea el equipo y me agrega como dueño activo con mi copia envuelta de la clave del equipo. */
export async function crearEquipo(
  nombre: string,
  kem_ct: string,
  nonce: string,
  clave_envuelta: string,
): Promise<Equipo> {
  const sb = cliente();
  const uid = await uidActual();
  const id = crypto.randomUUID();
  const { data, error } = await sb
    .from('equipos')
    .insert({ id, nombre, creado_por: uid })
    .select('id, nombre, creado_por')
    .single();
  if (error) fallar(error, 'No se pudo crear el equipo');
  const { error: errM } = await sb.from('miembros').insert({
    equipo_id: id,
    usuario_id: uid,
    rol: 'dueno',
    estado: 'activo',
    kem_ct,
    nonce,
    clave_envuelta,
  });
  // No hay transacción entre ambos inserts desde el cliente; el equipo queda huérfano
  // (solo visible para mí por creado_por) y puedo reintentar el insert de miembros.
  if (errM) fallar(errM, 'Se creó el equipo pero no se pudo agregar al dueño');
  return data as Equipo;
}

// ---------------------------------------------------------------------------
// Invitaciones

/** Crea una invitación de un solo uso (vence en 24 h). Devuelve el token; en la base queda solo su SHA-256. */
export async function crearInvitacion(equipoId: string, rol: Rol): Promise<string> {
  const sb = cliente();
  const uid = await uidActual();
  const token = generarToken();
  const token_hash = await hashToken(token);
  const { error } = await sb.from('invitaciones').insert({ token_hash, equipo_id: equipoId, rol, creada_por: uid });
  if (error) fallar(error, 'No se pudo crear la invitación');
  return token;
}

/** Canjea el token vía la Edge Function. Me deja como miembro pendiente. */
export async function canjearInvitacion(token: string): Promise<{ equipo_id: string; rol: Rol }> {
  const { data, error } = await cliente().functions.invoke('canjear_invitacion', { body: { token } });
  if (error) {
    let mensaje = 'No se pudo canjear la invitación';
    if (error instanceof FunctionsHttpError) {
      try {
        const cuerpo = (await (error.context as Response).json()) as { error?: string };
        if (cuerpo?.error) mensaje = cuerpo.error;
      } catch {
        /* cuerpo no JSON */
      }
    }
    throw new Error(mensaje);
  }
  return data as { equipo_id: string; rol: Rol };
}

// ---------------------------------------------------------------------------
// Miembros

/** Miembros del equipo con email y clave pública (dos consultas: no hay FK miembros→perfiles). */
export async function listarMiembros(equipoId: string): Promise<Miembro[]> {
  const sb = cliente();
  const { data: filas, error } = await sb
    .from('miembros')
    .select('equipo_id, usuario_id, rol, estado, kem_ct, nonce, clave_envuelta')
    .eq('equipo_id', equipoId);
  if (error) fallar(error);
  if (!filas || filas.length === 0) return [];
  const ids = filas.map((f) => f.usuario_id as string);
  const { data: perfiles, error: errP } = await sb.from('perfiles').select('id, email, clave_publica').in('id', ids);
  if (errP) fallar(errP);
  const porId = new Map((perfiles ?? []).map((p) => [p.id as string, p as { email: string; clave_publica: string }]));
  return filas.map((f) => {
    const p = porId.get(f.usuario_id as string);
    return {
      equipo_id: f.equipo_id as string,
      usuario_id: f.usuario_id as string,
      email: p?.email ?? '',
      clave_publica: p?.clave_publica ?? '',
      rol: f.rol as Rol,
      estado: f.estado as Estado,
      kem_ct: (f.kem_ct as string | null) ?? null,
      nonce: (f.nonce as string | null) ?? null,
      clave_envuelta: (f.clave_envuelta as string | null) ?? null,
    };
  });
}

/** Solo dueño: guarda la clave del equipo envuelta para el miembro y lo pasa a activo. */
export async function activarMiembro(equipoId: string, usuarioId: string, envuelta: Envuelta): Promise<void> {
  const { data, error } = await cliente()
    .from('miembros')
    .update({
      estado: 'activo',
      kem_ct: envuelta.kem_ct,
      nonce: envuelta.nonce,
      clave_envuelta: envuelta.clave_envuelta,
    })
    .eq('equipo_id', equipoId)
    .eq('usuario_id', usuarioId)
    .select('usuario_id');
  if (error) fallar(error, 'No se pudo activar al miembro');
  if (!data || data.length === 0) throw new Error(`No se pudo activar al miembro: ${MENSAJE_SIN_PERMISO}`);
}

/** Solo dueño. */
export async function cambiarRol(equipoId: string, usuarioId: string, rol: Rol): Promise<void> {
  const { data, error } = await cliente()
    .from('miembros')
    .update({ rol })
    .eq('equipo_id', equipoId)
    .eq('usuario_id', usuarioId)
    .select('usuario_id');
  if (error) fallar(error, 'No se pudo cambiar el rol');
  if (!data || data.length === 0) throw new Error(`No se pudo cambiar el rol: ${MENSAJE_SIN_PERMISO}`);
}

/** Solo dueño. */
export async function sacarMiembro(equipoId: string, usuarioId: string): Promise<void> {
  const { data, error } = await cliente()
    .from('miembros')
    .delete()
    .eq('equipo_id', equipoId)
    .eq('usuario_id', usuarioId)
    .select('usuario_id');
  if (error) fallar(error, 'No se pudo sacar al miembro');
  if (!data || data.length === 0) throw new Error(`No se pudo sacar al miembro: ${MENSAJE_SIN_PERMISO}`);
}

// ---------------------------------------------------------------------------
// Variables

const COLUMNAS_VARIABLE = 'id, equipo_id, nonce, cifrado, actualizado_por, updated_at';

/** Variables cifradas del equipo. Un pendiente o un no-miembro recibe []. */
export async function listarVariables(equipoId: string): Promise<VariableCifrada[]> {
  const { data, error } = await cliente()
    .from('variables')
    .select(COLUMNAS_VARIABLE)
    .eq('equipo_id', equipoId)
    .order('updated_at', { ascending: true });
  if (error) fallar(error);
  return (data ?? []) as VariableCifrada[];
}

/** Sin id inserta, con id actualiza. Setea actualizado_por y updated_at. Solo dueño y editor. */
export async function guardarVariable(
  equipoId: string,
  v: { id?: string; nonce: string; cifrado: string },
): Promise<VariableCifrada> {
  const sb = cliente();
  const uid = await uidActual();
  const cambios = {
    nonce: v.nonce,
    cifrado: v.cifrado,
    actualizado_por: uid,
    updated_at: new Date().toISOString(),
  };
  if (!v.id) {
    const { data, error } = await sb
      .from('variables')
      .insert({ equipo_id: equipoId, ...cambios })
      .select(COLUMNAS_VARIABLE)
      .single();
    if (error) fallar(error, 'No se pudo guardar la variable');
    return data as VariableCifrada;
  }
  const { data, error } = await sb
    .from('variables')
    .update(cambios)
    .eq('id', v.id)
    .eq('equipo_id', equipoId)
    .select(COLUMNAS_VARIABLE);
  if (error) fallar(error, 'No se pudo guardar la variable');
  if (!data || data.length === 0) throw new Error(`No se pudo guardar la variable: ${MENSAJE_SIN_PERMISO}`);
  return data[0] as VariableCifrada;
}

/** Solo dueño y editor. */
export async function borrarVariable(id: string): Promise<void> {
  const { data, error } = await cliente().from('variables').delete().eq('id', id).select('id');
  if (error) fallar(error, 'No se pudo borrar la variable');
  if (!data || data.length === 0) throw new Error(`No se pudo borrar la variable: ${MENSAJE_SIN_PERMISO}`);
}

// ---------------------------------------------------------------------------
// Realtime

/**
 * Escucha cambios de `variables` y `miembros` del equipo. Devuelve la función para desuscribirse.
 *
 * Notas de Realtime (Postgres Changes con RLS):
 * - En DELETE solo llega la clave primaria de la fila vieja: `{ id }` para variables y
 *   `{ equipo_id, usuario_id }` para miembros.
 * - Los DELETE no se pueden filtrar en el servidor: pueden llegar `{ id }` de variables de otros
 *   equipos. El que consume debe ignorar ids que no conoce. Para miembros filtramos acá por equipo_id.
 */
export function escuchar(equipoId: string, callbacks: Callbacks): () => void {
  const sb = cliente();
  const filtro = `equipo_id=eq.${equipoId}`;
  const canal = sb.channel(`cofre:${equipoId}:${crypto.randomUUID()}`);

  if (callbacks.variable) {
    const cb = callbacks.variable;
    canal.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'variables', filter: filtro },
      (p: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        if (p.eventType === 'DELETE') {
          const viejo = p.old as { id?: string; equipo_id?: string };
          if (!viejo.id) return;
          if (viejo.equipo_id && viejo.equipo_id !== equipoId) return;
          cb('DELETE', { id: viejo.id });
        } else {
          const fila = p.new as unknown as VariableCifrada;
          if (fila.equipo_id !== equipoId) return;
          cb(p.eventType, fila);
        }
      },
    );
  }

  if (callbacks.miembro) {
    const cb = callbacks.miembro;
    canal.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'miembros', filter: filtro },
      (p: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        const fila = (p.eventType === 'DELETE' ? p.old : p.new) as Partial<Miembro>;
        if (!fila.usuario_id) return;
        if (fila.equipo_id && fila.equipo_id !== equipoId) return;
        cb(p.eventType, fila as Partial<Miembro> & { usuario_id: string });
      },
    );
  }

  canal.subscribe();
  return () => {
    void sb.removeChannel(canal);
  };
}
