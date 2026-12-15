// Plan de pases: reparte los pases (gratis diario y premium haciendo de anfitrión en persona,
// remotos para unirte desde casa) entre los jefes de los próximos días según su prioridad.
import { bossAdvice, type Ctx } from './advice';
import type { Ev, SdRaid } from './model';

export const REMOTE_PACK = { coins: 525, passes: 3 };
export const REMOTE_SINGLE = 195;

export interface PassBoss {
  key: string;
  name: string;
  image?: string;
  score: number;
  canBeShiny: boolean;
  fiveStar: boolean;
  from: Date;
  to: Date;
}

export interface PassInput {
  bosses: PassBoss[];
  start: Date;
  days: number;
  /** Incursiones al día que haces de anfitrión con el pase gratis diario (0 o 1). */
  hostFree: number;
  /** Pases premium que tienes (solo valen en persona, haciendo de anfitrión). */
  premium: number;
  /** Máximo de pases premium que gastarías en un día. */
  premiumPerDay: number;
  /** Pases remotos que tienes. */
  remote: number;
  coins: number;
  /** Monedas de gimnasio que sueles sacar al día (máx. 50). */
  coinsPerDay: number;
  /** Límite de incursiones remotas al día. */
  remoteLimit: number;
}

export interface BossPlan { boss: PassBoss; target: number; host: number; premium: number; remote: number; shinyChance: number | null }
export interface DayPlan { date: Date; items: { boss: PassBoss; kind: 'host' | 'premium' | 'remote'; n: number }[] }
export interface PassPlan { bosses: BossPlan[]; days: DayPlan[]; coinsSpent: number; coinsLeft: number; remoteBought: number; freeUnused: number }

/** Cuántas incursiones merece un jefe según su prioridad. */
export const targetFor = (score: number) => (score >= 5 ? 15 : score >= 4 ? 10 : score >= 3 ? 6 : score >= 2 ? 3 : 0);
/** Probabilidad de al menos un shiny en n incursiones de 5 estrellas (~1/20 cada una). */
export const shinyChance = (n: number, odds = 1 / 20) => 1 - (1 - odds) ** n;

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

export function planPasses(inp: PassInput): PassPlan {
  const plans = new Map<string, BossPlan>();
  for (const b of inp.bosses) plans.set(b.key, { boss: b, target: targetFor(b.score), host: 0, premium: 0, remote: 0, shinyChance: null });
  const need = (p: BossPlan) => p.target - p.host - p.premium - p.remote;
  let coins = inp.coins, remote = inp.remote, premium = inp.premium, bought = 0, spent = 0, freeUnused = 0;
  const days: DayPlan[] = [];
  const day0 = startOfDay(inp.start);

  for (let d = 0; d < inp.days; d++) {
    const date = new Date(day0); date.setDate(day0.getDate() + d);
    const end = new Date(date); end.setDate(date.getDate() + 1);
    if (d > 0) coins += inp.coinsPerDay;
    const active = () => [...plans.values()]
      .filter(p => p.boss.from < end && +p.boss.to > (d === 0 ? +inp.start + 30 * 60_000 : +date) && need(p) > 0)
      .sort((a, b) => b.boss.score - a.boss.score || +a.boss.to - +b.boss.to);
    const items: DayPlan['items'] = [];
    const add = (p: BossPlan, kind: 'host' | 'premium' | 'remote') => {
      p[kind]++;
      const it = items.find(i => i.boss === p.boss && i.kind === kind);
      if (it) it.n++; else items.push({ boss: p.boss, kind, n: 1 });
    };
    // 1) Pase gratis diario haciendo de anfitrión
    for (let i = 0; i < inp.hostFree; i++) { const p = active()[0]; if (p) add(p, 'host'); else freeUnused++; }
    // 2) Pases premium (en persona)
    for (let i = 0; i < inp.premiumPerDay && premium > 0; i++) { const p = active()[0]; if (!p) break; add(p, 'premium'); premium--; }
    // 3) Remotos: primero los que tienes, luego compra packs con monedas
    for (let i = 0; i < inp.remoteLimit; i++) {
      const p = active()[0];
      if (!p) break;
      if (remote === 0) {
        if (coins >= REMOTE_PACK.coins) { coins -= REMOTE_PACK.coins; spent += REMOTE_PACK.coins; remote += REMOTE_PACK.passes; bought += REMOTE_PACK.passes; }
        else if (coins >= REMOTE_SINGLE) { coins -= REMOTE_SINGLE; spent += REMOTE_SINGLE; remote += 1; bought += 1; }
        else break;
      }
      add(p, 'remote'); remote--;
    }
    if (items.length) days.push({ date, items });
  }
  const bosses = [...plans.values()]
    .map(p => ({ ...p, shinyChance: p.boss.canBeShiny && p.boss.fiveStar ? shinyChance(p.host + p.premium + p.remote) : null }))
    .sort((a, b) => b.boss.score - a.boss.score);
  return { bosses, days, coinsSpent: spent, coinsLeft: coins, remoteBought: bought, freeUnused };
}

const BIG_TIER = /5-Star|Mega|Shadow|Elite/i;

/** Jefes de 5 estrellas, Mega y Oscuros de los próximos días, con su ventana y prioridad. */
export function raidWindows(ctx: Ctx, events: Ev[], raids: SdRaid[], horizonDays = 14): PassBoss[] {
  const now = ctx.now;
  const limit = new Date(+now + horizonDays * 86400000);
  const out = new Map<string, PassBoss>();
  for (const ev of events) {
    if (ev.eventType !== 'raid-battles' || !ev.s || (ev.e && +ev.e <= +now + 30 * 60_000) || ev.s > limit) continue;
    for (const b of ev.extraData?.raidbattles?.bosses ?? []) {
      const a = bossAdvice(ctx, b.name, !!b.canBeShiny, /shadow/i.test(ev.name), ev.name);
      const key = `${b.name}|${+ev.s}`;
      out.set(key, { key, name: b.name, image: b.image, score: a.score, canBeShiny: !!b.canBeShiny, fiveStar: a.fiveStar && !a.b?.mega, from: ev.s, to: ev.e ?? new Date(+ev.s + 7 * 86400000) });
    }
  }
  // Jefes activos ahora que no vienen en ningún evento (rotaciones sin anuncio)
  for (const r of raids) {
    if (!BIG_TIER.test(r.tier)) continue;
    if ([...out.values()].some(b => b.name === r.name && b.from <= now)) continue;
    // Si el jefe viene de un evento en curso, se va cuando acaba ese evento.
    const src = events.find(ev => ev.eventType === 'raid-battles' && ev.s && ev.s <= now
      && (ev.extraData?.raidbattles?.bosses ?? []).some(b => b.name === r.name));
    const to = src?.e ?? new Date(+now + 3 * 86400000);
    if (+to <= +now + 30 * 60_000) continue;
    const a = bossAdvice(ctx, r.name, !!r.canBeShiny, /shadow/i.test(r.tier), r.tier);
    const key = `${r.name}|now`;
    out.set(key, { key, name: r.name, image: r.image, score: a.score, canBeShiny: !!r.canBeShiny, fiveStar: a.fiveStar && !a.b?.mega, from: now, to });
  }
  return [...out.values()];
}
