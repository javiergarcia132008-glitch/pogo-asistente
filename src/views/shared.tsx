// Piezas compartidas entre vistas.
import { TYPE_ES, eventInfo, type EventInfo } from '../engine/advice';
import { rel, when } from '../engine/dates';
import type { Ev } from '../engine/model';
import { planPasses, raidWindows } from '../engine/passes';
import { Btn, Card, Img, MonChip, Tag } from '../ui/components';
import { ctx, events, passCfg, coins, raids, now } from '../state/store';
import { computed } from '@preact/signals';

const pad = (n: number) => String(n).padStart(2, '0');
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

export function gcalLink(ev: Ev) {
  if (!ev.s) return '';
  const end = ev.e ?? new Date(+ev.s + 3600000);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('PoGo: ' + ev.name)}&dates=${icsDate(ev.s)}/${icsDate(end)}&ctz=Europe/Madrid&details=${encodeURIComponent(ev.link ?? '')}`;
}

export function EventCard({ ev, info }: { ev: Ev; info?: EventInfo }) {
  const i = info ?? eventInfo(ctx.value, ev);
  return (
    <Card hot={i.score >= 3}>
      <div class="ev">
        <div class="thumb"><Img src={ev.image} size={56} /></div>
        <div>
          <div class="tags">
            <Tag>{TYPE_ES[ev.eventType] ?? ev.heading ?? ev.eventType}</Tag>
            {i.score >= 3 && <Tag kind="primary">Imprescindible</Tag>}
            {i.score === 2 && <Tag kind="plain">Recomendado</Tag>}
          </div>
          <h3>{ev.name}</h3>
          <div class="meta">{when(ev)}{ev.s ? ` · ${rel(ev, now.value)}` : ''}</div>
        </div>
      </div>
      {i.mons.length > 0 && <div class="mons">{i.mons.slice(0, 10).map(m => <MonChip m={m} key={m.name} />)}</div>}
      {i.tips.length > 0 && <ul class="tips">{i.tips.map(t => <li key={t}>{t}</li>)}</ul>}
      <div class="btns">
        {ev.s && <Btn icon="calendar" href={gcalLink(ev)}>A mi calendario</Btn>}
        {ev.link && <Btn kind="text" icon="external" href={ev.link}>Detalles</Btn>}
      </div>
    </Card>
  );
}

/** Plan de pases de los próximos 7 días con la configuración del usuario. */
export const passPlan = computed(() => {
  const c = ctx.value, cfg = passCfg.value;
  const bosses = raidWindows(c, events.value, raids.value, 14);
  return planPasses({ ...cfg, bosses, start: c.now, days: 7, coins: coins.value });
});

const KIND = { host: 'anfitrión', premium: 'premium', remote: 'remota' } as const;
export function PassItems({ items }: { items: { boss: { name: string; image?: string }; kind: keyof typeof KIND; n: number }[] }) {
  return <>{items.map(it => (
    <span class="pass" key={it.boss.name + it.kind}>
      <Img src={it.boss.image} size={28} />
      <span><b>{it.n}×</b> {it.boss.name} <span class="meta">({KIND[it.kind]}{it.n > 1 && it.kind === 'remote' ? 's' : ''})</span></span>
    </span>
  ))}</>;
}

export const ICS_FEEDS: [string, string][] = [
  ['gocal.ics', 'Todos los eventos'], ['gocal__raid_battles.ics', 'Incursiones'], ['gocal__community_day.ics', 'Días de la Comunidad'],
  ['gocal__raid_hour.ics', 'Horas de incursiones'], ['gocal__pokemon_spotlight_hour.ics', 'Horas destacadas'], ['gocal__twitch_drops.ics', 'Regalos de Twitch'],
  ['gocal__ticketed.ics', 'Eventos con ticket'],
];

/** Descarga un .ics con los eventos importantes y avisos el día antes y 30 min antes. */
export function downloadICS(): number {
  const c = ctx.value, nowD = c.now;
  const list = events.value.filter(e => e.s && e.s > nowD && eventInfo(c, e).score >= 2);
  const esc = (s: string) => s.replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asistente PoGo//ES', 'X-WR-CALNAME:PoGo importante', 'X-WR-TIMEZONE:Europe/Madrid'];
  for (const e of list) {
    const info = eventInfo(c, e);
    lines.push('BEGIN:VEVENT', `UID:${e.eventID}@asistente-pogo`, `DTSTAMP:${icsDate(nowD)}`, `DTSTART;TZID=Europe/Madrid:${icsDate(e.s!)}`,
      `DTEND;TZID=Europe/Madrid:${icsDate(e.e ?? new Date(+e.s! + 3600000))}`, `SUMMARY:${esc('PoGo: ' + e.name)}`,
      `DESCRIPTION:${esc(info.tips.join('\n') + '\n' + (e.link ?? ''))}`, `URL:${e.link ?? ''}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.name)}`, 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.name)}`, 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
  a.download = 'pogo-importante.ics';
  document.body.appendChild(a); a.click(); a.remove();
  return list.length;
}
