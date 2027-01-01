import { useEffect, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Agenda } from '../pages/Agenda';
import { Ajustes, Pontos } from '../pages/Ajustes';
import { BoasVindas, Chegada, Login } from '../pages/Entrada';
import { Area, Areas } from '../pages/Areas';
import { Biblioteca } from '../pages/Biblioteca';
import { Topico, Topicos } from '../pages/Estudos';
import { Evolucao, Revisoes } from '../pages/Evolucao';
import { Meta, Metas } from '../pages/Metas';
import { Dinheiro } from '../pages/Dinheiro';
import { Kpop } from '../pages/Kpop';
import { Celular } from '../pages/Celular';
import { Compartilhar } from '../pages/Compartilhar';
import { Loja } from '../pages/Loja';
import { Wishlist } from '../pages/Wishlist';
import { Busca } from '../pages/Busca';
import { Aviso, Lembretes } from '../pages/Lembretes';
import { Foco } from '../pages/Foco';
import { Hoje } from '../pages/Hoje';
import { Habitos } from '../pages/Habitos';
import { Casa } from '../pages/Listas';
import { Tarefas } from '../pages/Tarefas';
import { blankNote, Nota, Notas } from '../pages/Notas';
import { Projeto, ProjetoJunto, Projetos } from '../pages/Projetos';
import { Tudo } from '../pages/Tudo';
import { Retorno } from '../pages/Retorno';
import { DrPage, PersonPage } from '../pages/Drs';
import { UsDot, UsPage } from '../pages/Us';
import { isDark } from '../core/themes';
import { ownList } from '../core/kpop';
import { Alimentacao } from '../pages/Agua';
import { Doll, faceOf, lastWho, MyDoll, useWho } from '../ui/doll';
import { Button, Card, Icon } from '../ui/kit';
import { remember } from '../ui/look';
import { usePhoto } from '../ui/photos';
import { TimerBar } from '../pages/parts';
import { GROUPS, modulesOf, US_PAGES } from './modules';
import { StoreProvider, useAccount, useNow, useSettings, useSnap, useStore } from './store';
import { UiProvider, useUi, type CaptureOptions } from './ui';

export function App() {
  const { account, stayLocal, goLogin } = useAccount();
  const wait = <main className="lone"><Doll who={lastWho()} act="walk" size={96} /><p>Abrindo</p></main>;
  if (account.state === 'loading') return wait;
  if (account.state === 'out' || account.state === 'recover') return <Login key={account.state} recover={account.state === 'recover'} stayLocal={stayLocal} />;
  return <StoreProvider key={account.scope} scope={account.scope} guest={account.guest} wait={wait}><Look /><BrowserRouter><UiProvider><Frame email={account.email} goLogin={goLogin} /><Toasts /></UiProvider></BrowserRouter></StoreProvider>;
}
/** Aplica as preferências de conforto na página inteira. */
function Look() {
  const s = useSettings();
  const { today, time } = useNow();
  const dark = isDark(s, today, time);
  useEffect(() => {
    Object.assign(document.documentElement.dataset, { theme: dark ? 'dark' : 'light', text: s.text, contrast: s.contrast, motion: s.motion ? 'on' : 'off', ornaments: s.ornaments ? 'on' : 'off', palette: s.palette, backdrop: s.backdrop, charm: s.charm });
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
    remember({ theme: dark ? 'dark' : 'light', palette: s.palette, charm: s.charm });
    appIcon(s.palette === 'gotico');
  }, [dark, s.text, s.contrast, s.motion, s.ornaments, s.palette, s.backdrop, s.charm]);
  return null;
}
/** Ícone de quem põe o app na Tela de Início. */
function appIcon(dark: boolean) {
  const set = (rel: string, to: string) => document.querySelector(`link[rel="${rel}"]`)?.setAttribute('href', to);
  const dir = dark ? '/icons/gotico-' : '/icons/';
  set('icon', `${dir}icon-192.png`); set('apple-touch-icon', `${dir}apple-touch-icon.png`); set('manifest', dark ? '/gotico.webmanifest' : '/manifest.webmanifest');
}
function Toasts() {
  const store = useStore();
  const { toast } = useSnap();
  useEffect(() => { if (!toast) return; const t = window.setTimeout(store.dismiss, 9000); return () => window.clearTimeout(t); }, [toast, store]);
  return <div className="toasts" role="status" popover="manual" ref={(el) => { if (!el) return; if (toast) { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } else if (el.matches(':popover-open')) el.hidePopover(); }}>{toast && <div className="toast"><span>{toast.text}</span>{toast.undo && <Button kind="text" onClick={toast.undo}>Desfazer</Button>}<Button kind="text" aria-label="Fechar aviso" onClick={store.dismiss}>×</Button></div>}</div>;
}

const topicPath = (t: string) => `/interesse/${encodeURIComponent(t)}`;
/** Tocar em um aviso com o app já aberto leva à página certa. */
function useNoticeLinks() {
  const go = useNavigate();
  useEffect(() => {
    const on = (e: MessageEvent) => { const to = (e.data as { go?: unknown } | null)?.go; if (typeof to === 'string' && /^\/(?!\/)/.test(to)) go(to); };
    navigator.serviceWorker?.addEventListener('message', on);
    return () => navigator.serviceWorker?.removeEventListener('message', on);
  }, [go]);
}
/** Atalhos do ícone: /?novo=nota e /?novo=gasto abrem o campo já no tipo certo. */
function useQuickOpen(ready: boolean) {
  const go = useNavigate();
  const ui = useUi();
  const { search, pathname } = useLocation();
  useEffect(() => {
    const what = new URLSearchParams(search).get('novo');
    if (!ready || pathname !== '/' || (what !== 'nota' && what !== 'gasto')) return;
    ui.capture({ to: what === 'gasto' ? 'money' : 'note' });
    go('/', { replace: true });
  }, [ready, search, pathname, go, ui]);
}
function Frame({ email, goLogin }: { email?: string; goLogin: () => void }) {
  const s = useSettings();
  const ui = useUi();
  const { sync, ready } = useSnap();
  const store = useStore();
  const menuPhoto = usePhoto('menu');
  const face = faceOf(useWho());
  const { today } = useNow();
  const { pathname, search } = useLocation();
  const go = useNavigate();
  useNoticeLinks();
  useQuickOpen(store.guest ? ownList(s) : !!s.welcomed);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname, s.welcomed]);
  // Quem já tinha entrado antes de a conta virar convidada também passa pela chegada, uma vez.
  if (store.guest ? !ownList(s) : !s.welcomed) return !ready ? <main className="lone"><MyDoll act="walk" size={96} /><p>Abrindo</p></main> : store.guest ? <Chegada /> : <BoasVindas />;
  if (pathname.startsWith('/foco/')) return <main className="lone"><Routes><Route path="/foco/:key" element={<Foco />} /></Routes></main>;
  const modules = modulesOf(s);
  const shown = (id: string) => modules.some((m) => m.id === id);
  const elsewhere = pathname !== '/' && !(shown('agenda') && pathname === '/agenda') && !(shown('us') ? /^\/us(\/|$)/.test(pathname) : shown('notas') && /^\/notas(\/|$)/.test(pathname));
  return (
    <div className="shell" data-page={pathname === '/' ? 'hoje' : pathname === '/agenda' ? 'agenda' : pathname === '/kpop' || pathname.startsWith('/interesse/') ? 'kpop' : /^\/us(\/|$)/.test(pathname) ? 'us' : pathname === '/mais' ? 'tudo' : pathname === '/alimentacao' ? 'alimentacao' : pathname === '/biblioteca' ? 'biblioteca' : pathname === '/dinheiro' ? 'dinheiro' : 'outra'}>
      <aside>
        <div className="brand"><Link to="/"><span className="portrait" {...menuPhoto}><img src={face} alt="" /></span><b>{s.title || 'pearl'}</b></Link>
          <button type="button" className="icon-btn" aria-label="+ Anotar" title="Anotar" onClick={() => ui.capture()}><Icon name="nota" /></button></div>
        <nav aria-label="Principal">
          {GROUPS.map(([name, ids]) => { const list = modules.filter((m) => ids.includes(m.id)); return list.length > 0 && <div key={name}>{name ? <small>{name}</small> : <NavLink to="/busca"><Icon name="busca" />Buscar</NavLink>}{name === 'us' ? US_PAGES.map((p) => <NavLink key={p.path} to={p.path} end><Icon name={p.icon} />{p.name}{p.path === '/us' && <UsDot at="feed" />}{p.path === '/us/planos' && <UsDot at="planos" />}</NavLink>) : list.map((m) => <NavLink key={m.id} to={m.path} end={m.fixed}><Icon name={m.icon} />{m.name}</NavLink>)}{name === 'Para mim' && s.topics?.map((t) => <NavLink key={t} to={topicPath(t)}><Icon name="favorito" />{t}</NavLink>)}</div>; })}
          <div><small>Sistema</small><NavLink to="/ajustes"><Icon name="ajustes" />Ajustes</NavLink></div>
        </nav>
        {sync === 'offline' && <p className="fine aside-foot">Sem conexão. Está tudo salvo aqui.</p>}
      </aside>
      <div className="body">
        <main id="conteudo">
          <TimerBar />
          <Routes>
            <Route path="/" element={<Hoje />} />
            <Route path="/caixa" element={<Navigate to="/notas" replace />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/tarefas" element={<Tarefas />} />
            <Route path="/casa" element={<Casa />} />
            <Route path="/habitos" element={<Habitos />} />
            <Route path="/alimentacao" element={<Alimentacao />} />
            <Route path="/projetos" element={<Projetos />} />
            <Route path="/projetos/:id" element={<Projeto />} />
            <Route path="/notas" element={<Notas />} />
            <Route path="/notas/:id" element={<Nota />} />
            <Route path="/dinheiro" element={<Dinheiro />} />
            <Route path="/wishlist" element={<Wishlist />} />
            <Route path="/kpop" element={<Kpop />} />
            <Route path="/us" element={<UsPage />} />
            <Route path="/us/:part" element={<UsPage />} />
            <Route path="/us/drs/:id" element={<DrPage />} />
            <Route path="/us/drs/:id/:who" element={<PersonPage />} />
            <Route path="/us/projetos/:id" element={<ProjetoJunto />} />
            <Route path="/interesse/:name" element={<Interesse />} />
            <Route path="/loja" element={<Loja />} />
            <Route path="/biblioteca" element={<Biblioteca />} />
            <Route path="/metas" element={<Metas />} />
            <Route path="/metas/:id" element={<Meta />} />
            <Route path="/areas" element={<Areas />} />
            <Route path="/areas/:name" element={<Area />} />
            <Route path="/estudos" element={<Topicos key="study" sphere="study" />} />
            <Route path="/estudos/:id" element={<Topico sphere="study" />} />
            <Route path="/trabalho" element={<Topicos key="work" sphere="work" />} />
            <Route path="/trabalho/:id" element={<Topico sphere="work" />} />
            <Route path="/evolucao" element={<Evolucao />} />
            <Route path="/revisoes" element={<Revisoes />} />
            <Route path="/pontos" element={<Pontos />} />
            <Route path="/retorno" element={<Retorno />} />
            <Route path="/ajustes" element={<Ajustes email={email} goLogin={goLogin} />} />
            <Route path="/celular" element={<Celular />} />
            <Route path="/compartilhar" element={<Compartilhar />} />
            <Route path="/lembretes" element={<Lembretes />} />
            <Route path="/aviso/:ref" element={<Aviso key={pathname} />} />
            <Route path="/busca" element={<Busca />} />
            <Route path="/mais" element={<Tudo />} />
            <Route path="*" element={<Card><p>Essa página não existe. <Link to="/">Voltar para hoje</Link></p></Card>} />
          </Routes>
        </main>
      </div>
      <nav className="tabs" aria-label="Atalhos">
        <div><Tab to="/" icon="sol">Hoje</Tab>{shown('agenda') && <Tab to="/agenda" icon="agenda">Agenda</Tab>}{shown('us') ? <NavLink to="/us"><Icon name="us" />us<UsDot /></NavLink> : shown('notas') && <Tab to="/notas" icon="nota">Anotações</Tab>}<NavLink to="/mais" className={() => (elsewhere ? 'active' : '')}><Icon name="mais" />Tudo</NavLink></div>
        <button type="button" aria-label="Anotar" onClick={() => /^\/notas(\/|$)/.test(pathname) ? go(blankNote(new URLSearchParams(search).get('c') ?? undefined)) : ui.capture(pathname === '/tarefas' ? { to: 'task', date: today } : CAPTURE[pathname])}><Icon name="soma" scale={2.6} /></button>
      </nav>
    </div>
  );
}
/** Em algumas páginas, o + já abre no tipo certo. */
const CAPTURE: Record<string, CaptureOptions | undefined> = { '/casa': { to: 'task', area: 'Casa' }, '/habitos': { to: 'habit' }, '/projetos': { to: 'project' }, '/dinheiro': { to: 'money' }, '/wishlist': { to: 'wish' }, '/biblioteca': { to: 'media' }, '/metas': { to: 'goal' } };
const Tab = ({ to, icon, children }: { to: string; icon: Parameters<typeof Icon>[0]['name']; children: ReactNode }) => <NavLink to={to} end={to === '/'}><Icon name={icon} />{children}</NavLink>;

function Interesse() {
  const { name = '' } = useParams();
  return <Kpop key={name} topic={name} />;
}
