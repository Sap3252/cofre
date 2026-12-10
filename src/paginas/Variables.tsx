import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { aEnv, cifrarVariable } from '../crypto';
import { borrarVariable, guardarVariable } from '../db';
import { useIdioma } from '../i18n';
import { NO_DESCIFRABLE, type EquipoCtx } from '../useEquipo';

type Edicion = { id?: string; nombre: string; valor: string };
const NOMBRE_OK = /^[A-Za-z_][A-Za-z0-9_]*$/;

export default function Variables() {
  const { equipoId, mi, clave, vars, resaltadas, recargarVars } = useOutletContext<EquipoCtx>();
  const { t, te } = useIdioma();
  const puedeEditar = mi?.rol === 'dueno' || mi?.rol === 'editor';
  const [visibles, setVisibles] = useState<Set<string>>(new Set());
  const [servidor, setServidor] = useState(false);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);

  const alternar = (id: string) =>
    setVisibles((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const env = () => aEnv(vars.map(({ nombre, valor }) => ({ nombre, valor })));

  async function copiar() {
    try {
      await navigator.clipboard.writeText(env());
      setNota(t('copiadoPortapapeles'));
    } catch {
      setNota(t('noSePudoCopiar'));
    }
    setTimeout(() => setNota(null), 2500);
  }

  function descargar() {
    const url = URL.createObjectURL(new Blob([env()], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = '.env';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!edicion || !clave) return;
    const nombre = edicion.nombre.trim();
    if (!NOMBRE_OK.test(nombre)) return setError(t('nombreInvalido'));
    if (vars.some((v) => v.nombre === nombre && v.id !== edicion.id)) return setError(t('nombreRepetido'));
    setError(null);
    try {
      const c = await cifrarVariable(clave, { nombre, valor: edicion.valor });
      await guardarVariable(equipoId, { id: edicion.id, ...c });
      await recargarVars();
      setEdicion(null);
    } catch (err) {
      setError(te(err, 'algoSalioMal'));
    }
  }

  async function borrar(id: string, nombre: string) {
    if (!confirm(t('borrarPregunta', { nombre }))) return;
    try {
      await borrarVariable(id);
      await recargarVars();
    } catch (err) {
      setError(te(err, 'algoSalioMal'));
    }
  }

  return (
    <div>
      <div className="barra">
        <button onClick={copiar} disabled={servidor || vars.length === 0}>{t('copiarEnv')}</button>
        <button onClick={descargar} disabled={servidor || vars.length === 0}>{t('descargarEnv')}</button>
        <label className="interruptor">
          <input type="checkbox" checked={servidor} onChange={(e) => setServidor(e.target.checked)} />
          <span>{t('verServidor')}</span>
        </label>
        <span className="espacio" />
        <button className="primario" disabled={!puedeEditar || servidor} title={puedeEditar ? '' : t('rolLector')}
          onClick={() => { setError(null); setEdicion({ nombre: '', valor: '' }); }}>
          {t('nuevaVariable')}
        </button>
      </div>
      {nota && <p className="suave chico" role="status">{nota}</p>}
      {error && <p className="aviso-error" role="alert">{error}</p>}

      {edicion && (
        <form className="editor" onSubmit={guardar}>
          <input className="mono" placeholder={t('phNombre')} value={edicion.nombre} autoFocus
            onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} required />
          <input className="mono" placeholder={t('phValor')} value={edicion.valor}
            onChange={(e) => setEdicion({ ...edicion, valor: e.target.value })} />
          <button className="primario">{t('guardar')}</button>
          <button type="button" onClick={() => setEdicion(null)}>{t('cancelar')}</button>
        </form>
      )}

      {servidor && (
        <p className="info chico">
          {t('notaServidor')}
        </p>
      )}

      {vars.length === 0 ? (
        <p className="suave">{t('sinVariables')}</p>
      ) : servidor ? (
        <table>
          <thead><tr><th>nonce</th><th>cifrado</th></tr></thead>
          <tbody>
            {vars.map((v) => (
              <tr key={v.id} className={resaltadas.has(v.id) ? 'resaltada' : ''}>
                <td className="mono corto">{v.nonce}</td>
                <td className="mono quiebra">{v.cifrado}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <table>
          <thead><tr><th>{t('colNombre')}</th><th>{t('colValor')}</th><th className="acciones">{t('colAcciones')}</th></tr></thead>
          <tbody>
            {vars.map((v) => {
              const ver = visibles.has(v.id);
              return (
                <tr key={v.id} className={resaltadas.has(v.id) ? 'resaltada' : ''}>
                  <td className="mono">{v.nombre === NO_DESCIFRABLE ? t('noDescifrable') : v.nombre}</td>
                  <td className="mono quiebra">{ver ? v.valor : '••••••••••••'}</td>
                  <td className="acciones">
                    <button onClick={() => alternar(v.id)} aria-pressed={ver}>{ver ? t('ocultar') : t('mostrar')}</button>
                    <button disabled={!puedeEditar} title={puedeEditar ? '' : t('rolLector')}
                      onClick={() => { setError(null); setEdicion({ id: v.id, nombre: v.nombre, valor: v.valor }); }}>{t('editar')}</button>
                    <button className="peligro" disabled={!puedeEditar} title={puedeEditar ? '' : t('rolLector')}
                      onClick={() => borrar(v.id, v.nombre)}>{t('borrar')}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
