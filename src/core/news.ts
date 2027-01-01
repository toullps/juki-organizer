import { niceTime, relativeDay, type Day } from './dates';
import { DR } from './drs';
import { doneName, listName } from './lists';
import { PROJ } from './projects';
import { LISTS, local, type Data, type UsRow } from './us';

/** O que a outra pessoa acabou de fazer no us, para avisar quem está com o app aberto. */
export interface News { /** Onde aconteceu: a mesma coisa não vira dois avisos. */ key: string; text: string; body?: string; to: string; /** Só uma mexida: não repete a cada letra salva. */ soft?: boolean }

const cut = (t?: string, max = 120) => { const x = t?.replace(/\s+/g, ' ').trim(); return !x ? undefined : x.length > max ? `${x.slice(0, max - 1).trimEnd()}…` : x; };
const about = (d?: Data) => cut(d?.text ?? d?.card?.title ?? d?.meal?.name ?? d?.link);
/** O conteúdo, sem quem mexeu e sem a posição na lista. */
const plain = (d: Data) => JSON.stringify(d, (k, v: unknown) => (k === 'who' || k === 'pos' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b))) : v));

/** Compara o que veio do servidor com o que já estava aqui. O que foi feito por esta conta, mesmo em outro aparelho, não vira aviso. */
export function newsOf(was: UsRow[], items: UsRow[], me: string, today: Day): News[] {
  const old = new Map(was.map((i) => [i.id, i])), by = new Map(items.map((i) => [i.id, i])), out: News[] = [];
  const at = (iso: string) => { const l = local(iso); return `${relativeDay(l.day, today)}, ${niceTime(l.time)}`; };
  for (const i of items) {
    const o = old.get(i.id), { data: d } = i;
    if (o && (o.updatedAt === i.updatedAt || plain(o.data) === plain(d))) continue;
    // Nas partes em que os dois mexem no mesmo item, `who` diz quem mexeu por último.
    const shared = i.kind === 'item' || i.kind === 'plan';
    if (o && shared ? !d.who || d.who === me : i.mine) continue;
    const say = (key: string, text: string, to: string, body?: string, soft?: boolean) => out.push({ key, text, to, body: cut(body), soft });
    const parent = i.parent ? by.get(i.parent) : undefined, title = cut(d.title, 60) ?? 'algo';
    if (i.kind === 'post') { if (!o) say(i.id, i.openAt && i.openAt > i.at ? 'deixou algo para abrir hoje' : d.meal ? 'mandou uma refeição' : d.photo && !d.card ? 'postou uma foto' : 'postou no feed', '/us', about(d)); }
    else if (i.kind === 'reply') { if (!o) say(`reply:${i.parent}`, parent?.mine ? 'respondeu você' : 'comentou no feed', '/us', d.text); }
    else if (i.kind === 'react') { if (parent?.mine) say(i.id, `reagiu ${d.emoji ?? ''} ao seu post`, '/us', about(parent.data)); }
    else if (i.kind === 'wish') { if (!o) say('wish', 'abriu um desejo', '/us/desejos', d.title); }
    else if (i.kind === 'answer') { if (parent && !parent.data.off && d.start === parent.data.start && (!o || o.data.yes !== d.yes || o.data.start !== d.start)) say(`plan:${i.parent}`, d.yes ? 'aceitou o seu plano' : 'não pode nesse horário', '/us/planos', [parent.data.title, d.start && at(d.start)].filter(Boolean).join(' · ')); }
    else if (i.kind === 'plan') {
      const p = o?.data, text = !p ? (d.off ? '' : 'propôs um plano') : d.off && !p.off ? 'cancelou um plano' : !d.off && p.off ? 'voltou com um plano' : d.start !== p.start || d.weekly !== p.weekly ? 'mudou o horário de um plano' : (d.skips?.length ?? 0) > (p.skips?.length ?? 0) ? 'pulou uma vez de um plano' : d.until && !p.until ? 'parou de repetir um plano' : 'mudou um plano';
      if (text) say(`plan:${i.id}`, text, '/us/planos', [d.title, d.start && !d.off && !d.weekly && at(d.start)].filter(Boolean).join(' · '));
    } else if (i.kind === 'item') {
      const list = d.list ?? '';
      if (list === DR || list === PROJ) {
        const head = i.parent ? parent : i, dr = list === DR, name = cut(head?.data.title, 60);
        if (!head) continue;
        const to = `/us/${dr ? 'drs' : 'projetos'}/${head.id}`, done = (x?: Data) => !!(dr ? x?.bit?.done : x?.entry?.done);
        if (!i.parent) say(i.id, o ? `mexeu em ${name}` : dr ? 'criou uma dr nova' : 'criou um projeto para vocês', to, o ? undefined : name, !!o);
        else if (!o) say(head.id, `pôs algo em ${name}`, to, d.title);
        else if (done(d) && !done(o.data)) say(head.id, `concluiu algo em ${name}`, to, d.title);
        else say(head.id, `mexeu em ${name}`, to, d.title, true);
      } else if (LISTS.includes(list)) {
        if (!o) say(`list:${list}`, `pôs algo na lista ${listName(list)}`, '/us/listas', d.title);
        else if (d.done && !o.data.done) say(`done:${i.id}`, `marcou ${title}`, '/us/listas', doneName(list));
      } else if (list === 'ask') { const mine = items.some((x) => x.mine && x.data.list === 'ask' && x.id.split(':')[1] === i.id.split(':')[1]); say(i.id, 'respondeu a pergunta da semana', '/us', mine ? d.text : 'Responda também para ver.'); }
      else if (list === 'song') say(i.id, 'escolheu a música da semana', '/us/musicas', d.title);
      else if (list === 'face') {
        if (d.text && d.text !== o?.data.text) say(i.id, 'mudou o recado do perfil', '/us', d.text);
        else if (d.pic && (d.photo !== o?.data.photo || !o?.data.pic)) say(i.id, 'trocou a foto do perfil', '/us');
      }
    }
  }
  return fold(out);
}
/** Várias coisas no mesmo lugar viram um aviso só. Criar vem antes de mexer. */
function fold(list: News[]): News[] {
  const by = new Map<string, News[]>();
  for (const n of list) by.set(n.key, [...(by.get(n.key) ?? []), n]);
  return [...by.values()].map((l) => {
    const main = l.find((n) => n.text.startsWith('criou')) ?? l.find((n) => !n.soft) ?? l[0], more = l.length - 1;
    return !more || main.soft ? main : { ...main, body: `${main.body ? `${main.body} ` : ''}e mais ${more}` };
  });
}
