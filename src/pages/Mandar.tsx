import { useEffect, useRef, useState, type ReactNode } from 'react';
import { findLink } from '../core/link';
import { makeCtx } from '../core/actions';
import type { Wanted } from '../core/capas';
import type { Media, Wish } from '../core/model';
import { photoOk } from '../core/photo';
import { keep, keptId, type UsCard } from '../core/us';
import { useDb, useStore, type Store } from '../app/store';
import { useUs, useUsPhoto } from '../app/us';
import { cloud } from '../data/cloud';
import { Button, Field, Icon, Sheet, Toggle, type IconName } from '../ui/kit';
import { shrink } from '../ui/photos';
import { Capa } from './Capa';

export interface Song { type: 'track' | 'album' | 'artist'; title: string; artist: string; image?: string; link: string }
const ICON: Record<UsCard['type'], IconName> = { media: 'biblioteca', wish: 'desejo', event: 'agenda', kpop: 'musica', music: 'musica', win: 'pontos' };
const NAMES: Record<UsCard['type'], string> = { media: 'Da biblioteca', wish: 'Um desejo', event: 'Compromisso', kpop: 'K-pop', music: 'Música', win: 'Conquista' };
/** Capa de fora do app: só a do Spotify. */
export const coverUrl = (u?: string) => (u && /^https:\/\/(i\.scdn\.co|image-cdn-[a-z]+\.spotifycdn\.com)\//.test(u) ? u : undefined);

export const artistOf = (c: UsCard) => (c.copy as { creator?: string } | undefined)?.creator ?? c.sub?.split(' · ')[1] ?? '';
/** O que procurar quando a música chegou sem capa, como as mandadas pelo coração. */
export const wantOf = (c: UsCard): Wanted => ({ kind: c.sub?.startsWith('Álbum') ? 'album' : 'song', title: c.title, artist: artistOf(c) });

export function CardView({ card, photo, local, children }: { card: UsCard; photo?: string; local?: string; children?: ReactNode }) {
  const got = useUsPhoto(local ? undefined : photo), src = local ?? got ?? coverUrl(card.cover);
  const spotify = card.type === 'music' && /^https:\/\/open\.spotify\.com\//.test(card.link ?? '');
  return <div className="us-card">{src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : card.type === 'music' && !photo ? <span className="us-art" aria-hidden="true"><Capa want={wantOf(card)} /></span> : <span className="us-pic" aria-hidden="true"><Icon name={ICON[card.type]} scale={2.6} /></span>}
    <div><small>{NAMES[card.type]}</small><b>{card.title}</b>{card.sub && <span>{card.sub}</span>}
      {(card.link || children) && <div className="us-links">{card.link && <a href={card.link} target="_blank" rel="noreferrer noopener">{spotify ? 'Ouvir no Spotify' : 'Abrir'}</a>}{children}</div>}</div></div>;
}

/** Botão "Mandar". Só existe para contas ligadas, e mostra antes o que vai junto. */
export function Mandar({ card, image, note, label = 'Mandar', small }: { card: (note: boolean) => UsCard; image?: string; /** Nome da anotação pessoal, que nunca vai sozinha. */ note?: string; label?: string; small?: boolean }) {
  const { state, name, us } = useUs();
  const store = useStore();
  const [open, set] = useState(false);
  const [text, setText] = useState('');
  const [withNote, setNote] = useState(false);
  const [pin, setPin] = useState(false);
  const [important, setImportant] = useState(false);
  if (state !== 'on') return null;
  const pic = photoOk(image) ? image : undefined;
  const send = () => {
    us.put('post', { card: card(withNote), text: text.trim() || undefined, photo: pic ? us.addPhoto(pic) : undefined, pin: pin || undefined, important: important || undefined });
    store.say('Foi para o us');
    set(false); setText(''); setNote(false); setPin(false); setImportant(false);
  };
  return <><Button kind={small ? 'text' : 'plain'} className={small ? 'mini' : ''} onClick={() => set(true)}>{label}</Button>
    {open && <Sheet title={`Mandar para ${name}`} onClose={() => set(false)}><div className="stack">
      <CardView card={card(withNote)} local={pic} />
      <Field label="Escrever algo junto">{(x) => <textarea id={x} rows={2} maxLength={2000} placeholder="Opcional" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      {note && <Toggle label={`Levar ${note}`} on={withNote} onChange={setNote} />}
      <Extras pin={pin} setPin={setPin} important={important} setImportant={setImportant} />
      <div className="actions"><Button kind="main" onClick={send}>Enviar</Button><Button kind="text" onClick={() => set(false)}>Cancelar</Button></div>
    </div></Sheet>}</>;
}
export const Extras = ({ pin, setPin, important, setImportant }: { pin: boolean; setPin: (v: boolean) => void; important: boolean; setImportant: (v: boolean) => void }) => <>
  <Toggle label="Deixar na tela Hoje" hint="Um cartão que a outra pessoa pode tirar" on={pin} onChange={setPin} />
  <Toggle label="É importante" hint="Avisa no celular, respeitando o horário de silêncio" on={important} onChange={setImportant} /></>;

/** Guarda uma cópia própria. A capa vem depois, se der. */
export function keepCard(store: Store, id: string, card: UsCard, photo?: string) {
  const rec = keep(makeCtx(), id, card);
  if (!rec) return;
  store.run(() => [rec], card.type === 'event' || card.type === 'kpop' ? 'Guardado, com o horário daqui' : 'Guardado para você');
  void (async () => {
    const url = coverUrl(card.cover);
    const data = photo ? await store.us.photo(photo) : url ? await fetchCover(url) : undefined;
    const old = store.db.get(rec.id);
    if (photoOk(data) && old && !old.deletedAt && (old.kind === 'media' || old.kind === 'wish')) store.run(() => [{ ...old, image: data } as Media | Wish]);
  })().catch(() => undefined);
}
export async function fetchCover(url: string, max = 640): Promise<string | undefined> {
  const r = await fetch(`/api/link?img=1&u=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(20_000) });
  return r.ok ? shrink(new File([await r.blob()], 'capa'), max) : undefined;
}
export function Keep({ id, card, photo }: { id: string; card: UsCard; photo?: string }) {
  const db = useDb();
  const store = useStore();
  const got = db.get(keptId(id));
  if (card.type === 'win') return null;
  return got && !got.deletedAt ? <small>Guardado</small> : <button type="button" className="linkish" onClick={() => keepCard(store, id, card, photo)}>Guardar</button>;
}

export const songCard = (s: Song): UsCard => ({ type: 'music', title: s.title, sub: [s.type === 'album' ? 'Álbum' : 'Música', s.artist].filter(Boolean).join(' · '), link: s.link || undefined, cover: s.image, copy: { shelf: 'music', creator: s.artist || undefined, format: s.type === 'album' ? 'Álbum' : 'Música', link: s.link || undefined } });
export async function findSongs(q: string, only?: 'artist'): Promise<Song[]> {
  const token = (await cloud?.auth.getSession())?.data.session?.access_token;
  const r = await fetch(`/api/musica?q=${encodeURIComponent(q)}${only ? `&de=${only}` : ''}`, { headers: { Authorization: `Bearer ${token ?? ''}` }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) throw new Error('busca');
  return ((await r.json()) as { songs: Song[] }).songs;
}
/** Procura no Spotify pelo nome. Se a busca falhar, o que foi escrito ou colado continua servindo. */
export function MusicPicker({ onPick, onClose }: { onPick: (s: Song) => void; onClose: () => void }) {
  const [q, set] = useState('');
  const [songs, setSongs] = useState<Song[]>();
  const [state, setState] = useState<'idle' | 'busy' | 'fail'>('idle');
  const turn = useRef(0);
  useEffect(() => {
    const text = q.trim(), mine = ++turn.current;
    if (text.length < 2) { setSongs(undefined); setState('idle'); return; }
    const t = window.setTimeout(async () => {
      setState('busy');
      try { const list = await findSongs(text); if (turn.current === mine) { setSongs(list); setState('idle'); } } catch { if (turn.current === mine) { setSongs(undefined); setState('fail'); } }
    }, 450);
    return () => window.clearTimeout(t);
  }, [q]);
  const link = findLink(q);
  const own = (type: Song['type']) => onPick({ type, title: link ? 'Música' : q.trim(), artist: '', link: link ?? '' });
  return <Sheet title="Música ou álbum" onClose={onClose}><div className="stack">
    <input type="search" autoFocus aria-label="Nome da música, do álbum ou link do Spotify" placeholder="Nome, artista ou link do Spotify" value={q} onChange={(e) => set(e.target.value)} />
    <div aria-live="polite">{state === 'busy' && <p className="fine">Procurando</p>}{state === 'fail' && <p className="fine">A busca não respondeu. Dá para usar o que você escreveu.</p>}{songs && !songs.length && state === 'idle' && <p className="fine">Nada com esse nome.</p>}</div>
    {songs && songs.length > 0 && <><ul className="rows us-songs">{songs.map((s) => <li key={s.link} className="row"><button type="button" className="row-main" onClick={() => onPick(s)}>{coverUrl(s.image) ? <img src={coverUrl(s.image)} alt="" referrerPolicy="no-referrer" /> : <Icon name="musica" />}<span><b>{s.title}</b><small>{[s.type === 'album' ? 'Álbum' : 'Música', s.artist].filter(Boolean).join(' · ')}</small></span></button></li>)}</ul><p className="fine">Resultados do Spotify</p></>}
    {q.trim().length > 1 && state !== 'busy' && <div className="actions quiet"><Button kind="text" onClick={() => own('track')}>{link ? 'Usar só o link' : `Usar "${q.trim().slice(0, 40)}" como música`}</Button>{!link && <Button kind="text" onClick={() => own('album')}>como álbum</Button>}</div>}
  </div></Sheet>;
}
