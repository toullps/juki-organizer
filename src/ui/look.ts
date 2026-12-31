/** Guarda o último visual, para a tela de abertura já nascer nas cores certas. */
const KEY = 'juki2027:visual';
type Look = { theme: string; palette: string; charm: string };
export const remember = (l: Look) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* sem armazenamento */ } };
export function recall() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Look | null;
    if (l) Object.assign(document.documentElement.dataset, { theme: l.theme, palette: l.palette, charm: l.charm });
  } catch { /* sem armazenamento */ }
}
