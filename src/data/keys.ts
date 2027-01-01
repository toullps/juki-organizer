import { cloud } from './cloud';

/** Chaves para atalhos, widgets e calendário. O texto da chave só existe na resposta de quem criou. */
export type Scope = 'add' | 'use' | 'cal';
export interface DeviceKey { id: string; name: string; scope: Scope; created_at: string; used_at: string | null }
export const SCOPES: Record<Scope, { name: string; does: string }> = {
  add: { name: 'Atalhos', does: 'Só acrescenta: gastos, anotações e recados. Não lê nem apaga nada.' },
  use: { name: 'Widgets', does: 'Lê o que os cartões mostram e marca só o que você tocar.' },
  cal: { name: 'Calendário', does: 'Só mostra os compromissos.' },
};
const call = async <T,>(name: string, args?: object): Promise<T> => {
  const { data, error } = await cloud!.rpc(name, args);
  if (error) throw new Error(error.code === 'PGRST202' ? 'Falta ligar esta parte no servidor.' : /demais/.test(error.message) ? 'Já há 20 chaves. Cancele uma antes.' : 'Não deu certo agora. Tente de novo com internet.');
  return data as T;
};
export const listKeys = () => call<DeviceKey[]>('key_list');
export const newKey = (scope: Scope, label: string) => call<string>('key_new', { scope, label, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
export const dropKey = (id: string) => call<null>('key_drop', { key_id: id });

/** O código que a pessoa cola no Scriptable uma vez. Ele busca os cartões no site, então melhorias chegam sozinhas. */
export const loader = (key: string, site: string) => `// pearl: não mostre este código para ninguém, ele tem a sua chave.
const CHAVE = "${key}";
const SITE = "${site}";
const fm = FileManager.local(), arquivo = fm.joinPath(fm.documentsDirectory(), "juki-widgets.js");
try {
  const r = new Request(SITE + "/widgets/juki.js");
  r.timeoutInterval = 10;
  const texto = await r.loadString();
  if (r.response.statusCode === 200 && texto.startsWith("// juki-widgets")) fm.writeString(arquivo, texto);
} catch (e) {}
await importModule(arquivo)({ CHAVE, SITE, ATALHO: "Anotar no pearl" });
`;
