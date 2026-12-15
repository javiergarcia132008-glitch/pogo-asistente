// Importación del CSV de Poke Genie y análisis de la colección.
import { bestCombo, type Tops } from './battle';
import type { Combo, Dex, Mon, MyMon } from './model';
import { SE, TYPES, type PType } from './types';

export function parseCSV(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const nl = text.indexOf('\n');
  const firstLine = nl < 0 ? text : text.slice(0, nl);
  const sep = (firstLine.match(/;/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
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
  caught: ['Catch Date', 'Fecha de captura'],
} as const;
type Col = keyof typeof COLS;

const num = (v: unknown): number | null => {
  if (v == null) return null;
  const s = String(v).trim().replace(/%|kg|m$/g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
};
const FORM_MAP: Record<string, string> = { alola: 'Alola', alolan: 'Alola', galar: 'Galarian', galarian: 'Galarian', hisui: 'Hisuian', hisuian: 'Hisuian', paldea: 'Paldea', paldean: 'Paldea' };

export function parsePokeGenie(text: string): MyMon[] {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('El archivo está vacío o no es un CSV.');
  const head = rows[0].map(h => h.trim().toLowerCase());
  const idx = Object.fromEntries((Object.keys(COLS) as Col[]).map(k => [k, head.findIndex(h => COLS[k].some(a => a.toLowerCase() === h))])) as Record<Col, number>;
  if (idx.name < 0 || idx.atk < 0) throw new Error('No encuentro las columnas de Poke Genie (Name, Atk IV…). ¿Es la exportación CSV de Poke Genie?');
  const get = (r: string[], k: Col) => (idx[k] >= 0 ? (r[idx[k]] ?? '') : '');
  const out: MyMon[] = [];
  for (const r of rows.slice(1)) {
    const name = get(r, 'name').trim();
    if (!name) continue;
    const sp = get(r, 'shadow').trim().toLowerCase();
    out.push({
      name, form: get(r, 'form').trim(), id: num(get(r, 'num')), cp: num(get(r, 'cp')),
      ivs: [num(get(r, 'atk')) ?? 10, num(get(r, 'def')) ?? 10, num(get(r, 'sta')) ?? 10],
      level: num(get(r, 'lmax')) ?? num(get(r, 'lmin')) ?? 20,
      moves: [get(r, 'fast'), get(r, 'ch1'), get(r, 'ch2')].map(s => s.trim()).filter(Boolean),
      lucky: get(r, 'lucky').trim() === '1',
      shadow: sp === '1' || sp === 'shadow', purified: sp === '2' || sp === 'purified',
      fav: get(r, 'fav').trim() === '1', caught: get(r, 'caught').trim(),
    });
  }
  return out;
}

export function matchDex(dex: Dex, mon: MyMon): Mon | null {
  if (mon.p) return mon.p;
  const fk = FORM_MAP[mon.form.toLowerCase()] ?? mon.form;
  const nm = mon.name.toLowerCase();
  const cands = dex.list.filter(p => !p.mega && (p.name.toLowerCase() === nm || (mon.id && p.id === mon.id)));
  if (!cands.length) return null;
  return cands.find(p => fk && p.form.toLowerCase() === fk.toLowerCase())
    ?? cands.find(p => !fk && p.form === 'Normal' && p.name.toLowerCase() === nm)
    ?? cands.find(p => p.name.toLowerCase() === nm) ?? cands[0];
}

export interface ColRow { m: MyMon; p: Mon; now: Combo; at40: Combo; pctNow: number; pct40: number }
export interface Analysis {
  byType: Record<PType, ColRow[]>;
  upgrades: (ColRow & { type: PType })[];
  owned: Set<number>;
  matched: number;
  total: number;
}

/** Mejores atacantes propios por tipo y qué subir primero. */
export function analyzeCollection(dex: Dex, mons: MyMon[], tops: Tops): Analysis {
  const mine = mons.map(m => ({ m, p: matchDex(dex, m) })).filter((x): x is { m: MyMon; p: Mon } => !!x.p);
  const byType = {} as Record<PType, ColRow[]>;
  for (const t of TYPES) {
    const multOf = (x: string) => (x === t ? SE : 1);
    const list = tops[t] ?? [];
    const best = (list.find(x => !x.p.mega) ?? list[0])?.er ?? 1;
    const rows: ColRow[] = [];
    for (const { m, p } of mine) {
      const now = bestCombo(dex, p, { multOf, onlyChargedType: t, level: m.level, ivs: m.ivs, shadow: m.shadow });
      if (!now) continue;
      const at40 = bestCombo(dex, p, { multOf, onlyChargedType: t, level: 40, ivs: m.ivs, shadow: m.shadow })!;
      rows.push({ m, p, now, at40, pctNow: now.er / best, pct40: at40.er / best });
    }
    byType[t] = rows.sort((a, b) => b.pctNow - a.pctNow).slice(0, 6);
  }
  const seen = new Set<string>(), upgrades: Analysis['upgrades'] = [];
  for (const t of TYPES) for (const r of byType[t]) {
    const k = r.m.name + r.m.cp + r.m.ivs.join();
    if (r.m.level < 39 && r.pct40 >= 0.75 && r.pct40 - r.pctNow > 0.06 && !seen.has(k)) { seen.add(k); upgrades.push({ type: t, ...r }); }
  }
  upgrades.sort((a, b) => b.pct40 - a.pct40);
  return { byType, upgrades: upgrades.slice(0, 15), owned: new Set(mine.map(x => x.p.id)), matched: mine.length, total: mons.length };
}
