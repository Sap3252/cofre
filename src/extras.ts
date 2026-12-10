// Ayudas opcionales que solo existen con datos falsos (src/falsos/extras.ts).
// import.meta.glob devuelve {} si el archivo no existe, asi la build no se rompe al integrar lo real.
type Extras = {
  simularCambioDeJuan?: (equipoId: string, nombre?: string) => Promise<boolean>;
  credencialesDemo?: { email: string; password: string };
};
const modulos = import.meta.glob('./falsos/extras.ts', { eager: true }) as Record<string, Extras>;
export const extras: Extras = Object.values(modulos)[0] ?? {};
