import { useEffect, useRef, useState } from 'react';
import { askFor, pickCover, type Wanted } from '../core/capas';
import { Icon } from '../ui/kit';
import { findSongs } from './Mandar';

// O que já foi achado fica neste aparelho, para não perguntar de novo. "Não achei" vale por uma semana.
const SHELF = 'capas-1', WEEK = 7 * 86_400_000, MAX = 600;
type Kept = Record<string, [url: string, at: number]>;
let kept: Kept | undefined;
const all = (): Kept => { if (!kept) try { kept = JSON.parse(localStorage.getItem(SHELF) ?? '{}') as Kept; } catch { kept = {}; } return kept; };
const keep = (k: string, url: string) => { const m = all(); m[k] = [url, Date.now()]; const names = Object.keys(m); for (const old of names.slice(0, Math.max(0, names.length - MAX))) delete m[old]; try { localStorage.setItem(SHELF, JSON.stringify(m)); } catch { /* sem espaço: só não guarda */ } };
const nameOf = (w: Wanted) => `${w.kind === 'artist' ? 'face' : w.kind}|${askFor(w).toLowerCase()}`;

// Quatro buscas por vez; a mesma capa pedida em dois lugares é uma busca só.
const asked = new Map<string, Promise<string | undefined>>();
const line: (() => void)[] = [];
let busy = 0;
async function find(w: Wanted): Promise<string | undefined> {
  if (busy >= 4) await new Promise<void>((go) => line.push(go)); else busy++;
  try { const q = askFor(w), url = (w.kind === 'artist' ? pickCover(w, await findSongs(q, 'artist').catch(() => [])) : undefined) ?? pickCover(w, await findSongs(q)); keep(nameOf(w), url ?? ''); return url; } catch { asked.delete(nameOf(w)); return undefined; } finally { const next = line.shift(); if (next) next(); else busy--; }
}
function coverOf(w: Wanted): Promise<string | undefined> {
  const k = nameOf(w), had = all()[k];
  if (had && (had[0] || Date.now() - had[1] < WEEK)) return Promise.resolve(had[0] || undefined);
  if (!asked.has(k)) asked.set(k, find(w));
  return asked.get(k)!;
}

function Art({ cover, want }: { cover?: string; want: Wanted }) {
  const [other, setOther] = useState(() => all()[nameOf(want)]?.[0] || undefined);
  const [failed, setFailed] = useState(!cover);
  const shown = useRef(false);
  useEffect(() => {
    if (other) return;
    let on = true;
    // As duas correm juntas: o arquivo de capas é lento, e a achada na busca fica guardada para a próxima vez.
    void coverOf(want).then((u) => { if (on && u && !shown.current) setOther(u); });
    return () => { on = false; };
  }, [failed]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = other ?? (failed ? undefined : cover);
  return <span className="us-pic"><Icon name="musica" />{src && <img key={src} src={src} alt="" decoding="async" referrerPolicy="no-referrer" onLoad={() => { shown.current = true; }} onError={(e) => { if (src === cover) setFailed(true); else e.currentTarget.hidden = true; }} />}</span>;
}
/** Endereço da versão maior de uma capa do Spotify. */
export const larger = (u: string) => u.replace('/ab67616d00001e02', '/ab67616d0000b273').replace('/ab67616100005174', '/ab6761610000e5eb');
/** A capa de uma música, álbum ou artista: a que veio junto ou a do Spotify, a que chegar antes. */
export const Capa = ({ cover, want }: { cover?: string; want: Wanted }) => <Art key={`${nameOf(want)}|${cover ?? ''}`} cover={cover} want={want} />;
/** A foto do artista, para usar como fundo. Sem foto, nada. */
export function useFace(artist?: string): string | undefined {
  const [got, set] = useState<[string, string | undefined]>();
  const want: Wanted = { kind: 'artist', title: '', artist: artist ?? '' };
  useEffect(() => { let on = true; if (artist) void coverOf(want).then((u) => on && set([artist, u && larger(u)])); return () => { on = false; }; }, [artist]); // eslint-disable-line react-hooks/exhaustive-deps
  return artist && got?.[0] === artist ? got[1] : artist ? (all()[nameOf(want)]?.[0] || undefined) && larger(all()[nameOf(want)][0]) : undefined;
}
