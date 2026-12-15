// Persistencia local. Preferencias pequeñas en localStorage (claves "pg.*", las mismas que la versión 1,
// así no se pierde nada); datos grandes (colección, historial de XP, gastos, cachés) en IndexedDB.
import { createStore, del, get, set } from 'idb-keyval';

const db = createStore('pogo-asistente', 'kv');

export const prefs = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem('pg.' + k); return v == null ? d : (JSON.parse(v) as T); } catch { return d; }
  },
  set(k: string, v: unknown) {
    try { localStorage.setItem('pg.' + k, JSON.stringify(v)); } catch { /* sin espacio o modo privado */ }
  },
  del(k: string) { try { localStorage.removeItem('pg.' + k); } catch { /* nada */ } },
};

/** IndexedDB puede quedarse colgada (modo privado, navegadores raros): nunca esperamos más de 3 s. */
const within = <T,>(p: Promise<T>, fallback: T, ms = 3000) =>
  Promise.race([p, new Promise<T>(r => setTimeout(() => r(fallback), ms))]).catch(() => fallback);

export const big = {
  get<T>(k: string): Promise<T | undefined> { return within(get<T>(k, db), undefined); },
  async set(k: string, v: unknown): Promise<boolean> { return within(set(k, v, db).then(() => true), false); },
  async del(k: string) { try { await del(k, db); } catch { /* nada */ } },
};

/** Claves de la versión 1 que pasan de localStorage a IndexedDB. */
const MIGRATE = ['col', 'lv', 'spend', 'cache'] as const;

/** Lee un dato grande; si solo existe en localStorage (versión 1), lo mueve a IndexedDB. */
export async function loadBig<T>(k: (typeof MIGRATE)[number]): Promise<T | undefined> {
  const v = await big.get<T>(k);
  if (v !== undefined) return v;
  const old = prefs.get<T | null>(k, null);
  if (old != null && (await big.set(k, old))) prefs.del(k);
  return old ?? undefined;
}

export async function wipeAll() {
  try { Object.keys(localStorage).filter(k => k.startsWith('pg.')).forEach(k => localStorage.removeItem(k)); } catch { /* nada */ }
  for (const k of [...MIGRATE, 'dexraw']) await big.del(k);
}
