// Estado global con signals de Preact.
import { computed, effect, signal } from '@preact/signals';
import type { Ctx } from '../engine/advice';
import { allTops, type Tops } from '../engine/battle';
import { buildDex } from '../engine/battle';
import type { Focus } from '../engine/budget';
import { matchDex } from '../engine/collection';
import { dayKey, toEv } from '../engine/dates';
import type { Dex, Ev, LiveData, MyMon, Promos } from '../engine/model';
import { quickList, quickMons, type KwLang } from '../engine/search';
import type { PType } from '../engine/types';
import type { LevelState } from '../engine/xp';
import { cachedLive, fetchLive, loadDexRaw, loadPromos } from '../data/sources';
import { big, loadBig, prefs } from '../data/storage';
import { eventInfo } from '../engine/advice';
import { DEFAULT_PUSH_PREFS, updatePush, type Prio, type PushCreds, type PushPrefs } from '../data/push';

// ---------- Preferencias persistentes ----------
function persisted<T>(key: string, d: T) {
  const s = signal<T>(prefs.get(key, d));
  effect(() => prefs.set(key, s.value));
  return s;
}
export const evFilter = persisted('evf', 'todo');
export const rankType = persisted<PType>('type', 'Fighting');
export const quick = persisted<Record<string, number>>('quick', {});
export const quickType = persisted<'all' | PType>('qtype', 'all');
export const kwLang = persisted<KwLang>('kwlang', 'es');
export const colType = persisted<PType>('coltype', 'Fighting');
export const focus = signal<Focus>(prefs.get<string>('focus', 'pase') === 'raids' ? 'raids' : 'pase');
effect(() => prefs.set('focus', focus.value));
export const coins = persisted('coins', 0);
export const budget = persisted('budget', 10);
export const shinySet = persisted<string[]>('shiny', []);
export const routine = persisted<{ day: string; done: Record<string, boolean> }>('routine', { day: '', done: {} });
export const theme = persisted<'auto' | 'light' | 'dark'>('theme', 'auto');
export interface PassCfg { hostFree: number; premium: number; premiumPerDay: number; remote: number; coinsPerDay: number; remoteLimit: number }
export const passCfg = persisted<PassCfg>('passes', { hostFree: 1, premium: 0, premiumPerDay: 2, remote: 0, coinsPerDay: 50, remoteLimit: 10 });

export const routineToday = computed(() => (routine.value.day === dayKey() ? routine.value.done : {}));

// ---------- Datos grandes (IndexedDB) ----------
export interface Collection { mons: MyMon[]; t: number }
export interface Spend { id: number; m: string; n: string; v: number }
export const col = signal<Collection | null>(null);
export const level = signal<LevelState>({ level: 41, into: 0, hist: [] });
export const spend = signal<Spend[]>([]);
let bigReady = false;
/** true cuando ya se han leído los datos locales del usuario */
export const ready = signal(false);
effect(() => { const v = col.value; if (bigReady) void big.set('col', v); });
effect(() => { const v = level.value; if (bigReady) void big.set('lv', v); });
effect(() => { const v = spend.value; if (bigReady) void big.set('spend', v); });

// ---------- Datos en directo ----------
export type LoadState = 'loading' | 'ok' | 'offline' | 'error';
export const live = signal<LiveData | null>(null);
export const liveState = signal<LoadState>('loading');
export const dex = signal<Dex | null>(null);
export const tops = signal<Tops>({});
export const dexState = signal<LoadState>('loading');
export const promos = signal<Promos | null>(null);
export const now = signal(new Date());
setInterval(() => { now.value = new Date(); }, 60_000);

export const events = computed<Ev[]>(() => (live.value?.events ?? []).map(toEv));
export const raids = computed(() => live.value?.raids ?? []);
export const eggs = computed(() => live.value?.eggs ?? []);
export const research = computed(() => live.value?.research ?? []);

export const quickItems = computed(() => quickList(tops.value));
export const myMons = computed<MyMon[]>(() => [...(col.value?.mons ?? []), ...quickMons(quickItems.value, quick.value)]);
export const owned = computed<Set<number> | null>(() => {
  const d = dex.value, mons = myMons.value;
  if (!d || !mons.length) return null;
  return new Set(mons.map(m => matchDex(d, m)?.id).filter((x): x is number => !!x));
});
export const ctx = computed<Ctx>(() => ({ dex: dex.value, tops: tops.value, owned: owned.value, now: now.value }));

// ---------- Carga ----------
export async function refresh(force = false) {
  const cached = live.value ?? (await cachedLive());
  if (cached && !live.value) live.value = cached;
  if (!cached) liveState.value = 'loading';
  try {
    const fresh = await fetchLive(cached, force);
    if (fresh) live.value = fresh;
    liveState.value = 'ok';
  } catch (e) {
    console.error(e);
    liveState.value = cached ? 'offline' : 'error';
  }
}

async function loadDex() {
  try {
    const raw = await loadDexRaw();
    const d = buildDex(raw.pkm, raw.fm, raw.cm);
    await new Promise(r => setTimeout(r, 0)); // deja pintar antes del cálculo pesado
    tops.value = allTops(d);
    dex.value = d;
    dexState.value = 'ok';
  } catch (e) {
    console.error(e);
    dexState.value = 'error';
  }
}

export async function init() {
  const [c, lv, sp] = await Promise.all([loadBig<Collection | null>('col'), loadBig<LevelState>('lv'), loadBig<Spend[]>('spend')]);
  if (c) col.value = c;
  if (lv) level.value = { level: lv.level ?? 41, into: lv.into ?? 0, hist: lv.hist ?? [] };
  if (sp) spend.value = sp;
  bigReady = true;
  ready.value = true;
  // Primero lo local (rápido); la red sigue en segundo plano.
  live.value = (await cachedLive()) ?? null;
  void loadPromos().then(p => { promos.value = p; });
  void refresh(false);
  void loadDex();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(false); });
}

// ---------- Avisos breves ----------
export const toastMsg = signal('');
let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string) {
  toastMsg.value = msg;
  clearTimeout(toastT);
  toastT = setTimeout(() => { toastMsg.value = ''; }, 2600);
}

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copiado: pégalo en el juego'); }
  catch { window.prompt('Copia este texto', text); }
}

// ---------- Avisos push ----------
export const pushCreds = persisted<PushCreds | null>('push', null);
export const pushPrefs = persisted<PushPrefs>('pushprefs', DEFAULT_PUSH_PREFS);

/** Prioridad de cada evento de las próximas 2 semanas tal como la calcula la app (con tus atacantes y Pokédex). */
export const pushPrio = computed<Prio>(() => {
  const c = ctx.value, n = +c.now;
  const out: Prio = {};
  for (const e of events.value) {
    if (!e.s || (e.e && +e.e <= n) || +e.s - n > 14 * 86400000) continue;
    const i = eventInfo(c, e);
    out[e.eventID] = { s: i.score, ...(i.tips[0] ? { tip: i.tips[0].slice(0, 200) } : {}) };
  }
  return out;
});

// Sube la prioridad al servicio cuando cambia (solo con las estadísticas ya cargadas, para que sea fiable).
let lastPrio = prefs.get('pushsync', '');
effect(() => {
  const c = pushCreds.value, p = pushPrio.value;
  if (!c || dexState.value !== 'ok' || !Object.keys(p).length) return;
  const sig = JSON.stringify(p);
  if (sig === lastPrio) return;
  lastPrio = sig;
  void updatePush(c, pushPrefs.peek(), p).then(() => prefs.set('pushsync', sig)).catch(() => { lastPrio = ''; });
});
