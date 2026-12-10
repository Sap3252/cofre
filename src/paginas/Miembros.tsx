import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { envolverClave } from '../crypto';
import { activarMiembro, cambiarRol, crearInvitacion, sacarMiembro, type Rol } from '../db';
import Huella from '../componentes/Huella';
import { useIdioma } from '../i18n';
import type { EquipoCtx } from '../useEquipo';

const ROLES: Rol[] = ['dueno', 'editor', 'lector'];

export default function Miembros() {
  const { equipoId, mi, usuario, clave, miembros, recargarMiembros } = useOutletContext<EquipoCtx>();
  const { t, te } = useIdioma();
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
      setError(te(e, 'noSePudoCompletar'));
    }
  }

  async function invitar() {
    setError(null);
    try {
      const token = await crearInvitacion(equipoId, rolInv);
      setLink(`${location.origin}/invitar/${token}`);
      setCopiado(false);
    } catch (e) {
      setError(te(e, 'algoSalioMal'));
    }
  }

  async function copiarLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      setError(t('noSePudoCopiarLink'));
    }
  }

  const confirmar = (usuarioId: string, clavePublica: string) =>
    ejecutar(async () => {
      if (!clave) throw new Error(t('claveNoAbierta'));
      await activarMiembro(equipoId, usuarioId, await envolverClave(clave, clavePublica));
    });

  return (
    <div>
      <div className="barra">
        <span className="suave">{t('nMiembros', { n: miembros.length })}</span>
        <span className="espacio" />
        {esDueno && <button className="primario" onClick={() => { setInvitando(true); setLink(null); }}>{t('invitar')}</button>}
      </div>
      {error && <p className="aviso-error" role="alert">{error}</p>}

      {invitando && esDueno && (
        <div className="editor columna">
          <div className="fila-form">
            <label>{t('rolInvitado')}
              <select value={rolInv} onChange={(e) => { setRolInv(e.target.value as Rol); setLink(null); }}>
                {ROLES.map((r) => <option key={r} value={r}>{t(`rol_${r}`)}</option>)}
              </select>
            </label>
            <button className="primario" onClick={invitar}>{t('generarLink')}</button>
            <button onClick={() => { setInvitando(false); setLink(null); }}>{t('cerrar')}</button>
          </div>
          {link && (
            <>
              <div className="fila-form">
                <input className="mono" readOnly value={link} onFocus={(e) => e.target.select()} />
                <button onClick={copiarLink}>{copiado ? t('copiado') : t('copiar')}</button>
              </div>
              <p className="suave chico">{t('notaLink')}</p>
            </>
          )}
        </div>
      )}

      <table>
        <thead><tr><th>{t('colEmail')}</th><th>{t('colRol')}</th><th>{t('colEstado')}</th><th className="acciones">{t('colAcciones')}</th></tr></thead>
        <tbody>
          {miembros.map((m) => {
            const soyYo = m.usuario_id === usuario.id;
            return (
              <tr key={m.usuario_id}>
                <td className="mono">{m.email}{soyYo && <span className="suave"> {t('vos')}</span>}</td>
                <td>
                  {esDueno && !soyYo ? (
                    <select value={m.rol} onChange={(e) => ejecutar(() => cambiarRol(equipoId, m.usuario_id, e.target.value as Rol))}>
                      {ROLES.map((r) => <option key={r} value={r}>{t(`rol_${r}`)}</option>)}
                    </select>
                  ) : (
                    <span className={`etiqueta rol-${m.rol}`}>{t(`rol_${m.rol}`)}</span>
                  )}
                </td>
                <td>
                  {m.estado === 'pendiente' ? (
                    <span className="pendiente-celda">
                      <span className="etiqueta pendiente">{t('estado_pendiente')}</span> <Huella clavePublica={m.clave_publica} />
                    </span>
                  ) : (
                    <span className="etiqueta activo">{t('estado_activo')}</span>
                  )}
                </td>
                <td className="acciones">
                  {m.estado === 'pendiente' && esDueno && (
                    <button className="primario" title={t('confirmarTitulo')}
                      onClick={() => confirmar(m.usuario_id, m.clave_publica)}>{t('confirmar')}</button>
                  )}
                  {esDueno && !soyYo && (
                    <button className="peligro" onClick={() => confirm(t('sacarPregunta', { email: m.email })) && ejecutar(() => sacarMiembro(equipoId, m.usuario_id))}>{t('sacar')}</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {miembros.some((m) => m.estado === 'pendiente') && esDueno && (
        <p className="suave chico">{t('notaHuella')}</p>
      )}
    </div>
  );
}
