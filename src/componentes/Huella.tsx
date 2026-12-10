import { useEffect, useState } from 'react';
import { huella } from '../crypto';
import { useIdioma } from '../i18n';

export default function Huella({ clavePublica }: { clavePublica: string }) {
  const { t } = useIdioma();
  const [h, setH] = useState('…');
  useEffect(() => {
    let vivo = true;
    huella(clavePublica).then((x) => vivo && setH(x));
    return () => { vivo = false; };
  }, [clavePublica]);
  return <span className="huella" aria-label={t('huellaAria')}>{h}</span>;
}
