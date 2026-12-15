// Nivel de entrenador (tope 80 desde el 15 de octubre de 2025).
// XP total acumulada para alcanzar cada nivel. Fuente: Pokémon GO Hub / Leek Duck (verificado dic 2026).
export const XP_TOTAL: Record<number, number> = {
  41: 4473000, 42: 5063000, 43: 5723000, 44: 6453000, 45: 7253000, 46: 8153000, 47: 9153000, 48: 10253000, 49: 11453000, 50: 12753000,
  51: 14193000, 52: 15773000, 53: 17493000, 54: 19353000, 55: 21353000, 56: 23553000, 57: 25953000, 58: 28553000, 59: 31353000, 60: 34353000,
  61: 37703000, 62: 41403000, 63: 45453000, 64: 49853000, 65: 54603000, 66: 59853000, 67: 65603000, 68: 71853000, 69: 78603000, 70: 85853000,
  71: 93853000, 72: 102603000, 73: 112103000, 74: 122353000, 75: 133353000, 76: 145353000, 77: 158353000, 78: 172353000, 79: 187353000, 80: 203353000,
};
export const MAX_LEVEL = 80;

export const totalXP = (level: number, intoLevel: number) => (XP_TOTAL[level] ?? 0) + (Number(intoLevel) || 0);
export function levelFromXP(xp: number) {
  let l = 40;
  for (let k = 41; k <= MAX_LEVEL; k++) if (xp >= XP_TOTAL[k]) l = k;
  return l;
}

export interface XpPoint { t: number; xp: number }
export interface LevelState { level: number; into: number; hist: XpPoint[] }

/** XP diaria media según el historial (null si no hay datos suficientes). */
export function xpRate(hist: XpPoint[]): number | null {
  if (hist.length < 2) return null;
  const a = hist[0], b = hist[hist.length - 1];
  const days = (b.t - a.t) / 86400000;
  return days >= 1 && b.xp > a.xp ? (b.xp - a.xp) / days : null;
}

export function forecast(st: LevelState) {
  const xp = totalXP(st.level, st.into);
  const rate = xpRate(st.hist);
  const next = Math.min(MAX_LEVEL, st.level + 1);
  const goals = [45, 50, 60, 70, 80].filter(g => g > st.level).map(g => ({
    level: g,
    pct: Math.max(0, Math.min(1, xp / XP_TOTAL[g])),
    left: XP_TOTAL[g] - xp,
    days: rate ? (XP_TOTAL[g] - xp) / rate : null,
  }));
  return { xp, rate, next, toNext: XP_TOTAL[next] - xp, to80: XP_TOTAL[MAX_LEVEL] - xp, goals };
}

/** Añade un punto al historial (descarta los que ya no cuadran si el usuario corrige a la baja). */
export function addPoint(hist: XpPoint[], xp: number, t = Date.now()): XpPoint[] {
  const h = hist.filter(p => p.xp <= xp);
  if (!h.length || h[h.length - 1].xp !== xp) h.push({ t, xp });
  return h.slice(-90);
}

export const fmtXP = (n: number) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M` : Math.round(n).toLocaleString('es-ES'));
export const fmtDays = (d: number) => (d > 730 ? `${Math.round(d / 365)} años` : d > 60 ? `${Math.round(d / 30)} meses` : `${Math.round(d)} días`);

// Tareas de los niveles 71–80 (Leek Duck, oct 2025).
export const TASKS: Record<number, string> = {
  71: 'Conseguir 15 medallas de platino · Subir de nivel legendarios o singulares 20 veces · 999 lanzamientos Buenos · Atrapar 100 Pokémon en un día',
  72: '20 medallas de platino · Seguir una ruta 7 días seguidos · 200 ataques cargados supereficaces · Ganar 1.000.000 de polvoestelar',
  73: '25 medallas de platino · Purificar 100 Oscuros · Subir 3 Pokémon al PC máximo · Ganar 30 incursiones',
  74: '30 medallas de platino · Subir un Movimiento Max 20 veces · Explorar 200 km · 250 tareas de investigación de campo',
  75: '34 medallas de platino · Eclosionar 75 huevos · 999 lanzamientos Geniales · Enviar 500 regalos',
  76: '38 medallas de platino · Derrotar 100 soldados Rocket · Explorar 300 km · Atrapar 200 Pokémon en un día',
  77: '41 medallas de platino · Subir 7 Pokémon al PC máximo · Ganar 100 Combates Max · 10 intercambios de Pokémon atrapados a 300 km o más',
  78: '44 medallas de platino · 400 corazones con tu compañero · Explorar 400 km · 500 tareas de investigación de campo',
  79: '47 medallas de platino · Derrotar a líderes Rocket 30 veces · Eclosionar 100 huevos · Conseguir 50 Pokémon con suerte en intercambios',
  80: '50 medallas de platino · 80 victorias en la Liga · 999 lanzamientos Excelentes · Ganar 80 incursiones',
};
