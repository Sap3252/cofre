import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { envolverClave, nuevaClaveEquipo } from '../crypto';
import { crearEquipo, listarEquipos, type Equipo, type Estado, type Rol } from '../db';
import { useIdioma } from '../i18n';
import { miClavePublica, useSesion } from '../sesion';

type Fila = Equipo & { rol: Rol; estado: Estado };

export default function Equipos() {
  const { usuario } = useSesion();
  const { t, te } = useIdioma();
  const navegar = useNavigate();
  const [equipos, setEquipos] = useState<Fila[] | null>(null);
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    listarEquipos().then(setEquipos).catch((e) => setError(te(e, 'algoSalioMal')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function crear(e: FormEvent) {
    e.preventDefault();
    if (!usuario || !nombre.trim()) return;
    setOcupado(true);
    setError(null);
    try {
      const publica = await miClavePublica(usuario);
      const env = await envolverClave(nuevaClaveEquipo(), publica);
      const eq = await crearEquipo(nombre.trim(), env.kem_ct, env.nonce, env.clave_envuelta);
      navegar(`/equipos/${eq.id}`);
    } catch (err) {
      setError(te(err, 'algoSalioMal'));
      setOcupado(false);
    }
  }

  return (
    <section>
      <h2>{t('misEquipos')}</h2>
      {error && <p className="aviso-error" role="alert">{error}</p>}
      {equipos === null ? (
        <p className="suave">{t('cargando')}</p>
      ) : equipos.length === 0 ? (
        <p className="suave">{t('sinEquipos')}</p>
      ) : (
        <ul className="lista-equipos">
          {equipos.map((e) => (
            <li key={e.id}>
              <Link to={`/equipos/${e.id}`}>
                {/* Un pendiente no puede leer `equipos` (RLS), así que el nombre llega vacío. */}
                <span className="mono">{e.nombre || t('esperandoConfirmacion')}</span>
                <span className="suave chico">
                  <span className={`etiqueta rol-${e.rol}`}>{t(`rol_${e.rol}`)}</span>{' '}
                  {e.estado === 'pendiente' && <span className="etiqueta pendiente">{t('estado_pendiente')}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form className="fila-form" onSubmit={crear}>
        <input placeholder={t('nombreEquipoNuevo')} value={nombre} onChange={(e) => setNombre(e.target.value)} required />
        <button className="primario" disabled={ocupado}>{ocupado ? t('creando') : t('crearEquipo')}</button>
      </form>
    </section>
  );
}
