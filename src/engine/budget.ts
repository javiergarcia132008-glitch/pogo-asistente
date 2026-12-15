// Plan de gasto: máximo 10 €/mes. Precios orientativos verificados en diciembre de 2026.
import { fmtDay } from './dates';
import type { Ev } from './model';
import { REMOTE_PACK, REMOTE_SINGLE } from './passes';

export const PRESETS: [string, number][] = [
  ['GO Pass Deluxe', 8.49], ['Ticket Día de incursiones', 5.29], ['Ticket Día de la Comunidad', 2.09], ['Monedas tienda web', 10],
  ['Ticket GO Tour Global', 15], ['Otro', 0],
];

export type Verdict = 'sí' | 'a veces' | 'no';
export const VALUE: [string, string, Verdict][] = [
  ['GO Pass Deluxe', 'Unos 8 US$ al mes. Trae 1.000 monedas extra, súper incubadora, más encuentros y regalos (XP de amistad) y un pase premium de regalo. Es lo que más rinde para subir del 41.', 'sí'],
  ['Monedas de gimnasio', 'Gratis: hasta 50 al día, unas 1.500 al mes si defiendes a diario. Dan para 8–9 pases remotos al mes: tu fuente de remotos.', 'sí'],
  ['Ticket de Día de incursiones', 'Unos 5 US$. Da 6–8 pases extra al girar discos de gimnasio (solo en persona) y suele traer más shiny. Como haces de anfitrión en PokeRaid, cada pase extra es una incursión más. El mejor gasto en un mes de incursiones.', 'a veces'],
  ['Ticket de Día de la Comunidad', 'Unos 2 US$. Si te queda margen tras el GO Pass y vas a jugar las 3 horas, es buena compra.', 'a veces'],
  ['Pases premium (cajas)', 'Si haces de anfitrión te sirven: cada uno es una incursión más en persona. Las cajas de la tienda solo compensan si de verdad vas a gastar todos esos pases en el jefe del momento.', 'a veces'],
  ['Comprar monedas (tienda web)', `10 € dan unos 7 pases remotos (packs de 3 por ${REMOTE_PACK.coins} monedas). Solo el mes en que sale un jefe que quieres de verdad. Siempre en la tienda web, que da más monedas por euro.`, 'a veces'],
  ['Ticket global del GO Tour', 'Más shinies, bonus e investigación. Ese mes sustituye al GO Pass, no se suma.', 'a veces'],
  ['Espacio, revendedores', 'El espacio solo si no puedes más. Nunca compres monedas a terceros: es motivo de baneo.', 'no'],
];

export type Focus = 'pase' | 'raids';

export function monthPlan(focus: Focus, left: number, events: Ev[], now = new Date()): string[] {
  const out: string[] = [];
  const in45 = events.filter(e => e.s && e.s > now && +e.s - +now < 45 * 86400000);
  const tour = in45.find(e => e.eventType === 'pokemon-go-tour' && /global/i.test(e.name));
  const raidDay = in45.filter(e => e.eventType === 'raid-day' && !/clone|armored|acorazad/i.test(e.name));
  const pass = events.find(e => e.eventType === 'go-pass' && e.s && e.s <= now && e.e && e.e > now);
  const cd = in45.find(e => e.eventType === 'community-day');
  out.push('Haz de anfitrión cada día con el pase gratis: es la incursión que no te cuesta nada.');
  out.push(`Los remotos, con monedas de gimnasio: defiende cada día para llegar a 50 y compra packs de 3 (${REMOTE_PACK.coins}; sueltos ${REMOTE_SINGLE}).`);
  if (focus === 'pase') {
    out.push(`Compra el GO Pass Deluxe${pass?.e ? ` de "${pass.name.replace('GO Pass: ', '')}" (termina el ${fmtDay.format(pass.e)})` : ' del mes'} en la tienda web, al principio del pase para aprovechar todas las semanas de bonus.`);
    out.push('Usa sus incubadoras en huevos de 10 km y su pase premium en el jefe que más te interese.');
    if (cd?.s) out.push(`Si te quedan unos 2 €: ticket del ${cd.name} (${fmtDay.format(cd.s)}).`);
  } else {
    if (raidDay[0]?.s) out.push(`Día de incursiones el ${fmtDay.format(raidDay[0].s)}: compra el ticket (unos 5 US$). Haz de anfitrión con todos los pases extra y suma remotos, que el límite suele subir a 20.`);
    else out.push('No hay Día de incursiones anunciado en las próximas semanas: si no sale ninguno, mejor vuelve al GO Pass.');
    out.push('Con lo que sobre, monedas en la tienda web para remotos del jefe que quieras.');
  }
  if (tour?.s) out.push(`El GO Tour Global es el ${fmtDay.format(tour.s)}: si quieres el ticket, ese mes sustituye al GO Pass.`);
  if (left <= 0) out.push('Ya has llegado al límite de este mes: el resto, con monedas gratis.');
  return out;
}

export function coinCalc(coins: number) {
  const packs = Math.floor(coins / REMOTE_PACK.coins);
  const rest = coins - packs * REMOTE_PACK.coins;
  const single = Math.floor(rest / REMOTE_SINGLE);
  return { packs, passes: packs * REMOTE_PACK.passes + single, single, left: rest - single * REMOTE_SINGLE };
}
