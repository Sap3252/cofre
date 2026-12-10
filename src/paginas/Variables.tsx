import { useState, type FormEvent } from 'react';
import { useOutletContext } from 'react-router-dom';
import { aEnv, cifrarVariable } from '../crypto';
import { borrarVariable, guardarVariable } from '../db';
import type { EquipoCtx } from '../useEquipo';

type Edicion = { id?: string; nombre: string; valor: string };
const NOMBRE_OK = /^[A-Za-z_][A-Za-z0-9_]*$/;

export default function Variables() {
  const { equipoId, mi, clave, vars, resaltadas, recargarVars } = useOutletContext<EquipoCtx>();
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
      setNota('Copiado al portapapeles');
    } catch {
      setNota('No se pudo copiar');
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
    if (!NOMBRE_OK.test(nombre)) return setError('El nombre solo puede tener letras, números y _ (y no empezar con número)');
    if (vars.some((v) => v.nombre === nombre && v.id !== edicion.id)) return setError('Ya existe una variable con ese nombre');
    setError(null);
    try {
      const c = await cifrarVariable(clave, { nombre, valor: edicion.valor });
      await guardarVariable(equipoId, { id: edicion.id, ...c });
      await recargarVars();
      setEdicion(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    }
  }

  async function borrar(id: string, nombre: string) {
    if (!confirm(`¿Borrar ${nombre}? No se puede deshacer.`)) return;
    try {
      await borrarVariable(id);
      await recargarVars();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo borrar');
    }
  }

  return (
    <div>
      <div className="barra">
        <button onClick={copiar} disabled={servidor || vars.length === 0}>Copiar como .env</button>
        <button onClick={descargar} disabled={servidor || vars.length === 0}>Descargar .env</button>
        <label className="interruptor">
          <input type="checkbox" checked={servidor} onChange={(e) => setServidor(e.target.checked)} />
          <span>Ver como lo ve el servidor</span>
        </label>
        <span className="espacio" />
        <button className="primario" disabled={!puedeEditar || servidor} title={puedeEditar ? '' : 'Tu rol es lector'}
          onClick={() => { setError(null); setEdicion({ nombre: '', valor: '' }); }}>
          Nueva variable
        </button>
      </div>
      {nota && <p className="suave chico" role="status">{nota}</p>}
      {error && <p className="aviso-error" role="alert">{error}</p>}

      {edicion && (
        <form className="editor" onSubmit={guardar}>
          <input className="mono" placeholder="NOMBRE" value={edicion.nombre} autoFocus
            onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} required />
          <input className="mono" placeholder="valor" value={edicion.valor}
            onChange={(e) => setEdicion({ ...edicion, valor: e.target.value })} />
          <button className="primario">Guardar</button>
          <button type="button" onClick={() => setEdicion(null)}>Cancelar</button>
        </form>
      )}

      {servidor && (
        <p className="info chico">
          Esto es todo lo que guarda Supabase: un nonce y texto ilegible. Ni los nombres ni los valores salen de tu navegador.
        </p>
      )}

      {vars.length === 0 ? (
        <p className="suave">Este equipo todavía no tiene variables.</p>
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
          <thead><tr><th>Nombre</th><th>Valor</th><th className="acciones">Acciones</th></tr></thead>
          <tbody>
            {vars.map((v) => {
              const ver = visibles.has(v.id);
              return (
                <tr key={v.id} className={resaltadas.has(v.id) ? 'resaltada' : ''}>
                  <td className="mono">{v.nombre}</td>
                  <td className="mono quiebra">{ver ? v.valor : '••••••••••••'}</td>
                  <td className="acciones">
                    <button onClick={() => alternar(v.id)} aria-pressed={ver}>{ver ? 'Ocultar' : 'Mostrar'}</button>
                    <button disabled={!puedeEditar} title={puedeEditar ? '' : 'Tu rol es lector'}
                      onClick={() => { setError(null); setEdicion({ id: v.id, nombre: v.nombre, valor: v.valor }); }}>Editar</button>
                    <button className="peligro" disabled={!puedeEditar} title={puedeEditar ? '' : 'Tu rol es lector'}
                      onClick={() => borrar(v.id, v.nombre)}>Borrar</button>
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
