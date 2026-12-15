// Notificaciones push: suscripción en el iPhone y sincronización con el servicio de avisos.
import { PUSH_API, VAPID_PUBLIC } from '../config';

export interface PushPrefs { must: boolean; rec: boolean; daily: boolean; ending: boolean; codes: boolean; quietFrom: number; quietTo: number }
export const DEFAULT_PUSH_PREFS: PushPrefs = { must: true, rec: true, daily: false, ending: true, codes: true, quietFrom: 23, quietTo: 8 };
export interface PushCreds { id: string; token: string }
export type Prio = Record<string, { s: number; tip?: string }>;

export type PushSupport = 'off' | 'unsupported' | 'install' | 'denied' | 'ok';
export function pushSupport(): PushSupport {
  if (!PUSH_API || !VAPID_PUBLIC) return 'off';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    // En iPhone, Push solo existe dentro de la app añadida a la pantalla de inicio.
    return /iphone|ipad/i.test(navigator.userAgent) && !isStandalone() ? 'install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function keyBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

async function api<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(PUSH_API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error ?? String(r.status));
  return data;
}

/** Pide permiso (debe llamarse tras un toque del usuario) y registra la suscripción. */
export async function enablePush(prefs: PushPrefs, prio: Prio, creds: PushCreds | null): Promise<PushCreds> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('permiso');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) }));
  const r = await api<{ id: string; token?: string }>('/api/subscribe', { subscription: sub.toJSON(), prefs, prio, token: creds?.token });
  return { id: r.id, token: r.token ?? creds!.token };
}

export const updatePush = (c: PushCreds, prefs: PushPrefs, prio?: Prio) => api('/api/update', { ...c, prefs, ...(prio ? { prio } : {}) });
export const testPush = (c: PushCreds) => api<{ status: number }>('/api/test', c);
export async function disablePush(c: PushCreds) {
  try { await api('/api/unsubscribe', c); } finally {
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
  }
}
