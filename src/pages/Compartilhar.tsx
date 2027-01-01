import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { newNote } from '../core/actions';
import { findLink } from '../core/link';
import { photoOk } from '../core/photo';
import { useStore } from '../app/store';
import { useUi } from '../app/ui';
import { useUs } from '../app/us';
import { Button, Card, Empty, Toggle } from '../ui/kit';
import { shrink } from '../ui/photos';
import { PageTitle } from './parts';
import { saveLink } from './wishlink';

const BOX = 'juki-compartilhado';
interface Shared { text: string; photo?: string }
/** O que outro app mandou fica guardado pelo sw.js e é lido uma vez só. */
async function take(): Promise<Shared | undefined> {
  if (!('caches' in window)) return undefined;
  const box = await caches.open(BOX), words = await box.match('/texto'), pic = await box.match('/foto');
  if (!words && !pic) return undefined;
  const photo = pic ? await shrink(new File([await pic.blob()], 'foto'), 1200).catch(() => undefined) : undefined;
  const text = words ? await words.text() : '';
  await caches.delete(BOX);
  return { text, photo };
}
let reading: Promise<Shared | undefined> | undefined;
/** Página que abre quando algo é compartilhado com o pearl. Nada sai para a outra pessoa sem um toque. */
export function Compartilhar() {
  const store = useStore();
  const ui = useUi();
  const go = useNavigate();
  const { us, state, name } = useUs();
  const [got, set] = useState<Shared | null>();
  const [text, setText] = useState('');
  const [loud, setLoud] = useState(false);
  useEffect(() => { reading ??= take(); void reading.then((s) => { set(s ?? null); setText(s?.text ?? ''); }, () => set(null)).finally(() => { reading = undefined; }); }, []);
  if (got === undefined) return <p className="fine">Abrindo</p>;
  if (!got) return <><PageTitle icon="nota" title="Compartilhar" /><Empty icon="nota">Em outro app, toque em Compartilhar e escolha o pearl.</Empty></>;
  const link = findLink(text), photo = photoOk(got.photo) ? got.photo : undefined, ready = !!(text.trim() || photo);
  const note = () => { store.run((_, c) => [{ ...newNote(c, text.trim()), ...(photo ? { image: photo } : {}) }], 'Guardado em Anotações'); go('/notas', { replace: true }); };
  const wish = () => { const id = saveLink(store, text); go('/wishlist', { replace: true }); if (id) ui.wish(id); };
  const send = () => { us.put('post', { text: text.trim() || undefined, link, photo: photo ? us.addPhoto(photo) : undefined, important: loud || undefined }); store.say('Foi para o us'); go('/us', { replace: true }); };
  return (
    <>
      <PageTitle icon="nota" title="Guardar onde?" />
      <Card><div className="stack">
        {photo && <img className="shared-photo" src={photo} alt="Foto compartilhada" />}
        {got.photo && !photo && <p className="note">Essa foto não pôde ser guardada.</p>}
        <textarea aria-label="Texto" rows={3} placeholder="Escrever algo junto" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="actions"><Button kind="main" disabled={!ready} onClick={note}>Anotações</Button>{link && <Button onClick={wish}>Wishlist</Button>}{state === 'on' && <Button disabled={!ready} onClick={send}>Mandar para {name}</Button>}</div>
        {state === 'on' && <Toggle label="Avisar no celular" hint={`Só vale ao mandar para ${name}`} on={loud} onChange={setLoud} />}
      </div></Card>
    </>
  );
}
