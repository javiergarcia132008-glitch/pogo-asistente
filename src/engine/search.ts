// Lista rápida de atacantes, Pokémon disponibles ahora y textos de búsqueda para el juego.
import type { Tops } from './battle';
import type { Dex, Ev, Mon, MyMon, SdEgg, SdMon, SdRaid, SdResearch } from './model';
import { ES, TYPES, type PType } from './types';

export interface QuickItem { label: string; p: Mon; shadow: boolean; types: PType[] }

/** Los 8 mejores atacantes no Mega de cada tipo, sin repetir. */
export function quickList(tops: Tops): QuickItem[] {
  const seen = new Map<string, QuickItem>();
  for (const t of TYPES) for (const x of (tops[t] ?? []).filter(x => !x.p.mega).slice(0, 8)) {
    const q = seen.get(x.label);
    if (q) q.types.push(t); else seen.set(x.label, { label: x.label, p: x.p, shadow: x.shadow, types: [t] });
  }
  return [...seen.values()];
}

/** Convierte la lista rápida (etiqueta → nivel) en Pokémon de la colección. */
export function quickMons(list: QuickItem[], quick: Record<string, number>): MyMon[] {
  return list.filter(x => quick[x.label]).map(x => ({
    name: x.p.name, form: x.p.form, id: x.p.id, cp: null, ivs: [14, 14, 14], level: quick[x.label], moves: [],
    lucky: false, shadow: x.shadow, purified: false, fav: false, caught: '', p: x.p, quick: true,
  }));
}

export const baseName = (n: string) => n.replace(/^Shadow |^Mega |^Primal /, '').replace(/ \(.*\)$/, '')
  .replace(/^(Alolan|Galarian|Hisuian|Paldean) /, '').replace(/ [XY]$/, '').trim().toLowerCase();

export type Avail = SdMon & { src: string };
/** Especies que se pueden conseguir ahora (incursiones, huevos, investigación y eventos activos o próximos). */
export function availableMons(events: Ev[], raids: SdRaid[], eggs: SdEgg[], research: SdResearch[], now = new Date()): Map<string, Avail> {
  const map = new Map<string, Avail>();
  const add = (m: SdMon | undefined, src: string) => {
    if (!m?.name) return;
    const k = baseName(m.name);
    const cur = map.get(k);
    if (!cur) map.set(k, { ...m, src }); else if (m.canBeShiny) cur.canBeShiny = true;
  };
  raids.forEach(r => add(r, 'incursión'));
  eggs.forEach(e => add(e, 'huevo'));
  research.forEach(r => (r.rewards ?? []).forEach(w => add(w, 'investigación')));
  for (const e of events) {
    if (e.e && e.e <= now) continue;
    const x = e.extraData ?? {};
    (x.raidbattles?.bosses ?? []).forEach(m => add(m, 'incursión'));
    (x.communityday?.spawns ?? []).forEach(m => add(m, 'Día de la Comunidad'));
    (x.communityday?.shinies ?? []).forEach(m => add({ canBeShiny: true, ...m }, 'Día de la Comunidad'));
    (x.spotlight?.list ?? []).forEach(m => add(m, 'Hora destacada'));
  }
  return map;
}

export function dexMissing(dex: Dex, owned: Set<number>, avail: Map<string, Avail>) {
  const ids = new Set(dex.list.filter(p => !p.mega).map(p => p.id));
  const names = new Map(dex.list.filter(p => !p.mega && p.form === 'Normal').map(p => [p.name.toLowerCase(), p.id]));
  const now: Avail[] = [];
  for (const [k, m] of avail) { const id = names.get(k); if (id && !owned.has(id)) now.push(m); }
  return { all: [...ids].filter(i => !owned.has(i)).length, now: now.slice(0, 40) };
}

export type KwLang = 'es' | 'en';
const KW = {
  es: { shiny: 'variocolor', lucky: 'suerte', shadow: 'oscuro', legendary: 'legendario', mythical: 'singular', costume: 'disfraz', fav: 'favorito' },
  en: { shiny: 'shiny', lucky: 'lucky', shadow: 'shadow', legendary: 'legendary', mythical: 'mythical', costume: 'costume', fav: 'favorite' },
};

export interface SearchString { title: string; desc: string; value: string }
export function searchStrings(dex: Dex, tops: Tops, type: PType, lang: KwLang, avail: Map<string, Avail>): SearchString[] {
  const k = KW[lang];
  const topIds = [...new Set(quickList(tops).map(x => x.p.id))];
  const tIds = [...new Set((tops[type] ?? []).filter(x => !x.p.mega).slice(0, 10).map(x => x.p.id))];
  const availIds = [...new Set([...avail.values()].map(m => dex.list.find(p => !p.mega && p.name.toLowerCase() === baseName(m.name))?.id).filter((x): x is number => !!x))];
  return [
    { title: 'Atacantes top (todos los tipos)', desc: 'Te enseña cuáles de los mejores atacantes del juego tienes. Úsalo para rellenar la lista rápida.', value: topIds.join(',') },
    { title: `Atacantes top de tipo ${ES[type]}`, desc: 'Cambia el tipo en Incursiones → Mejores atacantes.', value: tIds.join(',') },
    { title: 'Atacantes top Oscuros', desc: 'Tus Oscuros que están en el ranking: no los purifiques.', value: `${topIds.join(',')}&${k.shadow}` },
    { title: 'Transferir sin miedo', desc: '0 y 1 estrella que no son shiny, legendarios, singulares, con suerte, oscuros, disfrazados ni favoritos, y que no están en el ranking. Revísalo antes de borrar.', value: `0*,1*&!${k.shiny}&!${k.legendary}&!${k.mythical}&!${k.lucky}&!${k.shadow}&!${k.costume}&!${k.fav}${topIds.map(i => '&!' + i).join('')}` },
    { title: 'Guardar para intercambios', desc: '3 y 4 estrellas que no son shiny ni legendarios: buenos para intercambiar con amigos y buscar suerte.', value: `3*,4*&!${k.shiny}&!${k.legendary}&!${k.mythical}&!${k.lucky}` },
    { title: '¿Tengo lo que sale ahora?', desc: 'Especies de las incursiones, huevos e investigaciones actuales. Las que no aparezcan son las que te faltan.', value: availIds.join(',') },
  ];
}
