// Servicio de avisos del Asistente PoGo (Cloudflare Worker).
// Guarda suscripciones push y preferencias en KV; cada 15 min envía los avisos que tocan.
// Solo lee datos públicos (ScrapedDuck y promos.json de la app). Nunca toca Niantic ni la cuenta del juego.
import { DEFAULT_PREFS, codeAlerts, computeAlerts, type Alert, type EvLite, type Prefs, type Prio } from './alerts';
import { PUSH_HOSTS, b64u, sendPush, type PushSub, type Vapid } from './webpush';

interface KV {
  get(key: string, type: 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}
export interface Env {
  KV: KV;
  VAPID_PUBLIC: string;
  VAPID_PRIVATE_JWK: string; // secreto
  APP_ORIGIN: string;        // https://javiergarcia132008-glitch.github.io
  APP_URL: string;           // https://javiergarcia132008-glitch.github.io/pogo-asistente/
  MAX_SUBS?: string;
}

interface Rec { id: string; tokenHash: string; sub: PushSub; prefs: Prefs; prio: Prio; created: number; sent: Record<string, number>; lastTest?: number }
interface Data { t: number; events: EvLite[]; codes: Record<string, { first: number; reward?: string }> }

const SD_EVENTS = 'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.min.json';
const DATA_TTL = 3 * 3600_000; // respeto a ScrapedDuck: como mucho cada 3 h
const MAX_BODY = 64 * 1024;

const sha = async (s: string) => b64u.enc(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const vapid = (env: Env): Vapid => ({ publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.APP_URL });

// ---------- Validación ----------
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const hour = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23 ? (v as number) : d);
function cleanPrefs(p: unknown): Prefs {
  const o = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
  const d = DEFAULT_PREFS;
  return { must: bool(o.must, d.must), rec: bool(o.rec, d.rec), daily: bool(o.daily, d.daily), ending: bool(o.ending, d.ending), codes: bool(o.codes, d.codes), quietFrom: hour(o.quietFrom, d.quietFrom), quietTo: hour(o.quietTo, d.quietTo) };
}
function cleanPrio(p: unknown): Prio {
  const out: Prio = {};
  if (!p || typeof p !== 'object') return out;
  for (const [k, v] of Object.entries(p as Record<string, unknown>).slice(0, 300)) {
    const o = v as { s?: unknown; tip?: unknown };
    if (typeof k !== 'string' || k.length > 120 || !o || typeof o.s !== 'number') continue;
    out[k] = { s: Math.max(0, Math.min(3, Math.round(o.s))), ...(typeof o.tip === 'string' ? { tip: o.tip.slice(0, 200) } : {}) };
  }
  return out;
}
function cleanSub(s: unknown): PushSub | null {
  const o = s as PushSub;
  try {
    const u = new URL(o.endpoint);
    if (u.protocol !== 'https:' || !PUSH_HOSTS.test(u.hostname)) return null;
    if (b64u.dec(o.keys.p256dh).length !== 65 || b64u.dec(o.keys.auth).length !== 16) return null;
    return { endpoint: o.endpoint, keys: { p256dh: o.keys.p256dh, auth: o.keys.auth } };
  } catch { return null; }
}

// ---------- HTTP ----------
function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const ok = origin === env.APP_ORIGIN || /^http:\/\/localhost:\d+$/.test(origin);
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
}
const json = (data: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...h } });

async function index(env: Env): Promise<string[]> { return ((await env.KV.get('subs', 'json')) as string[] | null) ?? []; }
const getRec = async (env: Env, id: string) => (await env.KV.get(`sub:${id}`, 'json')) as Rec | null;
const putRec = (env: Env, r: Rec) => env.KV.put(`sub:${r.id}`, JSON.stringify(r));

async function auth(env: Env, body: { id?: unknown; token?: unknown }): Promise<Rec | null> {
  if (typeof body.id !== 'string' || typeof body.token !== 'string') return null;
  const r = await getRec(env, body.id);
  return r && r.tokenHash === (await sha(body.token)) ? r : null;
}

async function handle(req: Request, env: Env): Promise<Response> {
  const h = cors(env, req);
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  if (req.method === 'GET' && url.pathname === '/api/key') return json({ publicKey: env.VAPID_PUBLIC }, 200, h);
  if (req.method !== 'POST') return json({ error: 'not found' }, 404, h);
  if (!h['Access-Control-Allow-Origin']) return json({ error: 'origin' }, 403, h);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: 'too large' }, 413, h);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return json({ error: 'json' }, 400, h); }

  if (url.pathname === '/api/subscribe') {
    const sub = cleanSub(body.subscription);
    if (!sub) return json({ error: 'subscription' }, 400, h);
    const id = (await sha(sub.endpoint)).slice(0, 22);
    const existing = await getRec(env, id);
    let token: string | undefined;
    let rec: Rec;
    if (existing) {
      if (existing.tokenHash !== (await sha(String(body.token ?? '')))) return json({ error: 'token' }, 403, h);
      rec = { ...existing, sub, prefs: cleanPrefs(body.prefs), prio: cleanPrio(body.prio) };
    } else {
      const ids = await index(env);
      if (ids.length >= Number(env.MAX_SUBS ?? 10)) return json({ error: 'full' }, 429, h);
      token = b64u.enc(crypto.getRandomValues(new Uint8Array(24)));
      rec = { id, tokenHash: await sha(token), sub, prefs: cleanPrefs(body.prefs), prio: cleanPrio(body.prio), created: Date.now(), sent: {} };
      await env.KV.put('subs', JSON.stringify([...ids, id]));
    }
    await putRec(env, rec);
    return json({ id, ...(token ? { token } : {}) }, 200, h);
  }

  const rec = await auth(env, body);
  if (!rec) return json({ error: 'auth' }, 403, h);
  if (url.pathname === '/api/update') {
    await putRec(env, { ...rec, prefs: body.prefs ? cleanPrefs(body.prefs) : rec.prefs, prio: body.prio ? cleanPrio(body.prio) : rec.prio });
    return json({ ok: true }, 200, h);
  }
  if (url.pathname === '/api/unsubscribe') {
    await removeRec(env, rec.id);
    return json({ ok: true }, 200, h);
  }
  if (url.pathname === '/api/test') {
    if (rec.lastTest && Date.now() - rec.lastTest < 60_000) return json({ error: 'wait' }, 429, h);
    const status = await sendPush(rec.sub, { title: 'Asistente PoGo', body: 'Los avisos funcionan. Te avisaré de lo imprescindible.', url: `${env.APP_URL}#hoy`, tag: 'test' }, vapid(env), 600);
    await putRec(env, { ...rec, lastTest: Date.now() });
    return json({ status }, status < 300 ? 200 : 502, h);
  }
  return json({ error: 'not found' }, 404, h);
}

async function removeRec(env: Env, id: string) {
  await env.KV.delete(`sub:${id}`);
  await env.KV.put('subs', JSON.stringify((await index(env)).filter(x => x !== id)));
}

// ---------- Cron ----------
async function loadData(env: Env, now: number): Promise<Data | null> {
  const cached = (await env.KV.get('data', 'json')) as Data | null;
  if (cached && now - cached.t < DATA_TTL) return cached;
  try {
    const [evR, prR] = await Promise.all([fetch(SD_EVENTS), fetch(`${env.APP_URL}promos.json`, { cf: { cacheTtl: 0 } } as RequestInit)]);
    if (!evR.ok) throw new Error(`events ${evR.status}`);
    const events = (await evR.json()) as EvLite[];
    const promos = prR.ok ? ((await prR.json()) as { codes?: { code: string; reward?: string; expires?: string }[] }) : {};
    const codes = { ...(cached?.codes ?? {}) };
    const today = new Date(now).toISOString().slice(0, 10);
    const live = [
      ...(promos.codes ?? []).filter(c => !c.expires || c.expires >= today).map(c => ({ code: c.code, reward: c.reward })),
      ...events.flatMap(e => (e.extraData?.promocodes ?? []).map(code => ({ code, reward: e.name }))),
    ];
    // Primera carga: los códigos que ya existían no cuentan como nuevos.
    for (const c of live) if (!codes[c.code]) codes[c.code] = { first: cached ? now : 0, reward: c.reward };
    const data: Data = { t: now, events, codes };
    await env.KV.put('data', JSON.stringify(data));
    return data;
  } catch (e) {
    console.error('loadData', e);
    return cached;
  }
}

export async function runCron(env: Env, now = Date.now()) {
  const ids = await index(env);
  if (!ids.length) return;
  const data = await loadData(env, now);
  if (!data) return;
  for (const id of ids) {
    const rec = await getRec(env, id);
    if (!rec) continue;
    const alerts: Alert[] = [
      ...computeAlerts(data.events, rec.prefs, rec.prio, now, env.APP_URL),
      ...codeAlerts(data.codes, rec.prefs, rec.created, now, env.APP_URL),
    ].filter(a => !rec.sent[a.key]);
    if (!alerts.length) continue;
    let gone = false;
    for (const a of alerts.slice(0, 4)) {
      const status = await sendPush(rec.sub, a.msg, vapid(env));
      if (status === 404 || status === 410) { gone = true; break; }
      if (status < 300) rec.sent[a.key] = now;
      else console.error('push', status, a.key);
    }
    if (gone) { await removeRec(env, id); continue; }
    for (const [k, t] of Object.entries(rec.sent)) if (now - t > 4 * 86400000) delete rec.sent[k];
    await putRec(env, rec);
  }
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env).catch(e => { console.error(e); return new Response('error', { status: 500 }); }),
  scheduled: (_ev: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => { ctx.waitUntil(runCron(env)); },
};
