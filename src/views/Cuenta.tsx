import { useState } from 'preact/hooks';
import { analyzeCollection, parsePokeGenie } from '../engine/collection';
import { availableMons, baseName, dexMissing, searchStrings } from '../engine/search';
import { ES, TYPES } from '../engine/types';
import { TASKS, addPoint, fmtDays, fmtXP, forecast, totalXP, MAX_LEVEL } from '../engine/xp';
import { sprite } from '../data/sources';
import { Bar, Btn, Card, CopyBtn, Details, Empty, Img, MonChip, NumField, RankRow, Section, Seg, Skeleton, Tag } from '../ui/components';
import { Icon } from '../ui/icons';
import { col, colType, ctx, dex, eggs, events, kwLang, level, myMons, owned, quick, quickItems, quickType, raids, rankType, research, shinySet, tops, toast } from '../state/store';
import { computed } from '@preact/signals';

const LV: [number, string][] = [[0, 'No lo tengo'], [25, 'Sí, nivel bajo'], [35, 'Nivel 30–35'], [40, 'Nivel 40'], [45, 'Nivel 45'], [50, 'Nivel 50']];
const avail = computed(() => availableMons(events.value, raids.value, eggs.value, research.value, ctx.value.now));
const analysis = computed(() => (dex.value && myMons.value.length ? analyzeCollection(dex.value, myMons.value, tops.value) : null));

function Quick() {
  if (!dex.value) return <Skeleton lines={4} />;
  const q = quick.value, ft = quickType.value;
  const [more, setMore] = useState(false);
  const all = quickItems.value.filter(x => ft === 'all' || x.types.includes(ft));
  const list = more ? all : all.slice(0, 20);
  const have = quickItems.value.filter(x => q[x.label]).length;
  const setLv = (label: string, v: number) => { const n = { ...q }; if (v) n[label] = v; else delete n[label]; quick.value = n; };
  return (
    <>
      <p style={{ marginTop: 0 }}>Marca los mejores atacantes que tienes y a qué nivel: con eso la app sabe tu equipo para cada incursión y qué subir. Llevas <b>{have}</b>.</p>
      <Seg label="Filtrar por tipo" value={ft} onChange={v => { quickType.value = v; }} options={[['all', 'Todos'], ...TYPES.map(t => [t, ES[t]] as [typeof t, string])]} />
      <div class="grid">
        {list.map(x => (
          <div class="rank" key={x.label}>
            <Img src={sprite(x.p.id)} size={40} />
            <div class="grow">
              <b>{x.label}</b>
              <div class="meta">{x.types.map(t => ES[t]).join(', ')}</div>
            </div>
            <select class="in" aria-label={`Nivel de ${x.label}`} value={String(q[x.label] ?? 0)} onChange={e => setLv(x.label, Number((e.currentTarget as HTMLSelectElement).value))}>
              {LV.map(([v, n]) => <option value={v} key={v}>{n}</option>)}
            </select>
          </div>
        ))}
      </div>
      {all.length > list.length && <div class="btns" style={{ marginTop: 12 }}><Btn onClick={() => setMore(true)}>Ver los {all.length}</Btn></div>}
    </>
  );
}

function Search() {
  const d = dex.value;
  if (!d) return null;
  const list = searchStrings(d, tops.value, rankType.value, kwLang.value, avail.value);
  return (
    <>
      <p style={{ marginTop: 0 }}>Copia un texto, abre tu almacenamiento en el juego, pulsa la lupa y pégalo: el juego te enseña justo esos Pokémon de tu cuenta.</p>
      <Seg label="Idioma del juego" value={kwLang.value} onChange={v => { kwLang.value = v; }} options={[['es', 'Juego en español'], ['en', 'Juego en inglés']]} />
      <div class="grid">
        {list.map(s => (
          <Card class="flat" key={s.title}>
            <h3>{s.title}</h3>
            <div class="meta">{s.desc}</div>
            <code style={{ maxHeight: 64, overflow: 'auto', display: 'block' }}>{s.value || '—'}</code>
            <div class="btns"><CopyBtn text={s.value} /></div>
          </Card>
        ))}
      </div>
      <p class="note">Los números son de la Pokédex y valen en cualquier idioma. Si "variocolor" no funciona en tu juego, cambia a inglés.</p>
    </>
  );
}

function Csv() {
  const c = col.value;
  const onFile = async (f?: File) => {
    if (!f) return;
    try {
      const mons = parsePokeGenie(await f.text());
      col.value = { mons, t: Date.now() };
      toast(`${mons.length} Pokémon importados`);
    } catch (err) { toast((err as Error).message); }
  };
  return (
    <Card>
      {c ? (
        <div class="kpis">
          <div><div class="big">{c.mons.length}</div><div class="meta">Pokémon importados</div></div>
          <div><div class="big">{new Set(c.mons.map(m => m.name)).size}</div><div class="meta">especies</div></div>
          <div><div class="big">{c.mons.filter(m => m.ivs[0] + m.ivs[1] + m.ivs[2] === 45).length}</div><div class="meta">100 % IV</div></div>
        </div>
      ) : <p style={{ margin: 0 }}><b>Opcional.</b> Si usas Poke Genie, importa su CSV para un análisis con tus IVs. La app nunca te pide la cuenta del juego.</p>}
      <ol class="tips"><li>En Poke Genie, escanea tus Pokémon.</li><li>Menú → Exportar CSV (en versiones recientes es de pago). Guárdalo en Archivos.</li><li>Pulsa el botón y elige el archivo.</li></ol>
      <div class="btns">
        <label class="btn primary"><Icon name="upload" size={18} />{c ? 'Volver a importar' : 'Importar CSV'}<input type="file" accept=".csv,text/csv,text/plain" class="sr" onChange={e => void onFile((e.currentTarget as HTMLInputElement).files?.[0])} /></label>
        {c && <Btn icon="trash" onClick={() => { col.value = null; toast('Colección borrada'); }}>Borrar colección</Btn>}
      </div>
      {c && <p class="note">Importado el {new Date(c.t).toLocaleDateString('es-ES')}. Poke Genie casi nunca guarda los ataques: la app supone el mejor movimiento.</p>}
    </Card>
  );
}

function AnalysisView() {
  const an = analysis.value, d = dex.value;
  if (!an || !d) return <Empty icon="ball">Marca algún atacante en la lista rápida o importa el CSV para ver tu análisis.</Empty>;
  const rows = an.byType[colType.value] ?? [];
  const missing = dexMissing(d, an.owned, avail.value);
  return (
    <div class="stack">
      <h3 class="group" style={{ marginTop: 0 }}>Qué subir primero</h3>
      {an.upgrades.length ? (
        <div class="grid">
          {an.upgrades.slice(0, 9).map(u => (
            <Card key={u.m.name + u.m.cp + u.m.ivs.join()}>
              <div class="rank" style={{ border: 0, padding: 0 }}>
                <Img src={sprite(u.p.id)} size={40} />
                <div class="grow"><b>{(u.m.shadow ? 'Shadow ' : '') + u.p.label}</b><div class="meta">{ES[u.type]} · nv {u.m.level}{u.m.quick ? '' : ` · IV ${u.m.ivs.join('/')}`}</div></div>
              </div>
              <div class="meta">Ahora rinde el {Math.round(u.pctNow * 100)} % del mejor atacante; a nivel 40, el {Math.round(u.pct40 * 100)} %.</div>
              <Bar pct={u.pct40} />
            </Card>
          ))}
        </div>
      ) : <Empty icon="check">No veo mejoras claras: ya están subidos o no tienes atacantes top marcados.</Empty>}
      <h3 class="group">Tus mejores atacantes por tipo</h3>
      <Seg label="Tipo" value={colType.value} onChange={v => { colType.value = v; }} options={TYPES.map(t => [t, ES[t]])} />
      <Card>{rows.length ? rows.map((r, i) => <RankRow key={r.m.name + i} i={i} x={{ ...r.now, p: r.p, label: (r.m.shadow ? 'Shadow ' : '') + r.p.label }} extra={`nv ${r.m.level} · ${Math.round(r.pctNow * 100)} % del top`} />) : <p class="meta">No tienes atacantes de este tipo marcados.</p>}</Card>
      <h3 class="group">Pokédex: te faltan {missing.all} especies</h3>
      {missing.now.length ? <Card><b>Disponibles ahora o en eventos próximos</b><div class="mons">{missing.now.map(m => <MonChip m={m} key={m.name} />)}</div></Card>
        : <Empty icon="check">Ninguna de las que te faltan sale ahora mismo.</Empty>}
      <p class="note">Solo cuenta lo que has importado o marcado: si algo no está, sale como que falta.</p>
    </div>
  );
}

function Level() {
  const st = level.value;
  const [lv, setLv] = useState(st.level), [into, setInto] = useState(st.into);
  const f = forecast(st);
  const save = () => {
    const l = Math.max(41, Math.min(MAX_LEVEL, Math.round(lv))), i = Math.max(0, Math.round(into));
    level.value = { level: l, into: i, hist: addPoint(st.hist, totalXP(l, i)) };
    toast('Progreso guardado');
  };
  return (
    <div class="stack">
      <Card>
        <div class="fields">
          <NumField label="Nivel actual" value={lv} min={41} max={MAX_LEVEL} onChange={setLv} />
          <NumField label="XP dentro del nivel" value={into} onChange={setInto} hint="La cifra de la izquierda en tu perfil" />
          <button type="button" class="btn primary" onClick={save}>Guardar</button>
        </div>
        <div class="kpis">
          <div><div class="big">{fmtXP(f.toNext)}</div><div class="meta">XP para el nivel {f.next}</div></div>
          <div><div class="big">{fmtXP(f.to80)}</div><div class="meta">XP para el nivel 80</div></div>
          <div><div class="big">{f.rate ? fmtXP(f.rate) : '—'}</div><div class="meta">{f.rate ? 'XP diaria media' : 'Guarda tu XP varios días para calcular tu ritmo'}</div></div>
        </div>
        {f.goals.map(g => (
          <div key={g.level}>
            <div class="meta"><b style={{ color: 'var(--text)' }}>Nivel {g.level}</b> · {Math.round(g.pct * 100)} %{g.days ? ` · a tu ritmo, ~${fmtDays(g.days)}` : ''}</div>
            <Bar pct={g.pct} />
          </div>
        ))}
      </Card>
      <Details summary="Tareas de los niveles 71–80"><p class="note" style={{ marginTop: 0 }}>Del 41 al 70 solo hace falta XP.</p><ul class="tips">{Object.entries(TASKS).map(([k, v]) => <li key={k}><b>{k}:</b> {v}</li>)}</ul></Details>
      <Details summary="Recompensas destacadas"><ul class="tips"><li>Nivel 50: MT élite cargada, 3 Huevos Suerte.</li><li>Nivel 60: 4 Huevos Suerte, +50 de espacio.</li><li>Nivel 70: Master Ball y 6 Huevos Suerte.</li><li>Niveles 71–79: Caramelos Raros XL y Pases de Combate Premium.</li><li>Nivel 80: Seta Max.</li></ul></Details>
    </div>
  );
}

function Shinies() {
  const list = [...avail.value.values()].filter(m => m.canBeShiny);
  const have = new Set(shinySet.value);
  const miss = list.filter(m => !have.has(baseName(m.name)));
  const toggle = (k: string) => { const s = new Set(have); if (s.has(k)) s.delete(k); else s.add(k); shinySet.value = [...s]; };
  if (!list.length) return <Skeleton lines={2} />;
  return (
    <Card>
      <p style={{ margin: 0 }}>Toca los que ya tienes y la app solo te avisará de los que faltan. Te faltan <Tag kind="shiny">{miss.length}</Tag></p>
      <div class="mons">{list.map(m => { const k = baseName(m.name); return <MonChip m={{ ...m, canBeShiny: false }} on={have.has(k)} onClick={() => toggle(k)} key={k} />; })}</div>
      <p class="note">Fuentes: incursiones, huevos, investigaciones y eventos activos.</p>
    </Card>
  );
}

export function Cuenta() {
  const own = owned.value;
  return (
    <>
      <Section title="Nivel de entrenador"><Level /></Section>
      <Section title="Tu análisis"><AnalysisView /></Section>
      <Section title="Shinies disponibles"><Shinies /></Section>
      <Section title="Mis atacantes" sub={own ? `${own.size} especies marcadas o importadas` : 'Lista rápida, sin escanear nada'}><Quick /></Section>
      <Section title="Búsquedas para el juego"><Search /></Section>
      <Section title="Importar de Poke Genie"><Csv /></Section>
    </>
  );
}
