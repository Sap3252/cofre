import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { cerrarSesion, listarEquipos, listarMiembros, usuarioActual, type Usuario } from './db';

type Ctx = { usuario: Usuario | null; cargando: boolean; entrar: (u: Usuario, publica?: string) => void; salir: () => Promise<void> };
const SesionCtx = createContext<Ctx | null>(null);

const claveLS = (id: string) => `cofre.publica.${id}`;

export function SesionProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    usuarioActual()
      .then(setUsuario)
      .catch(() => setUsuario(null))
      .finally(() => setCargando(false));
  }, []);

  const entrar = (u: Usuario, publica?: string) => {
    if (publica) localStorage.setItem(claveLS(u.id), publica);
    setUsuario(u);
  };
  const salir = async () => {
    await cerrarSesion();
    setUsuario(null);
  };
  return <SesionCtx.Provider value={{ usuario, cargando, entrar, salir }}>{children}</SesionCtx.Provider>;
}

export function useSesion(): Ctx {
  const c = useContext(SesionCtx);
  if (!c) throw new Error('Falta SesionProvider');
  return c;
}

/** Mi clave publica: la guardada al registrarme, o la de mi fila en algun equipo. */
export async function miClavePublica(usuario: Usuario): Promise<string> {
  const guardada = localStorage.getItem(claveLS(usuario.id));
  if (guardada) return guardada;
  for (const e of await listarEquipos()) {
    const fila = (await listarMiembros(e.id)).find((m) => m.usuario_id === usuario.id);
    if (fila) {
      localStorage.setItem(claveLS(usuario.id), fila.clave_publica);
      return fila.clave_publica;
    }
  }
  throw new Error('No se encontró tu clave pública en este dispositivo');
}
