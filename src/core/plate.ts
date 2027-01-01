import type { Meal, MealTime } from './model';

/** Pratinhos e fundos da comida. Aqui só há contas e nomes; os desenhos estão em ui/plates.ts. */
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

/* ---------- fotos antigas ---------- */
/** Não se tira mais foto da comida (pedido da Júlia). As que já existem continuam aparecendo, com o contorno delas. */
export const CIRCLE = 'M50 3A47 47 0 1 1 50 97A47 47 0 1 1 50 3Z';
export const cutOk = (d: unknown): d is string => typeof d === 'string' && d.length < 8000 && /^M[\d\sMQAZ.-]+Z$/.test(d);
