import { useCallback, useEffect, useRef, useState } from 'react';
import { abrirClave, descifrarVariable } from './crypto';
import { escuchar, listarMiembros, listarVariables, type Miembro, type Usuario } from './db';
import { traducir, traducirError, type Clave, type Idioma } from './i18n';

/** Texto que se arma en el idioma vigente al mostrarlo (así cambia si el usuario cambia de idioma). */
export type Texto = (idioma: Idioma) => string;
const texto = (clave: Clave, params?: Record<string, string>): Texto => (i) => traducir(i, clave, params);
const textoError = (e: unknown, respaldo: Clave): Texto => (i) =>
  e instanceof Error ? traducirError(e.message, i) : traducir(i, respaldo);

/** Marcador de nombre para filas que no se pudieron descifrar (la UI lo traduce). */
export const NO_DESCIFRABLE = '\u0000no-descifrable';

export type Var = {
  id: string; nombre: string; valor: string; nonce: string; cifrado: string;
  actualizado_por: string | null; updated_at: string;
};

export function useEquipo(equipoId: string, usuario: Usuario) {
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [clave, setClave] = useState<Uint8Array | null>(null);
  const [vars, setVars] = useState<Var[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<Texto | null>(null);
  const [aviso, setAviso] = useState<Texto | null>(null);
  const [resaltadas, setResaltadas] = useState<Set<string>>(new Set());

  const claveRef = useRef<Uint8Array | null>(null);
  const miembrosRef = useRef<Miembro[]>([]);
  const varsRef = useRef<Var[]>([]);
  const avisoTimer = useRef<number>();

  const cargarMiembros = useCallback(async () => {
    const m = await listarMiembros(equipoId);
    miembrosRef.current = m;
    setMiembros(m);
    return m;
  }, [equipoId]);

  const cargarVars = useCallback(
    async (k: Uint8Array) => {
      const filas = await listarVariables(equipoId);
      const lista: Var[] = await Promise.all(
        filas.map(async (f) => {
          let nombre = NO_DESCIFRABLE;
          let valor = '';
          try {
            ({ nombre, valor } = await descifrarVariable(k, f));
          } catch {
            /* se deja el marcador */
          }
          return { id: f.id, nombre, valor, nonce: f.nonce, cifrado: f.cifrado, actualizado_por: f.actualizado_por, updated_at: f.updated_at };
        }),
      );
      lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
      varsRef.current = lista;
      setVars(lista);
      return lista;
    },
    [equipoId],
  );

  const abrirYCargar = useCallback(
    async (mi: Miembro) => {
      if (mi.estado !== 'activo' || !mi.kem_ct || !mi.nonce || !mi.clave_envuelta) return;
      const k = await abrirClave({ kem_ct: mi.kem_ct, nonce: mi.nonce, clave_envuelta: mi.clave_envuelta });
      claveRef.current = k;
      setClave(k);
      await cargarVars(k);
    },
    [cargarVars],
  );

  const mostrarAviso = (t: Texto, id?: string) => {
    setAviso(() => t);
    window.clearTimeout(avisoTimer.current);
    avisoTimer.current = window.setTimeout(() => setAviso(null), 7000);
    if (id) {
      setResaltadas((s) => new Set(s).add(id));
      window.setTimeout(() => setResaltadas((s) => { const n = new Set(s); n.delete(id); return n; }), 4000);
    }
  };

  useEffect(() => {
    let vivo = true;
    claveRef.current = null;
    setClave(null);
    setVars([]);
    setCargando(true);
    setError(null);

    (async () => {
      try {
        const m = await cargarMiembros();
        const mi = m.find((x) => x.usuario_id === usuario.id);
        if (!mi) {
          if (vivo) setError(() => texto('noSosMiembro'));
          return;
        }
        await abrirYCargar(mi);
      } catch (e) {
        if (vivo) setError(() => textoError(e, 'noSePudoAbrirEquipo'));
      } finally {
        if (vivo) setCargando(false);
      }
    })();

    const desuscribir = escuchar(equipoId, {
      variable: async (evento, fila) => {
        const k = claveRef.current;
        if (!k || !vivo) return;
        try {
          const antes = varsRef.current.find((v) => v.id === fila.id);
          const lista = await cargarVars(k);
          if (evento === 'DELETE') {
            if (antes) mostrarAviso((i) => traducir(i, 'avisoBorrado', { quien: traducir(i, 'alguien'), nombre: antes.nombre }));
            return;
          }
          const ahora = lista.find((v) => v.id === fila.id);
          if (!ahora || ahora.actualizado_por === usuario.id) return;
          let ms = miembrosRef.current;
          if (!ms.some((m) => m.usuario_id === ahora.actualizado_por)) ms = await cargarMiembros();
          const quien = ms.find((m) => m.usuario_id === ahora.actualizado_por)?.email;
          mostrarAviso((i) => traducir(i, 'avisoCambio', { quien: quien ?? traducir(i, 'alguien'), nombre: ahora.nombre }), ahora.id);
        } catch {
          /* un fallo de recarga no debe romper la pantalla */
        }
      },
      miembro: async () => {
        try {
          const m = await cargarMiembros();
          const mi = m.find((x) => x.usuario_id === usuario.id);
          if (!mi) setError(() => texto('yaNoSosMiembro'));
          else if (!claveRef.current) await abrirYCargar(mi);
        } catch {
          /* idem */
        }
      },
    });

    return () => {
      vivo = false;
      desuscribir();
      window.clearTimeout(avisoTimer.current);
    };
  }, [equipoId, usuario.id, cargarMiembros, cargarVars, abrirYCargar]);

  const mi = miembros.find((m) => m.usuario_id === usuario.id) ?? null;
  return {
    miembros, mi, clave, vars, cargando, error, aviso, resaltadas,
    cerrarAviso: () => setAviso(null),
    recargarVars: async () => { if (claveRef.current) await cargarVars(claveRef.current); },
    recargarMiembros: cargarMiembros,
  };
}

export type EquipoCtx = ReturnType<typeof useEquipo> & { equipoId: string; usuario: Usuario };
