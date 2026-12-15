// Fechas de ScrapedDuck y formato en español.
import type { Ev, SdEvent } from './model';

/** Sin "Z": hora local del jugador. Con "Z": UTC. */
export function parseWhen(s: string | null | undefined): Date | null {
  if (!s) return null;
  if (/Z$/.test(s)) return new Date(s);
  const m = s.match(/(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

export const toEv = (e: SdEvent): Ev => ({ ...e, s: parseWhen(e.start), e: parseWhen(e.end) });

export const fmtDay = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtTime = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });

export function when(ev: Pick<Ev, 's' | 'e'>): string {
  if (!ev.s) return 'Fecha por anunciar';
  if (ev.e && ev.s.toDateString() === ev.e.toDateString()) return `${fmtDay.format(ev.s)}, ${fmtTime.format(ev.s)}–${fmtTime.format(ev.e)}`;
  return `${fmtDay.format(ev.s)} ${fmtTime.format(ev.s)} → ${ev.e ? `${fmtDay.format(ev.e)} ${fmtTime.format(ev.e)}` : '?'}`;
}

export function rel(ev: Pick<Ev, 's' | 'e'>, now = new Date()): string {
  if (!ev.s) return '';
  if (ev.s <= now && (!ev.e || ev.e > now)) {
    if (!ev.e) return 'En curso';
    const h = (+ev.e - +now) / 3600000;
    return h < 1 ? `Termina en ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `Termina en ${Math.round(h)} h` : `En curso, ${Math.round(h / 24)} días más`;
  }
  const h = (+ev.s - +now) / 3600000;
  if (h < 0) return 'Terminado';
  return h < 1 ? `Empieza en ${Math.max(1, Math.round(h * 60))} min` : h < 36 ? `Empieza en ${Math.round(h)} h` : `En ${Math.round(h / 24)} días`;
}

export const isLive = (ev: Pick<Ev, 's' | 'e'>, now = new Date()) => !!ev.s && ev.s <= now && (!ev.e || ev.e > now);

const monday = (d: Date) => { const m = new Date(d); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); m.setHours(0, 0, 0, 0); return m; };
export function weekLabel(d: Date, now = new Date()): string {
  const diff = Math.round((+monday(d) - +monday(now)) / 604800000);
  if (diff === 0) return 'Esta semana';
  if (diff === 1) return 'La semana que viene';
  return 'Semana del ' + new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' }).format(monday(d));
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);
export const ago = (t: number, now = Date.now()) => {
  const m = Math.round((now - t) / 60000);
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 48 * 60 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
};
