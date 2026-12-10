import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { SesionProvider, useSesion } from './sesion';
import Login from './paginas/Login';
import Equipos from './paginas/Equipos';
import Equipo from './paginas/Equipo';
import Variables from './paginas/Variables';
import Miembros from './paginas/Miembros';
import Invitar from './paginas/Invitar';
import { SelectorIdioma, useIdioma } from './i18n';

function Privado() {
  const { usuario, cargando, salir } = useSesion();
  const { t } = useIdioma();
  if (cargando) return <p className="suave pad">{t('cargando')}</p>;
  if (!usuario) return <Login />;
  return (
    <>
      <header className="cabecera">
        <Link to="/" className="logo">cofre<span className="cursor">_</span></Link>
        <span className="espacio" />
        <span className="mono suave chico">{usuario.email}</span>
        <SelectorIdioma />
        <button onClick={salir}>{t('salir')}</button>
      </header>
      <main className="contenido">
        <Routes>
          <Route path="/" element={<Equipos />} />
          <Route path="/equipos/:id" element={<Equipo />}>
            <Route index element={<Variables />} />
            <Route path="miembros" element={<Miembros />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

export default function App() {
  return (
    <SesionProvider>
      <Routes>
        <Route path="/invitar/:token" element={<Invitar />} />
        <Route path="/*" element={<Privado />} />
      </Routes>
    </SesionProvider>
  );
}
