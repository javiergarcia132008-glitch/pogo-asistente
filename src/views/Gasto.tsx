import { useState } from 'preact/hooks';
import { PRESETS, VALUE, coinCalc, monthPlan } from '../engine/budget';
import { monthKey } from '../engine/dates';
import { Bar, Btn, Card, NumField, Section, Seg, Tag } from '../ui/components';
import { budget, coins, ctx, events, focus, spend, toast } from '../state/store';

const eur = (v: number) => `${v.toFixed(2).replace('.', ',')} €`;

function AddSpend() {
  const [item, setItem] = useState(0), [val, setVal] = useState(PRESETS[0][1]);
  const add = () => {
    if (!(val > 0)) { toast('Pon un importe'); return; }
    spend.value = [...spend.value, { id: Date.now(), m: monthKey(), n: PRESETS[item][0], v: val }];
    toast('Compra apuntada');
  };
  return (
    <div class="fields">
      <label class="field"><span>Compra</span>
        <select value={item} onChange={e => { const i = Number((e.currentTarget as HTMLSelectElement).value); setItem(i); setVal(PRESETS[i][1]); }}>
          {PRESETS.map(([n], i) => <option value={i} key={n}>{n}</option>)}
        </select>
      </label>
      <NumField label="Importe (€)" value={val} step={0.01} onChange={setVal} />
      <button type="button" class="btn primary" onClick={add}>Apuntar</button>
    </div>
  );
}

export function Gasto() {
  const mk = monthKey(ctx.value.now), b = budget.value;
  const mine = spend.value.filter(x => x.m === mk);
  const spent = mine.reduce((a, x) => a + x.v, 0), left = b - spent;
  const plan = monthPlan(focus.value, left, events.value, ctx.value.now);
  const cc = coinCalc(coins.value);
  return (
    <>
      <Section title="Este mes">
        <Card hot={left < 0}>
          <div class="kpis">
            <div><div class="big">{eur(left)}</div><div class="meta">te quedan de {b} €</div></div>
            <div><div class="big">{eur(spent)}</div><div class="meta">gastado en {new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(ctx.value.now)}</div></div>
          </div>
          <Bar pct={b ? spent / b : 0} />
          <AddSpend />
          {mine.length ? mine.map(x => (
            <div class="check" style={{ cursor: 'default' }} key={x.id}>
              <span class="grow">{x.n} · {eur(x.v)}</span>
              <Btn kind="text" icon="trash" aria-label={`Borrar ${x.n}`} onClick={() => { spend.value = spend.value.filter(y => y.id !== x.id); }}>Borrar</Btn>
            </div>
          )) : <p class="note">Aún no has apuntado compras este mes.</p>}
          <p class="note">Importes orientativos (precios de 2026 en dólares pasados a euros): corrígelos con lo que veas en la tienda.</p>
        </Card>
      </Section>
      <Section title="Tu plan para este mes">
        <Seg label="Tipo de mes" value={focus.value} onChange={v => { focus.value = v; }} options={[['pase', 'Mes normal (GO Pass)'], ['raids', 'Mes de incursiones']]} />
        <Card><ul class="tips">{plan.map(p => <li key={p}>{p}</li>)}</ul></Card>
      </Section>
      <Section title="Qué rinde más por cada euro">
        <div class="grid">
          {VALUE.map(([t, d, k]) => (
            <Card key={t}>
              <div class="tags"><Tag kind={k === 'sí' ? 'ok' : k === 'a veces' ? 'shiny' : 'plain'}>{k}</Tag></div>
              <h3>{t}</h3>
              <div class="meta">{d}</div>
            </Card>
          ))}
        </div>
      </Section>
      <Section title="Calculadora de pases remotos">
        <Card>
          <div class="fields"><NumField label="Monedas que tienes" value={coins.value} onChange={v => { coins.value = v; }} /><NumField label="Presupuesto mensual (€)" value={b} max={100} onChange={v => { budget.value = v; }} /></div>
          <p class="meta" style={{ margin: 0 }}>Te llega para {cc.packs} pack{cc.packs === 1 ? '' : 's'} de 3{cc.single ? ` y ${cc.single} suelto${cc.single > 1 ? 's' : ''}` : ''} ({cc.passes} pases remotos). Te sobran {cc.left} monedas.</p>
        </Card>
      </Section>
    </>
  );
}
