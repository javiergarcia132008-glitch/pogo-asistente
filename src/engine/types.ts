// Tabla de tipos de Pokémon GO (mecánica estable; fuente: GamePress / Pokémon GO Hub).
export const TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'] as const;
export type PType = (typeof TYPES)[number];

export const ES: Record<PType, string> = {
  Normal: 'Normal', Fire: 'Fuego', Water: 'Agua', Electric: 'Eléctrico', Grass: 'Planta', Ice: 'Hielo', Fighting: 'Lucha', Poison: 'Veneno', Ground: 'Tierra',
  Flying: 'Volador', Psychic: 'Psíquico', Bug: 'Bicho', Rock: 'Roca', Ghost: 'Fantasma', Dragon: 'Dragón', Dark: 'Siniestro', Steel: 'Acero', Fairy: 'Hada',
};

export const SE = 1.6, NV = 0.625, IM = 0.390625;
const CHART: Record<PType, Partial<Record<PType, number>>> = {
  Normal: { Rock: NV, Ghost: IM, Steel: NV },
  Fire: { Fire: NV, Water: NV, Grass: SE, Ice: SE, Bug: SE, Rock: NV, Dragon: NV, Steel: SE },
  Water: { Fire: SE, Water: NV, Grass: NV, Ground: SE, Rock: SE, Dragon: NV },
  Electric: { Water: SE, Electric: NV, Grass: NV, Ground: IM, Flying: SE, Dragon: NV },
  Grass: { Fire: NV, Water: SE, Grass: NV, Poison: NV, Ground: SE, Flying: NV, Bug: NV, Rock: SE, Dragon: NV, Steel: NV },
  Ice: { Fire: NV, Water: NV, Grass: SE, Ice: NV, Ground: SE, Flying: SE, Dragon: SE, Steel: NV },
  Fighting: { Normal: SE, Ice: SE, Poison: NV, Flying: NV, Psychic: NV, Bug: NV, Rock: SE, Ghost: IM, Dark: SE, Steel: SE, Fairy: NV },
  Poison: { Grass: SE, Poison: NV, Ground: NV, Rock: NV, Ghost: NV, Steel: IM, Fairy: SE },
  Ground: { Fire: SE, Electric: SE, Grass: NV, Poison: SE, Flying: IM, Bug: NV, Rock: SE, Steel: SE },
  Flying: { Electric: NV, Grass: SE, Fighting: SE, Bug: SE, Rock: NV, Steel: NV },
  Psychic: { Fighting: SE, Poison: SE, Psychic: NV, Dark: IM, Steel: NV },
  Bug: { Fire: NV, Grass: SE, Fighting: NV, Poison: NV, Flying: NV, Psychic: SE, Ghost: NV, Dark: SE, Steel: NV, Fairy: NV },
  Rock: { Fire: SE, Ice: SE, Fighting: NV, Ground: NV, Flying: SE, Bug: SE, Steel: NV },
  Ghost: { Normal: IM, Psychic: SE, Ghost: SE, Dark: NV },
  Dragon: { Dragon: SE, Steel: NV, Fairy: IM },
  Dark: { Fighting: NV, Psychic: SE, Ghost: SE, Dark: NV, Fairy: NV },
  Steel: { Fire: NV, Water: NV, Electric: NV, Ice: SE, Rock: SE, Steel: NV, Fairy: SE },
  Fairy: { Fire: NV, Fighting: SE, Poison: NV, Dragon: SE, Dark: SE, Steel: NV },
};

/** "fire" o "FIRE" → "Fire" */
export const normType = (s: string): PType => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s) as PType;
export const typeES = (s: string) => ES[normType(s)] ?? s;

export function eff(moveType: string, defTypes: string[]): number {
  let m = 1;
  const row = CHART[normType(moveType)] ?? {};
  for (const d of defTypes) m *= row[normType(d)] ?? 1;
  return m;
}

export function weaknesses(defTypes: string[]) {
  return TYPES.map(t => ({ type: t, mult: eff(t, defTypes) })).filter(x => x.mult > 1).sort((a, b) => b.mult - a.mult);
}
