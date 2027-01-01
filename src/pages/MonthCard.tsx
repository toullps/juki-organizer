import { useEffect, useState } from 'react';
import { MONTHS, type Day } from '../core/dates';
import { all, type Db } from '../core/model';
import { photoOk } from '../core/photo';
import * as P from '../core/progress';
import { useDb, useNow, useStore } from '../app/store';
import { Button, Field, Sheet, Toggle } from '../ui/kit';
import { Mandar } from './Mandar';

const many = (n: number, one: string, more: string): [string, string] => [n.toLocaleString('pt-BR'), n === 1 ? one : more];
/** Só números e nomes do que terminou. Dinheiro, anotações e tarefas não entram. */
export function monthFacts(db: Db, day: Day, names: boolean) {
  const p = P.periodOf('month', day), s = P.summary(db, p.start, p.end);
  const care = new Set(all(db, 'habitLog').filter((l) => l.date >= p.start && l.date <= p.end && (l.level === 'full' || l.level === 'minimum')).map((l) => l.date)).size;
  const facts = ([[s.days, 'dia com algo feito', 'dias com algo feito'], [s.tasks.length, 'tarefa feita', 'tarefas feitas'], [care, 'dia de cuidado', 'dias de cuidado'], [s.focus, 'minuto de foco', 'minutos de foco'], [s.media.length, 'história terminada', 'histórias terminadas'], [s.goals.length, 'meta alcançada', 'metas alcançadas']] as [number, string, string][]).filter(([n]) => n > 0).slice(0, 5).map(([n, a, b]) => many(n, a, b));
  return { month: MONTHS[Number(day.slice(5, 7)) - 1], year: day.slice(0, 4), facts, media: names ? s.media : [] };
}
type Facts = ReturnType<typeof monthFacts>;
const W = 900, H = 1200, PAD = 84;
const picture = (src: string) => new Promise<HTMLImageElement | undefined>((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(undefined); i.src = src; });
const low = (t: string) => t.toLowerCase().replace(/r\$/g, 'R$$');
/** Desenha com as cores do tema de quem está usando. */
async function draw(f: Facts): Promise<string> {
  const css = getComputedStyle(document.documentElement), color = (n: string) => css.getPropertyValue(n).trim();
  const canvas = document.createElement('canvas'), x = canvas.getContext('2d')!;
  canvas.width = W; canvas.height = H;
  const font = (size: number, weight = 400) => { x.font = `${weight} ${size}px 'Inter Variable', system-ui, sans-serif`; };
  const cut = (t: string, w: number) => { let s = t; while (s.length > 1 && x.measureText(s).width > w) s = s.slice(0, -2); return s === t ? t : `${s.trimEnd()}…`; };
  await document.fonts?.load("600 40px 'Inter Variable'").catch(() => undefined);
  x.fillStyle = color('--page') || '#fff'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, 420); g.addColorStop(0, color('--hero-b') || '#f8ecef'); g.addColorStop(1, color('--page') || '#fff'); x.fillStyle = g; x.fillRect(0, 0, W, 420);
  x.textBaseline = 'alphabetic';
  x.fillStyle = color('--soft'); font(30); x.fillText(f.year, PAD, 146);
  x.fillStyle = color('--ink'); font(92, 700); x.fillText(f.month.toLowerCase(), PAD - 4, 240);
  let y = 340;
  for (const [n, label] of f.facts) {
    x.fillStyle = color('--line'); x.fillRect(PAD, y, W - PAD * 2, 2);
    x.fillStyle = color('--soft'); font(32); x.fillText(low(label), PAD, y + 60);
    x.fillStyle = color('--ink'); font(42, 600); x.textAlign = 'right'; x.fillText(low(n), W - PAD, y + 62); x.textAlign = 'left';
    y += 94;
  }
  const shown = f.media.slice(0, 4), cw = 150, ch = 216, top = Math.max(y + 30, H - PAD - ch - 50);
  for (const [i, m] of shown.entries()) {
    const left = PAD + i * (cw + 44), img = photoOk(m.image) ? await picture(m.image) : undefined;
    x.save(); x.beginPath(); x.roundRect(left, top, cw, ch, 12); x.clip();
    x.fillStyle = color('--fill'); x.fillRect(left, top, cw, ch);
    if (img) { const k = Math.max(cw / img.naturalWidth, ch / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; x.drawImage(img, left + (cw - w) / 2, top + (ch - h) / 2, w, h); }
    else { x.fillStyle = color('--on'); font(64, 600); x.textAlign = 'center'; x.fillText(m.title.trim()[0]?.toLowerCase() ?? '', left + cw / 2, top + ch / 2 + 22); x.textAlign = 'left'; }
    x.restore();
    x.fillStyle = color('--soft'); font(22); x.fillText(cut(low(m.title), cw + 24), left, top + ch + 36);
  }
  for (const q of [0.9, 0.8, 0.65]) { const d = canvas.toDataURL('image/jpeg', q); if (photoOk(d)) return d; }
  return canvas.toDataURL('image/jpeg', 0.5);
}
export function MonthCard({ day, onClose }: { day?: Day; onClose: () => void }) {
  const db = useDb();
  const store = useStore();
  const { today } = useNow();
  // Nos primeiros dias, o mês que interessa ainda é o que acabou de passar.
  const first = day ?? (Number(today.slice(8)) <= 7 && monthFacts(db, P.stepPeriod('month', today, -1), false).facts.length ? P.stepPeriod('month', today, -1) : today);
  const [at, setAt] = useState<Day>(first);
  const [names, setNames] = useState(true);
  const [url, setUrl] = useState<string>();
  const f = monthFacts(db, at, names);
  const key = JSON.stringify([at, names, f.facts, f.media.map((m) => [m.title, m.updatedAt])]);
  useEffect(() => { let live = true; setUrl(undefined); void draw(f).then((u) => { if (live) setUrl(u); }); return () => { live = false; }; }, [key]);
  const title = `${f.month} de ${f.year}`;
  const save = async () => {
    if (!url) return;
    const file = new File([await (await fetch(url)).blob()], `${f.month}-${f.year}.jpg`, { type: 'image/jpeg' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => undefined); return; }
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
    store.say('Imagem guardada nos downloads');
  };
  return <Sheet title="Cartão do mês" onClose={onClose}><div className="stack">
    <div className="agenda-nav"><Button aria-label="Mês anterior" onClick={() => setAt(P.stepPeriod('month', at, -1))}>‹</Button><h3>{title}</h3><Button aria-label="Próximo mês" disabled={P.periodOf('month', at).end >= today} onClick={() => setAt(P.stepPeriod('month', at, 1))}>›</Button></div>
    {f.facts.length ? <>{url ? <img className="month-card" src={url} alt={`${title}: ${f.facts.map((x) => x.join(' ')).join(', ')}`} /> : <p className="fine center">Desenhando</p>}
      {(f.media.length > 0 || !names) && <Field label="O que aparece">{() => <Toggle label="Capas e nomes do que terminei" on={names} onChange={setNames} />}</Field>}
      <div className="actions"><Button kind="main" disabled={!url} onClick={() => void save()}>Guardar imagem</Button>{url && <Mandar label="Mandar no us" image={url} card={() => ({ type: 'win', title: `Meu mês de ${f.month}`, sub: f.facts.slice(0, 2).map((x) => x.join(' ')).join(' · ') })} />}</div>
      <p className="fine">Dinheiro, anotações e nomes de tarefas nunca entram.</p></> : <p className="fine blank">Um mês quieto. Ele também faz parte.</p>}
  </div></Sheet>;
}
