// Descarga de fuentes públicas con caché local. Nada aquí se conecta a Niantic ni a la cuenta del juego.
import type { LiveData, Promos, RawMove, RawPkm } from '../engine/model';
import { big, loadBig } from './storage';

export const SD = 'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/';
export const GM = 'https://raw.githubusercontent.com/mgrann03/pokemon-resources/main/';
export const GOCAL = 'raw.githubusercontent.com/othyn/go-calendar/main/dist/';
export const sprite = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

/** Respeto a ScrapedDuck: como mucho una descarga cada 3 h (o 10 min si el usuario pulsa Actualizar). */
export const LIVE_TTL = 3 * 3600_000;
export const LIVE_FORCE_MIN = 10 * 60_000;
const DEX_TTL = 24 * 3600_000;

async function getJSON<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<T>;
}

export const cachedLive = () => loadBig<LiveData>('cache');

/** Devuelve datos en directo si toca refrescar; si no, null (usa la caché). */
export async function fetchLive(cached: LiveData | undefined, force: boolean): Promise<LiveData | null> {
  const age = cached ? Date.now() - cached.t : Infinity;
  if (age < (force ? LIVE_FORCE_MIN : LIVE_TTL)) return null;
  const [events, raids, eggs, research] = await Promise.all(
    (['events', 'raids', 'eggs', 'research'] as const).map(f => getJSON<unknown[]>(`${SD}${f}.min.json`)),
  );
  const live = { events, raids, eggs, research, t: Date.now() } as LiveData;
  await big.set('cache', live);
  return live;
}

export interface DexRaw { pkm: RawPkm[]; fm: RawMove[]; cm: RawMove[]; t: number }
export async function loadDexRaw(): Promise<DexRaw> {
  const cached = await big.get<DexRaw>('dexraw');
  if (cached && Date.now() - cached.t < DEX_TTL) return cached;
  try {
    const [pkm, fm, cm] = await Promise.all([getJSON<RawPkm[]>(GM + 'pogo_pkm.min.json'), getJSON<RawMove[]>(GM + 'pogo_fm.json'), getJSON<RawMove[]>(GM + 'pogo_cm.json')]);
    const raw = { pkm, fm, cm, t: Date.now() };
    await big.set('dexraw', raw);
    return raw;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
}

export async function loadPromos(): Promise<Promos | null> {
  try { return await getJSON<Promos>(import.meta.env.BASE_URL + 'promos.json'); } catch { return null; }
}
