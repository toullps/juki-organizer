import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Eye, EyeOff, KeyRound, LogIn, Mail, UserPlus } from 'lucide-react';
import { supabase, cloudEnabled } from '@/services/supabase';
import { authErrorPt } from '@/services/cloud';
import { CloudFileRepository } from '@/services/cloudFiles';
import { setFileRepo } from '@/services';
import { LocalFileRepository } from '@/services/localRepository';
import { StoreProvider } from '@/state/store';
import { Brand } from '@/components/layout/AppShell';
import { Button, Field, Input, Notice } from '@/components/ui';

type Mode = 'entrar' | 'criar' | 'esqueci' | 'nova-senha';

/** Com Supabase ativo, exige login e entrega os dados da conta; senão, só local. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(cloudEnabled ? undefined : null);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) { setFileRepo(new LocalFileRepository()); return; }
    const repo = new CloudFileRepository(userId);
    setFileRepo(repo);
    repo.retryPending().catch(() => undefined);
    const onOnline = () => repo.retryPending().catch(() => undefined);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId]);

  if (!cloudEnabled) return <StoreProvider>{children}</StoreProvider>;
  if (session === undefined) return <Splash />;
  if (recovery && session) return <AuthScreen initialMode="nova-senha" onDone={() => setRecovery(false)} />;
  if (!session) return <AuthScreen initialMode="entrar" />;
  return (
    <StoreProvider key={session.user.id} userId={session.user.id} email={session.user.email}>
      {children}
    </StoreProvider>
  );
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg">
      <div className="anim-fade"><Brand /></div>
    </div>
  );
}

function AuthScreen({ initialMode, onDone }: { initialMode: Mode; onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const go = (m: Mode) => { setMode(m); setError(null); setInfo(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(null); setInfo(null);
    try {
      const redirect = window.location.origin + '/';
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (!data.session) {
          setInfo(`Enviamos um link de confirmação para ${email.trim()}. Abra o e-mail, confirme e depois entre aqui.`);
          setMode('entrar');
        }
      } else if (mode === 'esqueci') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect });
        if (error) throw error;
        setInfo('Se existir uma conta com esse e-mail, chega um link para criar uma senha nova.');
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        onDone?.();
      }
    } catch (err) {
      setError(authErrorPt(err));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, [string, string]> = {
    entrar: ['Entrar', 'Seus dados ficam salvos na sua conta e aparecem no celular, no iPad e no computador.'],
    criar: ['Criar conta', 'Use um e-mail que você acessa: vamos mandar um link de confirmação.'],
    esqueci: ['Esqueci a senha', 'Informe seu e-mail para receber um link e criar uma senha nova.'],
    'nova-senha': ['Nova senha', 'Escolha uma senha nova para a sua conta.'],
  };
  const [title, subtitle] = titles[mode];
  const submitIcon = mode === 'entrar' ? LogIn : mode === 'criar' ? UserPlus : mode === 'esqueci' ? Mail : KeyRound;
  const submitLabel = mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : mode === 'esqueci' ? 'Enviar link' : 'Salvar nova senha';

  return (
    <div className="pt-safe flex min-h-dvh flex-col items-center justify-center bg-bg px-5 py-10">
      <div className="anim-in w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Brand /></div>
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-softsm">
          <div className="h-2 bg-accent-200" aria-hidden />
          <form onSubmit={submit} className="flex flex-col gap-4 p-6">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-ink">{title}</h1>
              <p className="mt-1 text-sm text-muted">{subtitle}</p>
            </div>
            {info && <Notice tone="ok">{info}</Notice>}
            {error && <Notice tone="danger">{error}</Notice>}
            {mode !== 'nova-senha' && (
              <Field label="E-mail">
                <Input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />
              </Field>
            )}
            {mode !== 'esqueci' && (
              <Field label={mode === 'nova-senha' ? 'Senha nova' : 'Senha'} hint={mode !== 'entrar' ? 'Pelo menos 6 caracteres.' : undefined}>
                <div className="relative">
                  <Input type={show ? 'text' : 'password'} autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="pr-11" />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-sunken" aria-label={show ? 'Esconder senha' : 'Mostrar senha'}>
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
            )}
            <Button type="submit" variant="primary" icon={submitIcon} block disabled={busy}>{busy ? 'Aguarde…' : submitLabel}</Button>
            {mode === 'entrar' && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button type="button" className="text-accent-ink underline-offset-2 hover:underline" onClick={() => go('esqueci')}>Esqueci a senha</button>
                <button type="button" className="font-medium text-accent-ink underline-offset-2 hover:underline" onClick={() => go('criar')}>Criar conta</button>
              </div>
            )}
            {(mode === 'criar' || mode === 'esqueci') && (
              <button type="button" className="text-sm text-accent-ink underline-offset-2 hover:underline" onClick={() => go('entrar')}>Já tenho conta, quero entrar</button>
            )}
          </form>
        </div>
        <p className="mt-6 text-center text-xs text-faint">Cada conta só enxerga os próprios dados.</p>
      </div>
    </div>
  );
}
