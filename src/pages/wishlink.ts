import * as A from '../core/actions';
import { fillWish, findLink, readPage, restUntil, sameLink, storeName, titleFromLink, type PageInfo } from '../core/link';
import { twin } from '../core/library';
import { get, settingsOf } from '../core/model';
import type { Store } from '../app/store';
import { shrink } from '../ui/photos';

const api = (u: string, img = false) => fetch(`/api/link?${img ? 'img=1&' : ''}u=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(30_000) });

/** Guarda na hora e completa depois: se a loja demorar ou bloquear, o desejo já está salvo. */
export function saveLink(store: Store, text: string, category?: string, html?: string): string | undefined {
  const link = findLink(text);
  if (!link) return undefined;
  const old = sameLink(store.db, link);
  if (old) { if (html) void pullInfo(store, old.id, titleFromLink(link) ?? `Item da ${storeName(link)}`, html); else store.say('Esse você já tinha guardado'); return old.id; }
  const auto = titleFromLink(link) ?? `Item da ${storeName(link)}`;
  const [made] = store.run((d, c) => [A.newWish(c, auto, { link, category, restUntil: restUntil(c.today, settingsOf(d).rest) })]);
  void pullInfo(store, made.id, auto, html);
  return made.id;
}
/** `auto` é o nome provisório: só ele pode ser trocado pelo nome da loja. */
export async function pullInfo(store: Store, id: string, auto?: string, html?: string): Promise<void> {
  const link = get(store.db, 'wish', id)?.link;
  if (!link) return;
  store.say('Guardado. Procurando nome, foto e preço');
  let info: PageInfo & { photo?: string; read?: boolean } = {};
  try {
    if (html) info = readPage(html, link);
    if (!info.title) {
      const r = await api(link);
      if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) throw new Error();
      info = await r.json();
    }
    if (info.image) try {
      const pic = await api(info.image, true);
      if (pic.ok) info.photo = await shrink(new File([await pic.blob()], 'foto'), 640);
    } catch { /* fica sem foto */ }
  } catch { store.say(navigator.onLine ? 'Não consegui ler essa loja agora. O link ficou guardado.' : 'Sem conexão. O link ficou guardado, e dá para puxar os dados depois.'); return; }
  const w = get(store.db, 'wish', id);
  if (!w || w.link !== link) return;
  const found = fillWish(w, info, auto);
  store.run((d) => [{ ...w, ...found }, ...(found.title || found.image ? twin(d, w, { ...(found.title ? { title: found.title } : {}), ...(found.image ? { image: found.image } : {}) }) : [])]);
  const got = [found.title && 'nome', found.image && 'foto', (found.cents || found.abroad) && 'preço'].filter(Boolean) as string[];
  const missing = [!w.image && !found.image && 'foto', !w.cents && !found.cents && !found.abroad && 'preço'].filter(Boolean) as string[];
  store.say(info.read === false ? 'Essa loja não deixa ler a página. Complete o que faltar.'
    : `${got.length ? `Preenchi ${got.join(', ')}. ` : ''}${missing.length ? `Não achei ${missing.join(' nem ')}.` : 'Confira se está certo.'}`);
}
/** Só o nome da página, para um link guardado em um projeto. */
export async function pageTitle(link: string): Promise<string | undefined> {
  try {
    const r = await api(link);
    if (!r.ok || !/json/.test(r.headers.get('content-type') ?? '')) return undefined;
    return ((await r.json()) as PageInfo).title?.trim().slice(0, 200) || undefined;
  } catch { return undefined; }
}
