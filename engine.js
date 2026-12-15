// Motor de cálculo del Asistente PoGo. Funciones puras: se usan en el navegador y en las pruebas con node.
(function (root) {
  'use strict';

  const TYPES = ['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'];
  const ES = {Normal:'Normal',Fire:'Fuego',Water:'Agua',Electric:'Eléctrico',Grass:'Planta',Ice:'Hielo',Fighting:'Lucha',Poison:'Veneno',Ground:'Tierra',Flying:'Volador',Psychic:'Psíquico',Bug:'Bicho',Rock:'Roca',Ghost:'Fantasma',Dragon:'Dragón',Dark:'Siniestro',Steel:'Acero',Fairy:'Hada'};

  // Tabla de tipos de Pokémon GO: [atacante] -> {defensor: multiplicador}
  const SE = 1.6, NV = 0.625, IM = 0.390625;
  const CHART = {
    Normal:{Rock:NV,Ghost:IM,Steel:NV},
    Fire:{Fire:NV,Water:NV,Grass:SE,Ice:SE,Bug:SE,Rock:NV,Dragon:NV,Steel:SE},
    Water:{Fire:SE,Water:NV,Grass:NV,Ground:SE,Rock:SE,Dragon:NV},
    Electric:{Water:SE,Electric:NV,Grass:NV,Ground:IM,Flying:SE,Dragon:NV},
    Grass:{Fire:NV,Water:SE,Grass:NV,Poison:NV,Ground:SE,Flying:NV,Bug:NV,Rock:SE,Dragon:NV,Steel:NV},
    Ice:{Fire:NV,Water:NV,Grass:SE,Ice:NV,Ground:SE,Flying:SE,Dragon:SE,Steel:NV},
    Fighting:{Normal:SE,Ice:SE,Poison:NV,Flying:NV,Psychic:NV,Bug:NV,Rock:SE,Ghost:IM,Dark:SE,Steel:SE,Fairy:NV},
    Poison:{Grass:SE,Poison:NV,Ground:NV,Rock:NV,Ghost:NV,Steel:IM,Fairy:SE},
    Ground:{Fire:SE,Electric:SE,Grass:NV,Poison:SE,Flying:IM,Bug:NV,Rock:SE,Steel:SE},
    Flying:{Electric:NV,Grass:SE,Fighting:SE,Bug:SE,Rock:NV,Steel:NV},
    Psychic:{Fighting:SE,Poison:SE,Psychic:NV,Dark:IM,Steel:NV},
    Bug:{Fire:NV,Grass:SE,Fighting:NV,Poison:NV,Flying:NV,Psychic:SE,Ghost:NV,Dark:SE,Steel:NV,Fairy:NV},
    Rock:{Fire:SE,Ice:SE,Fighting:NV,Ground:NV,Flying:SE,Bug:SE,Steel:NV},
    Ghost:{Normal:IM,Psychic:SE,Ghost:SE,Dark:NV},
    Dragon:{Dragon:SE,Steel:NV,Fairy:IM},
    Dark:{Fighting:NV,Psychic:SE,Ghost:SE,Dark:NV,Fairy:NV},
    Steel:{Fire:NV,Water:NV,Electric:NV,Ice:SE,Rock:SE,Steel:NV,Fairy:SE},
    Fairy:{Fire:NV,Fighting:SE,Poison:NV,Dragon:SE,Dark:SE,Steel:NV}
  };
  const cap = s => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s;
  function eff(moveType, defTypes) {
    let m = 1;
    for (const d of defTypes) m *= (CHART[moveType] || {})[cap(d)] || 1;
    return m;
  }
  function weaknesses(defTypes) {
    return TYPES.map(t => ({ type: t, mult: eff(t, defTypes) })).filter(x => x.mult > 1).sort((a, b) => b.mult - a.mult);
  }

  // Multiplicador de CP por nivel (1–51); medios niveles por interpolación cuadrática
  const CPM = [0,0.094,0.16639787,0.21573247,0.25572005,0.29024988,0.3210876,0.34921268,0.3752356,0.39956728,0.4225,0.44310755,0.4627984,0.48168495,0.49985844,0.51739395,0.5343543,0.5507927,0.5667545,0.5822789,0.5974,0.6121573,0.6265671,0.64065295,0.65443563,0.667934,0.6811649,0.69414365,0.7068842,0.7193991,0.7317,0.7377695,0.74378943,0.74976104,0.7556855,0.76156384,0.76739717,0.7731865,0.77893275,0.784637,0.7903,0.7953,0.8003,0.8053,0.8103,0.8153,0.8203,0.8253,0.8303,0.8353,0.8403,0.8453];
  function cpm(level) {
    const l = Math.max(1, Math.min(51, Number(level) || 40));
    const f = Math.floor(l);
    if (l === f) return CPM[f];
    return Math.sqrt((CPM[f] ** 2 + CPM[Math.min(51, f + 1)] ** 2) / 2);
  }

  // Modelo de DPS/TDO tipo GamePress/DialgaDex contra un jefe genérico
  const BOSS_DEF = 180;     // defensa típica de un jefe de incursión
  const INCOMING = 900;     // daño por segundo recibido ≈ 900 / Def del atacante
  function moveDamage(move, atk, mult) {
    return 0.5 * move.power * (atk / BOSS_DEF) * mult + 0.5;
  }
  function simulate(atk, def, hp, fm, cm, multF, multC) {
    const fDur = fm.duration / 1000, cDur = cm.duration / 1000;
    const fE = fm.energy_delta, cE = -cm.energy_delta;
    const fDmg = moveDamage(fm, atk, multF), cDmg = moveDamage(cm, atk, multC);
    const FDPS = fDmg / fDur, FEPS = fE / fDur, CDPS = cDmg / cDur, CEPS = cE / cDur;
    const y = INCOMING / def;
    let dps;
    if (CDPS <= FDPS || FEPS <= 0) dps = FDPS;
    else {
      const dps0 = (FDPS * CEPS + CDPS * FEPS) / (CEPS + FEPS);
      const x = 0.5 * cE + 0.5 * fE;
      dps = dps0 + (CDPS - FDPS) / (CEPS + FEPS) * (0.5 - x / hp) * y;
      dps = Math.max(dps, FDPS);
    }
    const tdo = dps * hp / y;
    return { dps, tdo, er: Math.pow(dps ** 3 * tdo, 0.25) };
  }

  const COSMETIC = /(_\d{4}|COSTUME|COPY|FALL|WINTER|HALLOWEEN|GOGGLES|HOLIDAY|PARTY|SPRING|SUMMER|FLYING_|_HAT|CAP$)/i;
  const KEEP_FORM = { Normal: '', Mega: '', MegaY: '', S: '', A: ' (Acorazado)', Crowned_sword: '', Crowned_shield: '' };

  // Prepara el catálogo: quita cosméticos, indexa movimientos
  function buildDex(pkm, fmList, cmList) {
    const moves = {};
    for (const m of fmList) moves[m.name] = Object.assign({ kind: 'fast' }, m);
    for (const m of cmList) moves[m.name] = Object.assign({ kind: 'charged' }, m);
    const seen = new Set(), list = [];
    for (const p of pkm) {
      if (!p.released || !p.stats) continue;
      if (COSMETIC.test(p.form)) continue;
      const key = p.id + '|' + p.name + '|' + p.stats.baseAttack + '|' + p.stats.baseDefense + '|' + p.stats.baseStamina + '|' + p.types.join();
      if (seen.has(key)) continue;
      seen.add(key);
      const suffix = p.form in KEEP_FORM ? KEEP_FORM[p.form] : ' (' + p.form.replace(/_/g, ' ') + ')';
      const isMega = /^(Mega|Primal) /.test(p.name);
      const legendary = !!p.class;
      list.push({
        id: p.id, name: p.name, form: p.form, label: p.name + suffix, types: p.types,
        stats: p.stats, shadowable: !!p.shadow, mega: isMega, legendary,
        fm: (p.fm || []).map(n => ({ n, elite: false })).concat((p.elite_fm || []).map(n => ({ n, elite: true }))),
        cm: (p.cm || []).map(n => ({ n, elite: false })).concat((p.elite_cm || []).map(n => ({ n, elite: true }))).concat((p.temp_cm || []).map(n => ({ n, elite: false, plus: true })))
      });
    }
    return { list, moves };
  }

  // Mejor combinación de movimientos de un Pokémon frente a una función de efectividad
  function bestCombo(dex, p, opts) {
    const { multOf, onlyChargedType, level = 40, ivs = [15, 15, 15], shadow = false } = opts;
    const c = cpm(level);
    let atk = (p.stats.baseAttack + ivs[0]) * c, def = (p.stats.baseDefense + ivs[1]) * c;
    const hp = Math.floor((p.stats.baseStamina + ivs[2]) * c);
    if (shadow) { atk *= 1.2; def *= 0.8333; }
    let best = null;
    for (const f of p.fm) {
      const fm = dex.moves[f.n]; if (!fm || fm.kind !== 'fast') continue;
      for (const ch of p.cm) {
        const cm = dex.moves[ch.n]; if (!cm || cm.kind !== 'charged') continue;
        if (onlyChargedType && cm.type !== onlyChargedType) continue;
        const stab = t => (p.types.includes(t) ? 1.2 : 1);
        const r = simulate(atk, def, hp, fm, cm, multOf(fm.type) * stab(fm.type), multOf(cm.type) * stab(cm.type));
        if (!best || r.er > best.er) best = Object.assign(r, { fast: f.n, charged: ch.n, elite: f.elite || ch.elite, plus: !!ch.plus, fType: fm.type, cType: cm.type });
      }
    }
    return best;
  }

  // Ranking de atacantes de un tipo (contra un jefe débil a ese tipo)
  function rankByType(dex, type, { level = 40, top = 12, includeMega = true, includeShadow = true } = {}) {
    const out = [];
    const multOf = t => (t === type ? SE : 1);
    for (const p of dex.list) {
      if (!includeMega && p.mega) continue;
      const variants = [false].concat(includeShadow && p.shadowable && !p.mega ? [true] : []);
      for (const sh of variants) {
        const b = bestCombo(dex, p, { multOf, onlyChargedType: type, level, shadow: sh });
        if (b) out.push(Object.assign(b, { p, shadow: sh, label: (sh ? 'Shadow ' : '') + p.label }));
      }
    }
    out.sort((a, b) => b.er - a.er);
    return out.slice(0, top);
  }

  // Mejores counters contra un jefe concreto (tipos del jefe)
  function rankVsBoss(dex, bossTypes, { level = 40, top = 10 } = {}) {
    const multOf = t => eff(t, bossTypes);
    const out = [];
    for (const p of dex.list) {
      for (const sh of [false].concat(p.shadowable && !p.mega ? [true] : [])) {
        const b = bestCombo(dex, p, { multOf, level, shadow: sh });
        if (b && multOf(b.cType) > 1) out.push(Object.assign(b, { p, shadow: sh, label: (sh ? 'Shadow ' : '') + p.label }));
      }
    }
    out.sort((a, b) => b.er - a.er);
    return out.slice(0, top);
  }

  // ---------- CSV de Poke Genie ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const firstLine = text.slice(0, text.indexOf('\n') + 1 || text.length);
    const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  const COLS = {
    name: ['Name', 'Nombre'], form: ['Form', 'Forma'], num: ['Pokemon Number', 'Pokemon', 'Número', 'Number'],
    cp: ['CP', 'PC'], atk: ['Atk IV', 'Attack IV', 'Ataque IV'], def: ['Def IV', 'Defense IV', 'Defensa IV'],
    sta: ['Sta IV', 'HP IV', 'Stamina IV', 'PS IV'], lmin: ['Level Min', 'Nivel Min'], lmax: ['Level Max', 'Nivel Max', 'Level'],
    fast: ['Quick Move', 'Fast Move'], ch1: ['Charge Move', 'Charged Move'], ch2: ['Charge Move 2', 'Charged Move 2'],
    lucky: ['Lucky', 'Suerte'], shadow: ['Shadow/Purified', 'Shadow', 'Oscuro/Purificado'], fav: ['Favorite', 'Favorito'],
    caught: ['Catch Date', 'Fecha de captura'], scan: ['Scan Date']
  };
  const num = v => { if (v == null) return null; v = String(v).trim().replace(/%|kg|m$/g, '').replace(',', '.'); if (v === '') return null; const n = Number(v); return isNaN(n) ? null : n; };
  const FORM_MAP = { alola: 'Alola', alolan: 'Alola', galar: 'Galarian', galarian: 'Galarian', hisui: 'Hisuian', hisuian: 'Hisuian', paldea: 'Paldea', paldean: 'Paldea' };

  function parsePokeGenie(text) {
    const rows = parseCSV(text);
    if (rows.length < 2) throw new Error('El archivo está vacío o no es un CSV.');
    const head = rows[0].map(h => h.trim());
    const idx = {};
    for (const k in COLS) idx[k] = head.findIndex(h => COLS[k].some(a => a.toLowerCase() === h.toLowerCase()));
    if (idx.name < 0 || idx.atk < 0) throw new Error('No encuentro las columnas de Poke Genie (Name, Atk IV…). ¿Es la exportación CSV de Poke Genie?');
    const get = (r, k) => (idx[k] >= 0 ? r[idx[k]] : '');
    const out = [];
    for (const r of rows.slice(1)) {
      const name = (get(r, 'name') || '').trim(); if (!name) continue;
      const sp = String(get(r, 'shadow') || '').trim().toLowerCase();
      out.push({
        name, form: (get(r, 'form') || '').trim(), id: num(get(r, 'num')), cp: num(get(r, 'cp')),
        ivs: [num(get(r, 'atk')) ?? 10, num(get(r, 'def')) ?? 10, num(get(r, 'sta')) ?? 10],
        level: num(get(r, 'lmax')) ?? num(get(r, 'lmin')) ?? 20,
        moves: [get(r, 'fast'), get(r, 'ch1'), get(r, 'ch2')].map(s => (s || '').trim()).filter(Boolean),
        lucky: String(get(r, 'lucky')).trim() === '1',
        shadow: sp === '1' || sp === 'shadow', purified: sp === '2' || sp === 'purified',
        fav: String(get(r, 'fav')).trim() === '1', caught: (get(r, 'caught') || '').trim()
      });
    }
    return out;
  }

  function matchDex(dex, mon) {
    if (mon._p) return mon._p;
    const fk = FORM_MAP[mon.form.toLowerCase()] || mon.form;
    const cands = dex.list.filter(p => !p.mega && (p.name.toLowerCase() === mon.name.toLowerCase() || (mon.id && p.id === mon.id)));
    if (!cands.length) return null;
    return cands.find(p => fk && p.form.toLowerCase() === fk.toLowerCase())
      || cands.find(p => !fk && p.form === 'Normal' && p.name.toLowerCase() === mon.name.toLowerCase())
      || cands.find(p => p.name.toLowerCase() === mon.name.toLowerCase()) || cands[0];
  }

  // Analiza la colección: mejores atacantes propios por tipo y qué subir
  function analyzeCollection(dex, mons, typeTops) {
    const byType = {};
    const mine = mons.map(m => ({ m, p: matchDex(dex, m) })).filter(x => x.p);
    for (const t of TYPES) {
      const multOf = x => (x === t ? SE : 1);
      const ref = (typeTops[t] || []).find(x => !x.p.mega) || (typeTops[t] || [])[0];
      const best = ref ? ref.er : 1;
      const rows = [];
      for (const { m, p } of mine) {
        const now = bestCombo(dex, p, { multOf, onlyChargedType: t, level: m.level, ivs: m.ivs, shadow: m.shadow });
        if (!now) continue;
        const maxL = bestCombo(dex, p, { multOf, onlyChargedType: t, level: 40, ivs: m.ivs, shadow: m.shadow });
        rows.push({ m, p, now, at40: maxL, pctNow: now.er / best, pct40: maxL.er / best });
      }
      rows.sort((a, b) => b.pctNow - a.pctNow);
      byType[t] = rows.slice(0, 6);
    }
    // qué subir: gran mejora relativa al llegar a 40 y buen techo
    const seen = new Set(), upgrades = [];
    for (const t of TYPES) for (const r of byType[t]) {
      const k = r.m.name + r.m.cp + r.m.ivs.join();
      if (r.m.level < 39 && r.pct40 >= 0.75 && r.pct40 - r.pctNow > 0.06 && !seen.has(k)) { seen.add(k); upgrades.push(Object.assign({ type: t }, r)); }
    }
    upgrades.sort((a, b) => b.pct40 - a.pct40);
    const owned = new Set(mine.map(x => x.p.id));
    return { byType, upgrades: upgrades.slice(0, 15), owned, matched: mine.length, total: mons.length };
  }

  // ---------- Fechas de ScrapedDuck ----------
  // Sin "Z": hora local del jugador. Con "Z": UTC.
  function parseWhen(s) {
    if (!s) return null;
    if (/Z$/.test(s)) return new Date(s);
    const m = s.match(/(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  }

  // ---------- Nivel de entrenador (tope 80) ----------
  const XP_TOTAL = {41:4473000,42:5063000,43:5723000,44:6453000,45:7253000,46:8153000,47:9153000,48:10253000,49:11453000,50:12753000,51:14193000,52:15773000,53:17493000,54:19353000,55:21353000,56:23553000,57:25953000,58:28553000,59:31353000,60:34353000,61:37703000,62:41403000,63:45453000,64:49853000,65:54603000,66:59853000,67:65603000,68:71853000,69:78603000,70:85853000,71:93853000,72:102603000,73:112103000,74:122353000,75:133353000,76:145353000,77:158353000,78:172353000,79:187353000,80:203353000};
  function totalXP(level, intoLevel) { return (XP_TOTAL[level] || 0) + (Number(intoLevel) || 0); }
  function levelFromXP(xp) { let l = 40; for (let k = 41; k <= 80; k++) if (xp >= XP_TOTAL[k]) l = k; return l; }

  const api = { TYPES, ES, eff, weaknesses, cpm, simulate, buildDex, bestCombo, rankByType, rankVsBoss, parseCSV, parsePokeGenie, matchDex, analyzeCollection, parseWhen, XP_TOTAL, totalXP, levelFromXP };
  if (typeof module !== 'undefined') module.exports = api; else root.PoGo = api;
})(this);
