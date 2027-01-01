import { useState, type FormEvent } from 'react';
import * as A from '../core/actions';
import { settingsOf, type Charm } from '../core/model';
import { isOn, MODULES } from '../app/modules';
import { topicsIn } from './Conta';
import { Emblems } from './Temas';
import { authMessage, cloud } from '../data/cloud';
import { useStore } from '../app/store';
import { Button, Check, Field, LineBow } from '../ui/kit';

export function Login({ recover, stayLocal }: { recover?: boolean; stayLocal: () => void }) {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'new'>(recover ? 'new' : 'in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, say] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    say('');
    try {
      const auth = cloud!.auth;
      const redirectTo = window.location.origin;
      if (mode === 'in') { const { error } = await auth.signInWithPassword({ email, password }); if (error) throw error; }
      if (mode === 'up') { const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } }); if (error) throw error; if (!data.session) say('Conta criada. Confirme pelo link que mandamos no seu e-mail e depois entre aqui.'); }
      if (mode === 'forgot') { const { error } = await auth.resetPasswordForEmail(email, { redirectTo }); if (error) throw error; say('Se este e-mail tiver conta, chega uma mensagem com o link para trocar a senha.'); }
      if (mode === 'new') { const { error } = await auth.updateUser({ password }); if (error) throw error; }
    } catch (err) { say(authMessage(err)); }
    setBusy(false);
  };
  const title = { in: 'Entrar', up: 'Criar conta', forgot: 'Trocar senha', new: 'Nova senha' }[mode];
  return (
    <main className="lone"><LineBow className="big-bow" /><h1>{title}</h1>
      <form className="stack" onSubmit={submit}>
        {mode !== 'new' && <Field label="E-mail">{(x) => <input id={x} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>}
        {mode !== 'forgot' && <Field label="Senha" hint={mode === 'in' ? undefined : 'Pelo menos 8 caracteres'}>{(x) => <input id={x} type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={mode === 'in' ? 1 : 8} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>}
        {message && <p className="note" role="status">{message}</p>}
        <Button kind="main" type="submit" disabled={busy}>{busy ? 'Um instante' : { in: 'Entrar', up: 'Criar conta', forgot: 'Mandar link', new: 'Salvar senha' }[mode]}</Button>
      </form>
      {mode !== 'new' && <div className="actions">
        <Button kind="text" onClick={() => { say(''); setMode(mode === 'in' ? 'up' : 'in'); }}>{mode === 'in' ? 'Criar conta' : 'Já tenho conta'}</Button>
        {mode === 'in' && <Button kind="text" onClick={() => { say(''); setMode('forgot'); }}>Esqueci a senha</Button>}
        <Button kind="text" onClick={stayLocal}>Usar só neste aparelho</Button>
      </div>}
    </main>
  );
}
const CARE = [['Escovar os dentes', '30 segundos'], ['Skincare', 'só lavar o rosto'], ['Cuidar do cabelo', 'só pentear']] as const;
/** Primeira abertura: uma tela só, tudo opcional. */
export function BoasVindas() {
  const store = useStore();
  const [name, setName] = useState(settingsOf(store.db).name);
  const [work, setWork] = useState(false);
  const [start, setStart] = useState('07:00');
  const [end, setEnd] = useState('14:00');
  const [care, setCare] = useState<string[]>([]);
  const save = (skip = false) => store.run((db, c) => [
    ...A.saveSettings(db, c, { welcomed: true, ...(skip ? {} : { name: name.trim(), ...(work ? { work: { days: [1, 2, 3, 4, 5], start, end } } : {}) }) }),
    ...(skip ? [] : CARE.filter(([n]) => care.includes(n)).map(([n, minimum], order) => A.newHabit(db, c, n, { minimum, order }))),
  ]);
  return (
    <main className="lone"><LineBow className="big-bow" /><h1>Oi! Vamos começar leve</h1>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Como o app deve chamar você?">{(x) => <input id={x} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Quer começar com algum cuidado?" hint="Cada um tem uma versão mínima que conta igual">{() => <ul className="rows">{CARE.map(([n, min]) => { const on = care.includes(n); const flip = () => setCare(on ? care.filter((x) => x !== n) : [...care, n]); return <li key={n} className="row"><Check on={on} label={n} onClick={flip} /><button type="button" tabIndex={-1} className="row-main" onClick={flip}><b>{n}</b><small>mínimo: {min}</small></button></li>; })}</ul>}</Field>
        <div className="row"><Check on={work} label="Trabalho em horário fixo" onClick={() => setWork(!work)} /><b>Trabalho de segunda a sexta em horário fixo</b></div>
        {work && <div className="two"><Field label="Das">{(x) => <input id={x} type="time" required value={start} onChange={(e) => setStart(e.target.value)} />}</Field><Field label="Às">{(x) => <input id={x} type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />}</Field></div>}
        <Button kind="main" type="submit">Começar</Button>
        <Button kind="text" onClick={() => save(true)}>Pular tudo</Button>
      </form>
    </main>
  );
}

const MENU: [string, string][] = [['agenda', 'Agenda'], ['tarefas', 'Tarefas'], ['habitos', 'Hábitos'], ['alimentacao', 'Alimentação'], ['dinheiro', 'Dinheiro'], ['estudos', 'Estudos'], ['trabalho', 'Trabalho'], ['biblioteca', 'Biblioteca'], ['wishlist', 'Wishlist'], ['casa', 'Casa'], ['projetos', 'Projetos'], ['metas', 'Metas'], ['kpop', 'K-pop'], ['loja', 'Loja']];
/** Chegada de quem foi convidado: uma tela, tudo opcional. As cores não são perguntadas. */
export function Chegada() {
  const store = useStore();
  const first = settingsOf(store.db);
  const [name, setName] = useState(first.name);
  const [charm, setCharm] = useState<Charm>('morcego');
  const [menu, setMenu] = useState(MODULES.filter((m) => isOn(m, first)).map((m) => m.id));
  const [topics, setTopics] = useState('');
  const [groups, setGroups] = useState('');
  const [utts, setUtts] = useState('');
  const [password, setPassword] = useState('');
  const [message, say] = useState('');
  const [busy, setBusy] = useState(false);
  const save = (skip = false) => store.run((db, c) => A.saveSettings(db, c, skip ? { welcomed: true, charm, kpop: { groups: '', utts: '' } } : {
    welcomed: true, name: name.trim(), charm, topics: topicsIn(topics), kpop: { groups: groups.trim(), utts: utts.trim() },
    extra: MODULES.filter((m) => m.optional && (menu.includes(m.id) || (first.extra.includes(m.id) && !MENU.some(([id]) => id === m.id)))).map((m) => m.id), hidden: MODULES.filter((m) => !m.optional && !m.fixed && !menu.includes(m.id)).map((m) => m.id),
  }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password && cloud) {
      setBusy(true);
      const { error } = await cloud.auth.updateUser({ password });
      setBusy(false);
      if (error) return say(authMessage(error));
    }
    save();
  };
  return (
    <main className="lone"><LineBow className="big-bow" /><h1>Este é o seu</h1><p>Deixe com a sua cara. Dá para pular tudo e mudar depois.</p>
      <form className="stack" onSubmit={submit}>
        <Field label="Como o app deve chamar você?">{(x) => <input id={x} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Seu símbolo">{() => <Emblems value={charm} onPick={(c) => { setCharm(c); document.documentElement.dataset.charm = c; }} />}</Field>
        <Field label="O que você quer no menu?">{() => <div className="pick" role="group" aria-label="O que você quer no menu?">{MENU.map(([id, n]) => <button type="button" key={id} aria-pressed={menu.includes(id)} onClick={() => setMenu(menu.includes(id) ? menu.filter((x) => x !== id) : [...menu, id])}>{n}</button>)}</div>}</Field>
        <Field label="Grupos de K-pop" hint="Separe por vírgula">{(x) => <textarea id={x} rows={2} placeholder="Escreva os grupos" value={groups} onChange={(e) => setGroups(e.target.value)} />}</Field>
        <Field label="Utts" hint="Separe por vírgula. Quem convidou você recebe estes dois campos, para as datas entrarem aqui.">{(x) => <textarea id={x} rows={2} placeholder="Escreva os seus utts" value={utts} onChange={(e) => setUtts(e.target.value)} />}</Field>
        <Field label="Algum outro interesse com datas?" hint="Um time, um jogo, uma série. Cada um ganha uma página.">{(x) => <input id={x} value={topics} onChange={(e) => setTopics(e.target.value)} />}</Field>
        <Field label="Uma senha só sua" hint="No lugar da provisória. Pelo menos 8 caracteres.">{(x) => <input id={x} type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        {message && <p className="note" role="status">{message}</p>}
        <Button kind="main" type="submit" disabled={busy}>Começar</Button>
        <Button kind="text" onClick={() => save(true)}>Pular tudo</Button>
      </form>
    </main>
  );
}
