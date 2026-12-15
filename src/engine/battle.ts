// Modelo de DPS/TDO tipo GamePress/DialgaDex contra un jefe genérico.
import type { Combo, Dex, Mon, Move, Ranked, RawMove, RawPkm, Sim } from './model';
import { SE, TYPES, eff, type PType } from './types';

// Multiplicador de PC por nivel 1–51 (mecánica estable; fuente: GamePress). Medios niveles por interpolación cuadrática.
const CPM = [0, 0.094, 0.16639787, 0.21573247, 0.25572005, 0.29024988, 0.3210876, 0.34921268, 0.3752356, 0.39956728, 0.4225, 0.44310755, 0.4627984, 0.48168495, 0.49985844, 0.51739395, 0.5343543, 0.5507927, 0.5667545, 0.5822789, 0.5974, 0.6121573, 0.6265671, 0.64065295, 0.65443563, 0.667934, 0.6811649, 0.69414365, 0.7068842, 0.7193991, 0.7317, 0.7377695, 0.74378943, 0.74976104, 0.7556855, 0.76156384, 0.76739717, 0.7731865, 0.77893275, 0.784637, 0.7903, 0.7953, 0.8003, 0.8053, 0.8103, 0.8153, 0.8203, 0.8253, 0.8303, 0.8353, 0.8403, 0.8453];

export function cpm(level: number): number {
  const l = Math.max(1, Math.min(51, Number(level) || 40));
  const f = Math.floor(l);
  if (l === f) return CPM[f];
  return Math.sqrt((CPM[f] ** 2 + CPM[Math.min(51, f + 1)] ** 2) / 2);
}

const BOSS_DEF = 180; // defensa típica de un jefe de incursión
const INCOMING = 900; // daño por segundo recibido ≈ 900 / Def del atacante

const moveDamage = (m: RawMove, atk: number, mult: number) => 0.5 * m.power * (atk / BOSS_DEF) * mult + 0.5;

export function simulate(atk: number, def: number, hp: number, fm: RawMove, cm: RawMove, multF: number, multC: number): Sim {
  const fDur = fm.duration / 1000, cDur = cm.duration / 1000;
  const fE = fm.energy_delta, cE = -cm.energy_delta;
  const FDPS = moveDamage(fm, atk, multF) / fDur, FEPS = fE / fDur;
  const CDPS = moveDamage(cm, atk, multC) / cDur, CEPS = cE / cDur;
  const y = INCOMING / def;
  let dps: number;
  if (CDPS <= FDPS || FEPS <= 0) dps = FDPS;
  else {
    const dps0 = (FDPS * CEPS + CDPS * FEPS) / (CEPS + FEPS);
    const x = 0.5 * cE + 0.5 * fE;
    dps = Math.max(FDPS, dps0 + ((CDPS - FDPS) / (CEPS + FEPS)) * (0.5 - x / hp) * y);
  }
  const tdo = (dps * hp) / y;
  return { dps, tdo, er: Math.pow(dps ** 3 * tdo, 0.25) };
}

const COSMETIC = /(_\d{4}|COSTUME|COPY|FALL|WINTER|HALLOWEEN|GOGGLES|HOLIDAY|PARTY|SPRING|SUMMER|FLYING_|_HAT|CAP$)/i;
const KEEP_FORM: Record<string, string> = { Normal: '', Mega: '', MegaY: '', S: '', A: ' (Acorazado)', Crowned_sword: '', Crowned_shield: '' };

/** Prepara el catálogo: quita formas cosméticas y duplicados, indexa movimientos. */
export function buildDex(pkm: RawPkm[], fmList: RawMove[], cmList: RawMove[]): Dex {
  const moves: Record<string, Move> = {};
  for (const m of fmList) moves[m.name] = { ...m, kind: 'fast' };
  for (const m of cmList) moves[m.name] = { ...m, kind: 'charged' };
  const seen = new Set<string>(), list: Mon[] = [];
  for (const p of pkm) {
    if (!p.released || !p.stats || COSMETIC.test(p.form)) continue;
    const key = [p.id, p.name, p.stats.baseAttack, p.stats.baseDefense, p.stats.baseStamina, p.types.join()].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const suffix = p.form in KEEP_FORM ? KEEP_FORM[p.form] : ` (${p.form.replace(/_/g, ' ')})`;
    list.push({
      id: p.id, name: p.name, form: p.form, label: p.name + suffix, types: p.types, stats: p.stats,
      shadowable: !!p.shadow, mega: /^(Mega|Primal) /.test(p.name), legendary: !!p.class,
      fm: [...(p.fm ?? []).map(n => ({ n, elite: false })), ...(p.elite_fm ?? []).map(n => ({ n, elite: true }))],
      cm: [...(p.cm ?? []).map(n => ({ n, elite: false })), ...(p.elite_cm ?? []).map(n => ({ n, elite: true })), ...(p.temp_cm ?? []).map(n => ({ n, elite: false, plus: true }))],
    });
  }
  return { list, moves };
}

export interface ComboOpts {
  multOf: (type: string) => number;
  onlyChargedType?: string;
  level?: number;
  ivs?: readonly [number, number, number] | number[];
  shadow?: boolean;
}

/** Mejor combinación de movimientos de un Pokémon según una función de efectividad. */
export function bestCombo(dex: Dex, p: Mon, { multOf, onlyChargedType, level = 40, ivs = [15, 15, 15], shadow = false }: ComboOpts): Combo | null {
  const c = cpm(level);
  let atk = (p.stats.baseAttack + ivs[0]) * c, def = (p.stats.baseDefense + ivs[1]) * c;
  const hp = Math.floor((p.stats.baseStamina + ivs[2]) * c);
  if (shadow) { atk *= 1.2; def *= 0.8333; }
  const stab = (t: string) => (p.types.includes(t) ? 1.2 : 1);
  let best: Combo | null = null;
  for (const f of p.fm) {
    const fm = dex.moves[f.n];
    if (!fm || fm.kind !== 'fast') continue;
    for (const ch of p.cm) {
      const cm = dex.moves[ch.n];
      if (!cm || cm.kind !== 'charged') continue;
      if (onlyChargedType && cm.type !== onlyChargedType) continue;
      const r = simulate(atk, def, hp, fm, cm, multOf(fm.type) * stab(fm.type), multOf(cm.type) * stab(cm.type));
      if (!best || r.er > best.er) best = { ...r, fast: f.n, charged: ch.n, elite: f.elite || ch.elite, plus: !!ch.plus, fType: fm.type, cType: cm.type };
    }
  }
  return best;
}

const variants = (p: Mon, includeShadow = true) => [false, ...(includeShadow && p.shadowable && !p.mega ? [true] : [])];
const named = (b: Combo, p: Mon, shadow: boolean): Ranked => ({ ...b, p, shadow, label: (shadow ? 'Shadow ' : '') + p.label });

/** Ranking de atacantes de un tipo (contra un jefe débil a ese tipo). */
export function rankByType(dex: Dex, type: PType, { level = 40, top = 12, includeMega = true, includeShadow = true } = {}): Ranked[] {
  const out: Ranked[] = [];
  const multOf = (t: string) => (t === type ? SE : 1);
  for (const p of dex.list) {
    if (!includeMega && p.mega) continue;
    for (const sh of variants(p, includeShadow)) {
      const b = bestCombo(dex, p, { multOf, onlyChargedType: type, level, shadow: sh });
      if (b) out.push(named(b, p, sh));
    }
  }
  return out.sort((a, b) => b.er - a.er).slice(0, top);
}

/** Mejores counters contra un jefe concreto. */
export function rankVsBoss(dex: Dex, bossTypes: string[], { level = 40, top = 10 } = {}): Ranked[] {
  const multOf = (t: string) => eff(t, bossTypes);
  const out: Ranked[] = [];
  for (const p of dex.list) {
    for (const sh of variants(p)) {
      const b = bestCombo(dex, p, { multOf, level, shadow: sh });
      if (b && multOf(b.cType) > 1) out.push(named(b, p, sh));
    }
  }
  return out.sort((a, b) => b.er - a.er).slice(0, top);
}

export type Tops = Partial<Record<PType, Ranked[]>>;
export const allTops = (dex: Dex, top = 30): Tops => Object.fromEntries(TYPES.map(t => [t, rankByType(dex, t, { top })]));

/** Mejor posición (1–10) de un Pokémon no Mega en cualquier tipo. */
export function attackerRank(tops: Tops, p: Mon, shadow: boolean) {
  let best: { t: PType; i: number; moves: string } | null = null;
  for (const t of TYPES) {
    const nonMega = (tops[t] ?? []).filter(x => !x.p.mega);
    const i = nonMega.findIndex(x => x.p === p && x.shadow === shadow);
    if (i >= 0 && i < 10 && (!best || i < best.i)) best = { t, i, moves: `${nonMega[i].fast} / ${nonMega[i].charged}` };
  }
  return best;
}
