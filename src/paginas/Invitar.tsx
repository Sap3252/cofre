import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { canjearInvitacion, type Rol } from '../db';
import { useSesion } from '../sesion';
import Login from './Login';
import { SelectorIdioma, useIdioma } from '../i18n';

export default function Invitar() {
  const { token = '' } = useParams();
  const { usuario, cargando } = useSesion();
  const { t, te } = useIdioma();
  const [estado, setEstado] = useState<'esperando' | 'ok' | 'error'>('esperando');
  const [detalle, setDetalle] = useState<{ equipo_id: string; rol: Rol } | null>(null);
  const [error, setError] = useState('');
  const intentado = useRef(false);

  useEffect(() => {
    if (!usuario || intentado.current) return;
    intentado.current = true;
    canjearInvitacion(token)
      .then((r) => { setDetalle(r); setEstado('ok'); })
      .catch((e) => { setError(te(e, 'algoSalioMal')); setEstado('error'); });
  }, [usuario, token]);

  if (cargando) return <p className="suave">{t('cargando')}</p>;
  if (!usuario) return <Login mensaje={t('mensajeInvitacion')} />;

  return (
    <main className="centro">
      <div className="tarjeta">
        <div className="fila-logo"><h1 className="logo">cofre<span className="cursor">_</span></h1><SelectorIdioma /></div>
        {estado === 'esperando' && <p className="suave">{t('aceptandoInvitacion')}</p>}
        {estado === 'ok' && detalle && (
          <>
            <p className="info">{t('entrasteComo')} <strong>{t(`rol_${detalle.rol}`)}</strong>{t('pendienteDeConfirmacion')}</p>
            <p>{t('duenoDebeConfirmar')}</p>
            <Link className="boton primario" to={`/equipos/${detalle.equipo_id}`}>{t('irAlEquipo')}</Link>
          </>
        )}
        {estado === 'error' && (
          <>
            <p className="aviso-error" role="alert">{error}</p>
            <Link to="/">{t('irAMisEquipos')}</Link>
          </>
        )}
      </div>
    </main>
  );
}
