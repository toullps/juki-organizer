import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as A from '../core/actions';
import { makeBackup, mergeNewer, readBackup } from '../core/backup';
import { niceTime, shortDay, toDay, WEEKDAYS } from '../core/dates';
import { balance } from '../core/ledger';
import { all, settingsOf, type Rec, type Reward, type Settings } from '../core/model';
import { cloud } from '../data/cloud';
import { Local } from '../data/local';
import { canUse, isOn, menuOf, raise, toggleModule } from '../app/modules';
import { useDb, useSettings, useSnap, useStore } from '../app/store';
import { AutoText, Button, Card, Field, Icon, Pick, Toggle } from '../ui/kit';
import { PhotoPicker } from '../ui/photos';
import { Viagem } from './Viagem';
import { Folgas } from './Folgas';
import { PageTitle } from './parts';
import { KpopFields } from './Kpop';
import { EndAccount, Password, topicsIn } from './Conta';
import { readSize, saveSize, SIZES } from '../ui/size';
import { Themes } from './Temas';
import { WishSettings } from './Wishlist';
import { turnOff } from '../data/push';

export function Pontos() {
  const db = useDb();
  const { xp, points } = balance(db);
  const list = all(db, 'ledger').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [limit, setLimit] = useState(30);
  return (
    <>
      <p><Link className="btn text back" to="/evolucao">‹ Evolução</Link></p>
      <PageTitle icon="pontos" title="XP e pontos" />
      <div className="columns">
        <Card title="XP de evolução"><p className="number">{xp}</p><p className="fine">Só cresce com o que você faz. Nunca é gasto.</p></Card>
        <Card title="Pontos de recompensa"><p className="number">{points}</p><p className="fine">Servem para resgatar na loja. <Link className="btn text" to="/loja">abrir a loja</Link></p></Card>
      </div>
      <Card title="Extrato">{list.length ? <ul className="rows">{list.slice(0, limit).map((l) => <li key={l.id} className="row"><div className="row-main"><b>{l.label}</b><small>{shortDay(l.date)}</small></div><span className="amount">{l.xp > 0 ? '+' : ''}{l.xp} XP<br />{l.points > 0 ? '+' : ''}{l.points} pts</span></li>)}</ul> : <p className="fine">A contagem começa em 01/01/2027, quando você concluir algo.</p>}
        {list.length > limit && <Button kind="text" onClick={() => setLimit(limit + 30)}>Ver mais</Button>}</Card>
    </>
  );
}
const REWARDS: [Reward, string][] = [['habit', 'Hábito'], ['task', 'Tarefa'], ['stage', 'Etapa de projeto'], ['focus', 'Sessão de foco'], ['project', 'Projeto concluído'], ['goal', 'Meta alcançada'], ['review', 'Revisão'], ['hobby', 'Terminar algo da biblioteca']];
const NAMES: Partial<Record<Rec['kind'], (r: never) => string>> = {
  task: (r: { title: string }) => r.title, event: (r: { title: string }) => r.title, habit: (r: { name: string }) => r.name,
  project: (r: { name: string }) => r.name, note: (r: { text: string }) => r.text || 'Anotação vazia', inbox: (r: { text: string }) => r.text,
  money: (r: { title: string }) => r.title, card: (r: { name: string }) => r.name, debt: (r: { name: string }) => r.name, wish: (r: { title: string }) => r.title, treat: (r: { title: string }) => r.title,
  piece: (r: { title: string }) => r.title, flash: (r: { front: string }) => r.front,
  media: (r: { title: string }) => r.title, goal: (r: { name: string }) => r.name, topic: (r: { name: string }) => r.name, win: (r: { text: string }) => r.text,
};
export function Ajustes({ email, goLogin }: { email?: string; goLogin: () => void }) {
  const [size, setSize] = useState(readSize);
  const fine = window.matchMedia('(pointer: fine) and (min-width: 900px)').matches;
  const db = useDb();
  const store = useStore();
  const s = useSettings();
  const { sync } = useSnap();
  const file = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<{ recs: Rec[]; total: number }>();
  const [leaving, setLeaving] = useState(false);
  const save = (f: Partial<Settings>, m?: string) => store.run((d, c) => A.saveSettings(d, c, f), m);
  const trash = [...db.values()].filter((r) => r.deletedAt && NAMES[r.kind]).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!));
  const download = () => {
    const blob = new Blob([JSON.stringify(makeBackup(store.db, new Date().toISOString()))], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `pearl-${toDay(new Date())}.json` });
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const read = async (f?: File) => {
    if (!f) return;
    try { const all = readBackup(await f.text()); setAsk({ recs: mergeNewer(store.db, all), total: all.length }); } catch (e) { store.say((e as Error).message); }
    if (file.current) file.current.value = '';
  };
  const signOut = async () => {
    await store.syncNow();
    if ((await store.local.pending()).length) return store.say('Ainda há coisas para enviar. Conecte à internet antes de sair.');
    // Quem sai da conta não deve continuar recebendo os avisos dela neste aparelho.
    await turnOff().catch(() => undefined);
    const scope = store.local.scope;
    store.close();
    await Local.destroy(scope);
    await cloud?.auth.signOut();
  };
  return (
    <>
      <PageTitle icon="ajustes" title="Ajustes" />
      <Card title="Conforto"><div className="stack">
        {!store.guest && <Field label="Tema">{() => <Pick label="Tema" value={s.theme} options={[['auto', 'Claro de dia, escuro à noite'], ['light', 'Claro'], ['dark', 'Escuro']]} onPick={(theme) => save({ theme, flip: undefined })} />}</Field>}
        <Field label="Tamanho do texto">{() => <Pick label="Tamanho do texto" value={s.text} options={[['normal', 'Normal'], ['large', 'Grande'], ['larger', 'Maior']]} onPick={(text) => save({ text })} />}</Field>
        {fine && <Field label="Tamanho do app neste computador" hint="Muda letras, cartões e agenda de uma vez">{() => <Pick label="Tamanho do app neste computador" value={size} options={SIZES} onPick={(v) => { if (v) { saveSize(v); setSize(v); } }} />}</Field>}
        <Field label="Contraste">{() => <Pick label="Contraste" value={s.contrast} options={[['soft', 'Suave'], ['strong', 'Forte']]} onPick={(contrast) => save({ contrast })} />}</Field>
        <Toggle label="Enfeites" hint="Desenho da capa de Hoje" on={s.ornaments} onChange={(ornaments) => save({ ornaments })} />
        <Toggle label="Animações" on={s.motion} onChange={(motion) => save({ motion })} />
        <p className="fine">O app não tem sons.</p>
      </div></Card>
      <Themes />
      <Card title="Lembretes" action={<Link className="btn text" to="/lembretes">abrir</Link>}><p>{s.remind.on ? `Ligados.${s.remind.summary ? ` Resumo às ${niceTime(s.remind.summaryAt)}.` : ''}` : 'Desligados. Ligue no aparelho onde quer receber.'}</p></Card>
      <Card title="Celular" action={<Link className="btn text" to="/celular">abrir</Link>}><p>Atalhos, widgets, avisos do banco e a agenda no calendário do celular.</p></Card>
      {!store.guest && <WishSettings />}
      <Card title="Modo viagem"><Viagem /></Card>
      <Card title="Fotos"><div className="stack">
        <PhotoPicker slot="topo" label="Capa da tela Hoje" />
        <PhotoPicker slot="menu" label="Fotinha do menu" />
        <p className="fine">As fotos ficam guardadas junto com os seus dados.</p>
      </div></Card>
      <Card title="Indicadores"><div className="stack">
        <Toggle label="Mostrar quantas ficaram para trás" on={s.showOverdue} onChange={(showOverdue) => save({ showOverdue })} />
        <Toggle label="Mostrar o progresso do dia" on={s.showProgress} onChange={(showProgress) => save({ showProgress })} />
      </div></Card>
      <Card title="Você"><div className="stack">
        <Field label="Nome do app no menu">{(x) => <AutoText id={x} placeholder="pearl" maxLength={24} value={s.title ?? ''} onSave={(v) => save({ title: v.trim() || undefined })} />}</Field>
        <Field label="Como o app chama você">{(x) => <AutoText id={x} value={s.name} onSave={(v) => save({ name: v.trim() })} />}</Field>
        <Toggle label="Tenho horário fixo de trabalho" hint="O app não sugere tarefas nesse período" on={!!s.work} onChange={(on) => save({ work: on ? { days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' } : undefined })} />
        {s.work && <><div className="pick" role="group" aria-label="Dias de trabalho">{WEEKDAYS.map((n, d) => <button type="button" key={d} aria-label={n} aria-pressed={s.work!.days.includes(d)} onClick={() => save({ work: { ...s.work!, days: s.work!.days.includes(d) ? s.work!.days.filter((x) => x !== d) : [...s.work!.days, d] } })}>{n.slice(0, 3)}</button>)}</div>
          <div className="two"><Field label="Das">{(x) => <input id={x} type="time" value={s.work!.start} onChange={(e) => e.target.value && save({ work: { ...s.work!, start: e.target.value } })} />}</Field><Field label="Às">{(x) => <input id={x} type="time" value={s.work!.end} onChange={(e) => e.target.value && save({ work: { ...s.work!, end: e.target.value } })} />}</Field></div><Folgas /></>}
        <Field label="Categorias de gasto" hint="Separe por vírgula">{(x) => <AutoText id={x} value={s.spend.join(', ')} onSave={(v) => save({ spend: [...new Set(v.split(',').map((a) => a.trim()).filter(Boolean))] })} />}</Field>
        <Field label="Coleções da biblioteca" hint="As suas, separadas por vírgula">{(x) => <AutoText id={x} value={s.shelves.join(', ')} onSave={(v) => save({ shelves: [...new Set(v.split(',').map((a) => a.trim()).filter(Boolean))] })} />}</Field>
        <Field label="Interesses com página de datas" hint="Um time, um jogo, uma série. Separe por vírgula">{(x) => <AutoText id={x} value={(s.topics ?? []).join(', ')} onSave={(v) => save({ topics: topicsIn(v) })} />}</Field>
        <Field label="Áreas da vida" hint="Separe por vírgula">{(x) => <AutoText id={x} value={s.areas.join(', ')} onSave={(v) => save({ areas: [...new Set(['Casa', ...v.split(',').map((a) => a.trim()).filter(Boolean)])] })} />}</Field>
      </div></Card>
      {store.guest && <Card title="Meu K-pop"><KpopFields /></Card>}
      <Card title="Menu"><div className="stack">{menuOf(s).map(({ name, on, off }) => <div key={name}>{name && <h3>{name}</h3>}<ul className="rows">{[...on, ...off].map((m) => { const at = on.indexOf(m); return <li key={m.id} className="row"><Icon name={m.icon} /><b className="grow">{m.name}</b>{canUse(m, s) ? <>{at > 0 && <Button kind="text" className="mini" aria-label={`Subir ${m.name}`} onClick={() => save(raise(m, s))}>↑</Button>}<Button kind="text" className="mini" aria-label={`${isOn(m, s) ? 'Esconder' : 'Mostrar'} ${m.name}`} onClick={() => save(toggleModule(m, s))}>{isOn(m, s) ? 'esconder' : 'mostrar'}</Button></> : <small>precisa de XP e pontos</small>}</li>; })}</ul></div>)}</div></Card>
      <Card title="XP e pontos"><div className="stack">
        <Toggle label="Usar XP e pontos" hint="Desligar não apaga o que já ganhou" on={s.game} onChange={(game) => save({ game })} />
        {s.game && <div className="rewards">{REWARDS.map(([k, n]) => <Field key={k} label={n}>{(x) => <input id={x} type="number" min={0} max={1000} value={s.rewards[k]} onChange={(e) => save({ rewards: { ...settingsOf(store.db).rewards, [k]: Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))) } })} />}</Field>)}</div>}
      </div></Card>
      <Card title="Seus dados"><div className="stack">
        <p>{sync === 'local' ? (cloud ? 'Tudo fica salvo só neste aparelho.' : 'Nesta versão de teste, tudo fica salvo só neste aparelho.') : sync === 'synced' ? `Salvo na sua conta${email ? `, ${email}` : ''}.` : sync === 'syncing' ? 'Enviando para a sua conta.' : 'Sem conexão. Está salvo aqui e será enviado depois.'}</p>
        <div className="actions"><Button onClick={download}>Baixar backup</Button><Button onClick={() => file.current?.click()}>Trazer backup</Button><input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => read(e.target.files?.[0])} /></div>
        {ask && <div className="note"><p>{ask.recs.length ? `O arquivo tem ${ask.total} registros, e ${ask.recs.length} são novos ou mais recentes. Nada do que está aqui será apagado.` : 'Tudo que está nesse arquivo já está aqui.'}</p><div className="actions">{ask.recs.length > 0 && <Button kind="main" onClick={async () => { await store.bring(ask.recs); setAsk(undefined); store.say('Backup trazido'); }}>Juntar</Button>}<Button kind="text" onClick={() => setAsk(undefined)}>Fechar</Button></div></div>}
        {cloud && (sync === 'local' ? <Button onClick={goLogin}>Entrar ou criar conta</Button> : leaving
          ? <div className="note"><p>Sair apaga a cópia deste aparelho. Seus dados continuam na conta.</p><div className="actions"><Button onClick={signOut}>Sair</Button><Button kind="text" onClick={() => setLeaving(false)}>Ficar</Button></div></div>
          : <><Password /><div className="actions quiet"><Button kind="text" onClick={() => setLeaving(true)}>Sair da conta</Button><EndAccount /></div></>)}
      </div></Card>
      {trash.length > 0 && <details className="card"><summary>Apagados ({trash.length})</summary><ul className="rows">{trash.slice(0, 100).map((r) => <li key={r.id} className="row"><span className="row-main"><b>{(NAMES[r.kind] as (x: Rec) => string)(r)}</b></span><Button kind="text" className="mini" onClick={() => store.run(() => [{ ...r, deletedAt: undefined }], 'Recuperado')}>recuperar</Button></li>)}</ul></details>}
    </>
  );
}
