// Edge Function canjear_invitacion (Deno).
// Recibe { token } con el JWT del usuario en Authorization.
// Valida el JWT, calcula SHA-256(token) y llama por RPC a canjear_invitacion_sql
// (delete ... returning + insert en una sola transacción) con la clave de servicio.
// 200 { equipo_id, rol } | 410 si no existe o venció | 409 si ya es miembro | 401 sin sesión.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { crearHandler, type FilaCanje } from './handler.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

// La clave de servicio solo vive acá (variable de entorno de la función, la inyecta Supabase).
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const handler = crearHandler({
  async usuarioDelJwt(jwt) {
    const { data, error } = await admin.auth.getUser(jwt);
    if (error || !data.user) return null;
    return data.user.id;
  },
  async canjear(tokenHash, usuarioId) {
    const { data, error } = await admin.rpc('canjear_invitacion_sql', {
      p_token_hash: tokenHash,
      p_usuario: usuarioId,
    });
    return {
      filas: (data as FilaCanje[] | null) ?? null,
      error: error ? { code: error.code, message: error.message } : null,
    };
  },
});

Deno.serve(handler);
