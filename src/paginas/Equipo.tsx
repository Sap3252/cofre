import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { listarEquipos } from '../db';
import { extras } from '../extras';
import { useSesion } from '../sesion';
import { useEquipo, type EquipoCtx } from '../useEquipo';
import Huella from '../componentes/Huella';

export default function Equipo() {
  const { id = '' } = useParams();
  const { usuario } = useSesion();
  if (!usuario) return null;
  return <EquipoInterno key={id} equipoId={id} usuario={usuario} />;
}

function EquipoInterno({ equipoId, usuario }: { equipoId: string; usuario: NonNullable<ReturnType<typeof useSesion>['usuario']> }) {
  const eq = useEquipo(equipoId, usuario);
  const [nombre, setNombre] = useState('');

  useEffect(() => {
    listarEquipos().then((l) => setNombre(l.find((e) => e.id === equipoId)?.nombre ?? ''));
  }, [equipoId]);

  if (eq.cargando) return <p className="suave">Abriendo equipo…</p>;
  if (eq.error || !eq.mi) {
    return (
      <section>
        <p className="aviso-error" role="alert">{eq.error ?? 'No se pudo abrir el equipo'}</p>
        <Link to="/">Volver a mis equipos</Link>
      </section>
    );
  }

  if (eq.mi.estado === 'pendiente') {
    return (
      <section className="tarjeta ancha">
        <h2><span className="mono">{nombre}</span></h2>
        <p className="info">Esperando que el dueño te confirme.</p>
        <p>Tu huella, para que el dueño la compare con vos por otro canal:</p>
        <p className="huella-grande"><Huella clavePublica={eq.mi.clave_publica} /></p>
        <Link to="/">Volver a mis equipos</Link>
      </section>
    );
  }

  const ctx: EquipoCtx = { ...eq, equipoId, usuario };
  return (
    <section>
      <div className="encabezado">
        <h2><span className="mono">{nombre}</span> <span className={`etiqueta rol-${eq.mi.rol}`}>{eq.mi.rol}</span></h2>
        <nav className="pestanas">
          <NavLink to="." end>Variables</NavLink>
          <NavLink to="miembros">Miembros</NavLink>
        </nav>
      </div>
      {eq.aviso && (
        <div className="toast" role="status">
          <span>{eq.aviso}</span>
          <button className="enlace" onClick={eq.cerrarAviso} aria-label="Cerrar aviso">×</button>
        </div>
      )}
      <Outlet context={ctx} />
      {extras.simularCambioDeJuan && (
        <p className="suave chico simular">
          Datos falsos:{' '}
          <button className="enlace" onClick={() => extras.simularCambioDeJuan!(equipoId).then((ok) => !ok && alert('Solo funciona en los equipos de ejemplo'))}>
            simular que Juan cambia STRIPE_KEY
          </button>
        </p>
      )}
    </section>
  );
}
