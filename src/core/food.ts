/** Proteína, carboidrato, gordura e fibra em g, sódio em mg, sempre em 100 g ou 100 mL. null é valor que ninguém informou, não zero. */
export type Per = (number | null)[];
export const NUTRI: [string, string][] = [['Proteína', 'g'], ['Carboidrato', 'g'], ['Gordura', 'g'], ['Fibra', 'g'], ['Sódio', 'mg']];
export type TacoRow = [string, number, ...Per];
/** Uma comida com os valores em 100 g ou 100 mL. */
export interface Food { name: string; kcal: number; per?: Per; /** Uma porção, como está no rótulo. */ serving?: number; from: 'taco' | 'off' }
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SKIP = new Set(['de', 'da', 'do', 'com', 'sem', 'e', 'o', 'a', 'um', 'uma']);
const wordsOf = (q: string) => plain(q).split(/[^a-z0-9]+/).filter((w) => w && !SKIP.has(w)).map((w) => (w.length > 3 ? w.replace(/(?:s|es)$/, '') : w));
/** Todas as palavras precisam aparecer no nome, no começo de alguma palavra. O que começa com a primeira vem antes. */
export function findFood(list: TacoRow[], q: string, max = 8): Food[] {
  const words = wordsOf(q);
  if (!words.length || words.join('').length < 2) return [];
  const out: { f: Food; rank: number }[] = [];
  for (const [name, kcal, ...per] of list) {
    const parts = plain(name).split(/[^a-z0-9]+/);
    if (!words.every((w) => parts.some((p) => p.startsWith(w)))) continue;
    const exact = parts[0] === words[0] || parts[0].replace(/s$/, '') === words[0];
    out.push({ f: { name, kcal, per, from: 'taco' }, rank: (exact ? 0 : parts[0].startsWith(words[0]) ? 20 : 40) + (parts.some((p) => /^(cozid|grelhad|assad)/.test(p)) ? 0 : 1) + (parts.some((p) => /^cru[as]?$/.test(p)) ? 3 : 0) });
  }
  return out.sort((a, b) => a.rank - b.rank || a.f.name.length - b.f.name.length).slice(0, max).map((x) => x.f);
}
export const kcalOf = (f: Food, amount: number): number => Math.round((f.kcal * amount) / 100);
/** Os valores na quantidade que a pessoa comeu. */
export const nutriOf = (per: Per, amount: number): Per => NUTRI.map((_, i) => (per[i] == null ? null : (per[i]! * amount) / 100));
/** "12,5 g", "180 mg". Menos de 10 g com uma casa. */
export const nutriText = (n: number, unit: string): string => `${(unit === 'g' && n < 10 ? Math.round(n * 10) / 10 : Math.round(n)).toLocaleString('pt-BR')} ${unit}`;
/** Número de um campo: "150", "1,5". */
export const amountOf = (t: string, most = 5000): number | undefined => { const s = t.trim().replace(',', '.'); const n = Number(s); return s && n > 0 && n <= most ? n : undefined; };

/* ---------- Open Food Facts ---------- */
const num = (v: unknown): number | undefined => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined; };
/** O que dá para aproveitar de um produto. Sem nome ou sem calorias plausíveis, nada: é melhor do que um número errado. */
export function readProduct(p: unknown): Food | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const r = p as Record<string, unknown>, n = (r.nutriments ?? {}) as Record<string, unknown>, kj = num(n['energy-kj_100g']) ?? num(n.energy_100g);
  const kcal = num(n['energy-kcal_100g']) ?? (kj === undefined ? undefined : kj / 4.184);
  const title = [r.product_name_pt, r.product_name].find((x): x is string => typeof x === 'string' && !!x.trim())?.trim();
  if (!title || kcal === undefined || kcal > 930) return undefined;
  const brand = (Array.isArray(r.brands) ? String(r.brands[0] ?? '') : typeof r.brands === 'string' ? r.brands.split(',')[0] : '').trim(), serving = num(r.serving_quantity);
  // No Open Food Facts o sódio vem em g. Mais de 100 g em 100 g é erro de quem preencheu.
  const per: Per = ['proteins', 'carbohydrates', 'fat', 'fiber', 'sodium'].map((k) => { const v = num(n[`${k}_100g`]); return v === undefined || v > 100 ? null : k === 'sodium' ? Math.round(v * 1000) : Math.round(v * 10) / 10; });
  return { name: (brand && !plain(title).includes(plain(brand)) ? `${title}, ${brand}` : title).slice(0, 120), kcal: Math.round(kcal), from: 'off', ...(per.some((v) => v !== null) ? { per } : {}), ...(serving && serving <= 2000 ? { serving } : {}) };
}
/** Confere o dígito final, para não buscar um código lido pela metade. */
export function goodCode(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = [...code].map(Number), last = d.pop()!;
  return (10 - (d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0) % 10)) % 10 === last;
}
