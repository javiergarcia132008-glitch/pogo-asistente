import { signal } from '@preact/signals';
import { bossAdvice } from '../engine/advice';
import { bestCombo, rankVsBoss } from '../engine/battle';
import { matchDex } from '../engine/collection';
import { fmtDay } from '../engine/dates';
import type { Dex, Ranked, SdRaid } from '../engine/model';
import { REMOTE_PACK } from '../engine/passes';
import { ES, TYPES, eff, typeES, weaknesses } from '../engine/types';
import { Bar, Card, CopyBtn, Empty, Img, NumField, RankRow, Section, Seg, Skeleton, Tag } from '../ui/components';
import { coins, ctx, dex, dexState, events, liveState, myMons, owned, passCfg, raids, rankType, tops } from '../state/store';
import { EventCard, PassItems, passPlan } from './shared';

const tier = signal('main');
const vsCache = new WeakMap<Dex, Map<string, Ranked[]>>();
function countersFor(d: Dex, types: string[]) {
  let m = vsCache.get(d);
  if (!m) { m = new Map(); vsCache.set(d, m); }
  const k = types.join('|');
  if (!m.has(k)) m.set(k, rankVsBoss(d, types, { top: 30 }));
  return m.get(k)!;
}
const tierES = (t: string) => t.replace('-Star Raids', ' estrellas').replace('Mega Raids', 'Mega').replace('Shadow', 'Oscuras');

function PassPlanner() {
  const cfg = passCfg.value, plan = passPlan.value;
  const set = (k: keyof typeof cfg) => (v: number) => { passCfg.value = { ...cfg, [k]: v }; };
  const used = (b: (typeof plan.bosses)[number]) => b.host + b.premium + b.remote;
  const wanted = plan.bosses.filter(b => b.target > 0 && used(b) > 0);
  const left = plan.bosses.filter(b => b.target > 0 && used(b) === 0);
  return (
    <div class="stack">
      <Card>
        <p style={{ margin: 0 }}>Reparte tus pases de los próximos 7 días entre los jefes que más te interesan. Primero el <b>pase gratis haciendo de anfitrión</b>, luego los <b>premium</b> (también en persona) y al final <b>remotos</b> con tus monedas.</p>
        <div class="fields">
          <NumField label="Anfitrión con pase gratis al día" value={cfg.hostFree} max={1} onChange={set('hostFree')} />
          <NumField label="Pases premium que tienes" value={cfg.premium} onChange={set('premium')} />
          <NumField label="Premium máx. al día" value={cfg.premiumPerDay} max={20} onChange={set('premiumPerDay')} />
          <NumField label="Pases remotos que tienes" value={cfg.remote} max={3} onChange={set('remote')} />
          <NumField label="Monedas que tienes" value={coins.value} onChange={v => { coins.value = v; }} />
          <NumField label="Monedas de gimnasio al día" value={cfg.coinsPerDay} max={50} onChange={set('coinsPerDay')} />
          <NumField label="Límite remoto al día" value={cfg.remoteLimit} max={20} onChange={set('remoteLimit')} hint="10 normalmente; 20 en algunos eventos" />
        </div>
      </Card>
      {!dex.value ? <Skeleton lines={4} /> : !wanted.length && !left.length ? <Empty icon="raid">Ningún jefe de los próximos días merece pases según tus prioridades. Usa el pase gratis en lo que te apetezca.</Empty> : (
        <>
          <Card>
            <h3>Reparto por jefe</h3>
            {wanted.map(b => {
              const done = used(b);
              return (
                <div class="rank" key={b.boss.key}>
                  <Img src={b.boss.image} size={40} />
                  <div class="grow">
                    <b>{b.boss.name}</b>
                    <div class="meta">{done} de {b.target} recomendadas: {b.host} anfitrión · {b.premium} premium · {b.remote} remota{b.remote === 1 ? '' : 's'}{b.shinyChance ? ` · ${Math.round(b.shinyChance * 100)} % de shiny` : ''}</div>
                    <Bar pct={done / b.target} />
                  </div>
                </div>
              );
            })}
            {left.length > 0 && <p class="meta" style={{ margin: 0 }}>Sin pases esta semana (no te llegan): {left.map(b => b.boss.name).join(', ')}. Si alguno te interesa mucho, sube los pases premium o las monedas.</p>}
            <p class="note">
              Remotas a comprar: {plan.remoteBought} ({plan.coinsSpent} monedas, packs de {REMOTE_PACK.passes} por {REMOTE_PACK.coins}). Te quedarían {plan.coinsLeft} monedas.
              {plan.freeUnused > 0 && ` ${plan.freeUnused} pases gratis sin jefe prioritario: úsalos en lo que quieras.`}
            </p>
          </Card>
          <Card>
            <h3>Día a día</h3>
            {plan.days.map(d => (
              <div class="day" key={+d.date}>
                <span class="d">{fmtDay.format(d.date)}</span>
                <div><PassItems items={d.items} /></div>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

function BossCard({ r }: { r: SdRaid }) {
  const types = r.types.map(t => t.name);
  const a = bossAdvice(ctx.value, r.name, !!r.canBeShiny, /shadow/i.test(r.tier), r.tier);
  const d = dex.value;
  let counters: Ranked[] = [], megas: Ranked[] = [], mine: (Ranked & { lv: string })[] = [];
  if (d) {
    const c = countersFor(d, types);
    counters = c.filter(x => !x.p.mega).slice(0, 6);
    megas = c.filter(x => x.p.mega).slice(0, 2);
    mine = myMons.value.flatMap(m => {
      const p = matchDex(d, m);
      const b = p && bestCombo(d, p, { multOf: t => eff(t, types), level: m.level, ivs: m.ivs, shadow: m.shadow });
      return b && p && eff(b.cType, types) > 1 ? [{ ...b, p, shadow: m.shadow, label: (m.shadow ? 'Shadow ' : '') + p.label, lv: `nv ${m.level}${m.quick ? '' : ` · ${m.ivs.join('/')}`}` }] : [];
    }).sort((x, y) => y.er - x.er).slice(0, 6);
  }
  const ids = [...new Set(counters.map(x => x.p.id))].join(',');
  const cp = r.combatPower?.normal ? `PC 100 %: ${r.combatPower.normal.max} · con clima ${r.combatPower.boosted?.max ?? '?'}` : '';
  return (
    <Card hot={a.score >= 4}>
      <div class="ev">
        <div class="thumb contain"><Img src={r.image} size={48} /></div>
        <div>
          <div class="tags">
            <Tag>{tierES(r.tier)}</Tag>
            {r.canBeShiny && <Tag kind="shiny">shiny</Tag>}
            {a.score >= 4 && <Tag kind="primary">Prioridad</Tag>}
          </div>
          <h3>{r.name}</h3>
          <div class="meta">{types.map(typeES).join(' / ')}{cp ? ` · ${cp}` : ''}</div>
        </div>
      </div>
      <div class="tags">{weaknesses(types).map(w => <Tag kind={w.mult > 2 ? 'primary' : 'info'} key={w.type}>{ES[w.type]} ×{w.mult > 2 ? '2,56' : '1,6'}</Tag>)}</div>
      <div><b>{a.verdict}</b><ul class="tips">{a.tips.map(t => <li key={t}>{t}</li>)}</ul></div>
      {!d ? <p class="meta">Cargando estadísticas…</p> : (
        <div>
          <b>Mejores counters</b>
          {counters.map((x, i) => <RankRow x={x} i={i} key={x.label} />)}
          {megas.length > 0 && <p class="meta">Mega recomendada: {megas.map(x => x.label).join(' o ')}</p>}
          <div class="btns" style={{ marginTop: 8 }}><CopyBtn text={ids} kind="secondary" label="Copiar búsqueda de counters" /></div>
        </div>
      )}
      {mine.length > 0 && <div><b>Tu equipo</b>{mine.map((x, i) => <RankRow x={x} i={i} extra={x.lv} key={x.label + i} />)}</div>}
    </Card>
  );
}

function TypeRank() {
  const all = tops.value[rankType.value] ?? [];
  const own = owned.value;
  const nm = all.filter(x => !x.p.mega).slice(0, 10), mg = all.filter(x => x.p.mega).slice(0, 5);
  return (
    <>
      <Seg label="Tipo de ataque" value={rankType.value} onChange={v => { rankType.value = v; }} options={TYPES.map(t => [t, ES[t]])} />
      {dexState.value === 'error' ? <Empty icon="alert">No he podido cargar las estadísticas del juego. Revisa la conexión.</Empty>
        : !nm.length ? <Skeleton lines={5} /> : (
          <div class="stack">
            <Card><h3>Atacantes normales y Oscuros</h3>{nm.map((x, i) => <RankRow x={x} i={i} key={x.label} extra={own ? (own.has(x.p.id) ? 'lo tienes' : 'te falta') : undefined} />)}</Card>
            <Card><h3>Mega y Primigenios</h3><p class="note" style={{ margin: 0 }}>Solo uno por equipo; potencia a todos.</p>{mg.length ? mg.map((x, i) => <RankRow x={x} i={i} key={x.label} />) : <p class="meta">No hay Megas de este tipo.</p>}</Card>
          </div>
        )}
    </>
  );
}

export function Incursiones() {
  const nowD = ctx.value.now;
  const tiers = [...new Set(raids.value.map(r => r.tier))];
  const list = raids.value.filter(r => (tier.value === 'main' ? /5-Star|Mega|Shadow/i.test(r.tier) : r.tier === tier.value));
  const next = events.value.filter(e => e.eventType === 'raid-battles' && e.s && e.s > nowD).sort((a, b) => +a.s! - +b.s!);
  return (
    <>
      <Section title="Plan de pases" sub="Próximos 7 días"><PassPlanner /></Section>
      <Section title="Jefes ahora">
        <Seg label="Nivel de incursión" value={tier.value} onChange={v => { tier.value = v; }} options={[['main', 'Principales'], ...tiers.map(t => [t, tierES(t)] as [string, string])]} />
        {liveState.value === 'loading' && !list.length ? <Skeleton lines={4} /> : list.length ? <div class="grid">{list.map(r => <BossCard r={r} key={r.name + r.tier} />)}</div> : <Empty icon="raid">Sin jefes en este nivel.</Empty>}
      </Section>
      <Section title="Próximas rotaciones">
        <div class="stack">{next.length ? next.map(e => <EventCard ev={e} key={e.eventID} />) : <Empty icon="calendar">Aún no se han anunciado más rotaciones.</Empty>}</div>
      </Section>
      <Section title="Mejores atacantes por tipo" sub="Nivel 40, IV 15/15/15, contra un jefe genérico"><TypeRank /></Section>
    </>
  );
}
