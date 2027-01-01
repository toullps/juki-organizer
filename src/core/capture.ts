import { addDays, addMonths, isDay, weekday, type Day } from './dates';

const DAYS: Record<string, number> = { domingo: 0, segunda: 1, terça: 2, terca: 2, quarta: 3, quinta: 4, sexta: 5, sábado: 6, sabado: 6 };
const END = '(?=$|[\\s,.;!?])';
/** Entende "pagar luz amanhã às 16h". O que não entende fica no título, nada se perde. */
export function parseCapture(text: string, today: Day): { title: string; date?: Day; endDate?: Day; time?: string } {
  let rest = ` ${text.trim()} `;
  let date: Day | undefined;
  let endDate: Day | undefined;
  let time: string | undefined;
  const take = (re: RegExp, use: (m: RegExpMatchArray) => boolean) => {
    const m = rest.match(re);
    if (m && use(m)) rest = rest.replace(m[0], ' ');
  };
  take(new RegExp(`\\s(?:às|as|à|a)\\s+(\\d{1,2})(?:h|:)(\\d{2})?${END}`, 'i'), setTime);
  if (!time) take(new RegExp(`\\s(\\d{1,2})(?:h(\\d{2})?|:(\\d{2}))${END}`, 'i'), (m) => setTime([m[0], m[1], m[2] ?? m[3]] as unknown as RegExpMatchArray));
  function setTime(m: RegExpMatchArray): boolean {
    const h = Number(m[1]), n = Number(m[2] ?? 0);
    if (h > 23 || n > 59) return false;
    time = `${String(h).padStart(2, '0')}:${String(n).padStart(2, '0')}`;
    return true;
  }
  // "viagem de 17 a 19/01", "do dia 17 ao dia 19", "de 30/01 a 2/02"
  take(new RegExp(`\\s(?:de|do|dos)\\s+(?:dias?\\s+)?(\\d{1,2})(?:/(\\d{1,2}))?\\s+(?:a|até|ao)\\s+(?:o\\s+)?(?:dia\\s+)?(\\d{1,2})(?:/(\\d{1,2}))?${END}`, 'i'), (m) => {
    if (!m[2] && !m[4] && !/dia|do/i.test(m[0])) return false;
    const day = (month: string, d: string) => `${month}-${d.padStart(2, '0')}`;
    const of = (mm: string | undefined, d: string, from: Day) => {
      for (let n = 0; n < 13; n++) {
        const x = day(addMonths(`${from.slice(0, 7)}-01`, n).slice(0, 7), d);
        if (isDay(x) && x >= from && (!mm || Number(x.slice(5, 7)) === Number(mm))) return x;
      }
      return undefined;
    };
    const a = of(m[2] ?? (m[4] && Number(m[1]) <= Number(m[3]) ? m[4] : undefined), m[1], today);
    const b = a && of(m[4], m[3], a);
    if (!a || !b || b === a) return false;
    date = a; endDate = b;
    return true;
  });
  if (!date) take(new RegExp(`\\sdepois de amanhã${END}`, 'i'), () => ((date = addDays(today, 2)), true));
  if (!date) take(new RegExp(`\\samanhã${END}`, 'i'), () => ((date = addDays(today, 1)), true));
  if (!date) take(new RegExp(`\\shoje${END}`, 'i'), () => ((date = today), true));
  if (!date) take(new RegExp(`\\s(?:dia\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?${END}`, 'i'), (m) => {
    const make = (y: number) => `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    let d = make(Number(m[3] ?? today.slice(0, 4)));
    if (!m[3] && d < today) d = make(Number(today.slice(0, 4)) + 1);
    if (!isDay(d)) return false;
    date = d;
    return true;
  });
  if (!date) take(new RegExp(`\\sdia\\s+(\\d{1,2})${END}`, 'i'), (m) => {
    for (let n = 0; n < 12; n++) {
      const d = `${addMonths(`${today.slice(0, 7)}-01`, n).slice(0, 7)}-${m[1].padStart(2, '0')}`;
      if (isDay(d) && d >= today) { date = d; return true; }
    }
    return false;
  });
  const nextDay = (name: string) => { date = addDays(today, (DAYS[name.toLowerCase()] - weekday(today) + 7) % 7 || 7); return true; };
  if (!date) take(new RegExp(`\\s(?:na|no|nesta|neste|próxima|próximo)\\s+(${Object.keys(DAYS).join('|')})(?:-feira)?${END}`, 'i'), (m) => nextDay(m[1]));
  // "aula sexta" vale no fim do texto. "ler a segunda" e "toda sexta" ficam como estão.
  if (!date && !new RegExp(`\\s(?:a|as|o|da|do|de|toda|todo)\\s+(?:${Object.keys(DAYS).join('|')})(?:-feira)?\\s*$`, 'i').test(rest)) take(new RegExp(`\\s(${Object.keys(DAYS).join('|')})(?:-feira)?\\s*$`, 'i'), (m) => nextDay(m[1]));
  const title = rest.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim().replace(/[,;]$/, '');
  if (!title) return { title: text.trim() };
  if (time && !date) date = today;
  return { title, date, time, ...(endDate ? { endDate } : {}) };
}
