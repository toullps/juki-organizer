import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { addDays, addMonths, longDay, MONTHS, monthStart, range, weekday, WEEKDAYS } from '../core/dates';
import { deadlinesOn, eventsOn } from '../core/items';
import { Agenda } from '../pages/Agenda';
import { Ajustes, Pontos } from '../pages/Ajustes';
import { BoasVindas, Login } from '../pages/Entrada';
import { Foco } from '../pages/Foco';
import { Hoje } from '../pages/Hoje';
import { Caixa, Casa, Habitos, Notas, Tarefas } from '../pages/Listas';
import { Projeto, Projetos } from '../pages/Projetos';
import { Retorno } from '../pages/Retorno';
import { Bow, Button, Card, Icon, Spark, Nook } from '../ui/kit';
import { PageTitle } from '../pages/parts';
import { modulesOf } from './modules';
import { StoreProvider, useAccount, useDb, useNow, useSettings, useSnap, useStore } from './store';
import { UiProvider, useUi } from './ui';

export function App() {
  const { account, stayLocal, goLogin } = useAccount();
  const wait = <main className="lone"><Bow width={150} /><p>Abrindo</p></main>;
  if (account.state === 'loading') return wait;
  if (account.state === 'out' || account.state === 'recover') return <Login key={account.state} recover={account.state === 'recover'} stayLocal={stayLocal} />;
  return <StoreProvider key={account.scope} scope={account.scope} wait={wait}><Look /><BrowserRouter><UiProvider><Frame email={account.email} goLogin={goLogin} /><Toasts /></UiProvider></BrowserRouter></StoreProvider>;
}
/** Aplica as preferências de conforto na página inteira. */
function Look() {
  const s = useSettings();
  const { time } = useNow();
  const dark = s.theme === 'dark' || (s.theme === 'auto' && (time >= '18:00' || time < '06:00'));
  useEffect(() => {
    Object.assign(document.documentElement.dataset, { theme: dark ? 'dark' : 'light', text: s.text, contrast: s.contrast, motion: s.motion ? 'on' : 'off', ornaments: s.ornaments ? 'on' : 'off' });
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#262023' : '#f7f3f4');
  }, [dark, s.text, s.contrast, s.motion, s.ornaments]);
  return null;
}
function Toasts() {
  const store = useStore();
  const { toast } = useSnap();
  useEffect(() => { if (!toast) return; const t = window.setTimeout(store.dismiss, 9000); return () => window.clearTimeout(t); }, [toast, store]);
  return <div className="toasts" role="status" popover="manual" ref={(el) => { if (!el) return; if (toast) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } else if (el.matches(':popover-open')) el.hidePopover(); }}>{toast && <div className="toast"><span>{toast.text}</span>{toast.undo && <Button kind="text" onClick={toast.undo}>Desfazer</Button>}<Button kind="text" aria-label="Fechar aviso" onClick={store.dismiss}>×</Button></div>}</div>;
}
const hello = (time: string) => (time < '05:00' ? 'Boa madrugada' : time < '12:00' ? 'Bom dia' : time < '18:00' ? 'Boa tarde' : 'Boa noite');

function Frame({ email, goLogin }: { email?: string; goLogin: () => void }) {
  const s = useSettings();
  const ui = useUi();
  const { today, time } = useNow();
  const { sync } = useSnap();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (!s.welcomed) return <BoasVindas />;
  if (pathname.startsWith('/foco/')) return <main className="lone"><Routes><Route path="/foco/:key" element={<Foco />} /></Routes></main>;
  const modules = modulesOf(s);
  const home = pathname === '/';
  return (
    <div className="paper">
      {home && <header className="hello"><h1>{hello(time)}{s.name ? `, ${s.name}` : ''}</h1><p><Spark />{longDay(today)}<Spark /></p></header>}
      <div className="body">
        <aside>
          <Button kind="main" className="wide-btn" onClick={() => ui.capture()}>+ anotar rápido</Button>
          <Nook title="navegação"><nav aria-label="Principal">{modules.map((m) => <NavLink key={m.id} to={m.path} end={m.fixed}><span><Icon name={m.icon} /></span>{m.name}</NavLink>)}<NavLink to="/ajustes"><span><Icon name="ajustes" /></span>Ajustes</NavLink><NavLink to="/mais"><span><Icon name="mais" /></span>O que vem depois</NavLink></nav></Nook>
          <MiniMonth />
          {sync === 'offline' && <p className="fine center">Sem conexão. Está tudo salvo aqui.</p>}
        </aside>
        <div className="spine" aria-hidden="true"><Bow width={56} /><Bow width={56} /><Bow width={56} /></div>
        <main id="conteudo">
          <Routes>
            <Route path="/" element={<Hoje />} />
            <Route path="/caixa" element={<Caixa />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/tarefas" element={<Tarefas />} />
            <Route path="/casa" element={<Casa />} />
            <Route path="/habitos" element={<Habitos />} />
            <Route path="/projetos" element={<Projetos />} />
            <Route path="/projetos/:id" element={<Projeto />} />
            <Route path="/notas" element={<Notas />} />
            <Route path="/pontos" element={<Pontos />} />
            <Route path="/retorno" element={<Retorno />} />
            <Route path="/ajustes" element={<Ajustes email={email} goLogin={goLogin} />} />
            <Route path="/mais" element={<Mais />} />
            <Route path="*" element={<Card><p>Essa página não existe. <Link to="/">Voltar para hoje</Link></p></Card>} />
          </Routes>
        </main>
      </div>
      <nav className="tabs" aria-label="Atalhos">
        <Tab to="/" icon="sol">Hoje</Tab><Tab to="/caixa" icon="caixa">Caixa</Tab>
        <button type="button" onClick={() => ui.capture()}><span className="plus" aria-hidden="true">+</span>Anotar</button>
        <Tab to="/agenda" icon="agenda">Agenda</Tab><Tab to="/mais" icon="mais">Mais</Tab>
      </nav>
    </div>
  );
}
const Tab = ({ to, icon, children }: { to: string; icon: Parameters<typeof Icon>[0]['name']; children: ReactNode }) => <NavLink to={to} end><Icon name={icon} />{children}</NavLink>;

function MiniMonth() {
  const db = useDb();
  const { today } = useNow();
  const first = monthStart(today);
  return (
    <Nook title={MONTHS[Number(today.slice(5, 7)) - 1]} className="mini"><Link to="/agenda" aria-label="Abrir agenda"><div className="mini-month">{WEEKDAYS.map((w, i) => <span key={i} className="head">{w[0]}</span>)}
      {range(first, addDays(addMonths(first, 1), -1)).map((d, n) => <span key={d} style={n === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined} className={`${d === today ? 'today' : ''} ${eventsOn(db, d).length || deadlinesOn(db, d).length ? 'has' : ''}`}>{n + 1}</span>)}</div></Link></Nook>
  );
}
function Mais() {
  const s = useSettings();
  return (
    <>
      <PageTitle icon="mais" title="Mais" />
      <div className="tiles">{[...modulesOf(s).filter((m) => !m.fixed), { id: 'ajustes', path: '/ajustes', name: 'Ajustes', icon: 'ajustes' as const }].map((m) => <Link key={m.id} to={m.path} className="card"><Icon name={m.icon} scale={3} />{m.name}</Link>)}</div>
      <Card title="Chega nas próximas entregas"><ul className="plain"><li><b>Dinheiro e recompensas:</b> gastos, cartão, parcelas, dívidas, reservas, wishlist e loja.</li><li><b>Biblioteca e evolução:</b> jogos, séries, fanfics, livros, K-pop, metas, estudos e revisões.</li><li><b>Lembretes:</b> avisos no celular e no iPad e o resumo do dia.</li></ul></Card>
    </>
  );
}
