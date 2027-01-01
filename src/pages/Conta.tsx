import { useState, type FormEvent } from 'react';
import { useStore } from '../app/store';
import { authMessage, cloud } from '../data/cloud';
import { Local } from '../data/local';
import { Button, Field } from '../ui/kit';

export const topicsIn = (text: string) => [...new Set(text.split(/[,\n]/).map((x) => x.trim().replace(/[/?#%]/g, ' ').slice(0, 30).trim()).filter((x) => x && x.toLowerCase() !== 'k-pop'))].slice(0, 12);

/** Trocar a senha por dentro do app não depende de e-mail. */
export function Password() {
  const store = useStore();
  const [open, set] = useState(false);
  const [value, type] = useState('');
  const [message, say] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await cloud!.auth.updateUser({ password: value });
    if (error) return say(authMessage(error));
    type(''); say(''); set(false); store.say('Senha trocada');
  };
  if (!open) return <Button onClick={() => set(true)}>Trocar senha</Button>;
  return <form className="note stack tight" onSubmit={submit}>
    <Field label="Senha nova" hint="Pelo menos 8 caracteres">{(x) => <input id={x} type="password" autoComplete="new-password" required minLength={8} value={value} onChange={(e) => type(e.target.value)} />}</Field>
    {message && <p role="status">{message}</p>}
    <div className="actions"><Button kind="main" type="submit">Trocar</Button><Button kind="text" onClick={() => { type(''); set(false); }}>Cancelar</Button></div>
  </form>;
}
/** Apaga a conta e tudo que é dela na nuvem. Pede a palavra escrita, porque não tem volta. */
export function EndAccount() {
  const store = useStore();
  const [open, set] = useState(false);
  const [word, type] = useState('');
  const end = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await cloud!.rpc('delete_my_account');
    if (error) return store.say('Não consegui apagar agora. Tente de novo com internet.');
    const { scope } = store.local;
    store.close();
    await Local.destroy(scope).catch(() => undefined);
    await cloud!.auth.signOut({ scope: 'local' });
  };
  if (!open) return <Button kind="text" onClick={() => set(true)}>Apagar a conta</Button>;
  return <form className="note stack tight" onSubmit={end}>
    <p>Isso apaga a conta e todos os seus dados, sem volta. Se quiser guardar algo, baixe o backup antes.</p>
    <Field label="Escreva APAGAR para confirmar">{(x) => <input id={x} autoComplete="off" value={word} onChange={(e) => type(e.target.value)} />}</Field>
    <div className="actions"><Button type="submit" disabled={word.trim().toUpperCase() !== 'APAGAR'}>Apagar tudo</Button><Button kind="text" onClick={() => { type(''); set(false); }}>Cancelar</Button></div>
  </form>;
}
