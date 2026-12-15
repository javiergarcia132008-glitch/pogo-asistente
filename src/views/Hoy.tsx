import { eventInfo } from '../engine/advice';
import { dayKey, fmtDay, isLive, when } from '../engine/dates';
import { Btn, Card, CopyBtn, Details, Empty, Section, Skeleton } from '../ui/components';
import { ctx, events, liveState, promos, routine, routineToday } from '../state/store';
import { EventCard, PassItems, passPlan } from './shared';

const ROUTINE: [string, string][] = [
  ['raid', 'Haz de anfitrión en PokeRaid con el pase gratis del día'],
  ['gym', 'Dejar Pokémon en gimnasios: hasta 50 monedas al día'],
  ['egg', 'Abrir el Huevo de Aventura diario (1 km, 10.000 XP)'],
  ['gifts', 'Abrir y enviar regalos (amistad = XP y caramelos)'],
  ['power', 'Puntos Power: recoger Partículas Max'],
  ['buddy', 'Compañero: darle de comer y jugar'],
  ['pass', 'GO Pass: reclamar rangos y tareas'],
];

const GUIDE: [string, string[]][] = [
  ['Shinies: dónde rinden más', ['Desde marzo de 2026 casi todo lo salvaje está a ~1/512.', 'Mejores tasas: Día de incursiones e Investigación ~1/10, incursiones de 5 estrellas ~1/20, Día de la Comunidad ~1/25, salvajes con bonus de evento ~1/128.', 'Los Oscuros de Team Rocket ya pueden salir shiny.']],
  ['XP para subir del 41 al 80', ['Del 41 al 70 solo cuenta la XP; del 71 al 80 cada nivel tiene 4 tareas.', 'Lo que más da: subir a Mejores Amigos con Huevo Suerte (200.000 XP). Prepara amistades para que suban a la vez.', 'Evoluciones en masa con Huevo Suerte, sobre todo en eventos con XP extra.', 'Incursiones legendarias y Mega y lanzamientos Excelentes.', 'Huevo de Aventura diario: 10.000 XP gratis.']],
  ['Polvoestelar y caramelos XL', ['Fragmentos de Estrella (+50 % de polvo, 30 min) solo en eventos de polvo o Días de la Comunidad.', 'Un Pokémon con suerte cuesta la mitad de polvo al subirlo: guarda los atacantes buenos para intercambios.', 'Legendarios: 3 caramelos XL seguros por captura. 100 caramelos se convierten en 1 XL.']],
  ['Pokédex desde España', ['Regionales de Europa: Mr. Mime, Mime Jr., Volbeat, Zangoose, Lunatone, Mesprit, Pansear, Sawk, Flabébé blanca, Furfrou Diamante, Oricorio Apasionado y Tatsugiri.', 'Exclusivo de la península: Tauros de Paldea (raza Combatiente).', 'Para especies nuevas, intercambia con Mejores Amigos: cuesta mucho menos polvo.']],
  ['Incursiones con PokeRaid', ['Como anfitrión estás en el gimnasio: usas el pase gratis o uno premium y no gastas remotos.', 'Para unirte desde casa: límite de 10 incursiones remotas al día (sube en algunos eventos) y máximo 3 pases remotos en la mochila.', 'La Hora de incursiones (miércoles 18:00) llena los grupos enseguida.', 'El bonus de amistad sube el daño hasta un 12 %.']],
];

function Routine() {
  const done = routineToday.value;
  const toggle = (k: string, v: boolean) => { routine.value = { day: dayKey(), done: { ...done, [k]: v } }; };
  return (
    <Card>
      {ROUTINE.map(([k, t]) => (
        <label class={`check ${done[k] ? 'done' : ''}`} key={k}>
          <input type="checkbox" checked={!!done[k]} onChange={e => toggle(k, (e.currentTarget as HTMLInputElement).checked)} />
          <span>{t}</span>
        </label>
      ))}
      <p class="note">Se reinicia cada día.</p>
    </Card>
  );
}

function TodayPasses() {
  const plan = passPlan.value;
  const today = plan.days.find(d => dayKey(d.date) === dayKey(ctx.value.now));
  if (!today) return null;
  return (
    <Card>
      <h3>Tus pases de hoy</h3>
      <div><PassItems items={today.items} /></div>
      <a class="btn text" href="#raids" style={{ alignSelf: 'flex-start' }}>Ver el plan de la semana</a>
    </Card>
  );
}

function Promos() {
  const c = ctx.value, nowD = c.now, p = promos.value;
  const today = dayKey(nowD);
  const live = events.value.filter(e => !e.e || e.e > nowD);
  const liveCodes = live.flatMap(e => (e.extraData?.promocodes ?? []).map(code => ({ code, reward: e.name })));
  const fileCodes = (p?.codes ?? []).filter(x => !x.expires || x.expires >= today);
  const codes = [...liveCodes, ...fileCodes.filter(x => !liveCodes.some(l => l.code === x.code))];
  const offers = (p?.offers ?? []).filter(o => !o.until || o.until >= today);
  const partner = live.filter(e => ['research', 'timed-research'].includes(e.eventType) && (!e.s || e.s <= nowD));
  const ending = live.filter(e => isLive(e, nowD) && e.e && +e.e - +nowD < 72 * 3600000 && eventInfo(c, e).score >= 1);
  const soonFree = live.filter(e => /hatch day|unlimited|free|gratis|bonus|showcase|research day/i.test(e.name) && e.s && e.s > nowD && +e.s - +nowD < 14 * 86400000);
  return (
    <div class="stack">
      <Card>
        <h3>Códigos de regalo</h3>
        <p class="note" style={{ margin: 0 }}>En iPhone se canjean en la web oficial, no dentro del juego. Lista revisada cada 3 días{p?.updated ? ` (última: ${p.updated.split('-').reverse().join('/')})` : ''}; alguno puede haber caducado.</p>
        {codes.length ? codes.map(x => (
          <div class="check" key={x.code} style={{ cursor: 'default' }}>
            <span class="grow"><code>{x.code}</code><br /><span class="meta">{x.reward}</span></span>
            <CopyBtn text={x.code} kind="secondary" />
          </div>
        )) : <p class="meta">Ahora mismo no hay códigos conocidos.</p>}
        <div class="btns"><Btn kind="primary" icon="gift" href="https://store.pokemongo.com/offer-redemption">Canjear códigos</Btn></div>
      </Card>
      <Card>
        <h3>Gratis y por tiempo limitado</h3>
        <ul class="tips">
          {offers.map(o => <li key={o.title}><b>{o.title}</b>: {o.detail}{o.until ? ` Hasta el ${o.until.split('-').reverse().join('/')}.` : ''} {o.link && <a href={o.link} target="_blank" rel="noopener">Ver</a>}</li>)}
          {partner.map(e => <li key={e.eventID}><b>{e.name}</b>: investigación de colaboración, hasta {e.e ? fmtDay.format(e.e) : '?'}.</li>)}
          {ending.map(e => <li key={e.eventID}><b>Se acaba pronto:</b> {e.name}.</li>)}
          {soonFree.map(e => <li key={e.eventID}><b>Próximamente:</b> {e.name}, {when(e)}.</li>)}
          <li>Tienda web oficial: algunos packs gratis solo salen ahí. Ábrela una vez por semana.</li>
        </ul>
        <div class="btns"><Btn icon="external" href="https://store.pokemongo.com/">Abrir tienda web</Btn></div>
      </Card>
    </div>
  );
}

export function Hoy() {
  const c = ctx.value, nowD = c.now, evs = events.value;
  if (liveState.value === 'loading' && !evs.length) return <><Section title="Ahora"><Skeleton /><Skeleton lines={2} /></Section></>;
  const scored = (list: typeof evs) => list.map(e => ({ e, i: eventInfo(c, e) }));
  const live = scored(evs.filter(e => isLive(e, nowD))).sort((a, b) => b.i.score - a.i.score)
    .filter(({ e, i }) => i.score >= 2 || ['raid-battles', 'community-day', 'pokemon-spotlight-hour', 'raid-hour'].includes(e.eventType)).slice(0, 4);
  const soon = evs.filter(e => e.s && e.s > nowD && +e.s - +nowD < 72 * 3600000 && e.eventType !== 'go-battle-league');
  const must = scored(evs.filter(e => e.s && e.s > nowD && +e.s - +nowD < 14 * 86400000)).filter(x => x.i.score >= 3).sort((a, b) => +a.e.s! - +b.e.s!);
  return (
    <>
      <Section title="Ahora">
        <div class="stack">
          <TodayPasses />
          {live.length ? live.map(({ e, i }) => <EventCard ev={e} info={i} key={e.eventID} />) : <Empty icon="calendar">No hay nada destacado en curso.</Empty>}
          {soon.length > 0 && (
            <Card>
              <h3>Próximas 72 horas</h3>
              {soon.map(e => <div class="meta" key={e.eventID}><b style={{ color: 'var(--text)' }}>{e.name}</b> · {when(e)}</div>)}
            </Card>
          )}
        </div>
      </Section>
      <Section title="Rutina diaria"><Routine /></Section>
      <Section title="Imprescindible" sub="Próximas dos semanas">
        <div class="stack">{must.length ? must.map(({ e, i }) => <EventCard ev={e} info={i} key={e.eventID} />) : <Empty icon="calendar">Nada imprescindible en las próximas dos semanas.</Empty>}</div>
      </Section>
      <Section title="Regalos y promociones"><Promos /></Section>
      <Section title="Guía rápida">
        {GUIDE.map(([h, l]) => <Details summary={h} key={h}><ul class="tips">{l.map(x => <li key={x}>{x}</li>)}</ul></Details>)}
        <p class="note">Datos verificados en diciembre de 2026. Las tasas shiny son estimaciones de la comunidad.</p>
      </Section>
    </>
  );
}
