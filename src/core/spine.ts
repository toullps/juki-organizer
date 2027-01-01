/** A lombada de cada coisa: as cores saem da própria capa e o nome é dividido em linhas para caber inteiro. */
export type RGB = [number, number, number];
export interface Cloth { base: string; ink: string; trim: string }
const lum = ([r, g, b]: RGB) => { const f = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a: RGB, b: RGB) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const far = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const css = (c: RGB) => `rgb(${c.join(' ')})`;
const WHITE: RGB = [255, 255, 255], DARK: RGB = [33, 27, 29];

/** As cores que mais aparecem, sem repetir parecidas. O lado esquerdo pesa mais, porque é onde a lombada continua a capa. */
export function colorsOf(px: ArrayLike<number>, width: number): RGB[] {
  const bins = new Map<number, { n: number; sum: RGB }>();
  for (let i = 0; i + 3 < px.length; i += 4) {
    const c: RGB = [px[i], px[i + 1], px[i + 2]], k = ((c[0] >> 5) << 6) | ((c[1] >> 5) << 3) | (c[2] >> 5);
    const vivid = (Math.max(...c) - Math.min(...c)) / 255, w = (0.4 + vivid) * ((i / 4) % width < width / 4 ? 1.7 : 1);
    const b = bins.get(k) ?? { n: 0, sum: [0, 0, 0] as RGB };
    b.n += w; b.sum = b.sum.map((v, j) => v + c[j] * w) as RGB; bins.set(k, b);
  }
  const out: RGB[] = [];
  for (const b of [...bins.values()].sort((x, y) => y.n - x.n)) { const c = b.sum.map((v) => Math.round(v / b.n)) as RGB; if (out.every((o) => far(o, c) > 60)) out.push(c); if (out.length === 5) break; }
  return out;
}
/** `turn` é qual das cores da capa virou o pano. A letra sempre tem contraste de leitura. */
export function clothOf(colors: RGB[], turn = 0): Cloth | undefined {
  if (!colors.length) return undefined;
  // Uma versão mais escura e uma mais clara garantem outras opções até em capa de uma cor só.
  const mix = (to: RGB, k: number) => colors[0].map((v, i) => Math.round(v + (to[i] - v) * k)) as RGB, all = [...colors, mix(DARK, 0.5), mix(WHITE, 0.6)];
  const base = all[turn % all.length], rest = colors.filter((c) => c !== base);
  const plain = contrast(WHITE, base) >= contrast(DARK, base) ? WHITE : DARK;
  const trim = [...rest].sort((a, b) => contrast(b, base) - contrast(a, base))[0];
  const ink = rest.find((c) => contrast(c, base) >= 5) ?? plain;
  return { base: css(base), ink: css(ink), trim: css(trim && contrast(trim, base) >= 1.6 ? trim : plain) };
}

/** Largura aproximada de um texto, em letras médias. Coreano, japonês e chinês ocupam quase o dobro. */
const wide = (t: string) => { let n = 0; for (const c of t) n += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c) ? 1.75 : /[mwMW@%]/.test(c) ? 1.5 : /[iljtfr.,:;'!| ]/.test(c) ? 0.62 : 1; return n; };
/** Divide o nome em linhas de até `room`, o mais iguais possível. Só um nome enorme perde o fim. */
export function spineLines(title: string, room: number, max = 5, size: (t: string) => number = wide): string[] {
  const words = title.trim().split(/\s+/).flatMap((w) => { const out: string[] = []; let part = ''; for (const c of w) { if (part && size(part + c) > room && !/[.,:;!?…)]/.test(c)) { out.push(part); part = ''; } part += c; } return [...out, part]; });
  const fill = (limit: number) => words.reduce<string[]>((ls, w) => { const last = ls.at(-1); if (last !== undefined && size(`${last} ${w}`) <= limit) ls[ls.length - 1] = `${last} ${w}`; else ls.push(w); return ls; }, []);
  let best = fill(room);
  if (best.length > max) return [...best.slice(0, max - 1), `${best[max - 1].slice(0, -1).trimEnd()}…`];
  for (let r = room; r >= Math.max(...words.map(size)); r -= room / 30) { const t = fill(r); if (t.length > best.length) break; best = t; }
  return best;
}
