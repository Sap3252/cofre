// Lógica de la Edge Function canjear_invitacion, sin dependencias de Deno
// para poder probarla con vitest. index.ts la conecta con Supabase.

import { hashToken, tokenValido } from './token.ts';

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export const MENSAJE_410 = 'Esta invitación ya se usó o venció';

export type FilaCanje = { equipo_id: string; rol: 'dueno' | 'editor' | 'lector' };

export type Dependencias = {
  /** Valida el JWT y devuelve el id del usuario, o null si no es válido. */
  usuarioDelJwt(jwt: string): Promise<string | null>;
  /** Llama a canjear_invitacion_sql con la clave de servicio. */
  canjear(tokenHash: string, usuarioId: string): Promise<{ filas: FilaCanje[] | null; error: { code?: string; message: string } | null }>;
};

function json(status: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

export function crearHandler(deps: Dependencias) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers: CORS_HEADERS });
    if (req.method !== 'POST') return json(405, { error: 'Método no permitido' });

    const auth = req.headers.get('Authorization') ?? '';
    const jwt = auth.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) return json(401, { error: 'Falta el token de sesión' });

    let usuarioId: string | null = null;
    try {
      usuarioId = await deps.usuarioDelJwt(jwt);
    } catch {
      usuarioId = null;
    }
    if (!usuarioId) return json(401, { error: 'Sesión inválida' });

    let token: unknown;
    try {
      token = ((await req.json()) as { token?: unknown })?.token;
    } catch {
      return json(400, { error: 'Cuerpo inválido: se espera { token }' });
    }
    // Un token mal formado no puede existir en la base: es lo mismo que uno inexistente.
    if (!tokenValido(token)) return json(410, { error: MENSAJE_410 });

    const { filas, error } = await deps.canjear(await hashToken(token), usuarioId);
    if (error) {
      // 23505: el usuario ya es miembro del equipo. La transacción se revirtió y la invitación sigue viva.
      if (error.code === '23505') return json(409, { error: 'Ya sos miembro de este equipo' });
      // 23503: el usuario no existe en auth.users (no debería pasar con un JWT válido).
      return json(500, { error: 'No se pudo canjear la invitación' });
    }
    const fila = filas?.[0];
    if (!fila) return json(410, { error: MENSAJE_410 });
    return json(200, { equipo_id: fila.equipo_id, rol: fila.rol });
  };
}
