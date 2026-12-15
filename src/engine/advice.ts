// Prioridad y consejos de eventos y jefes de incursión.
import { attackerRank, type Tops } from './battle';
import type { Dex, Ev, Mon, SdMon } from './model';
import { ES } from './types';

export interface Ctx {
  dex: Dex | null;
  tops: Tops;
  /** ids de Pokédex que tiene el usuario; null si aún no ha marcado nada */
  owned: Set<number> | null;
  now: Date;
}

export const TYPE_ES: Record<string, string> = {
  'community-day': 'Día de la Comunidad', 'raid-battles': 'Incursiones', 'raid-hour': 'Hora de incursiones', 'raid-day': 'Día de incursiones',
  'pokemon-spotlight-hour': 'Hora destacada', 'max-mondays': 'Lunes Max', 'max-battles': 'Combates Max', 'go-pass': 'GO Pass', season: 'Temporada',
  event: 'Evento', research: 'Investigación', 'timed-research': 'Investigación temporal', 'pokemon-go-tour': 'GO Tour', 'go-battle-league': 'Liga Combates GO',
  'choose-your-path': 'Elige tu camino', 'research-day': 'Día de investigación', 'raid-weekend': 'Fin de semana de incursiones', 'elite-raids': 'Incursiones élite',
  'pokestop-showcase': 'Exhibición',
};
export const GROUPS: Record<string, { label: string; types: string[] | null }> = {
  todo: { label: 'Todo', types: null },
  incursiones: { label: 'Incursiones', types: ['raid-battles', 'raid-hour', 'raid-day', 'max-battles', 'max-mondays', 'raid-weekend', 'elite-raids'] },
  destacados: { label: 'Comunidad y destacados', types: ['community-day', 'pokemon-spotlight-hour', 'pokemon-go-tour', 'research-day'] },
  eventos: { label: 'Eventos y pases', types: ['event', 'season', 'go-pass', 'research', 'timed-research', 'choose-your-path'] },
  liga: { label: 'Liga', types: ['go-battle-league'] },
};

export interface BossEntry { p: Mon; shadow: boolean; mega: boolean }
export function bossEntry(dex: Dex | null, rawName: string, shadowHint = false): BossEntry | null {
  if (!dex) return null;
  let n = rawName.trim(), shadow = shadowHint, form: string | null = null;
  if (/^Shadow /.test(n)) { shadow = true; n = n.slice(7); }
  const m = n.match(/^(.*) \((.*)\)$/);
  if (m) { n = m[1]; form = m[2]; }
  const al = n.match(/^(Alolan|Galarian|Hisuian|Paldean) (.*)$/);
  if (al) { form = ({ Alolan: 'Alola', Galarian: 'Galarian', Hisuian: 'Hisuian', Paldean: 'Paldea' } as Record<string, string>)[al[1]]; n = al[2]; }
  const list = dex.list.filter(p => p.name.toLowerCase() === n.toLowerCase());
  const p = (form && list.find(x => x.form.toLowerCase().startsWith(form!.toLowerCase().slice(0, 4)))) || list.find(x => x.form === 'Normal') || list[0];
  return p ? { p, shadow, mega: p.mega } : null;
}

export interface BossAdvice { score: number; tips: string[]; b: BossEntry | null; verdict: string; fiveStar: boolean }

export const isFiveStar = (tier: string, b?: BossEntry | null) => /5|mega|shadow|legend|elite/i.test(tier) || !!b?.p.legendary;

export function bossAdvice(ctx: Ctx, name: string, canBeShiny: boolean, shadowHint: boolean, tierText: string): BossAdvice {
  const b = bossEntry(ctx.dex, name, shadowHint);
  const fiveStar = isFiveStar(tierText, b);
  const out: BossAdvice = { score: 0, tips: [], b, verdict: 'Calculando prioridad…', fiveStar };
  if (!b) { out.tips.push(ctx.dex ? 'Jefe sin datos de estadísticas todavía.' : 'Cargando estadísticas del juego…'); return out; }
  if (b.mega) { out.score += 1; out.tips.push('Da Energía Mega: útil si quieres usar esta Mega en incursiones.'); }
  else {
    const r = attackerRank(ctx.tops, b.p, b.shadow);
    if (r) { out.score += r.i < 3 ? 3 : 2; out.tips.push(`Top ${r.i + 1} atacante de tipo ${ES[r.t]} (${r.moves}). Merece la pena farmearlo con IVs altos.`); }
    if (b.shadow) out.tips.push('Las capturas son Oscuras: no lo purifiques si lo quieres como atacante.');
  }
  if (canBeShiny) {
    const legend = fiveStar && !b.mega;
    out.score += legend ? 2 : 1;
    out.tips.push(legend ? 'Shiny disponible (~1 de 20 en incursiones de 5 estrellas).' : 'Puede salir shiny.');
  }
  if (ctx.owned && !ctx.owned.has(b.p.id)) { out.score += 2; out.tips.push('No lo tienes marcado: entrada nueva de Pokédex.'); }
  if (b.p.legendary && !b.mega) out.tips.push('Legendario: 3 caramelos XL garantizados por captura, perfectos para subirlo a 50.');
  out.verdict = out.score >= 4 ? 'Prioridad alta: hazla de anfitrión cada día y añade pases remotos'
    : out.score >= 2 ? 'Merece tu pase gratis diario y algún remoto'
    : 'Opcional: solo si te sobran pases';
  return out;
}

export type BossMon = SdMon & { advice: BossAdvice };
export interface EventInfo { score: number; tips: string[]; mons: (SdMon | BossMon)[] }

const ARMORED = /clone|armored|acorazad/i;

export function eventInfo(ctx: Ctx, ev: Ev): EventInfo {
  const x = ev.extraData ?? {};
  const tips: string[] = [];
  const mons: EventInfo['mons'] = [];
  let score = 1;
  switch (ev.eventType) {
    case 'community-day':
      score = 3;
      tips.push('Shiny ~1 de 25: captura todo lo que salga del destacado.', 'Evoluciona tu mejor ejemplar antes del final para el ataque exclusivo.', 'Guarda un Huevo Suerte y evoluciona en masa en la última hora (XP doble).');
      mons.push(...(x.communityday?.spawns ?? []));
      for (const b of x.communityday?.bonuses ?? []) tips.push('Bonus: ' + (b.text ?? b));
      if (/classic/i.test(ev.name)) tips.push('Community Day Classic: vuelve un ataque exclusivo antiguo.');
      break;
    case 'raid-battles': {
      let best = 0;
      for (const b of x.raidbattles?.bosses ?? []) {
        const a = bossAdvice(ctx, b.name, !!b.canBeShiny, /shadow/i.test(ev.name), ev.name);
        best = Math.max(best, a.score);
        mons.push({ ...b, advice: a });
      }
      score = best >= 4 ? 3 : best >= 2 ? 2 : 1;
      const top = (mons as BossMon[]).slice().sort((a, b) => b.advice.score - a.advice.score)[0];
      if (top) { tips.push(`${top.name}: ${top.advice.verdict.toLowerCase()}.`); tips.push(...top.advice.tips.slice(0, 2)); }
      tips.push('En Incursiones tienes sus mejores counters y el plan de pases.');
      break;
    }
    case 'raid-hour':
      score = 2;
      tips.push('De 18:00 a 19:00 hay muchos más grupos en PokeRaid: buen momento para hacer de anfitrión y llenar rápido, o para gastar remotos.', 'Límite: 10 incursiones remotas al día (más en algunos eventos).');
      break;
    case 'raid-day':
      score = ARMORED.test(ev.name) ? 2 : 3;
      tips.push(ARMORED.test(ev.name)
        ? 'Ojo: el Mewtwo Acorazado no puede salir shiny. Solo merece pases si quieres Psicoataque o completar la Pokédex.'
        : 'En la mayoría de Días de incursiones el shiny ronda 1 de 10: aquí es donde más rinden tus pases.');
      tips.push('El ticket suele dar 6–8 pases extra al girar discos de gimnasio: como haces de anfitrión en persona, para ti sí rinde.', 'Normalmente el límite de incursiones remotas sube a 20 esos días.');
      break;
    case 'pokemon-spotlight-hour': {
      const sp = x.spotlight;
      score = /xp|stardust|polvo/i.test(sp?.bonus ?? '') ? 2 : 1;
      mons.push(...(sp?.list ?? (sp?.name ? [sp] : [])));
      if (sp?.bonus) tips.push('Bonus: ' + sp.bonus);
      if (/evolution xp|evolve/i.test(sp?.bonus ?? '')) tips.push('Junta caramelos antes y usa Huevo Suerte: XP doble por evolución.');
      if (/stardust/i.test(sp?.bonus ?? '')) tips.push('Activa un Fragmento de Estrella y captura sin parar.');
      break;
    }
    case 'max-mondays':
    case 'max-battles':
      tips.push('Combates Max en Puntos Power. Llena tus Partículas Max antes (máx. 800 al día de Puntos Power).', 'Equipo para 4: 2 atacantes, 1 tanque y 1 sanador.');
      break;
    case 'go-pass':
      score = 2;
      tips.push('Reclama las recompensas gratis cada semana: el pase gratuito trae encuentros y Caramelos Raros XL.', 'El Deluxe trae 1.000 monedas extra, súper incubadora y un pase premium de regalo: tu compra base del mes.');
      break;
    case 'pokemon-go-tour': {
      const global = /global/i.test(ev.name);
      score = global ? 3 : 0;
      tips.push(global ? 'Este es el que se juega desde España. El ticket global da investigación, bonus y más shinies: ahorra el presupuesto del mes anterior si lo quieres.' : 'Evento presencial en otra ciudad: no aplica en España.');
      break;
    }
    case 'season':
      tips.push('Revisa los bonus de temporada y los rangos del GO Pass.');
      break;
    case 'go-battle-league':
      score = 0;
      tips.push('No es tu prioridad. El nivel 80 pide 80 victorias en la Liga: hazlas poco a poco.');
      break;
    case 'research':
    case 'timed-research':
    case 'choose-your-path':
      tips.push('Completa la investigación antes de que caduque.');
      break;
    default:
      score = 2;
      tips.push('Mira bonus y apariciones del evento en Leek Duck.');
  }
  if (ev.e && ev.e < ctx.now) score = 0;
  return { score, tips, mons };
}
