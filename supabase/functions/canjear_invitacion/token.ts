// Hash del token de invitación: SHA-256 del texto del token (UTF-8), en hex minúsculas.
// Debe coincidir con hashToken de src/db.ts (lo verifica supabase/tests/politicas.test.ts).
// Solo usa WebCrypto, que existe en Deno, en el navegador y en Node.

export async function hashToken(token: string): Promise<string> {
  const datos = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', datos);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// 32 bytes en base64url sin relleno = 43 caracteres.
export function tokenValido(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token);
}
