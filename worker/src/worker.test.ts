import { createECDH } from 'node:crypto';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, computeAlerts, codeAlerts, inQuiet, madrid, madridToUtc, parseWhen, type EvLite } from './alerts';
import { b64u, encrypt, generateVapid, vapidJWT } from './webpush';
import worker, { runCron, type Env } from './index';

const ece = createRequire(import.meta.url)('http_ece') as { decrypt(b: Buffer, p: object): Buffer };
const APP = 'https://example.github.io/pogo-asistente/';

function fakeSub() {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { ua, sub: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u.enc(ua.getPublicKey()), auth: b64u.enc(auth) } } };
}

describe('Web Push', () => {
  it('cifra en aes128gcm y la librería de referencia lo descifra', async () => {
    const { ua, sub } = fakeSub();
    const msg = JSON.stringify({ title: 'Hola', body: 'Día de la Comunidad ñ' });
    const body = await encrypt(sub, new TextEncoder().encode(msg));
    const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: sub.keys.auth });
    expect(plain.toString('utf8')).toBe(msg);
  });
  it('firma un JWT VAPID válido', async () => {
    const v = await generateVapid();
    const jwt = await vapidJWT('https://web.push.apple.com/abc', { ...v, subject: APP }, 1_000_000);
    const [h, p, s] = jwt.split('.');
    expect(JSON.parse(new TextDecoder().decode(b64u.dec(p)))).toEqual({ aud: 'https://web.push.apple.com', exp: 1_000_000 + 43200, sub: APP });
    const pub = await crypto.subtle.importKey('raw', b64u.dec(v.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, b64u.dec(s), new TextEncoder().encode(`${h}.${p}`))).toBe(true);
  });
});

describe('hora de Madrid', () => {
  it('invierno UTC+1 y verano UTC+2', () => {
    expect(new Date(madridToUtc(2026, 12, 16, 18, 0)).toISOString()).toBe('2026-12-16T17:00:00.000Z');
    expect(new Date(madridToUtc(2026, 7, 1, 18, 0)).toISOString()).toBe('2026-07-01T16:00:00.000Z');
    expect(parseWhen('2026-12-16T18:00:00.000')).toBe(Date.parse('2026-12-16T17:00:00Z'));
    expect(parseWhen('2026-12-16T18:00:00.000Z')).toBe(Date.parse('2026-12-16T18:00:00Z'));
    expect(madrid(Date.parse('2026-12-16T17:00:00Z'))).toMatchObject({ d: 16, h: 18, mi: 0 });
  });
  it('horas de silencio que cruzan medianoche', () => {
    expect(inQuiet(madridToUtc(2026, 12, 16, 23, 30), DEFAULT_PREFS)).toBe(true);
    expect(inQuiet(madridToUtc(2026, 12, 16, 7, 59), DEFAULT_PREFS)).toBe(true);
    expect(inQuiet(madridToUtc(2026, 12, 16, 8, 0), DEFAULT_PREFS)).toBe(false);
  });
});

describe('avisos', () => {
  const cd: EvLite = { eventID: 'cd', name: 'Treecko Community Day Classic', eventType: 'community-day', start: '2027-01-02T14:00:00.000', end: '2027-01-02T17:00:00.000' };
  const gbl: EvLite = { eventID: 'gbl', name: 'Great League', eventType: 'go-battle-league', start: '2027-01-02T14:00:00.000', end: '2027-01-09T14:00:00.000' };
  const at = (h: number, mi = 0, d = 2) => madridToUtc(2027, 1, d, h, mi);

  it('imprescindible: la víspera a las 20:00 y 1 h antes', () => {
    const eve = computeAlerts([cd, gbl], DEFAULT_PREFS, {}, at(20, 5, 1), APP);
    expect(eve.map(a => a.key)).toEqual(['eve:cd']);
    expect(eve[0].msg.title).toBe('Mañana: Día de la Comunidad');
    expect(eve[0].msg.body).toContain('sáb a las 14:00');
    expect(computeAlerts([cd], DEFAULT_PREFS, {}, at(13, 10), APP).map(a => a.key)).toEqual(['h1:cd']);
    expect(computeAlerts([cd], DEFAULT_PREFS, {}, at(12, 0), APP)).toEqual([]);
  });
  it('la prioridad de la app manda sobre la de reserva y trae su consejo', () => {
    const a = computeAlerts([gbl], DEFAULT_PREFS, { gbl: { s: 2, tip: 'Consejo' } }, at(13, 5), APP);
    expect(a[0].msg.body).toContain('Consejo');
    expect(computeAlerts([cd], DEFAULT_PREFS, { cd: { s: 0 } }, at(13, 10), APP)).toEqual([]);
  });
  it('respeta las preferencias y el silencio', () => {
    expect(computeAlerts([cd], { ...DEFAULT_PREFS, must: false }, {}, at(13, 10), APP)).toEqual([]);
    const night: EvLite = { ...cd, eventID: 'n', start: '2027-01-02T06:00:00.000' };
    expect(computeAlerts([night], DEFAULT_PREFS, {}, at(5, 5), APP)).toEqual([]);
  });
  it('resumen diario a las 9:00 solo si hay algo', () => {
    const p = { ...DEFAULT_PREFS, daily: true };
    expect(computeAlerts([cd], p, {}, at(9, 10), APP).map(a => a.key)).toEqual(['daily:2027-01-02']);
    expect(computeAlerts([gbl], p, {}, at(9, 10), APP)).toEqual([]);
  });
  it('códigos: solo los que aparecen después de suscribirse', () => {
    const codes = { OLD: { first: 0 }, NEW: { first: 500, reward: 'Bayas' } };
    const now = at(12);
    expect(codeAlerts(codes, DEFAULT_PREFS, 100, now, APP).map(a => a.key)).toEqual(['code:NEW']);
  });
});

// ---------- Servicio completo con KV y red simulados ----------
function fakeEnv(v: { publicKey: string; privateJwk: JsonWebKey }): Env & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    KV: {
      get: async (k: string) => (store.has(k) ? JSON.parse(store.get(k)!) : null),
      put: async (k: string, val: string) => { store.set(k, val); },
      delete: async (k: string) => { store.delete(k); },
    },
    VAPID_PUBLIC: v.publicKey, VAPID_PRIVATE_JWK: JSON.stringify(v.privateJwk),
    APP_ORIGIN: 'https://example.github.io', APP_URL: APP,
  };
}
const post = (path: string, body: unknown, origin = 'https://example.github.io') =>
  new Request(`https://w.example${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

describe('servicio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('suscribe, envía cada aviso una vez y borra suscripciones caducadas', async () => {
    const env = fakeEnv(await generateVapid());
    const { sub } = fakeSub();
    const ctx = { waitUntil: () => {} };
    expect((await worker.fetch(post('/api/subscribe', { subscription: sub }, 'https://evil.example'), env)).status).toBe(403);
    expect((await worker.fetch(post('/api/subscribe', { subscription: { ...sub, endpoint: 'https://evil.example/x' } }), env)).status).toBe(400);
    const r = await worker.fetch(post('/api/subscribe', { subscription: sub, prefs: { daily: false } }), env);
    const { id, token } = (await r.json()) as { id: string; token: string };
    expect(token).toBeTruthy();
    expect((await worker.fetch(post('/api/update', { id, token: 'mal', prefs: {} }), env)).status).toBe(403);

    const now = madridToUtc(2027, 1, 2, 13, 10);
    const events: EvLite[] = [{ eventID: 'cd', name: 'Treecko CD', eventType: 'community-day', start: '2027-01-02T14:00:00.000', end: '2027-01-02T17:00:00.000' }];
    let pushes = 0, pushStatus = 201;
    vi.stubGlobal('fetch', async (u: string | Request) => {
      const url = String(u instanceof Request ? u.url : u);
      if (url.includes('ScrapedDuck')) return new Response(JSON.stringify(events));
      if (url.endsWith('promos.json')) return new Response(JSON.stringify({ codes: [] }));
      if (url.startsWith('https://web.push.apple.com')) { pushes++; return new Response(null, { status: pushStatus }); }
      throw new Error('fetch inesperado ' + url);
    });
    await runCron(env, now);
    expect(pushes).toBe(1);
    await runCron(env, now + 15 * 60_000);
    expect(pushes).toBe(1); // no repite
    pushStatus = 410;
    const evts2 = events.concat({ ...events[0], eventID: 'cd2', start: '2027-01-02T14:30:00.000' });
    events.splice(0, events.length, ...evts2);
    env.store.delete('data');
    await runCron(env, madridToUtc(2027, 1, 2, 13, 35));
    expect(env.store.has(`sub:${id}`)).toBe(false);
    expect(JSON.parse(env.store.get('subs')!)).toEqual([]);
    void ctx;
  });
});
