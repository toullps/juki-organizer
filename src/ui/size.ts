/** Tamanho do app no computador. Vale só neste aparelho, porque cada tela é de um jeito. No toque não muda nada. */
export type Size = 'mini' | 'small' | 'medium' | 'big';
export const SIZES: [Size, string][] = [['mini', 'Bem pequeno'], ['small', 'Pequeno'], ['medium', 'Médio'], ['big', 'Grande']];
const KEY = 'juki2027:tamanho';
export function readSize(): Size { try { const v = localStorage.getItem(KEY); return SIZES.some(([s]) => s === v) ? (v as Size) : 'small'; } catch { return 'small'; } }
export function applySize(size: Size = readSize()) { document.documentElement.dataset.size = size; }
export function saveSize(size: Size) { try { localStorage.setItem(KEY, size); } catch { /* sem armazenamento */ } applySize(size); }
