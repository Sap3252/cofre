// Ayudas que solo existen con datos falsos. La UI las carga con import.meta.glob,
// asi que al borrar src/falsos/ simplemente desaparecen sin romper la build.
import { claveDeEquipo, emitirVariable, usuarios, variables, uid, listo } from './estado';
import { cifrarVariable, descifrarVariable } from './crypto';

export const credencialesDemo = { email: 'demo@cofre.dev', password: 'demo1234' };

/** Juan cambia el valor de una variable (o crea una) en un equipo sembrado, como si llegara por Realtime. */
export async function simularCambioDeJuan(equipoId: string, nombre = 'STRIPE_KEY'): Promise<boolean> {
  await listo;
  const clave = claveDeEquipo(equipoId);
  const juan = usuarios.find((u) => u.id === 'u-juan');
  if (!clave || !juan) return false;
  const valor = 'sk_test_' + Math.random().toString(36).slice(2, 12);
  const nuevo = await cifrarVariable(clave, { nombre, valor });
  const ahora = new Date().toISOString();
  for (const v of variables.filter((x) => x.equipo_id === equipoId)) {
    try {
      if ((await descifrarVariable(clave, v)).nombre === nombre) {
        Object.assign(v, { ...nuevo, actualizado_por: juan.id, updated_at: ahora });
        emitirVariable(equipoId, 'UPDATE', { ...v });
        return true;
      }
    } catch {
      /* ignorar */
    }
  }
  const fila = { id: uid(), equipo_id: equipoId, ...nuevo, actualizado_por: juan.id, updated_at: ahora };
  variables.push(fila);
  emitirVariable(equipoId, 'INSERT', { ...fila });
  return true;
}
