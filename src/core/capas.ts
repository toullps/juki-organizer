/** Escolhe a capa certa entre os resultados da busca. Na dúvida, nenhuma: capa errada é pior que nenhuma. */
export interface Found { type: 'track' | 'album' | 'artist'; title: string; artist: string; image?: string }
export interface Wanted { kind: 'song' | 'album' | 'artist'; title: string; artist: string }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const FOREIGN = /[^\u0000-\u024f]/;
/** Sem participações nem versões, que cada serviço escreve de um jeito. */
export const bare = (s: string) => s.replace(/\s*[([](?:feat|ft|with|prod)\b[^)\]]*[)\]]/gi, '').replace(/\s+(?:feat|ft)\.? .*$/i, '').trim();
export const askFor = (w: Wanted) => (w.kind === 'artist' ? w.artist : `${bare(w.title)} ${bare(w.artist)}`).slice(0, 120);
export function pickCover(w: Wanted, list: Found[]): string | undefined {
  const artists = [bare(w.artist), ...bare(w.artist).split(/, | & | x /i)].map(plain).filter(Boolean), title = plain(bare(w.title));
  const by = (f: Found) => f.artist.split(', ').some((a) => artists.includes(plain(a))), named = (f: Found) => !!title && plain(bare(f.title)) === title;
  const pics = list.filter((f) => f.image), of = pics.filter((f) => f.type === (w.kind === 'song' ? 'track' : 'album'));
  // A foto do artista; sem ela, a capa de algo dele.
  const face = pics.filter((f) => f.type === 'artist');
  if (w.kind === 'artist' && face.length) return (face.find((f) => plain(f.title) === plain(w.artist)) ?? face.find(by) ?? (FOREIGN.test(w.artist) ? face[0] : undefined))?.image;
  if (w.kind === 'artist') return (of.find(by) ?? pics.find(by))?.image;
  // O nome do artista pode vir em outro alfabeto; aí o título igual basta, porque a busca já levou o artista.
  return (of.find((f) => by(f) && named(f)) ?? pics.find((f) => by(f) && named(f)) ?? of.find((f) => named(f) && (FOREIGN.test(w.artist) || FOREIGN.test(f.artist))) ?? (FOREIGN.test(w.title) ? of.find(by) : undefined))?.image;
}
