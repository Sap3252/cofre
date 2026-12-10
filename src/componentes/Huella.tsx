import { useEffect, useState } from 'react';
import { huella } from '../crypto';

export default function Huella({ clavePublica }: { clavePublica: string }) {
  const [h, setH] = useState('…');
  useEffect(() => {
    let vivo = true;
    huella(clavePublica).then((x) => vivo && setH(x));
    return () => { vivo = false; };
  }, [clavePublica]);
  return <span className="huella" aria-label="huella de la clave">{h}</span>;
}
