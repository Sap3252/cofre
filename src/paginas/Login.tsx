import { useEffect, useState, type FormEvent } from 'react';
import { generarClaves, tieneClavePrivada } from '../crypto';
import { login, registrar } from '../db';
import { useSesion } from '../sesion';

export default function Login({ mensaje }: { mensaje?: string }) {
  const { entrar } = useSesion();
  const [modo, setModo] = useState<'login' | 'registro'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [sinClave, setSinClave] = useState(false);

  useEffect(() => {
    tieneClavePrivada().then((t) => setSinClave(!t));
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setOcupado(true);
    try {
      if (modo === 'registro') {
        if (password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
        const { publica } = await generarClaves();
        const u = await registrar(email.trim(), password, publica);
        entrar(u, publica);
      } else {
        entrar(await login(email.trim(), password));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo salió mal');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="centro">
      <form className="tarjeta" onSubmit={enviar}>
        <h1 className="logo">cofre<span className="cursor">_</span></h1>
        <p className="suave">El .env de tu equipo, cifrado de punta a punta.</p>
        {mensaje && <p className="info">{mensaje}</p>}
        <div className="pestanas">
          <button type="button" className={modo === 'login' ? 'activa' : ''} onClick={() => setModo('login')}>Entrar</button>
          <button type="button" className={modo === 'registro' ? 'activa' : ''} onClick={() => setModo('registro')}>Crear cuenta</button>
        </div>
        <label>Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Contraseña
          <input type="password" required autoComplete={modo === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {modo === 'registro' && (
          <p className="suave chico">Se generan tus claves en este navegador. La privada nunca sale de este dispositivo.</p>
        )}
        {modo === 'registro' && !sinClave && (
          // Hay una sola clave privada por navegador: generar otra pisa la de la cuenta anterior.
          <p className="aviso-error">
            Este navegador ya tiene la clave de otra cuenta de Cofre. Si creás una cuenta nueva acá, esa otra cuenta pierde
            acceso a sus equipos en este navegador.
          </p>
        )}
        {modo === 'login' && sinClave && (
          <p className="info">
            Este navegador todavía no tiene una clave de Cofre. Si ya tenés cuenta, entrá desde el dispositivo donde la
            creaste; si no, elegí «Crear cuenta».
          </p>
        )}
        {error && <p className="aviso-error" role="alert">{error}</p>}
        <button className="primario" disabled={ocupado}>{ocupado ? 'Un momento…' : modo === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
      </form>
    </main>
  );
}
