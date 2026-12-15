import { GROUPS } from '../engine/advice';
import { weekLabel } from '../engine/dates';
import type { Ev } from '../engine/model';
import { Empty, Seg, Skeleton } from '../ui/components';
import { evFilter, events, liveState, now } from '../state/store';
import { EventCard } from './shared';

export function Eventos() {
  const nowD = now.value;
  const g = (GROUPS[evFilter.value] ?? GROUPS.todo).types;
  const list = events.value.filter(e => (!g || g.includes(e.eventType)) && (!e.e || e.e > nowD))
    .sort((a, b) => (a.s ? +a.s : 9e15) - (b.s ? +b.s : 9e15));
  const groups: [string, Ev[]][] = [];
  for (const e of list) {
    const k = !e.s ? 'Fecha por anunciar' : e.s <= nowD ? 'En curso' : weekLabel(e.s, nowD);
    const last = groups.at(-1);
    if (last && last[0] === k) last[1].push(e); else groups.push([k, [e]]);
  }
  return (
    <section class="sec">
      <Seg label="Filtrar eventos" value={evFilter.value} onChange={v => { evFilter.value = v; }} options={Object.entries(GROUPS).map(([k, v]) => [k, v.label])} />
      {liveState.value === 'loading' && !list.length ? <><Skeleton /><Skeleton /></>
        : !list.length ? <Empty icon="calendar">No hay eventos en este filtro.</Empty>
        : groups.map(([k, evs]) => (
          <div key={k}>
            <h3 class="group">{k}</h3>
            <div class="grid">{evs.map(e => <EventCard ev={e} key={e.eventID} />)}</div>
          </div>
        ))}
    </section>
  );
}
