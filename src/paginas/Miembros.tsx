import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { envolverClave } from '../crypto';
import { activarMiembro, cambiarRol, crearInvitacion, sacarMiembro, type Rol } from '../db';
import Huella from '../componentes/Huella';
import type { EquipoCtx } from '../useEquipo';

const ROLES: Rol[] = ['dueno', 'editor', 'lector'];

export default function Miembros() {
  const { equipoId, mi, usuario, clave, miembros, recargarMiembros } = useOutletContext<EquipoCtx>();
  const esDueno = mi?.rol === 'dueno';
  const [invitando, setInvitando] = useState(false);
  const [rolInv, setRolInv] = useState<Rol>('lector');
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  async function ejecutar(accion: () => Promise<unknown>) {
    setError(null);
    try {
      await accion();
      await recargarMiembros();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción');
    }
  }

  async function invitar() {
    setError(null);
    try {
      const token = await crearInvitacion(equipoId, rolInv);
      setLink(`${location.origin}/invitar/${token}`);
      setCopiado(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la invitación');
    }
  }

  async function copiarLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      setError('No se pudo copiar; seleccioná el link a mano');
    }
  }

  const confirmar = (usuarioId: string, clavePublica: string) =>
    ejecutar(async () => {
      if (!clave) throw new Error('Todavía no se abrió la clave del equipo');
      await activarMiembro(equipoId, usuarioId, await envolverClave(clave, clavePublica));
    });

  return (
    <div>
      <div className="barra">
        <span className="suave">{miembros.length} miembro(s)</span>
        <span className="espacio" />
        {esDueno && <button className="primario" onClick={() => { setInvitando(true); setLink(null); }}>Invitar</button>}
      </div>
      {error && <p className="aviso-error" role="alert">{error}</p>}

      {invitando && esDueno && (
        <div className="editor columna">
          <div className="fila-form">
            <label>Rol de la persona invitada
              <select value={rolInv} onChange={(e) => { setRolInv(e.target.value as Rol); setLink(null); }}>
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <button className="primario" onClick={invitar}>Generar link</button>
            <button onClick={() => { setInvitando(false); setLink(null); }}>Cerrar</button>
          </div>
          {link && (
            <>
              <div className="fila-form">
                <input className="mono" readOnly value={link} onFocus={(e) => e.target.select()} />
                <button onClick={copiarLink}>{copiado ? 'Copiado' : 'Copiar'}</button>
              </div>
              <p className="suave chico">De un solo uso y vence en 24 horas. Cuando la persona entre, vas a ver su huella para confirmarla.</p>
            </>
          )}
        </div>
      )}

      <table>
        <thead><tr><th>Email</th><th>Rol</th><th>Estado</th><th className="acciones">Acciones</th></tr></thead>
        <tbody>
          {miembros.map((m) => {
            const soyYo = m.usuario_id === usuario.id;
            return (
              <tr key={m.usuario_id}>
                <td className="mono">{m.email}{soyYo && <span className="suave"> (vos)</span>}</td>
                <td>
                  {esDueno && !soyYo ? (
                    <select value={m.rol} onChange={(e) => ejecutar(() => cambiarRol(equipoId, m.usuario_id, e.target.value as Rol))}>
                      {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  ) : (
                    <span className={`etiqueta rol-${m.rol}`}>{m.rol}</span>
                  )}
                </td>
                <td>
                  {m.estado === 'pendiente' ? (
                    <span className="pendiente-celda">
                      <span className="etiqueta pendiente">pendiente</span> <Huella clavePublica={m.clave_publica} />
                    </span>
                  ) : (
                    <span className="etiqueta activo">activo</span>
                  )}
                </td>
                <td className="acciones">
                  {m.estado === 'pendiente' && esDueno && (
                    <button className="primario" title="Confirmá que la huella coincide con la que te muestra esa persona"
                      onClick={() => confirmar(m.usuario_id, m.clave_publica)}>Confirmar</button>
                  )}
                  {esDueno && !soyYo && (
                    <button className="peligro" onClick={() => confirm(`¿Sacar a ${m.email} del equipo?`) && ejecutar(() => sacarMiembro(equipoId, m.usuario_id))}>Sacar</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {miembros.some((m) => m.estado === 'pendiente') && esDueno && (
        <p className="suave chico">Antes de confirmar, comparé la huella de 4 emojis con la que ve la otra persona en su pantalla, por otro canal.</p>
      )}
    </div>
  );
}
