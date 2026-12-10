import { useEffect, useState, type FormEvent } from 'react';
import { generarClaves, importarClavePrivada, tieneClavePrivada } from '../crypto';
import { login, registrar } from '../db';
import { DEMO } from '../demo';
import { SelectorIdioma, useIdioma } from '../i18n';
import { useSesion } from '../sesion';

export default function Login({ mensaje }: { mensaje?: string }) {
  const { entrar } = useSesion();
  const { t, te } = useIdioma();
  const [modo, setModo] = useState<'login' | 'registro'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [sinClave, setSinClave] = useState(false);

  useEffect(() => {
    tieneClavePrivada().then((x) => setSinClave(!x));
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setOcupado(true);
    try {
      if (modo === 'registro') {
        if (password.length < 8) throw new Error(t('contrasenaCorta'));
        const { publica } = await generarClaves();
        marcarDemo(false);
        const u = await registrar(email.trim(), password, publica);
        entrar(u, publica);
      } else {
        entrar(await login(email.trim(), password));
      }
    } catch (err) {
      setError(te(err, 'algoSalioMal'));
    } finally {
      setOcupado(false);
    }
  }

  async function probarDemo() {
    // La demo usa una clave privada conocida: si este navegador ya tiene la de otra cuenta, preguntamos antes de pisarla.
    if (!sinClave && !esDemo() && !confirm(t('pisarClave'))) return;
    setError(null);
    setOcupado(true);
    try {
      const { publica } = await importarClavePrivada(DEMO.clavePrivada);
      marcarDemo(true);
      setSinClave(false);
      entrar(await login(DEMO.email, DEMO.password), publica);
    } catch (err) {
      setError(te(err, 'algoSalioMal'));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="centro portada">
      <section className="hero" aria-labelledby="hero-titulo">
        <h1 id="hero-titulo" className="hero-titulo">{t('lema')}</h1>
        <p className="hero-bajada">{t('heroBajada')}</p>
        <ul className="hero-puntos">
          <li>{t('heroPunto1')}</li>
          <li>{t('heroPunto2')}</li>
          <li>{t('heroPunto3')}</li>
        </ul>
        <div className="hero-comparar">
          <div>
            <p className="hero-etiqueta">{t('heroVosVes')}</p>
            <pre className="mono">STRIPE_KEY=sk_live_51Hc…{'\n'}DATABASE_URL=postgres://…</pre>
          </div>
          <div>
            <p className="hero-etiqueta">{t('heroServidorVe')}</p>
            <pre className="mono cifrado">nonce: q3Vt9xY2LmBf0aKe{'\n'}7Gx1Rk9pZQm4uVt0cW2bN8sJyHf…</pre>
          </div>
        </div>
      </section>
      <form className="tarjeta" onSubmit={enviar}>
        <div className="fila-logo">
          <p className="logo">cofre<span className="cursor">_</span></p>
          <SelectorIdioma />
        </div>
        {mensaje && <p className="info">{mensaje}</p>}
        <div className="pestanas">
          <button type="button" className={modo === 'login' ? 'activa' : ''} onClick={() => setModo('login')}>{t('entrar')}</button>
          <button type="button" className={modo === 'registro' ? 'activa' : ''} onClick={() => setModo('registro')}>{t('crearCuenta')}</button>
        </div>
        <label>{t('email')}
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>{t('contrasena')}
          <input type="password" required autoComplete={modo === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {modo === 'registro' && <p className="suave chico">{t('notaRegistro')}</p>}
        {modo === 'registro' && !sinClave && (
          // Hay una sola clave privada por navegador: generar otra pisa la de la cuenta anterior.
          <p className="aviso-error">{t('avisoOtraClave')}</p>
        )}
        {modo === 'login' && sinClave && <p className="info">{t('infoSinClave', { crear: t('crearCuenta') })}</p>}
        {error && <p className="aviso-error" role="alert">{error}</p>}
        <button className="primario" disabled={ocupado}>{ocupado ? t('unMomento') : modo === 'login' ? t('entrar') : t('crearCuenta')}</button>
        <p className="separador suave chico">{t('o')}</p>
        <button type="button" className="demo" disabled={ocupado} onClick={probarDemo}>{t('probarDemo')}</button>
        <p className="suave chico">{t('notaDemo')}</p>
      </form>
    </main>
  );
}

const CLAVE_DEMO_LS = 'cofre.esDemo';
function esDemo(): boolean {
  try {
    return localStorage.getItem(CLAVE_DEMO_LS) === '1';
  } catch {
    return false;
  }
}
function marcarDemo(si: boolean) {
  try {
    if (si) localStorage.setItem(CLAVE_DEMO_LS, '1');
    else localStorage.removeItem(CLAVE_DEMO_LS);
  } catch {
    /* sin almacenamiento */
  }
}
