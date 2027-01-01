import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { relativeDay, toDay } from '../core/dates';
import { dropKey, listKeys, loader, newKey, SCOPES, type DeviceKey, type Scope } from '../data/keys';
import { useNow, useStore } from '../app/store';
import { Button, Card, Pick } from '../ui/kit';
import { PageTitle } from './parts';

type Phone = 'iphone' | 'android';
const WHAT: Record<Scope, string> = { add: 'Criar chave dos atalhos', use: 'Criar chave dos widgets', cal: 'Criar link do calendário' };
/** Ligar o celular ao pearl: cria as chaves e entrega o que precisa ser colado em cada app. */
export function Celular() {
  const store = useStore();
  const { today } = useNow();
  const [phone, setPhone] = useState<Phone>(() => (/android/i.test(navigator.userAgent) || (store.guest && !/iphone|ipad/i.test(navigator.userAgent)) ? 'android' : 'iphone'));
  const [keys, setKeys] = useState<DeviceKey[]>();
  const [made, setMade] = useState<{ scope: Scope; key: string }>();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState('');
  const refresh = () => listKeys().then((k) => { setKeys(k); setProblem(''); }, (e: Error) => setProblem(e.message));
  useEffect(() => { if (store.online) void refresh(); }, [store]);
  const create = async (scope: Scope) => {
    setBusy(true);
    try { setMade({ scope, key: await newKey(scope, `${SCOPES[scope].name}, ${phone === 'iphone' ? 'iPhone' : 'Android'}`) }); await refresh(); } catch (e) { store.say((e as Error).message); }
    setBusy(false);
  };
  const copy = (text: string, done: string) => navigator.clipboard.writeText(text).then(() => store.say(done), () => store.say('Não consegui copiar. Segure o texto e copie à mão.'));
  const site = location.origin, feed = made ? `${site}/api/agenda/${made.key}.ics` : '';
  const day = (iso: string) => relativeDay(toDay(new Date(iso)), today);
  return (
    <>
      <p><Link className="btn text back" to="/ajustes">‹ Ajustes</Link></p>
      <PageTitle icon="ajustes" title="Celular" />
      {!store.online ? <Card><p>Para ligar atalhos e widgets, entre na sua conta em <Link to="/ajustes">Ajustes</Link>.</p></Card> : <>
        <Pick className="one-row" label="Qual celular" value={phone} options={[['iphone', 'iPhone'], ['android', 'Android']]} onPick={(p) => p && setPhone(p)} />
        {problem && <p className="note" role="status">{problem}</p>}
        <Card title="Ligar">
          <ul className="rows">{(['add', 'use', 'cal'] as Scope[]).map((s) => <li key={s} className="row"><div className="row-main"><b>{SCOPES[s].name}</b><small>{SCOPES[s].does}</small></div><Button className="mini" disabled={busy} aria-label={WHAT[s]} onClick={() => create(s)}>criar</Button></li>)}</ul>
          {made && <div className="note stack tight" role="status">
            {made.scope === 'cal' ? <>
              <p>Link da agenda pronto. Ele aparece só agora.</p>
              <code className="secret">{feed}</code>
              <div className="actions">{phone === 'iphone' && <a className="btn main" href={feed.replace(/^https?:/, 'webcal:')}>Pôr no Calendário</a>}<Button onClick={() => copy(feed, 'Link copiado')}>Copiar link</Button></div>
              {phone === 'android' && <p className="fine">No computador, abra o Google Agenda, toque em + ao lado de Outras agendas, escolha Do URL e cole o link.</p>}
            </> : <>
              <p>Chave pronta. Ela aparece só agora, então copie antes de sair. Não mostre para ninguém.</p>
              <code className="secret">{made.key}</code>
              <div className="actions">{made.scope === 'use' && phone === 'iphone' && <Button kind="main" onClick={() => copy(loader(made.key, site), 'Código copiado. Cole no Scriptable')}>Copiar código do Scriptable</Button>}
                <Button onClick={() => copy(made.key, 'Chave copiada')}>Copiar chave</Button><Button onClick={() => copy(`Bearer ${made.key}`, 'Copiado com Bearer na frente')}>Copiar com Bearer</Button></div>
              {phone === 'iphone' && <p className="fine">No app Atalhos, use a versão com Bearer no campo Authorization.</p>}
            </>}
            <Button kind="text" className="start" onClick={() => setMade(undefined)}>já guardei</Button>
          </div>}
        </Card>
        <Card title="Endereço para os atalhos"><code className="secret">{site}/api/porta</code><div className="actions"><Button onClick={() => copy(`${site}/api/porta`, 'Endereço copiado')}>Copiar endereço</Button></div></Card>
        {phone === 'android' && <Card title="App com widgets"><p>Instala os cartões na tela de início e pode ler os avisos do seu banco.</p><div className="actions"><a className="btn main" href="/juki.apk" download>Baixar o app</a></div><p className="fine">O menu Compartilhar e os atalhos do ícone já vêm com o pearl instalado pelo Chrome.</p></Card>}
        {!!keys?.length && <Card title="Chaves ligadas"><ul className="rows">{keys.map((k) => <li key={k.id} className="row"><div className="row-main"><b>{k.name}</b><small>criada {day(k.created_at)}{k.used_at ? `, usada ${day(k.used_at)}` : ', ainda não usada'}</small></div>
          {asking === k.id ? <><Button className="mini" onClick={() => dropKey(k.id).then(() => { setAsking(''); void refresh(); store.say('Chave cancelada. O que usava ela parou.'); }, (e: Error) => store.say(e.message))}>cancelar mesmo</Button><Button kind="text" className="mini" onClick={() => setAsking('')}>manter</Button></> : <Button kind="text" className="mini" aria-label={`Cancelar a chave ${k.name}`} onClick={() => setAsking(k.id)}>cancelar</Button>}</li>)}</ul><p className="fine">Perdeu o celular? Cancele as chaves dele aqui.</p></Card>}
      </>}
    </>
  );
}
