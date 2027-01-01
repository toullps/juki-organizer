import type { Meal, MealTime } from './model';

/** Pratinhos, fundos e recorte das fotos de comida. Aqui só há contas e nomes; os desenhos estão em ui/plates.ts. */
export type PlateId = 'redondo' | 'coracao' | 'flor' | 'nuvem' | 'gatinho' | 'quadrado' | 'morcego' | 'caixao';
export type SceneId = 'rosa' | 'azul' | 'lilas' | 'creme' | 'xadrez' | 'bolinhas';
/** Júlia pediu pratos simples: uma forma lisa, uma borda fina e fundo de uma cor só. */
export const PLATES: [PlateId, string][] = [['redondo', 'redondo'], ['coracao', 'coração'], ['flor', 'flor'], ['nuvem', 'nuvem'], ['gatinho', 'gatinho'], ['quadrado', 'quadradinho']];
export const SCENES: [SceneId, string][] = [['rosa', 'rosa'], ['azul', 'azul'], ['lilas', 'lilás'], ['creme', 'creme'], ['xadrez', 'xadrez clarinho'], ['bolinhas', 'bolinhas clarinhas']];
/** A conta gótica tem as mesmas ideias nas cores dela, com duas formas próprias. */
export const GOTH_PLATES: [PlateId, string][] = [['redondo', 'redondo'], ['coracao', 'coração'], ['morcego', 'morcego'], ['caixao', 'caixão'], ['flor', 'flor'], ['quadrado', 'quadradinho']];
export const GOTH_SCENES: [SceneId, string][] = [['rosa', 'vinho'], ['azul', 'cinza'], ['lilas', 'roxo'], ['creme', 'preto'], ['xadrez', 'xadrez escuro'], ['bolinhas', 'bolinhas escuras']];
const OWN: Record<MealTime, [PlateId, SceneId]> = { morning: ['redondo', 'creme'], lunch: ['redondo', 'azul'], snack: ['coracao', 'rosa'], dinner: ['redondo', 'lilas'] };
const GOTH: Record<MealTime, [PlateId, SceneId]> = { morning: ['redondo', 'creme'], lunch: ['redondo', 'azul'], snack: ['coracao', 'rosa'], dinner: ['redondo', 'lilas'] };
/** O que a pessoa escolheu, ou o par de cada refeição. */
export function plateOf(at: MealTime, goth: boolean, m?: Pick<Meal, 'plate' | 'scene'>): { plate: PlateId; scene: SceneId } {
  const [plate, scene] = (goth ? GOTH : OWN)[at], has = (l: [string, string][], id?: string) => l.some(([x]) => x === id);
  return { plate: has([...PLATES, ...GOTH_PLATES], m?.plate) ? m!.plate as PlateId : plate, scene: has([...SCENES, ...GOTH_SCENES], m?.scene) ? m!.scene as SceneId : scene };
}

/* ---------- que desenho combina com o nome ---------- */
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const WORDS = [
  ['cafe', /\b(cafe|cappuccino|capuccino|cha|mate|expresso|achocolatado|nescau)\b/], ['leite', /\b(leite|vitamina|bebida lactea|whey)\b/], ['suco', /\b(sucos?|refrigerante|refri|coca|guarana|limonada|caldo de cana|smoothie|cerveja|vinho|drink)\b/],
  ['pao', /\b(pa(o|es)|torradas?|misto|sanduiche|lanche natural|tapioca|cuscuz|bisnaguinha)\b/], ['ovo', /\b(ovos?|omelete)\b/], ['feijao', /\b(feij(ao|oes|oada)|lentilha|grao|ervilha)\b/], ['arroz', /\b(arroz|risoto|quinoa|farofa|aveia|granola|cereal|mingau|acai)\b/],
  ['salada', /\b(saladas?|alface|rucula|couve|brocolis|espinafre|legumes|verduras?|agriao|repolho|pepino)\b/], ['frango', /\b(frango|coxinhas?|galinha|peru|nuggets?|coxa)\b/], ['peixe', /\b(peixe|salmao|atum|tilapia|sardinha|camarao|merluza|bacalhau)\b/],
  ['hamburguer', /\b(hamburguer|burger|x-?(salada|burguer|tudo|bacon)|big mac)\b/], ['pizza', /\b(pizza|esfihas?)\b/], ['massa', /\b(macarrao|macarronada|massa|lasanha|espaguete|nhoque|lamen|miojo|yakisoba)\b/], ['sushi', /\b(sushi|temaki|sashimi|gimbap|kimbap|japonesa)\b/],
  ['batata', /\b(batatas?|mandioca|aipim|pure|chips|salgadinho)\b/], ['carne', /\b(carnes?|bife|churrasco|picanha|porco|lombo|linguica|bacon|presunto|strogonoff|estrogonofe|almondegas?|contrafile)\b/], ['sopa', /\b(sopas?|caldo|canja|creme de)\b/],
  ['iogurte', /\b(iogurte|danone|danoninho|coalhada|pudim|gelatina|mousse)\b/], ['queijo', /\b(queijos?|requeijao|mussarela|ricota|muzarela)\b/], ['chocolate', /\b(chocolates?|nutella|brigadeiro|bombom|kitkat|bis)\b/], ['bolo', /\b(bolos?|torta|panetone|cupcake|cheesecake|brownie)\b/], ['sorvete', /\b(sorvetes?|picole|milkshake)\b/], ['biscoito', /\b(biscoitos?|bolachas?|cookies?|rosquinha|club social)\b/],
  ['morango', /\b(morangos?|framboesa|amora|cereja)\b/], ['banana', /\bbananas?\b/], ['maca', /\b(macas?|pera|pessego|goiaba|frutas?)\b/], ['uva', /\b(uvas?|mirtilo|jabuticaba)\b/], ['laranja', /\b(laranja|mexerica|tangerina|limao|manga|mamao|melao|abacaxi)\b/], ['cenoura', /\b(cenoura|beterraba|abobora)\b/],
] as const;
export type DoodleId = typeof WORDS[number][0] | 'prato';
/** A primeira palavra manda: em "bolo de banana", é bolo. */
export function doodleOf(name: string): DoodleId {
  const t = plain(name);
  let best: DoodleId = 'prato', at = Infinity;
  for (const [id, re] of WORDS) { const i = t.search(re); if (i >= 0 && i < at) { at = i; best = id; } }
  return best;
}

/* ---------- recorte ---------- */
/** O contorno vai como desenho, e a foto como JPG: bem menor do que um PNG transparente. */
export const CIRCLE = 'M50 3A47 47 0 1 1 50 97A47 47 0 1 1 50 3Z';
export const cutOk = (d: unknown): d is string => typeof d === 'string' && d.length < 8000 && /^M[\d\sMQAZ.-]+Z$/.test(d);
type Pt = [number, number];

/** Tira pedacinhos soltos e fecha buracos no meio da comida. Devolve quanto da imagem sobrou, de 0 a 1. */
export function tidy(mask: Float32Array, n: number): number {
  const mark = new Int32Array(n * n), sizes = [0], stack: number[] = [];
  const flood = (from: number, id: number, inside: boolean) => {
    let size = 0;
    stack.push(from); mark[from] = id;
    while (stack.length) {
      const i = stack.pop()!, x = i % n;
      size++;
      for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) if (j >= 0 && j < n * n && !mark[j] && mask[j] >= 0.5 === inside) { mark[j] = id; stack.push(j); }
    }
    return size;
  };
  for (let i = 0; i < n * n; i++) if (mask[i] >= 0.5 && !mark[i]) { const id = sizes.length; sizes.push(0); sizes[id] = flood(i, id, true); }
  const most = Math.max(...sizes), keep = sizes.map((s) => s > 0 && s >= most * 0.08);
  for (let i = 0; i < n * n; i++) if (mask[i] >= 0.5 && !keep[mark[i]]) mask[i] = 0;
  // O que não alcança a borda é buraco.
  mark.fill(0);
  for (let k = 0; k < n; k++) for (const i of [k, (n - 1) * n + k, k * n, k * n + n - 1]) if (mask[i] < 0.5 && !mark[i]) flood(i, 1, false);
  let area = 0;
  for (let i = 0; i < n * n; i++) { if (mask[i] < 0.5 && !mark[i]) mask[i] = 1; if (mask[i] >= 0.5) area++; }
  return area / (n * n);
}
const blur = (a: Float32Array, n: number): Float32Array => {
  const pass = (src: Float32Array, step: number, other: number) => { const out = new Float32Array(src.length); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -2; k <= 2; k++) s += src[j * other + Math.min(n - 1, Math.max(0, i + k)) * step]; out[j * other + i * step] = s / 5; } return out; };
  return pass(pass(a, 1, n), n, 1);
};
/** Contorno da máscara, em pontos de 0 a 1. */
export function outline(mask: Float32Array, n: number): Pt[][] {
  const soft = blur(mask, n), at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : soft[y * n + x]);
  const next = new Map<string, string>(), spot = new Map<string, Pt>();
  const edge = (x: number, y: number, down: boolean): string => {
    const key = `${x},${y},${down ? 1 : 0}`;
    if (!spot.has(key)) { const a = at(x, y), b = down ? at(x, y + 1) : at(x + 1, y), t = (0.5 - a) / (b - a || 1); spot.set(key, [(x + (down ? 0 : t) + 0.5) / n, (y + (down ? t : 0) + 0.5) / n]); }
    return key;
  };
  for (let y = -1; y < n; y++) for (let x = -1; x < n; x++) {
    const code = (at(x, y) >= 0.5 ? 8 : 0) | (at(x + 1, y) >= 0.5 ? 4 : 0) | (at(x + 1, y + 1) >= 0.5 ? 2 : 0) | (at(x, y + 1) >= 0.5 ? 1 : 0);
    if (!code || code === 15) continue;
    const T = () => edge(x, y, false), B = () => edge(x, y + 1, false), L = () => edge(x, y, true), R = () => edge(x + 1, y, true), go = (a: string, b: string) => next.set(a, b);
    // Sempre com a comida do mesmo lado, para as pontas se encontrarem.
    if (code === 1) go(L(), B()); else if (code === 2) go(B(), R()); else if (code === 3) go(L(), R()); else if (code === 4) go(R(), T()); else if (code === 5) { go(L(), B()); go(R(), T()); } else if (code === 6) go(B(), T()); else if (code === 7) go(L(), T());
    else if (code === 8) go(T(), L()); else if (code === 9) go(T(), B()); else if (code === 10) { go(T(), L()); go(B(), R()); } else if (code === 11) go(T(), R()); else if (code === 12) go(R(), L()); else if (code === 13) go(R(), B()); else go(B(), L());
  }
  const loops: Pt[][] = [];
  while (next.size) {
    const first = next.keys().next().value!, loop: Pt[] = [];
    for (let k: string | undefined = first; k !== undefined && next.has(k);) { loop.push(spot.get(k)!); const to: string = next.get(k)!; next.delete(k); k = to; }
    if (loop.length > 8) loops.push(loop);
  }
  return loops.sort((a, b) => b.length - a.length).slice(0, 12);
}
/** Menos pontos, mesma forma (Douglas-Peucker). */
function simple(p: Pt[], eps: number): Pt[] {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length), todo: Pt[] = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (todo.length) {
    const [a, b] = todo.pop()!, dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], len = Math.hypot(dx, dy);
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / len : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > far) { far = d; at = i; } }
    if (far > eps) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
/** Curvas suaves, em uma folha de 100 por 100. */
export function toPath(loops: Pt[][]): string {
  const f = (v: number) => String(Math.round(v * 10) / 10), mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return loops.flatMap((l) => { const p = simple(l, 0.35); if (p.length < 4) return []; const s = mid(p[p.length - 1], p[0]); return [`M${f(s[0])} ${f(s[1])}${p.map((q, i) => { const e = mid(q, p[(i + 1) % p.length]); return `Q${f(q[0])} ${f(q[1])} ${f(e[0])} ${f(e[1])}`; }).join('')}Z`]; }).join('');
}
/** O quadrado que abraça a comida, em pixels da foto, e o contorno já dentro dele. */
export function frame(loops: Pt[][], w: number, h: number): { x: number; y: number; side: number; cut: string } {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (const l of loops) for (const [a, b] of l) { x0 = Math.min(x0, a * w); x1 = Math.max(x1, a * w); y0 = Math.min(y0, b * h); y1 = Math.max(y1, b * h); }
  const side = Math.max(1, Math.max(x1 - x0, y1 - y0) * 1.04), x = (x0 + x1 - side) / 2, y = (y0 + y1 - side) / 2;
  return { x, y, side, cut: toPath(loops.map((l) => l.map(([a, b]): Pt => [((a * w - x) / side) * 100, ((b * h - y) / side) * 100]))) };
}
