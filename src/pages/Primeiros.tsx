import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as push from '../data/push';
import { LISTENBRAINZ, profiles } from '../core/us';
import { useSettings, useStore } from '../app/store';
import { useUs } from '../app/us';
import { Button } from '../ui/kit';
import { usePatchUs } from './Us';

type Step = 'app' | 'avisos' | 'musica';
/** Três coisas para quem acabou de chegar. Cada uma some quando fica pronta, e dá para dispensar tudo. */
export function Primeiros() {
  const store = useStore();
  const { us } = useSettings();
  const { state, items } = useUs();
  const patch = usePatchUs();
  const [phone, setPhone] = useState<push.DeviceState>();
  useEffect(() => { if (!store.guest) return; let on = true; push.deviceState(store.online).then((s) => on && setPhone(s), () => undefined); return () => { on = false; }; }, [store]);
  const done = us?.first ?? [], put = (...s: Step[]) => patch({ first: [...new Set([...done, ...s])] });
  const ready: Step[] = [...(push.installed() ? ['app' as const] : []), ...(phone === 'on' ? ['avisos' as const] : []), ...(state === 'on' && profiles(items, LISTENBRAINZ).mine ? ['musica' as const] : [])];
  const fresh = ready.filter((s) => !done.includes(s)).join();
  useEffect(() => { if (store.guest && fresh) put(...(fresh.split(',') as Step[])); }, [fresh, store.guest]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = ([['app', 'Pôr o app na tela do celular', 'No Chrome, três pontinhos e Instalar app', '/lembretes', 'como fazer'], ['avisos', 'Ligar os avisos', 'Chegam mesmo com o app fechado', '/lembretes', 'ligar'], ['musica', 'Mostrar o que você ouve', 'Aparece em Músicas, no us', '/us/musicas', 'ligar']] as [Step, string, string, string, string][]).filter(([s]) => !done.includes(s) && !ready.includes(s) && (s !== 'musica' || state === 'on'));
  if (!store.guest || !left.length) return null;
  return <section className="tile us-pin firsts" aria-label="Primeiros passos"><header><small>Primeiros passos</small><Button kind="text" className="mini" onClick={() => put('app', 'avisos', 'musica')}>dispensar</Button></header>
    <ul className="rows">{left.map(([s, title, note, to, go]) => <li key={s} className="row"><div className="row-main"><b>{title}</b><small>{note}</small></div><Link className="btn text mini" to={to}>{go}</Link><Button kind="text" className="mini" aria-label={`Já fiz: ${title}`} onClick={() => put(s)}>já fiz</Button></li>)}</ul></section>;
}
