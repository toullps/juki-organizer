import type { Db } from '../core/model';
import { queue } from '../core/reminders';
import { cloud } from './cloud';

/** Como este aparelho está em relação aos avisos. */
export type DeviceState = 'no-account' | 'install' | 'unsupported' | 'blocked' | 'off' | 'on';
const FLAG = 'juki2027:avisos';
const flag = { get: () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } }, set: (on: boolean) => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* sem armazenamento */ } } };
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const needsInstall = () => apple() && !installed();

const ready = async () => {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<undefined>((r) => { window.setTimeout(() => r(undefined), 8000); })]);
  if (!reg) throw new Error('sem service worker');
  return reg;
};
export async function deviceState(online: boolean): Promise<DeviceState> {
  if (needsInstall()) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (!online) return 'no-account';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted' || !flag.get()) return 'off';
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}
const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
// O Safari pode não informar a chave; nesse caso fica a inscrição atual.
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !a || a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);
const label = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? 'iPhone' : apple() ? 'iPad' : /Android/.test(u) ? 'Celular Android' : /Windows/.test(u) ? 'Computador Windows' : /Mac/.test(u) ? 'Mac' : 'Este aparelho'; };

async function register() {
  const { data, error } = await cloud!.functions.invoke<{ key: string }>('avisos', { body: { action: 'key' } });
  if (error || !data?.key) throw error ?? new Error('sem chave');
  const key = bytes(data.key);
  const reg = await ready();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !same(sub.options?.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  const saved = await cloud!.from('push_devices').upsert({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth, label: label() }, { onConflict: 'user_id,endpoint' });
  if (saved.error) throw saved.error;
  flag.set(true);
}
/** Precisa ser chamada direto de um toque: o navegador só pergunta assim. */
export async function turnOn(): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await register();
  return true;
}
/** Devolve quantos aparelhos continuam ligados. */
export async function turnOff(): Promise<number> {
  flag.set(false);
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
  if (sub) { await cloud!.from('push_devices').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  const { count } = await cloud!.from('push_devices').select('endpoint', { count: 'exact', head: true });
  return count ?? 0;
}
/** Os aparelhos desta conta que recebem avisos. */
export async function devices(): Promise<string[]> {
  const { data, error } = await cloud!.from('push_devices').select('label').order('created_at');
  if (error) throw error;
  return (data as { label: string }[]).map((d) => d.label || 'Aparelho');
}
/** O navegador pode trocar o endereço do aparelho; ao abrir o app ele é gravado de novo. */
export async function refresh() { if (flag.get() && 'Notification' in window && Notification.permission === 'granted') await register(); }
export async function test(): Promise<boolean> {
  const sub = await (await ready()).pushManager.getSubscription();
  if (!sub) return false;
  const { data, error } = await cloud!.functions.invoke<{ sent: number }>('avisos', { body: { action: 'test', endpoint: sub.endpoint } });
  return !error && !!data?.sent;
}
/** Envia a lista de avisos só quando ela muda. */
export class Scheduler {
  private last?: string;
  async upload(db: Db) {
    const items = queue(db, new Date());
    const text = JSON.stringify(items);
    if (text === this.last || (!items.length && this.last === undefined && !flag.get())) return;
    const { error } = await cloud!.rpc('set_reminders', { items });
    if (error) throw error;
    this.last = text;
  }
}
