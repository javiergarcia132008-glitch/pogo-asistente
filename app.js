{
'use strict';
const E = window.PoGo;
const SD = 'https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/';
const GM = 'https://raw.githubusercontent.com/mgrann03/pokemon-resources/main/';
const GOCAL = 'raw.githubusercontent.com/othyn/go-calendar/main/dist/';
const SPRITE = id => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem('pg.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pg.' + k, JSON.stringify(v)); return true; } catch { return false; } }
};
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => (t.style.display = 'none'), 2600); };
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

const S = { events: [], raids: [], eggs: [], research: [], dex: null, tops: {}, col: ls.get('col', null), shiny: new Set(ls.get('shiny', [])), evFilter: ls.get('evf', 'todo'), tier: 'all', type: ls.get('type', 'Fighting'), updated: null };

// ---------- Datos ----------
async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.json();
}
async function load(force) {
  $('#status').textContent = 'Actualizando datos en directo…';
  const cached = ls.get('cache', null);
  if (cached && !force && !S.events.length) apply(cached, true);
  try {
    const [events, raids, eggs, research] = await Promise.all(['events', 'raids', 'eggs', 'research'].map(f => getJSON(SD + f + '.min.json')));
    const live = { events, raids, eggs, research, t: Date.now() };
    ls.set('cache', live);
    apply(live, false);
  } catch (e) {
    console.error(e);
    $('#status').textContent = cached ? 'Sin conexión: muestro los últimos datos guardados.' : 'No he podido descargar los eventos. Revisa la conexión y pulsa Actualizar.';
  }
  try { const r = await fetch('promos.json', { cache: 'no-cache' }); if (r.ok) { S.promos = await r.json(); renderPromos(); } } catch {}
  if (!S.dex) {
    try {
      const [pkm, fm, cm] = await Promise.all([getJSON(GM + 'pogo_pkm.min.json'), getJSON(GM + 'pogo_fm.json'), getJSON(GM + 'pogo_cm.json')]);
      S.dex = E.buildDex(pkm, fm, cm);
      for (const t of E.TYPES) S.tops[t] = E.rankByType(S.dex, t, { top: 30 });
      renderAll();
    } catch (e) { toast('No he podido cargar las estadísticas del juego.'); }
  }
}
function apply(d, fromCache) {
  S.events = d.events.map(e => Object.assign({}, e, { s: E.parseWhen(e.start), e: E.parseWhen(e.end) }));
  S.raids = d.raids; S.eggs = d.eggs; S.research = d.research; S.updated = new Date(d.t);
  const mins = Math.round((Date.now() - d.t) / 60000);
  $('#status').textContent = (fromCache ? 'Datos guardados de hace ' : 'Actualizado ') + (mins < 1 ? 'ahora' : `hace ${mins} min`) + ' · fuente: Leek Duck vía ScrapedDuck';
  renderAll();
}

// ---------- Formato ----------
const fmtDay = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtTime = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
function when(ev) {
  if (!ev.s) return 'Fecha por anunciar';
  const sameDay = ev.e && ev.s.toDateString() === ev.e.toDateString();
  if (sameDay) return `${fmtDay.format(ev.s)}, ${fmtTime.format(ev.s)}–${fmtTime.format(ev.e)}`;
  return `${fmtDay.format(ev.s)} ${fmtTime.format(ev.s)} → ${ev.e ? fmtDay.format(ev.e) + ' ' + fmtTime.format(ev.e) : '?'}`;
}
function rel(ev, now = new Date()) {
  if (!ev.s) return '';
  if (ev.s <= now && (!ev.e || ev.e > now)) {
    if (!ev.e) return 'En curso';
    const h = (ev.e - now) / 3600000;
    return h < 1 ? `Termina en ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `Termina en ${Math.round(h)} h` : `En curso, ${Math.round(h / 24)} días más`;
  }
  const h = (ev.s - now) / 3600000;
  if (h < 0) return 'Terminado';
  return h < 1 ? `Empieza en ${Math.round(h * 60)} min` : h < 36 ? `Empieza en ${Math.round(h)} h` : `En ${Math.round(h / 24)} días`;
}
const TYPE_ES = { 'community-day': 'Día de la Comunidad', 'raid-battles': 'Incursiones', 'raid-hour': 'Hora de incursiones', 'raid-day': 'Día de incursiones', 'pokemon-spotlight-hour': 'Hora destacada', 'max-mondays': 'Lunes Max', 'max-battles': 'Combates Max', 'go-pass': 'GO Pass', 'season': 'Temporada', 'event': 'Evento', 'research': 'Investigación', 'timed-research': 'Investigación temporal', 'pokemon-go-tour': 'GO Tour', 'go-battle-league': 'Liga Combates GO', 'choose-your-path': 'Elige tu camino', 'research-day': 'Día de investigación', 'raid-weekend': 'Fin de semana de incursiones', 'elite-raids': 'Incursiones élite', 'pokestop-showcase': 'Exhibición' };
const GROUPS = { todo: null, incursiones: ['raid-battles', 'raid-hour', 'raid-day', 'max-battles', 'max-mondays', 'raid-weekend', 'elite-raids'], destacados: ['community-day', 'pokemon-spotlight-hour', 'pokemon-go-tour', 'research-day'], eventos: ['event', 'season', 'go-pass', 'research', 'timed-research', 'choose-your-path'], liga: ['go-battle-league'] };
const GROUP_ES = { todo: 'Todo', incursiones: 'Incursiones', destacados: 'Comunidad y destacados', eventos: 'Eventos y pases', liga: 'Liga' };

// ---------- Inteligencia: jefes y consejos ----------
function bossEntry(rawName, shadowHint) {
  if (!S.dex) return null;
  let n = rawName.trim(), shadow = !!shadowHint;
  if (/^Shadow /.test(n)) { shadow = true; n = n.slice(7); }
  let form = null; const m = n.match(/^(.*) \((.*)\)$/); if (m) { n = m[1]; form = m[2]; }
  const al = n.match(/^(Alolan|Galarian|Hisuian|Paldean) (.*)$/); if (al) { form = { Alolan: 'Alola', Galarian: 'Galarian', Hisuian: 'Hisuian', Paldean: 'Paldea' }[al[1]]; n = al[2]; }
  const list = S.dex.list.filter(p => p.name.toLowerCase() === n.toLowerCase());
  const p = (form && list.find(x => x.form.toLowerCase().startsWith(form.toLowerCase().slice(0, 4)))) || list.find(x => x.form === 'Normal') || list[0];
  return p ? { p, shadow, mega: p.mega } : null;
}
function attackerRank(p, shadow) {
  // mejor posición de este Pokémon (no Mega) en cualquier tipo
  let best = null;
  for (const t of E.TYPES) {
    const nonMega = (S.tops[t] || []).filter(x => !x.p.mega);
    const i = nonMega.findIndex(x => x.p === p && x.shadow === shadow);
    if (i >= 0 && i < 10 && (!best || i < best.i)) best = { t, i, moves: nonMega[i].fast + ' / ' + nonMega[i].charged };
  }
  return best;
}
function quickList() {
  if (!S.dex) return [];
  const seen = new Map();
  for (const t of E.TYPES) for (const x of (S.tops[t] || []).filter(x => !x.p.mega).slice(0, 8)) {
    if (!seen.has(x.label)) seen.set(x.label, { label: x.label, p: x.p, shadow: x.shadow, types: [t] }); else seen.get(x.label).types.push(t);
  }
  return [...seen.values()];
}
function quickMons() {
  const q = ls.get('quick', {});
  return quickList().filter(x => q[x.label]).map(x => ({ name: x.p.name, form: x.p.form, _p: x.p, ivs: [14, 14, 14], level: q[x.label], shadow: x.shadow, moves: [], cp: 0, quick: true }));
}
const allMons = () => (S.col?.mons || []).concat(quickMons());
const ownedIds = () => new Set(allMons().map(m => S.dex && E.matchDex(S.dex, m)).filter(Boolean).map(p => p.id));
function bossAdvice(name, canBeShiny, shadowHint, tierText) {
  const b = bossEntry(name, shadowHint); const out = { score: 0, tips: [], b, verdict: 'Calculando prioridad…' };
  const five = /5|mega|shadow|legend/i.test(tierText || '') || b?.p.legendary;
  if (!b) { out.tips.push(S.dex ? 'Jefe sin datos de estadísticas todavía.' : 'Cargando estadísticas del juego…'); return out; }
  if (b.mega) { out.score += 1; out.tips.push('Da Energía Mega: útil si quieres usar esta Mega en incursiones.'); }
  else {
    const r = attackerRank(b.p, b.shadow);
    if (r) { out.score += r.i < 3 ? 3 : 2; out.tips.push(`Top ${r.i + 1} atacante de tipo ${E.ES[r.t]} (${r.moves}). Merece la pena farmearlo con IVs altos.`); }
    if (b.shadow) out.tips.push('Las capturas son Oscuras: no lo purifiques si lo quieres como atacante.');
  }
  if (canBeShiny) { out.score += five ? 2 : 1; out.tips.push(five ? 'Shiny disponible (~1 de 20 en incursiones de 5 estrellas).' : 'Puede salir shiny.'); }
  const owned = ownedIds();
  if (allMons().length && !owned.has(b.p.id)) { out.score += 2; out.tips.push('No lo tienes en tu colección importada: entrada nueva de Pokédex.'); }
  if (b.p.legendary && !b.mega) out.tips.push('Legendario: 3 caramelos XL garantizados por captura, perfectos para subirlo a 50.');
  out.verdict = out.score >= 4 ? 'Prioridad alta: usa varios pases remotos' : out.score >= 2 ? 'Merece algún pase remoto' : 'Opcional: solo si te sobran pases';
  return out;
}
function eventInfo(ev) {
  const x = ev.extraData || {}; const t = ev.eventType; const tips = []; let score = 1; const mons = [];
  const now = new Date();
  if (t === 'community-day') { score = 3; tips.push('Shiny ~1 de 25: captura todo lo que salga del destacado.', 'Evoluciona tu mejor ejemplar antes del final para el ataque exclusivo.', 'Guarda un Huevo Suerte y evoluciona en masa en la última hora (1.000 XP por evolución, el doble con el huevo).');
    (x.communityday?.spawns || []).forEach(m => mons.push(m)); (x.communityday?.bonuses || []).forEach(b => tips.push('Bonus: ' + (b.text || b)));
    if (/classic/i.test(ev.name)) tips.push('Community Day Classic: ataque exclusivo antiguo de vuelta.'); }
  else if (t === 'raid-battles') {
    let best = 0;
    for (const b of x.raidbattles?.bosses || []) { const a = bossAdvice(b.name, b.canBeShiny, /shadow/i.test(ev.name), ev.name); best = Math.max(best, a.score); mons.push(Object.assign({}, b, { advice: a })); }
    score = best >= 4 ? 3 : best >= 2 ? 2 : 1;
    const top = mons.slice().sort((a, b) => b.advice.score - a.advice.score)[0];
    if (top) { tips.push(`${top.name}: ${top.advice.verdict.toLowerCase()}.`); top.advice.tips.slice(0, 2).forEach(s => tips.push(s)); }
    tips.push('Ve a la pestaña Incursiones para ver sus mejores counters.'); }
  else if (t === 'raid-hour') { score = 2; tips.push('De 18:00 a 19:00 hay muchos más grupos en PokeRaid: el mejor momento para gastar tus pases remotos.', 'Límite: 10 incursiones remotas al día (más en algunos eventos).'); }
  else if (t === 'raid-day') { score = /clone|armored|acorazad/i.test(ev.name) ? 2 : 3; tips.push(/clone|armored|acorazad/i.test(ev.name) ? 'Ojo: el Mewtwo Acorazado no puede salir shiny. Solo merece pases si quieres Psicoataque o completar la Pokédex.' : 'En la mayoría de Días de incursiones el shiny ronda 1 de 10: aquí es donde más rinden tus pases.', 'Si hay ticket, sus pases extra salen de girar gimnasios: solo valen en persona. Jugando en remoto normalmente no compensa.'); }
  else if (t === 'pokemon-spotlight-hour') { const sp = x.spotlight || {}; score = /xp|stardust|polvo/i.test(sp.bonus || '') ? 2 : 1; (sp.list || (sp.name ? [sp] : [])).forEach(m => mons.push(m));
    if (sp.bonus) tips.push('Bonus: ' + sp.bonus); if (/evolution xp|evolve/i.test(sp.bonus || '')) tips.push('Junta caramelos antes y usa Huevo Suerte: XP doble por evolución.'); if (/stardust/i.test(sp.bonus || '')) tips.push('Activa un Fragmento de Estrella y captura sin parar.'); }
  else if (t === 'max-mondays' || t === 'max-battles') { score = 1; tips.push('Combates Max en Puntos Power. Llena tus Partículas Max antes (máx. 800 al día de Puntos Power).', 'Equipo para 4: 2 atacantes, 1 tanque (Blissey Dinamax es el mejor) y 1 sanador.'); }
  else if (t === 'go-pass') { score = 2; tips.push('Reclama las recompensas gratis cada semana: el pase gratuito trae encuentros y Caramelos Raros XL.', 'Deluxe (≈ 8 US$): solo compensa en tu mes de subir nivel.'); }
  else if (t === 'pokemon-go-tour') { const global = /global/i.test(ev.name); score = global ? 3 : 0; tips.push(global ? 'Este es el que se juega desde España. El ticket global da investigación, bonus y más shinies: ahorra el presupuesto del mes anterior si lo quieres.' : 'Evento presencial en otra ciudad: no aplica en España.'); }
  else if (t === 'season') { score = 1; tips.push('Revisa los bonus de temporada y los rangos del GO Pass.'); }
  else if (t === 'go-battle-league') { score = 0; tips.push('No es tu prioridad. Más adelante el nivel 80 pide 80 victorias en la Liga.'); }
  else if (t === 'research' || t === 'timed-research' || t === 'choose-your-path') { score = 1; tips.push('Completa la investigación antes de que caduque.'); }
  else { score = 2; tips.push('Mira bonus y apariciones del evento en Leek Duck.'); }
  if (ev.e && ev.e < now) score = 0;
  return { score, tips, mons };
}

// ---------- Componentes ----------
function monChip(m) {
  const img = m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy" onerror="this.remove()">` : '';
  const shiny = m.canBeShiny ? ' <span class="tag gold">shiny</span>' : '';
  return `<span class="mon">${img}${esc(m.name)}${shiny}</span>`;
}
function gcalLink(ev) {
  if (!ev.s) return '';
  const f = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  const end = ev.e || new Date(ev.s.getTime() + 3600000);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('PoGo: ' + ev.name) + '&dates=' + f(ev.s) + '/' + f(end) + '&ctz=Europe/Madrid&details=' + encodeURIComponent(ev.link || '');
}
function eventCard(ev, info) {
  info = info || eventInfo(ev);
  const stars = info.score >= 3 ? '<span class="tag red">Imprescindible</span>' : info.score === 2 ? '<span class="tag">Recomendado</span>' : '';
  return `<article class="card ${info.score >= 3 ? 'hot' : ''}">
    <div class="ev"><img class="thumb" src="${esc(ev.image)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div><div class="tags"><span class="tag">${esc(TYPE_ES[ev.eventType] || ev.heading || ev.eventType)}</span>${stars}</div>
      <h3 style="margin-top:6px">${esc(ev.name)}</h3><div class="meta">${esc(when(ev))} · ${esc(rel(ev))}</div></div></div>
    ${info.mons.length ? `<div class="mons">${info.mons.slice(0, 10).map(monChip).join('')}</div>` : ''}
    <ul class="tips">${info.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    <div class="btns">${ev.s ? `<a class="btn soft" href="${esc(gcalLink(ev))}" target="_blank" rel="noopener">Añadir a Google Calendar</a>` : ''}<a class="btn soft" href="${esc(ev.link)}" target="_blank" rel="noopener">Detalles</a></div>
  </article>`;
}

// ---------- Vistas ----------
function renderHoy() {
  const now = new Date();
  const live = S.events.filter(e => e.s && e.s <= now && (!e.e || e.e > now)).map(e => [e, eventInfo(e)]).sort((a, b) => b[1].score - a[1].score);
  const soon = S.events.filter(e => e.s && e.s > now && e.s - now < 72 * 3600000 && e.eventType !== 'go-battle-league').map(e => [e, eventInfo(e)]);
  const nowList = live.filter(([e, i]) => i.score >= 2 || ['raid-battles', 'community-day', 'pokemon-spotlight-hour', 'raid-hour'].includes(e.eventType)).slice(0, 4);
  $('#now').innerHTML = nowList.length ? nowList.map(([e, i]) => eventCard(e, i)).join('') + (soon.length ? `<div class="card"><h3>Próximas 72 horas</h3>${soon.map(([e]) => `<div class="meta"><b style="color:var(--ink)">${esc(e.name)}</b> · ${esc(when(e))}</div>`).join('')}</div>` : '') : '<div class="empty">No hay nada destacado en curso.</div>';
  const must = S.events.filter(e => e.s && e.s > now && e.s - now < 14 * 86400000).map(e => [e, eventInfo(e)]).filter(([, i]) => i.score >= 3).sort((a, b) => a[0].s - b[0].s);
  $('#must').innerHTML = must.length ? must.map(([e, i]) => eventCard(e, i)).join('') : '<div class="empty">Nada imprescindible en las próximas dos semanas.</div>';
  renderRoutine(); renderPromos();
}
const ROUTINE = [
  ['egg', 'Abrir el Huevo de Aventura diario (1 km, 10.000 XP)'],
  ['gym', 'Dejar Pokémon en gimnasios: hasta 50 monedas al día'],
  ['gifts', 'Abrir y enviar regalos (amistad = XP y caramelos XL de suerte)'],
  ['raid', 'Pase de incursión gratis del día: úsalo en persona si puedes'],
  ['power', 'Puntos Power: recoger Partículas Max'],
  ['buddy', 'Compañero: darle de comer y jugar (camino a Mejor Compañero)'],
  ['pass', 'GO Pass: reclamar rangos y tareas']
];
function renderRoutine() {
  const st = ls.get('routine', {}); const done = st.day === todayKey() ? st.done || {} : {};
  $('#routine').innerHTML = ROUTINE.map(([k, t]) => `<label class="check ${done[k] ? 'done' : ''}"><input type="checkbox" data-r="${k}" ${done[k] ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('') + '<p class="note">Se reinicia cada día.</p>';
}
const CODES = [
  ['POKEMONGOxCROCSxELECTRIFYING', 'Objeto de avatar (Crocs)'], ['POKEMONGOxCROCSxENCHANTING', 'Objeto de avatar (Crocs)'], ['POKEMONGOxCROCSxMELODY', 'Objeto de avatar (Crocs)'],
  ['LEGOxPOKEMONGOxBERRIES', 'Objetos (LEGO, según Dexerto)'], ['LEGOxPOKEMONGOxCAP', 'Objeto de avatar (LEGO, según Dexerto)']
];
function renderPromos() {
  const now = new Date();
  const live = S.events.filter(e => !e.e || e.e > now);
  const liveCodes = live.flatMap(e => (e.extraData?.promocodes || []).map(c => [c, e.name]));
  const today = todayKey().split('-').map(Number); const todayISO = `${today[0]}-${String(today[1]).padStart(2, '0')}-${String(today[2]).padStart(2, '0')}`;
  const base = S.promos?.codes ? S.promos.codes.filter(c => !c.expires || c.expires >= todayISO).map(c => [c.code, c.reward]) : CODES;
  const codes = liveCodes.concat(base.filter(([c]) => !liveCodes.some(([l]) => l === c)));
  const offers = (S.promos?.offers || []).filter(o => !o.until || o.until >= todayISO);
  const partner = live.filter(e => ['research', 'timed-research'].includes(e.eventType) && (!e.s || e.s <= now));
  const ending = live.filter(e => e.s && e.s <= now && e.e && e.e - now < 72 * 3600000 && eventInfo(e).score >= 1);
  const soonFree = live.filter(e => /hatch day|unlimited|free|gratis|bonus|showcase|research day/i.test(e.name) && e.s && e.s > now && e.s - now < 14 * 86400000);
  $('#promos').innerHTML = `
    <div class="card"><h3>Códigos de regalo</h3><p class="note" style="margin:0">Cópialo y canjéalo en la web oficial (en iPhone no se puede dentro del juego). Lista revisada automáticamente cada 3 días${S.promos?.updated ? ' (última: ' + esc(S.promos.updated) + ')' : ''}; alguno puede haber caducado.</p>
      ${codes.map(([c, w]) => `<div class="check" style="justify-content:space-between;flex-wrap:wrap"><span><code>${esc(c)}</code><br><span class="meta">${esc(w)}</span></span><button class="btn soft" type="button" data-copy="${esc(c)}">Copiar</button></div>`).join('')}
      <div class="btns"><a class="btn red" href="https://store.pokemongo.com/offer-redemption" target="_blank" rel="noopener">Canjear códigos</a><a class="btn soft" href="https://www.dexerto.com/pokemon/pokemon-go-promo-codes-free-items-1350276/" target="_blank" rel="noopener">Lista de códigos actualizada</a></div></div>
    <div class="card"><h3>Gratis y por tiempo limitado</h3><ul class="tips">
      ${offers.map(o => `<li><b>${esc(o.title)}</b>: ${esc(o.detail)}${o.until ? ` Hasta el ${esc(o.until.split('-').reverse().join('/'))}.` : ''}${o.link ? ` <a href="${esc(o.link)}" target="_blank" rel="noopener">Ver</a>` : ''}</li>`).join('')}
      ${partner.map(e => `<li><b>${esc(e.name)}</b>: investigación de colaboración (mira en Detalles cómo conseguirla), hasta ${esc(e.e ? fmtDay.format(e.e) : '?')}.</li>`).join('')}
      ${ending.map(e => `<li><b>Se acaba pronto:</b> ${esc(e.name)} (${esc(rel(e))}).</li>`).join('')}
      ${soonFree.map(e => `<li><b>Próximamente:</b> ${esc(e.name)}, ${esc(when(e))}.</li>`).join('')}
      <li>Tienda web oficial: algunas ofertas y packs gratis salen solo ahí. Ábrela una vez por semana.</li>
      <li>GO Pass gratuito: reclama los rangos cada semana, trae Caramelos Raros XL y encuentros.</li>
      <li>Huevo de Aventura diario: 10.000 XP gratis cada día.</li></ul>
      <div class="btns"><a class="btn soft" href="https://store.pokemongo.com/" target="_blank" rel="noopener">Abrir tienda web</a></div></div>`;
}
function renderCalFeeds() {
  const feeds = [['gocal.ics', 'Todos los eventos'], ['gocal__raid_battles.ics', 'Incursiones'], ['gocal__community_day.ics', 'Días de la Comunidad'], ['gocal__raid_hour.ics', 'Horas de incursiones'], ['gocal__pokemon_spotlight_hour.ics', 'Horas destacadas'], ['gocal__twitch_drops.ics', 'Regalos de Twitch'], ['gocal__ticketed.ics', 'Eventos con ticket']];
  $('#calfeeds').innerHTML = `<div class="scroll"><table><thead><tr><th>Calendario</th><th>iPhone</th><th>Google</th></tr></thead><tbody>${feeds.map(([f, n]) =>
    `<tr><td>${n}</td><td><a href="webcal://${GOCAL}${f}">Suscribir</a></td><td><a href="https://calendar.google.com/calendar/render?cid=${encodeURIComponent('webcal://' + GOCAL + f)}" target="_blank" rel="noopener">Suscribir</a></td></tr>`).join('')}</tbody></table></div>
    <p class="note">Calendarios de GO Calendar (proyecto abierto que lee Leek Duck), con la hora local correcta. El enlace de Google se abre mejor desde Safari o el ordenador, porque la app de Google Calendar no admite suscripciones.</p>`;
}
function myICS() {
  const now = new Date();
  const list = S.events.filter(e => e.s && e.s > now && eventInfo(e).score >= 2);
  const f = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  const escI = s => String(s).replace(/[\\,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asistente PoGo//ES', 'X-WR-CALNAME:PoGo importante', 'X-WR-TIMEZONE:Europe/Madrid'];
  for (const e of list) {
    const info = eventInfo(e);
    lines.push('BEGIN:VEVENT', 'UID:' + e.eventID + '@asistente-pogo', 'DTSTAMP:' + f(now), 'DTSTART;TZID=Europe/Madrid:' + f(e.s), 'DTEND;TZID=Europe/Madrid:' + f(e.e || new Date(e.s.getTime() + 3600000)),
      'SUMMARY:' + escI('PoGo: ' + e.name), 'DESCRIPTION:' + escI(info.tips.join('\n') + '\n' + (e.link || '')), 'URL:' + (e.link || ''),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escI(e.name), 'TRIGGER:-P1D', 'END:VALARM',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escI(e.name), 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'pogo-importante.ics'; document.body.appendChild(a); a.click(); a.remove();
  toast(`${list.length} eventos con aviso el día antes y 30 min antes`);
}
const GUIDE = [
  ['Shinies: dónde rinden más', ['Desde marzo de 2026 casi todo lo salvaje está a ~1/512 (los antiguos 1/64 desaparecieron).', 'Mejores tasas: Día de incursiones e Investigación ~1/10, incursiones de 5 estrellas ~1/20, Día de la Comunidad ~1/25, salvajes con bonus de evento ~1/128.', 'Incursiones, huevos y líderes Rocket tienen mejores tasas que lo salvaje, pero Niantic no publica cifras.', 'Los Oscuros de Team Rocket ya pueden salir shiny.']],
  ['XP para subir del 41 al 80', ['Del 41 al 70 solo cuenta la XP; del 71 al 80 cada nivel tiene 4 tareas.', 'Lo que más da: subir a Mejores Amigos con Huevo Suerte (200.000 XP). Prepara amistades para que suban a la vez.', 'Evoluciones en masa con Huevo Suerte (1.000 XP cada una, el doble con el huevo), sobre todo en eventos con XP extra.', 'Incursiones legendarias y Mega (~10.000 XP o más) y lanzamientos Excelentes (1.000 XP).', 'Huevo de Aventura diario: 10.000 XP gratis cada día.']],
  ['Polvoestelar y caramelos XL', ['Usa Fragmentos de Estrella (+50 % de polvo, 30 min) solo en eventos de polvo o Días de la Comunidad.', 'Un Pokémon con suerte cuesta la mitad de polvo al subirlo: guarda los atacantes buenos para intercambios con suerte.', 'Legendarios: 3 caramelos XL seguros por captura. 100 caramelos normales se pueden convertir en 1 XL.', 'Intercambios: ~5 % de salir con suerte, más alto cuanto más antiguo es el Pokémon. Con un Amigo con Suerte, el siguiente intercambio es con suerte seguro.']],
  ['Pokédex desde España', ['Regionales de Europa: Mr. Mime, Mime Jr., Volbeat, Zangoose, Lunatone, Mesprit, Pansear, Sawk, Flabébé blanca, Furfrou Diamante, Oricorio Apasionado y Tatsugiri.', 'Exclusivo de la península: Tauros de Paldea (raza Combatiente).', 'Los más difíciles requieren viajar o intercambiar: Klefki (Francia), Stonjourner (Reino Unido), Bouffalant, Hawlucha, Comfey.', 'Para intercambiar especies nuevas, hazlo con Mejores Amigos: cuesta mucho menos polvo.']],
  ['Incursiones remotas con PokeRaid', ['Límite: 10 incursiones remotas al día (sube en algunos eventos) y máximo 3 pases remotos en la mochila.', 'Únete a la Hora de incursiones (miércoles 18:00): hay más grupos y se llenan rápido.', 'El bonus de amistad sube el daño: 3 %, 5 %, 7 %, 10 % y 12 % según el nivel de amistad.', 'Lleva el mejor equipo del tipo que sale en la pestaña Incursiones, con una Mega del mismo tipo para potenciar a todos.']]
];
function renderGuide() { $('#guide').innerHTML = GUIDE.map(([h, l]) => `<details><summary>${esc(h)}</summary><ul class="tips">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`).join('') + '<p class="note">Datos verificados en diciembre de 2026 (Leek Duck, pokemongo.com y otras fuentes). Las tasas shiny son estimaciones de la comunidad.</p>'; }

function renderEventos() {
  $('#evfilter').innerHTML = Object.keys(GROUPS).map(k => `<button type="button" data-evf="${k}" class="${S.evFilter === k ? 'on' : ''}">${GROUP_ES[k]}</button>`).join('');
  const now = new Date(); const g = GROUPS[S.evFilter];
  const list = S.events.filter(e => (!g || g.includes(e.eventType)) && (!e.e || e.e > now)).sort((a, b) => (a.s || 9e15) - (b.s || 9e15));
  let out = '', lastWeek = '';
  for (const e of list) {
    const live = e.s && e.s <= now;
    const wk = !e.s ? 'Fecha por anunciar' : live ? 'En curso' : weekLabel(e.s);
    if (wk !== lastWeek) { if (lastWeek) out += '</div>'; out += `<h3 style="margin:22px 0 10px">${esc(wk)}</h3><div class="grid">`; lastWeek = wk; }
    out += eventCard(e);
  }
  $('#evlist').innerHTML = (out ? out + '</div>' : '<div class="empty">No hay eventos en este filtro.</div>');
}
function weekLabel(d) {
  const m = new Date(d); const day = (m.getDay() + 6) % 7; m.setDate(m.getDate() - day); m.setHours(0, 0, 0, 0);
  const n = new Date(); const nd = (n.getDay() + 6) % 7; n.setDate(n.getDate() - nd); n.setHours(0, 0, 0, 0);
  const diff = Math.round((m - n) / 604800000);
  if (diff === 0) return 'Esta semana'; if (diff === 1) return 'La semana que viene';
  return 'Semana del ' + new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' }).format(m);
}

function renderRaids() {
  const tiers = ['all', ...new Set(S.raids.map(r => r.tier))];
  const tierES = t => t === 'all' ? 'Todas' : t.replace('-Star Raids', ' estrellas').replace('Mega Raids', 'Mega');
  $('#tierfilter').innerHTML = tiers.map(t => `<button type="button" data-tier="${esc(t)}" class="${S.tier === t ? 'on' : ''}">${esc(tierES(t))}</button>`).join('');
  const list = S.raids.filter(r => S.tier === 'all' ? /5-Star|Mega/.test(r.tier) || S.tier === r.tier : r.tier === S.tier);
  $('#bosses').innerHTML = list.length ? list.map(bossCard).join('') : '<div class="empty">Sin jefes en este nivel.</div>';
  if (S.tier === 'all') $('#bosses').insertAdjacentHTML('beforeend', '<p class="note">Mostrando 5 estrellas, Mega y Oscuras de 5 estrellas. Usa los filtros para ver el resto.</p>');
  const now = new Date();
  const next = S.events.filter(e => e.eventType === 'raid-battles' && e.s && e.s > now).sort((a, b) => a.s - b.s);
  $('#nextraids').innerHTML = next.length ? next.map(e => eventCard(e)).join('') : '<div class="empty">Aún no se han anunciado más rotaciones.</div>';
  renderTypeRank();
}
function bossCard(r) {
  const types = r.types.map(t => t.name);
  const a = bossAdvice(r.name, r.canBeShiny, false, r.tier);
  const weak = E.weaknesses(types);
  let counters = '<p class="note">Cargando estadísticas…</p>', mine = '';
  if (S.dex) {
    const c = E.rankVsBoss(S.dex, types, { top: 30 });
    const nm = c.filter(x => !x.p.mega).slice(0, 6), mg = c.filter(x => x.p.mega).slice(0, 2);
    const ids = [...new Set(c.filter(x => !x.p.mega).slice(0, 15).map(x => x.p.id))].join(',');
    counters = `<div><b>Mejores counters</b>${nm.map((x, i) => rankRow(x, i)).join('')}<div class="btns" style="margin-top:8px"><button class="btn soft" type="button" data-copy="${ids}">Copiar búsqueda de counters para el juego</button></div>${mg.length ? `<div class="meta" style="margin-top:6px">Mega recomendada: ${mg.map(x => esc(x.label)).join(' o ')}</div>` : ''}</div>`;
    const mons = allMons();
    if (mons.length) {
      const own = mons.map(m => ({ m, p: E.matchDex(S.dex, m) })).filter(x => x.p).map(({ m, p }) => {
        const b = E.bestCombo(S.dex, p, { multOf: t => E.eff(t, types), level: m.level, ivs: m.ivs, shadow: m.shadow });
        return b && E.eff(b.cType, types) > 1 ? Object.assign(b, { p, label: (m.shadow ? 'Shadow ' : '') + p.label, m }) : null;
      }).filter(Boolean).sort((x, y) => y.er - x.er).slice(0, 6);
      mine = own.length ? `<div><b>Tu equipo</b>${own.map((x, i) => rankRow(x, i, `nv ${x.m.level} · ${x.m.ivs.join('/')}`)).join('')}</div>` : '';
    }
  }
  const cp = r.combatPower?.normal ? `PC 100 %: ${r.combatPower.normal.max} · con clima ${r.combatPower.boosted.max}` : '';
  return `<article class="card ${a.score >= 4 ? 'hot' : ''}">
    <div class="ev"><img class="thumb" src="${esc(r.image)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" style="object-fit:contain">
    <div><div class="tags"><span class="tag">${esc(r.tier.replace('-Star Raids', '★').replace('Mega Raids', 'Mega'))}</span>${r.canBeShiny ? '<span class="tag gold">shiny</span>' : ''}${a.score >= 4 ? '<span class="tag red">Prioridad</span>' : ''}</div>
    <h3 style="margin-top:6px">${esc(r.name)}</h3><div class="meta">${types.map(t => esc(E.ES[t[0].toUpperCase() + t.slice(1)] || t)).join(' / ')} · ${esc(cp)}</div></div></div>
    <div class="tags">${weak.map(w => `<span class="tag ${w.mult > 2 ? 'red' : ''}">${esc(E.ES[w.type])} ×${w.mult > 2 ? '2,56' : '1,6'}</span>`).join('')}</div>
    <div><b>${esc(a.verdict || '')}</b><ul class="tips">${a.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
    ${counters}${mine}
  </article>`;
}
function rankRow(x, i, extra) {
  return `<div class="rank"><span class="n">${i + 1}</span><img src="${SPRITE(x.p.id)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><div><b>${esc(x.label)}</b><div class="meta">${esc(x.fast)} / ${esc(x.charged)}${x.elite ? ' · MT élite o evento' : ''}${extra ? ' · ' + esc(extra) : ''}</div></div><span class="meta">${x.dps.toFixed(1)} DPS</span></div>`;
}
function renderTypeRank() {
  $('#typesel').innerHTML = E.TYPES.map(t => `<button type="button" data-type="${t}" class="${S.type === t ? 'on' : ''}">${E.ES[t]}</button>`).join('');
  if (!S.dex) { $('#typerank').innerHTML = '<div class="empty">Cargando estadísticas del juego…</div>'; return; }
  const all = S.tops[S.type] || [];
  const owned = ownedIds();
  const tag = x => allMons().length ? (owned.has(x.p.id) ? ' · lo tienes' : ' · te falta') : '';
  const nm = all.filter(x => !x.p.mega).slice(0, 10), mg = all.filter(x => x.p.mega).slice(0, 5);
  $('#typerank').innerHTML = `<div class="card"><h3>Atacantes normales y Oscuros</h3>${nm.map((x, i) => rankRow(x, i, tag(x).slice(3))).join('')}</div>
    <div class="card"><h3>Mega y Primigenios (uno por equipo)</h3>${mg.map((x, i) => rankRow(x, i)).join('') || '<p class="note">No hay Megas de este tipo.</p>'}</div>`;
}

// ---------- Mi cuenta ----------
function renderCuenta() {
  const c = S.col;
  $('#colbox').innerHTML = `${c ? `<div class="kpis"><div><div class="big">${c.mons.length}</div><div class="meta">Pokémon importados</div></div><div><div class="big">${new Set(c.mons.map(m => m.name)).size}</div><div class="meta">especies distintas</div></div><div><div class="big">${c.mons.filter(m => m.ivs[0] + m.ivs[1] + m.ivs[2] === 45).length}</div><div class="meta">100 % IV</div></div></div><p class="meta">Importado el ${esc(new Date(c.t).toLocaleDateString('es-ES'))}. Vuelve a importar cuando escanees más Pokémon.</p>`
    : '<p style="margin:0"><b>Opcional.</b> Si usas Poke Genie, importa aquí su CSV para un análisis completo con tus IVs. Si no, la lista rápida de abajo es suficiente. La app nunca te pide la cuenta del juego.</p>'}
    <ol class="tips" style="padding-left:20px"><li>En Poke Genie, escanea tus Pokémon (o los que quieras analizar).</li><li>Exporta: menú de Poke Genie → Exportar CSV (en las versiones recientes requiere la mejora de pago "Scan Pro / quitar anuncios"). Guárdalo en Archivos.</li><li>Pulsa el botón y elige el archivo.</li></ol>
    <div class="btns"><label class="btn red" for="csv">${c ? 'Volver a importar CSV' : 'Importar CSV de Poke Genie'}</label><input id="csv" type="file" accept=".csv,text/csv,text/plain" hidden>${c ? '<button class="btn soft" type="button" id="delcol">Borrar colección</button>' : ''}</div>`;
  renderQuick(); renderSearch();
  const mons = allMons();
  if (!mons.length || !S.dex) { $('#colout').innerHTML = ''; renderLevel(); renderShinies(); return; }
  const an = E.analyzeCollection(S.dex, mons, S.tops);
  const typeSel = ls.get('coltype', 'Fighting');
  const rows = an.byType[typeSel] || [];
  const missing = dexMissing(an.owned);
  $('#colout').innerHTML = `<h2>Tu análisis</h2>
    <h3 style="margin:0 0 10px">Qué subir primero</h3>
    ${an.upgrades.length ? `<div class="grid">${an.upgrades.slice(0, 9).map(u => `<div class="card"><div class="rank" style="border:0;padding:0"><span class="n">↑</span><img src="${SPRITE(u.p.id)}" alt="" loading="lazy"><div><b>${esc((u.m.shadow ? 'Shadow ' : '') + u.p.label)}</b><div class="meta">${esc(E.ES[u.type])} · nv ${u.m.level} · IV ${u.m.ivs.join('/')}</div></div><span></span></div>
      <div class="meta">Ahora rinde el ${Math.round(u.pctNow * 100)} % del mejor atacante normal; a nivel 40, el ${Math.round(u.pct40 * 100)} %.</div><div class="bar"><i style="width:${Math.min(100, u.pct40 * 100)}%"></i></div></div>`).join('')}</div>`
      : '<div class="empty">No veo mejoras claras: o ya están subidos o no tienes atacantes top escaneados.</div>'}
    <h3 style="margin:22px 0 10px">Tus mejores atacantes por tipo</h3>
    <select class="in" id="coltype">${E.TYPES.map(t => `<option value="${t}" ${t === typeSel ? 'selected' : ''}>${E.ES[t]}</option>`).join('')}</select>
    <div class="card" style="margin-top:10px">${rows.length ? rows.map((r, i) => rankRow(Object.assign({}, r.now, { p: r.p, label: (r.m.shadow ? 'Shadow ' : '') + r.p.label }), i, `nv ${r.m.level} · ${r.m.ivs.join('/')} · ${Math.round(r.pctNow * 100)} % del top`)).join('') : '<p class="note">No tienes atacantes de este tipo en la colección importada.</p>'}</div>
    <p class="note">Poke Genie casi nunca guarda los ataques, así que la app supone el mejor movimiento posible de cada Pokémon. Si no lo tiene, usa una MT.</p>
    <h3 style="margin:22px 0 10px">Pokédex: te faltan ${missing.all} especies</h3>
    ${missing.now.length ? `<div class="card"><b>Disponibles ahora o en eventos próximos</b><div class="mons">${missing.now.map(monChip).join('')}</div></div>` : '<div class="empty">Ninguna de las especies que te faltan aparece en los eventos y listas actuales.</div>'}
    <p class="note">Solo cuenta lo que has importado o marcado en la lista rápida: si algo no está, saldrá como que falta.</p>`;
  renderLevel(); renderShinies();
}
const LV = [[0, 'No lo tengo'], [25, 'Sí, nivel bajo'], [35, 'Nivel 30–35'], [40, 'Nivel 40'], [45, 'Nivel 45'], [50, 'Nivel 50']];
function renderQuick() {
  const box = $('#quick'); if (!box) return;
  if (!S.dex) { box.innerHTML = '<div class="empty">Cargando el ranking…</div>'; return; }
  const q = ls.get('quick', {}); const ft = ls.get('qtype', 'all');
  const list = quickList().filter(x => ft === 'all' || x.types.includes(ft));
  const have = quickList().filter(x => q[x.label]).length;
  box.innerHTML = `<p style="margin:0">Los mejores atacantes del juego ahora mismo. Marca los que tienes y a qué nivel: con eso la app ya sabe tu equipo para cada incursión y qué subir. <b>${have}</b> marcados.</p>
    <p class="note">Truco: copia la búsqueda "Atacantes top" de abajo, pégala en el buscador de tu almacenamiento del juego y verás de golpe cuáles tienes.</p>
    <div class="seg"><button type="button" data-qt="all" class="${ft === 'all' ? 'on' : ''}">Todos</button>${E.TYPES.map(t => `<button type="button" data-qt="${t}" class="${ft === t ? 'on' : ''}">${E.ES[t]}</button>`).join('')}</div>
    <div class="grid">${list.map(x => `<div class="rank" style="grid-template-columns:40px minmax(0,1fr)"><img src="${SPRITE(x.p.id)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><div><b>${esc(x.label)}</b><div class="meta">${x.types.map(t => E.ES[t]).join(', ')}</div>
      <select class="in" style="width:100%;margin-top:4px" data-q="${esc(x.label)}">${LV.map(([v, n]) => `<option value="${v}" ${Number(q[x.label] || 0) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>`).join('')}</div>`;
}
const KW = { es: { shiny: 'variocolor', lucky: 'suerte', shadow: 'oscuro', legendary: 'legendario', mythical: 'singular', costume: 'disfraz', fav: 'favorito' }, en: { shiny: 'shiny', lucky: 'lucky', shadow: 'shadow', legendary: 'legendary', mythical: 'mythical', costume: 'costume', fav: 'favorite' } };
function searchStrings() {
  const k = KW[ls.get('kwlang', 'es')];
  const topIds = [...new Set(quickList().map(x => x.p.id))];
  const tIds = [...new Set((S.tops[S.type] || []).filter(x => !x.p.mega).slice(0, 10).map(x => x.p.id))];
  const avail = [...availableMons().values()].map(m => S.dex && S.dex.list.find(p => !p.mega && p.name.toLowerCase() === baseName(m.name))).filter(Boolean);
  return [
    ['Atacantes top (todos los tipos)', 'Te enseña cuáles de los mejores atacantes del juego tienes. Úsalo para rellenar la lista rápida.', topIds.join(',')],
    [`Atacantes top de tipo ${E.ES[S.type]}`, 'Cambia el tipo en la pestaña Incursiones → Mejores atacantes.', tIds.join(',')],
    ['Atacantes top Oscuros', 'Tus Oscuros que están en el ranking: no los purifiques.', topIds.join(',') + '&' + k.shadow],
    ['Transferir sin miedo', '0 y 1 estrella que no son shiny, legendarios, singulares, con suerte, oscuros, disfrazados ni favoritos, y que no están en el ranking. Revísalo antes de borrar.', `0*,1*&!${k.shiny}&!${k.legendary}&!${k.mythical}&!${k.lucky}&!${k.shadow}&!${k.costume}&!${k.fav}` + topIds.map(i => '&!' + i).join('')],
    ['Guardar para intercambios', '3 y 4 estrellas repetidos que no son shiny ni legendarios: buenos para intercambiar con amigos y buscar suerte.', `3*,4*&!${k.shiny}&!${k.legendary}&!${k.mythical}&!${k.lucky}`],
    ['¿Tengo lo que sale ahora?', 'Especies de las incursiones, huevos e investigaciones actuales. Las que no aparezcan son las que te faltan.', [...new Set(avail.map(p => p.id))].join(',')]
  ];
}
function renderSearch() {
  const box = $('#search'); if (!box) return;
  if (!S.dex) { box.innerHTML = ''; return; }
  const lang = ls.get('kwlang', 'es');
  box.innerHTML = `<p style="margin:0">Copia un texto, abre tu almacenamiento de Pokémon en el juego, pulsa la lupa y pégalo. El juego te enseña justo esos Pokémon de tu cuenta.</p>
    <div class="seg"><button type="button" data-kw="es" class="${lang === 'es' ? 'on' : ''}">Juego en español</button><button type="button" data-kw="en" class="${lang === 'en' ? 'on' : ''}">Juego en inglés</button></div>
    ${searchStrings().map(([t, d, v]) => `<div class="card" style="background:var(--bg);border:1px solid var(--line)"><h3>${esc(t)}</h3><div class="meta">${esc(d)}</div><code style="font-size:13px;max-height:60px;overflow:auto;display:block">${esc(v)}</code><div class="btns"><button class="btn red" type="button" data-copy="${esc(v)}">Copiar</button></div></div>`).join('')}
    <p class="note">Los números son de la Pokédex y funcionan en cualquier idioma. Si una palabra como "variocolor" no funciona en tu juego, cambia a "Juego en inglés".</p>`;
}
function baseName(n) { return n.replace(/^Shadow |^Mega |^Primal /, '').replace(/ \(.*\)$/, '').replace(/^(Alolan|Galarian|Hisuian|Paldean) /, '').replace(/ [XY]$/, '').trim().toLowerCase(); }
function availableMons() {
  const now = new Date(), map = new Map();
  const add = (m, src) => { if (!m || !m.name) return; const k = baseName(m.name); if (!map.has(k)) map.set(k, Object.assign({ src }, m)); else if (m.canBeShiny) map.get(k).canBeShiny = true; };
  S.raids.forEach(r => add(r, 'incursión'));
  S.eggs.forEach(e => add(e, 'huevo'));
  S.research.forEach(r => (r.rewards || []).forEach(w => add(w, 'investigación')));
  S.events.filter(e => !e.e || e.e > now).forEach(e => { const x = e.extraData || {}; (x.raidbattles?.bosses || []).forEach(m => add(m, 'incursión')); (x.communityday?.spawns || []).forEach(m => add(m, 'Día de la Comunidad')); (x.communityday?.shinies || []).forEach(m => add(Object.assign({ canBeShiny: true }, m), 'Día de la Comunidad')); (x.spotlight?.list || []).forEach(m => add(m, 'Hora destacada')); });
  return map;
}
function dexMissing(owned) {
  const ids = new Set(S.dex.list.filter(p => !p.mega).map(p => p.id));
  const names = new Map(S.dex.list.filter(p => !p.mega && p.form === 'Normal').map(p => [p.name.toLowerCase(), p.id]));
  const avail = availableMons(); const now = [];
  for (const [k, m] of avail) { const id = names.get(k); if (id && !owned.has(id)) now.push(m); }
  return { all: [...ids].filter(i => !owned.has(i)).length, now: now.slice(0, 40) };
}
function renderShinies() {
  const avail = [...availableMons().values()].filter(m => m.canBeShiny);
  const have = S.shiny;
  const miss = avail.filter(m => !have.has(baseName(m.name)));
  $('#shinies').innerHTML = `<div class="card"><p style="margin:0">Poke Genie no exporta si un Pokémon es shiny. Marca aquí los que ya tienes y la app te avisará solo de los que te faltan.</p>
    <b>Shinies disponibles ahora que te faltan (${miss.length})</b>
    <div class="mons">${avail.map(m => { const k = baseName(m.name); const on = have.has(k); return `<button type="button" class="mon" data-shiny="${esc(k)}" style="border:2px solid ${on ? 'var(--gold)' : 'transparent'};opacity:${on ? .55 : 1}">${m.image ? `<img src="${esc(m.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${esc(m.name)}${on ? ' ✓' : ''}</button>`; }).join('')}</div>
    <p class="note">Toca uno para marcarlo como conseguido. Fuentes: incursiones, huevos, investigaciones y eventos activos.</p></div>`;
}
const TASKS = { 71: 'Conseguir 15 medallas de platino · Subir de nivel legendarios o singulares 20 veces · 999 lanzamientos Buenos · Atrapar 100 Pokémon en un día', 72: '20 medallas de platino · Seguir una ruta 7 días seguidos · 200 ataques cargados supereficaces · Ganar 1.000.000 de polvoestelar', 73: '25 medallas de platino · Purificar 100 Oscuros · Subir 3 Pokémon al PC máximo · Ganar 30 incursiones', 74: '30 medallas de platino · Subir un Movimiento Max 20 veces · Explorar 200 km · 250 tareas de investigación de campo', 75: '34 medallas de platino · Eclosionar 75 huevos · 999 lanzamientos Geniales · Enviar 500 regalos', 76: '38 medallas de platino · Derrotar 100 soldados Rocket · Explorar 300 km · Atrapar 200 Pokémon en un día', 77: '41 medallas de platino · Subir 7 Pokémon al PC máximo · Ganar 100 Combates Max · 10 intercambios de Pokémon atrapados a 300 km o más', 78: '44 medallas de platino · 400 corazones con tu compañero · Explorar 400 km · 500 tareas de investigación de campo', 79: '47 medallas de platino · Derrotar a líderes Rocket 30 veces · Eclosionar 100 huevos · Conseguir 50 Pokémon con suerte en intercambios', 80: '50 medallas de platino · 80 victorias en la Liga · 999 lanzamientos Excelentes · Ganar 80 incursiones' };
function renderLevel() {
  const lv = ls.get('lv', { level: 41, into: 0, hist: [] });
  const xp = E.totalXP(lv.level, lv.into);
  const hist = lv.hist || [];
  let rate = null;
  if (hist.length >= 2) { const a = hist[0], b = hist[hist.length - 1]; const days = (b.t - a.t) / 86400000; if (days >= 1 && b.xp > a.xp) rate = (b.xp - a.xp) / days; }
  const goals = [50, 60, 70, 80].filter(g => g > lv.level);
  const next = Math.min(80, lv.level + 1);
  const toNext = E.XP_TOTAL[next] - xp;
  const fmt = n => n >= 1e6 ? (n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' M' : Math.round(n).toLocaleString('es-ES');
  $('#level').innerHTML = `<div class="card">
    <div class="form"><label class="f">Nivel actual<input id="lvl" type="number" inputmode="numeric" min="41" max="80" value="${lv.level}"></label>
    <label class="f">XP dentro del nivel (la cifra de la izquierda en tu perfil)<input id="lvxp" type="number" inputmode="numeric" min="0" value="${lv.into}"></label>
    <button class="btn red" type="button" id="lvsave">Guardar</button></div>
    <div class="kpis" style="margin-top:12px"><div><div class="big">${fmt(toNext)}</div><div class="meta">XP para el nivel ${next}</div></div>
    <div><div class="big">${fmt(E.XP_TOTAL[80] - xp)}</div><div class="meta">XP para el nivel 80</div></div>
    <div><div class="big">${rate ? fmt(rate) : '—'}</div><div class="meta">${rate ? 'XP diaria media (tus registros)' : 'Guarda tu XP varios días para calcular tu ritmo'}</div></div></div>
    ${goals.map(g => { const pct = Math.max(0, Math.min(1, xp / E.XP_TOTAL[g])); const days = rate ? (E.XP_TOTAL[g] - xp) / rate : null;
      return `<div style="margin-top:10px"><div class="meta"><b style="color:var(--ink)">Nivel ${g}</b> · ${Math.round(pct * 100)} %${days ? ` · a tu ritmo, ~${days > 730 ? Math.round(days / 365) + ' años' : Math.round(days) + ' días'}` : ''}</div><div class="bar"><i style="width:${pct * 100}%"></i></div></div>`; }).join('')}
  </div>
  <details><summary>Tareas de los niveles 71–80</summary><p class="note">Del 41 al 70 solo hace falta XP. Algunas tareas cuentan solo desde que se desbloquean, otras son estadísticas totales de tu cuenta.</p><ul class="tips">${Object.entries(TASKS).map(([k, v]) => `<li><b>${k}:</b> ${esc(v)}</li>`).join('')}</ul></details>
  <details><summary>Recompensas destacadas</summary><ul class="tips"><li>Nivel 50: MT élite cargada, 3 Huevos Suerte.</li><li>Nivel 60: 4 Huevos Suerte, +50 de espacio.</li><li>Nivel 70: Master Ball y 6 Huevos Suerte.</li><li>Niveles 71–79: Caramelos Raros XL y Pases de Combate Premium.</li><li>Nivel 80: Seta Max.</li></ul></details>`;
}

// ---------- Gasto ----------
const PRESETS = [['GO Pass Deluxe', 8.49], ['Monedas tienda web', 10], ['Ticket Día de la Comunidad', 2.09], ['Pases remotos (tienda web)', 3.19], ['Ticket GO Tour Global', 15], ['Otro', 0]];
function renderGasto() {
  const log = ls.get('spend', []); const mk = monthKey(); const budget = ls.get('budget', 10);
  const mine = log.filter(x => x.m === mk); const spent = mine.reduce((a, b) => a + b.v, 0);
  const left = budget - spent;
  let focus = ls.get('focus', 'pase'); if (focus === 'nivel') focus = 'pase';
  const plan = monthPlan(focus, left);
  $('#budget').innerHTML = `<div class="hero" style="margin-top:0"><div class="card ${left < 0 ? 'hot' : ''}">
      <div class="kpis"><div><div class="big">${left.toFixed(2).replace('.', ',')} €</div><div class="meta">te quedan este mes de ${budget} €</div></div><div><div class="big">${spent.toFixed(2).replace('.', ',')} €</div><div class="meta">gastado en ${esc(new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date()))}</div></div></div>
      <div class="bar"><i style="width:${Math.min(100, spent / budget * 100)}%"></i></div>
      <div class="form"><label class="f">Compra<select id="spitem">${PRESETS.map(([n, v]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select></label>
      <label class="f">Importe (€)<input id="spval" type="number" inputmode="decimal" step="0.01" min="0" value="${PRESETS[0][1]}"></label>
      <button class="btn red" type="button" id="spadd">Apuntar</button></div>
      ${mine.length ? `<div>${mine.map((x, i) => `<div class="check" style="justify-content:space-between"><span>${esc(x.n)} · ${x.v.toFixed(2).replace('.', ',')} €</span><button class="btn soft" type="button" data-del="${x.id}" aria-label="Borrar">Borrar</button></div>`).join('')}</div>` : '<p class="note">Aún no has apuntado compras este mes.</p>'}
      <p class="note">Los importes de la lista son orientativos (precios en dólares de 2026 pasados a euros). Corrígelos con lo que veas en la tienda.</p>
    </div>
    <div class="card"><h3>Tu plan para este mes</h3>
      <div class="seg" style="margin:0"><button type="button" data-focus="pase" class="${focus === 'pase' ? 'on' : ''}">Mes normal (GO Pass)</button><button type="button" data-focus="raids" class="${focus === 'raids' ? 'on' : ''}">Mes de incursiones</button></div>
      <ul class="tips">${plan.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div></div>
    <h2>Qué rinde más por cada euro</h2>
    <div class="grid">${VALUE.map(([t, d, k]) => `<div class="card"><div class="tags"><span class="tag ${k === 'sí' ? 'red' : k === 'a veces' ? 'gold' : ''}">${esc(k)}</span></div><h3>${esc(t)}</h3><div class="meta">${esc(d)}</div></div>`).join('')}</div>
    <h2>Calculadora de pases remotos</h2>
    <div class="card"><div class="form"><label class="f">Monedas que tienes<input id="coins" type="number" inputmode="numeric" min="0" value="${ls.get('coins', 0)}"></label></div><div id="coinout" class="meta"></div></div>`;
  coinCalc();
}
const VALUE = [
  ['GO Pass Deluxe', 'Unos 8 US$ al mes. Trae cosas que con monedas saldrían caras o no se pueden comprar: incubadora temporal y súper incubadora, más encuentros, más regalos al día (más XP de amistad) y bonus de XP y polvo al eclosionar. Es lo que más rinde para subir del 41.', 'sí'],
  ['Monedas de gimnasio', 'Gratis: hasta 50 al día, unas 1.500 al mes si defiendes a diario. Dan para 8–9 pases remotos al mes: esta es tu fuente de pases.', 'sí'],
  ['Ticket de Día de la Comunidad', 'Unos 2 US$. Si te queda margen tras el GO Pass y vas a jugar las 3 horas, es buena compra.', 'a veces'],
  ['Comprar monedas (tienda web)', '10 € dan unos 7 pases remotos más (≈ 1,4–1,5 € por incursión). Solo compensa el mes en que sale un jefe que quieres de verdad o si el Deluxe de ese mes es flojo. Si compras, siempre en la tienda web.', 'a veces'],
  ['Ticket global del GO Tour', 'Más shinies, bonus e investigación. Precio sin confirmar (se habla de unos 15 US$). Ese mes sustituye al GO Pass, no se suma.', 'a veces'],
  ['Pases de combate premium', 'Vienen en el pack Deluxe y en las cajas, pero solo sirven en persona: en PokeRaid necesitas pases remotos. No pagues por ellos.', 'no'],
  ['Ticket de Día de incursiones', 'Sus pases extra salen de girar gimnasios: solo valen en persona. Jugando en remoto no compensa.', 'no'],
  ['Cajas, espacio y revendedores', 'Las cajas traen sobre todo pases que no usas en remoto. El espacio solo si no puedes más. Nunca compres monedas a terceros: es motivo de baneo.', 'no']
];
function monthPlan(focus, left) {
  const now = new Date(); const out = [];
  const in45 = S.events.filter(e => e.s && e.s > now && e.s - now < 45 * 86400000);
  const tour = in45.find(e => e.eventType === 'pokemon-go-tour' && /global/i.test(e.name));
  const raidDay = in45.filter(e => e.eventType === 'raid-day' && !/clone|armored/i.test(e.name));
  const pass = S.events.find(e => e.eventType === 'go-pass' && e.s && e.s <= now && e.e && e.e > now);
  const cd = in45.find(e => e.eventType === 'community-day');
  out.push('Tus pases remotos salen de las monedas de gimnasio: defiende cada día para llegar a las 50 y compra packs de 3 (525).');
  if (focus === 'pase') {
    out.push(`Compra el GO Pass Deluxe${pass ? ' de "' + pass.name.replace('GO Pass: ', '') + '" (termina el ' + fmtDay.format(pass.e) + ')' : ' del mes'} en la tienda web. Cómpralo al principio del pase: así aprovechas todas las semanas de bonus.`);
    out.push('Usa sus incubadoras en huevos de 10 km y súbete amistades con los regalos extra: es XP que no se compra con monedas.');
    if (cd) out.push(`Si te quedan unos 2 €: ticket del ${cd.name} (${fmtDay.format(cd.s)}).`);
  } else {
    out.push('Este mes sáltate el Deluxe y pon los 10 € en monedas de la tienda web: unos 7 pases remotos más.');
    if (raidDay.length) out.push(`Día de incursiones el ${fmtDay.format(raidDay[0].s)}: concentra ahí tus pases. No compres el ticket si juegas en remoto.`);
  }
  if (tour) out.push(`El GO Tour Global es el ${fmtDay.format(tour.s)}: si quieres el ticket, ese mes sustituye al GO Pass.`);
  if (left <= 0) out.push('Ya has llegado al límite de este mes: el resto, con monedas gratis.');
  return out;
}
function coinCalc() {
  const c = Number($('#coins')?.value) || 0; ls.set('coins', c);
  const packs = Math.floor(c / 525), rest = c - packs * 525, single = Math.floor(rest / 195);
  $('#coinout') && ($('#coinout').textContent = `Te llega para ${packs} pack${packs === 1 ? '' : 's'} de 3 (${packs * 3} pases)${single ? ` y ${single} suelto${single > 1 ? 's' : ''}` : ''}. Te sobran ${rest - single * 195} monedas.`);
}

// ---------- Rutas y eventos ----------
function route() {
  const v = (location.hash || '#hoy').slice(1);
  const view = ['hoy', 'eventos', 'raids', 'cuenta', 'gasto'].includes(v) ? v : 'hoy';
  document.querySelectorAll('section[data-view]').forEach(s => s.classList.toggle('on', s.dataset.view === view));
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === view));
  window.scrollTo(0, 0);
}
function renderAll() { renderHoy(); renderEventos(); renderRaids(); renderCuenta(); renderGasto(); }

document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-shiny]'); if (!t) return;
  if (t.id === 'sync') load(true);
  else if (t.id === 'myics') myICS();
  else if (t.dataset.evf) { S.evFilter = t.dataset.evf; ls.set('evf', S.evFilter); renderEventos(); }
  else if (t.dataset.tier) { S.tier = t.dataset.tier; renderRaids(); }
  else if (t.dataset.type) { S.type = t.dataset.type; ls.set('type', S.type); renderTypeRank(); renderSearch(); }
  else if (t.dataset.shiny) { const k = t.dataset.shiny; S.shiny.has(k) ? S.shiny.delete(k) : S.shiny.add(k); ls.set('shiny', [...S.shiny]); renderShinies(); }
  else if (t.id === 'delcol') { S.col = null; ls.set('col', null); renderAll(); toast('Colección borrada'); }
  else if (t.id === 'lvsave') {
    const level = Math.max(41, Math.min(80, parseInt($('#lvl').value) || 41)), into = Math.max(0, parseInt($('#lvxp').value) || 0);
    const lv = ls.get('lv', { hist: [] }); const xp = E.totalXP(level, into);
    const hist = (lv.hist || []).filter(h => h.xp <= xp); if (!hist.length || hist[hist.length - 1].xp !== xp) hist.push({ t: Date.now(), xp });
    ls.set('lv', { level, into, hist: hist.slice(-60) }); renderLevel(); toast('Progreso guardado');
  }
  else if (t.id === 'spadd') {
    const sel = $('#spitem'); const v = parseFloat(String($('#spval').value).replace(',', '.'));
    if (!(v > 0)) { toast('Pon un importe'); return; }
    const log = ls.get('spend', []); log.push({ id: Date.now(), m: monthKey(), n: sel.options[sel.selectedIndex].text, v }); ls.set('spend', log); renderGasto(); toast('Compra apuntada');
  }
  else if (t.dataset.del) { ls.set('spend', ls.get('spend', []).filter(x => String(x.id) !== t.dataset.del)); renderGasto(); }
  else if (t.dataset.copy != null) {
    const v = t.dataset.copy;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => toast('Copiado: pégalo en el juego'), () => { window.prompt ? window.prompt('Copia este texto', v) : toast(v); });
  }
  else if (t.dataset.qt) { ls.set('qtype', t.dataset.qt); renderQuick(); }
  else if (t.dataset.kw) { ls.set('kwlang', t.dataset.kw); renderSearch(); }
  else if (t.dataset.focus) { ls.set('focus', t.dataset.focus); renderGasto(); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.q) { const q = ls.get('quick', {}); const v = Number(t.value); if (v) q[t.dataset.q] = v; else delete q[t.dataset.q]; ls.set('quick', q); renderCuenta(); renderRaids(); return; }
  if (t.dataset.r) { const st = ls.get('routine', {}); const done = st.day === todayKey() ? st.done || {} : {}; done[t.dataset.r] = t.checked; ls.set('routine', { day: todayKey(), done }); renderRoutine(); }
  else if (t.id === 'spitem') $('#spval').value = t.value;
  else if (t.id === 'coins') coinCalc();
  else if (t.id === 'coltype') { ls.set('coltype', t.value); renderCuenta(); }
  else if (t.id === 'csv' && t.files[0]) {
    try {
      const mons = E.parsePokeGenie(await t.files[0].text());
      S.col = { mons, t: Date.now() };
      if (!ls.set('col', S.col)) toast('Colección cargada, pero no cabe en la memoria del móvil: tendrás que volver a importarla.');
      else toast(`${mons.length} Pokémon importados`);
      renderAll();
    } catch (err) { toast(err.message); }
  }
});
document.addEventListener('input', e => { if (e.target.id === 'coins') coinCalc(); });
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.updated && Date.now() - S.updated > 30 * 60000) load(false); });

route(); renderCalFeeds(); renderGuide(); renderAll(); load(false);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
