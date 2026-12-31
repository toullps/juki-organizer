import { all, get, settingsOf, type CalEvent, type Db, type Task } from './model';

/** Cor da agenda: uma por área da vida, mais projetos e dinheiro. O número é o tom das etiquetas (--t0 a --t8). */
export const PROJECTS = 'Projetos', MONEY = 'Finanças', NONE = 'Outros';
const TONES: Record<string, number> = { Projetos: 0, Trabalho: 1, Casa: 2, Finanças: 3, Pessoal: 4, Outros: 5, 'Bem-estar': 6, Lazer: 7, Relacionamentos: 8, 'K-pop': 9 };
export const TONE_NAMES = ['Rosa', 'Azul', 'Verde', 'Amarelo', 'Lilás', 'Cinza', 'Pêssego', 'Água', 'Malva', 'Índigo'];
export function toneOf(db: Db, name: string): number {
  const own = settingsOf(db).tones?.[name] ?? TONES[name];
  return own ?? [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 9;
}
/** Palpite pelo título, só para a cor. A área escolhida pela pessoa vale sempre mais. */
const HINTS: [string, RegExp][] = [
  ['Trabalho', /\b(reuni|relat[oó]rio|trabalho|cliente|chefe|plant[aã]o)/i],
  ['Finanças', /\b(pagar|conta de|boleto|fatura|banco|imposto|aluguel)/i],
  ['Bem-estar', /\b(dentista|m[eé]dic|consulta|exame|terapia|psic|treino|academia|skincare|cabelo|unha|vacina|descans)/i],
  ['Relacionamentos', /\b(anivers[aá]rio|amig[ao]|fam[ií]lia|namorad|casamento|visita)/i],
  ['Lazer', /\b(cinema|filme|s[eé]rie|show|jogo|jogar|passeio|festa|parque|praia|viagem|f[eé]rias)/i],
  ['Casa', /\b(roupa|lavar|limpar|limpeza|lou[cç]a|lixo|mercado|feira|gaveta|arm[aá]rio|cama|cozinha|banheiro|quarto|ra[cç][aã]o|faxina|varrer|casa(?![a-z]))/i],
];

export function guessArea(db: Db, title: string): string | undefined {
  const areas = settingsOf(db).areas;
  return HINTS.find(([area, re]) => areas.includes(area) && re.test(title.normalize('NFC')))?.[0];
}
export function categoryOf(db: Db, r: Task | CalEvent): string {
  if (r.area) return r.area;
  if (r.kind === 'task' && get(db, 'project', r.projectId)) return PROJECTS;
  return guessArea(db, r.title) ?? (r.kind === 'event' && settingsOf(db).areas.includes('Pessoal') ? 'Pessoal' : NONE);
}
export const usedAreas = (db: Db) => [...new Set([...settingsOf(db).areas, ...[...all(db, 'task'), ...all(db, 'event')].flatMap((t) => (t.area ? [t.area] : []))])];
