import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { listarEquipos } from '../db';
import { useIdioma } from '../i18n';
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
  const { t, idioma } = useIdioma();
  const [nombre, setNombre] = useState('');

  useEffect(() => {
    listarEquipos().then((l) => setNombre(l.find((e) => e.id === equipoId)?.nombre ?? ''));
  }, [equipoId]);

  if (eq.cargando) return <p className="suave">{t('abriendoEquipo')}</p>;
  if (eq.error || !eq.mi) {
    return (
      <section>
        <p className="aviso-error" role="alert">{eq.error ? eq.error(idioma) : t('noSePudoAbrirEquipo')}</p>
        <Link to="/">{t('volverEquipos')}</Link>
      </section>
    );
  }

  if (eq.mi.estado === 'pendiente') {
    return (
      <section className="tarjeta ancha">
        <h2><span className="mono">{nombre}</span></h2>
        <p className="info">{t('esperandoDueno')}</p>
        <p>{t('tuHuella')}</p>
        <p className="huella-grande"><Huella clavePublica={eq.mi.clave_publica} /></p>
        <Link to="/">{t('volverEquipos')}</Link>
      </section>
    );
  }

  const ctx: EquipoCtx = { ...eq, equipoId, usuario };
  return (
    <section>
      <div className="encabezado">
        <h2><span className="mono">{nombre}</span> <span className={`etiqueta rol-${eq.mi.rol}`}>{t(`rol_${eq.mi.rol}`)}</span></h2>
        <nav className="pestanas">
          <NavLink to="." end>{t('variables')}</NavLink>
          <NavLink to="miembros">{t('miembros')}</NavLink>
        </nav>
      </div>
      {eq.aviso && (
        <div className="toast" role="status">
          <span>{eq.aviso(idioma)}</span>
          <button className="enlace" onClick={eq.cerrarAviso} aria-label={t('cerrarAviso')}>×</button>
        </div>
      )}
      <Outlet context={ctx} />
    </section>
  );
}
