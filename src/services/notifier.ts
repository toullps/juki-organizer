// Notificações do navegador. Só registramos "exibida" quando o navegador de fato aceitou exibir.

export type Capability = 'suportado' | 'nao_suportado' | 'ios_instalar';

export function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function capability(): Capability {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return isIOS() && !isStandalone() ? 'ios_instalar' : 'nao_suportado';
  }
  if (isIOS() && !isStandalone()) return 'ios_instalar';
  return 'suportado';
}

export function permission(): NotificationPermission | 'indisponivel' {
  return 'Notification' in window ? Notification.permission : 'indisponivel';
}

export async function requestPermission(): Promise<NotificationPermission | 'indisponivel'> {
  if (!('Notification' in window)) return 'indisponivel';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Tenta exibir; retorna true somente se o navegador aceitou. */
export async function showSystemNotification(title: string, body: string, opts: { tag: string; url: string; urgent?: boolean }): Promise<boolean> {
  if (permission() !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const options: NotificationOptions & { renotify?: boolean } = { body, tag: opts.tag, data: { url: opts.url }, icon: '/icons/icon-192.png', badge: '/icons/badge-72.png', requireInteraction: !!opts.urgent, silent: false };
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/** Preparação para Web Push: obtém a inscrição quando houver uma chave pública de servidor (backend futuro). */
export async function subscribePush(vapidPublicKey?: string): Promise<PushSubscription | null> {
  if (!vapidPublicKey || !('PushManager' in window)) return null;
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}
