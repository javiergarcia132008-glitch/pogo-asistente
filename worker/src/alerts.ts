// Qué notificaciones tocan ahora. Funciones puras (se prueban con Vitest).
import type { PushMsg } from './webpush';

export interface EvLite {
  eventID: string;
  name: string;
  eventType: string;
  link?: string;
  start: string | null;
  end: string | null;
  extraData?: { spotlight?: { bonus?: string }; promocodes?: string[] } | null;
}
export interface Prefs { must: boolean; rec: boolean; daily: boolean; ending: boolean; codes: boolean; quietFrom: number; quietTo: number }
export const DEFAULT_PREFS: Prefs = { must: true, rec: true, daily: false, ending: true, codes: true, quietFrom: 23, quietTo: 8 };
/** Prioridad calculada por la app (3 imprescindible, 2 recomendado) y su mejor consejo. */
export type Prio = Record<string, { s: number; tip?: string }>;
export interface Alert { key: string; at: number; msg: PushMsg }

// ---------- Hora de Madrid ----------
const TZ = 'Europe/Madrid';
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function madrid(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}
const offset = (ms: number) => { const m = madrid(ms); return Date.UTC(m.y, m.mo - 1, m.d, m.h, m.mi) - Math.floor(ms / 60000) * 60000; };
export function madridToUtc(y: number, mo: number, d: number, h: number, mi: number): number {
  const g = Date.UTC(y, mo - 1, d, h, mi);
  return g - offset(g - offset(g));
}
/** Fechas de ScrapedDuck: sin "Z" son hora local (Madrid para el jugador); con "Z", UTC. */
export function parseWhen(s: string | null): number | null {
  if (!s) return null;
  if (/Z$/.test(s)) return Date.parse(s);
  const m = s.match(/(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
  return m ? madridToUtc(+m[1], +m[2], +m[3], +m[4], +m[5]) : null;
}
const hhmm = (ms: number) => { const m = madrid(ms); return `${m.h}:${String(m.mi).padStart(2, '0')}`; };
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const dayName = (ms: number) => { const m = madrid(ms); return DAYS[new Date(Date.UTC(m.y, m.mo - 1, m.d)).getUTCDay()]; };
const dayKey = (ms: number) => { const m = madrid(ms); return `${m.y}-${String(m.mo).padStart(2, '0')}-${String(m.d).padStart(2, '0')}`; };

export function inQuiet(ms: number, p: Prefs): boolean {
  const h = madrid(ms).h;
  return p.quietFrom > p.quietTo ? h >= p.quietFrom || h < p.quietTo : h >= p.quietFrom && h < p.quietTo;
}

// ---------- Prioridad de reserva (si la app aún no ha visto el evento) ----------
const TYPE_ES: Record<string, string> = {
  'community-day': 'Día de la Comunidad', 'raid-battles': 'Incursiones', 'raid-hour': 'Hora de incursiones', 'raid-day': 'Día de incursiones',
  'pokemon-spotlight-hour': 'Hora destacada', 'go-pass': 'GO Pass', 'pokemon-go-tour': 'GO Tour', 'max-mondays': 'Lunes Max', 'max-battles': 'Combates Max',
  event: 'Evento', season: 'Temporada', 'research-day': 'Día de investigación', 'timed-research': 'Investigación temporal',
};
const TIPS: Record<string, string> = {
  'community-day': 'Shiny ~1 de 25. Evoluciona antes del final para el ataque exclusivo.',
  'raid-day': 'Shiny ~1 de 10. Haz de anfitrión con los pases extra del ticket.',
  'raid-hour': 'Los grupos de PokeRaid se llenan enseguida: buen momento para ser anfitrión.',
  'pokemon-go-tour': 'Revisa el ticket y los bonus en la app.',
  'go-pass': 'Hay GO Pass nuevo: reclama los rangos gratis.',
};
export function fallbackScore(e: EvLite): number {
  switch (e.eventType) {
    case 'community-day': return 3;
    case 'raid-day': return /clone|armored|acorazad/i.test(e.name) ? 2 : 3;
    case 'pokemon-go-tour': return /global/i.test(e.name) ? 3 : 0;
    case 'go-pass': case 'raid-hour': case 'raid-battles': return 2;
    case 'pokemon-spotlight-hour': return /xp|stardust/i.test(e.extraData?.spotlight?.bonus ?? '') ? 2 : 1;
    case 'go-battle-league': return 0;
    default: return 1;
  }
}

/** Ventana de tolerancia: el cron va cada 15 min; si se salta una ejecución, aún se envía. */
export const WINDOW = 35 * 60_000;

export function computeAlerts(events: EvLite[], prefs: Prefs, prio: Prio, now: number, appUrl: string): Alert[] {
  const out: Alert[] = [];
  const due = (at: number) => at <= now && at > now - WINDOW;
  const push = (key: string, at: number, title: string, body: string, url = appUrl) => {
    if (due(at) && !inQuiet(at, prefs)) out.push({ key, at, msg: { title, body, url, tag: key } });
  };
  for (const e of events) {
    const s = parseWhen(e.start), en = parseWhen(e.end);
    if (s == null || (en != null && en <= now)) continue;
    const p = prio[e.eventID];
    const score = p?.s ?? fallbackScore(e);
    const tip = p?.tip ?? TIPS[e.eventType] ?? '';
    const label = TYPE_ES[e.eventType] ?? 'Evento';
    const url = `${appUrl}#hoy`;
    if (score >= 3 && prefs.must) {
      const sm = madrid(s);
      const eve = madridToUtc(sm.y, sm.mo, sm.d, 20, 0) - 86400000;
      if (s - eve >= 3 * 3600000) push(`eve:${e.eventID}`, eve, `Mañana: ${label}`, `${e.name}, ${dayName(s)} a las ${hhmm(s)}. ${tip}`.trim(), url);
      push(`h1:${e.eventID}`, s - 3600000, `En 1 hora: ${label}`, `${e.name} empieza a las ${hhmm(s)}. ${tip}`.trim(), url);
      if (prefs.ending && en != null && en - s >= 48 * 3600000) push(`end:${e.eventID}`, en - 86400000, 'Se acaba mañana', `${e.name} termina ${dayName(en)} a las ${hhmm(en)}.`, url);
    } else if (score === 2 && prefs.rec) {
      push(`h1:${e.eventID}`, s - 3600000, `En 1 hora: ${label}`, `${e.name} empieza a las ${hhmm(s)}. ${tip}`.trim(), url);
    }
  }
  if (prefs.daily) {
    const m = madrid(now);
    const at = madridToUtc(m.y, m.mo, m.d, 9, 0);
    const endOfDay = madridToUtc(m.y, m.mo, m.d, 23, 59);
    const today = events.filter(e => {
      const s = parseWhen(e.start), en = parseWhen(e.end);
      const score = prio[e.eventID]?.s ?? fallbackScore(e);
      return s != null && s <= endOfDay && (en == null || en > at) && score >= 2;
    });
    if (today.length) push(`daily:${dayKey(now)}`, at, 'Hoy en Pokémon GO', today.slice(0, 5).map(e => e.name).join(' · '), `${appUrl}#hoy`);
  }
  return out;
}

/** Códigos nuevos desde que te suscribiste (cada código se avisa una vez). */
export function codeAlerts(codes: Record<string, { first: number; reward?: string }>, prefs: Prefs, since: number, now: number, appUrl: string): Alert[] {
  if (!prefs.codes || inQuiet(now, prefs)) return [];
  return Object.entries(codes).filter(([, c]) => c.first > since)
    .map(([code, c]) => ({ key: `code:${code}`, at: now, msg: { title: 'Código de regalo nuevo', body: `${code}${c.reward ? `: ${c.reward}` : ''}. Canjéalo en la web oficial.`, url: `${appUrl}#hoy`, tag: `code-${code}` } }));
}
