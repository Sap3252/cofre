import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { canjearInvitacion } from '../db';
import { useSesion } from '../sesion';
import Login from './Login';

export default function Invitar() {
  const { token = '' } = useParams();
  const { usuario, cargando } = useSesion();
  const [estado, setEstado] = useState<'esperando' | 'ok' | 'error'>('esperando');
  const [detalle, setDetalle] = useState<{ equipo_id: string; rol: string } | null>(null);
  const [error, setError] = useState('');
  const intentado = useRef(false);

  useEffect(() => {
    if (!usuario || intentado.current) return;
    intentado.current = true;
    canjearInvitacion(token)
      .then((r) => { setDetalle(r); setEstado('ok'); })
      .catch((e) => { setError(e instanceof Error ? e.message : 'Esta invitación ya se usó o venció'); setEstado('error'); });
  }, [usuario, token]);

  if (cargando) return <p className="suave">Cargando…</p>;
  if (!usuario) return <Login mensaje="Te invitaron a un equipo en Cofre. Entrá o creá tu cuenta para aceptar." />;

  return (
    <main className="centro">
      <div className="tarjeta">
        <h1 className="logo">cofre<span className="cursor">_</span></h1>
        {estado === 'esperando' && <p className="suave">Aceptando invitación…</p>}
        {estado === 'ok' && detalle && (
          <>
            <p className="info">Listo. Entraste como <strong>{detalle.rol}</strong>, pendiente de confirmación.</p>
            <p>El dueño del equipo tiene que confirmar tu huella para darte acceso a las variables.</p>
            <Link className="boton primario" to={`/equipos/${detalle.equipo_id}`}>Ir al equipo</Link>
          </>
        )}
        {estado === 'error' && (
          <>
            <p className="aviso-error" role="alert">{error}</p>
            <Link to="/">Ir a mis equipos</Link>
          </>
        )}
      </div>
    </main>
  );
}
