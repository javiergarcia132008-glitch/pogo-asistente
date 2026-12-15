// Tipos de datos de las fuentes externas y del motor.

// ---------- ScrapedDuck (Leek Duck) ----------
export interface SdMon {
  name: string;
  image?: string;
  canBeShiny?: boolean;
}
export interface SdEvent {
  eventID: string;
  name: string;
  eventType: string;
  heading?: string;
  link?: string;
  image?: string;
  start: string | null;
  end: string | null;
  extraData?: {
    raidbattles?: { bosses?: SdMon[] };
    communityday?: { spawns?: SdMon[]; bonuses?: { text: string }[]; shinies?: SdMon[] };
    spotlight?: SdMon & { bonus?: string; list?: SdMon[] };
    promocodes?: string[];
    generic?: Record<string, unknown>;
  } | null;
}
export interface SdRaid extends SdMon {
  tier: string;
  types: { name: string }[];
  combatPower?: { normal?: { min: number; max: number }; boosted?: { min: number; max: number } };
}
export interface SdEgg extends SdMon { eggType: string }
export interface SdResearch { text: string; type?: string; rewards?: SdMon[] }

export interface LiveData {
  events: SdEvent[];
  raids: SdRaid[];
  eggs: SdEgg[];
  research: SdResearch[];
  t: number;
}

// Evento con fechas ya interpretadas
export interface Ev extends SdEvent { s: Date | null; e: Date | null }

// ---------- Promociones (promos.json) ----------
export interface Promos {
  updated?: string;
  codes?: { code: string; reward: string; expires?: string; source?: string }[];
  offers?: { title: string; detail: string; until?: string; link?: string; kind?: string }[];
}

// ---------- Datos del juego (mgrann03/pokemon-resources) ----------
export interface RawPkm {
  id: number;
  name: string;
  form: string;
  types: string[];
  stats?: { baseAttack: number; baseDefense: number; baseStamina: number };
  fm?: string[]; cm?: string[]; elite_fm?: string[]; elite_cm?: string[]; temp_cm?: string[];
  shadow?: boolean;
  released?: boolean;
  class?: string | null;
}
export interface RawMove { name: string; type: string; power: number; duration: number; energy_delta: number }

export interface Move extends RawMove { kind: 'fast' | 'charged' }
export interface MoveRef { n: string; elite: boolean; plus?: boolean }
export interface Mon {
  id: number;
  name: string;
  form: string;
  label: string;
  types: string[];
  stats: { baseAttack: number; baseDefense: number; baseStamina: number };
  shadowable: boolean;
  mega: boolean;
  legendary: boolean;
  fm: MoveRef[];
  cm: MoveRef[];
}
export interface Dex { list: Mon[]; moves: Record<string, Move> }

export interface Sim { dps: number; tdo: number; er: number }
export interface Combo extends Sim {
  fast: string; charged: string; elite: boolean; plus: boolean; fType: string; cType: string;
}
export interface Ranked extends Combo { p: Mon; shadow: boolean; label: string }

// ---------- Colección del usuario ----------
export interface MyMon {
  name: string;
  form: string;
  id: number | null;
  cp: number | null;
  ivs: [number, number, number];
  level: number;
  moves: string[];
  lucky: boolean;
  shadow: boolean;
  purified: boolean;
  fav: boolean;
  caught: string;
  /** Pokémon ya resuelto (lista rápida) */
  p?: Mon;
  quick?: boolean;
}
