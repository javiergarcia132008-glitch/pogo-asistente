import { describe, expect, it } from 'vitest';
import { eventInfo, bossEntry, type Ctx } from './advice';
import { allTops, bestCombo, cpm, rankByType, rankVsBoss, simulate } from './battle';
import { coinCalc, monthPlan } from './budget';
import { analyzeCollection, matchDex, parseCSV, parsePokeGenie } from './collection';
import { parseWhen, rel, toEv, weekLabel } from './dates';
import { dex } from './fixtures';
import type { Ev } from './model';
import { planPasses, raidWindows, shinyChance, targetFor, type PassBoss } from './passes';
import { baseName, quickList, quickMons } from './search';
import { SE, eff, weaknesses } from './types';
import { addPoint, forecast, levelFromXP, totalXP, XP_TOTAL } from './xp';

describe('tabla de tipos', () => {
  it('multiplica efectividades y acepta minúsculas', () => {
    expect(eff('Fighting', ['Normal'])).toBe(SE);
    expect(eff('fighting', ['rock', 'steel'])).toBeCloseTo(2.56);
    expect(eff('Ground', ['Flying'])).toBe(0.390625);
    expect(eff('Normal', ['Normal'])).toBe(1);
  });
  it('ordena las debilidades de mayor a menor', () => {
    const w = weaknesses(['Rock', 'Steel']);
    expect(w[0]).toEqual({ type: 'Fighting', mult: expect.closeTo(2.56) });
    expect(w.map(x => x.type)).toContain('Ground');
  });
});

describe('combate', () => {
  it('CPM de niveles enteros e intermedios', () => {
    expect(cpm(40)).toBeCloseTo(0.7903);
    expect(cpm(40.5)).toBeGreaterThan(cpm(40));
    expect(cpm(40.5)).toBeLessThan(cpm(41));
    expect(cpm(99)).toBe(cpm(51));
  });
  it('el DPS nunca baja del de solo ataques rápidos', () => {
    const fm = { name: 'a', type: 'Normal', power: 5, duration: 500, energy_delta: 5 };
    const cm = { name: 'b', type: 'Normal', power: 50, duration: 1900, energy_delta: -33 };
    const r = simulate(200, 150, 150, fm, cm, 1, 1);
    expect(r.dps).toBeGreaterThanOrEqual((0.5 * 5 * (200 / 180) + 0.5) / 0.5);
    expect(r.er).toBeCloseTo(Math.pow(r.dps ** 3 * r.tdo, 0.25));
  });
  it('buildDex quita no lanzados y formas cosméticas', () => {
    const d = dex();
    expect(d.list.map(p => p.label)).toEqual(['Machamp', 'Rhyperior', 'Snorlax', 'Mewtwo']);
    expect(d.list.find(p => p.name === 'Mewtwo')!.legendary).toBe(true);
  });
  it('Oscuro pega más fuerte que normal', () => {
    const d = dex(), m = d.list[0];
    const n = bestCombo(d, m, { multOf: () => 1 })!, s = bestCombo(d, m, { multOf: () => 1, shadow: true })!;
    expect(s.dps).toBeGreaterThan(n.dps);
  });
  it('ranking por tipo y contra jefe', () => {
    const d = dex();
    const fight = rankByType(d, 'Fighting');
    expect(fight.every((x, i) => i === 0 || fight[i - 1].er >= x.er)).toBe(true);
    expect(fight[0].label).toBe('Shadow Machamp');
    expect(fight.every(x => x.cType === 'Fighting')).toBe(true);
    const vsSnorlax = rankVsBoss(d, ['normal']);
    expect(vsSnorlax.length).toBeGreaterThan(0);
    expect(vsSnorlax.every(x => eff(x.cType, ['normal']) > 1)).toBe(true);
    expect(vsSnorlax.some(x => x.label === 'Shadow Machamp')).toBe(true);
  });
});

describe('CSV de Poke Genie', () => {
  const csv = '﻿Index;Name;Form;Pokemon Number;CP;Atk IV;Def IV;Sta IV;Level Max;Shadow/Purified;Lucky\n1;Machamp;;68;3000;15;14;13;40;1;1\n2;"Rhyperior";;464;2500;10;10;10;30,5;0;0\n';
  it('detecta ; y comillas', () => {
    expect(parseCSV('a,"b,""c"""\n1,2')).toEqual([['a', 'b,"c"'], ['1', '2']]);
  });
  it('lee columnas, nivel decimal con coma y oscuro', () => {
    const mons = parsePokeGenie(csv);
    expect(mons).toHaveLength(2);
    expect(mons[0]).toMatchObject({ name: 'Machamp', ivs: [15, 14, 13], level: 40, shadow: true, lucky: true });
    expect(mons[1].level).toBe(30.5);
  });
  it('avisa si no es de Poke Genie', () => {
    expect(() => parsePokeGenie('foo,bar\n1,2')).toThrow(/Poke Genie/);
  });
  it('analiza la colección y propone qué subir', () => {
    const d = dex(), tops = allTops(d);
    const mons = parsePokeGenie(csv);
    expect(matchDex(d, mons[0])!.name).toBe('Machamp');
    const an = analyzeCollection(d, mons, tops);
    expect(an.matched).toBe(2);
    expect(an.owned.has(68)).toBe(true);
    expect(an.byType.Rock[0].p.name).toBe('Rhyperior');
    expect(an.upgrades.some(u => u.p.name === 'Rhyperior')).toBe(true);
  });
});

describe('fechas', () => {
  it('sin Z es hora local, con Z es UTC', () => {
    expect(parseWhen('2026-12-16T18:00:00.000')!.getHours()).toBe(18);
    expect(parseWhen('2026-12-16T18:00:00.000Z')!.toISOString()).toBe('2026-12-16T18:00:00.000Z');
    expect(parseWhen(null)).toBeNull();
  });
  it('texto relativo', () => {
    const now = new Date(2026, 11, 15, 12);
    expect(rel({ s: new Date(2026, 11, 15, 14), e: null }, now)).toBe('Empieza en 2 h');
    expect(rel({ s: new Date(2026, 11, 15, 10), e: new Date(2026, 11, 15, 12, 30) }, now)).toBe('Termina en 30 min');
    expect(weekLabel(new Date(2026, 11, 17), now)).toBe('Esta semana');
    expect(weekLabel(new Date(2026, 11, 22), now)).toBe('La semana que viene');
  });
});

describe('nivel', () => {
  it('XP total y nivel', () => {
    expect(totalXP(41, 100)).toBe(4473100);
    expect(levelFromXP(XP_TOTAL[50] + 1)).toBe(50);
    expect(levelFromXP(203353000)).toBe(80);
  });
  it('previsión con ritmo', () => {
    const t0 = Date.UTC(2026, 11, 1);
    const hist = addPoint(addPoint([], 4473000, t0), 4573000, t0 + 10 * 86400000);
    const f = forecast({ level: 41, into: 100000, hist });
    expect(f.rate).toBeCloseTo(10000);
    expect(f.goals[0].level).toBe(45);
    expect(f.goals.at(-1)!.level).toBe(80);
    expect(f.goals[0].days).toBeCloseTo((XP_TOTAL[45] - 4573000) / 10000);
  });
  it('corregir a la baja limpia el historial', () => {
    const h = addPoint([{ t: 1, xp: 100 }, { t: 2, xp: 200 }], 150, 3);
    expect(h.map(p => p.xp)).toEqual([100, 150]);
  });
});

describe('plan de pases', () => {
  const start = new Date(2026, 11, 15, 9);
  const boss = (name: string, score: number, fromDay: number, toDay: number): PassBoss => ({
    key: name, name, score, canBeShiny: true, fiveStar: true,
    from: new Date(2026, 11, 15 + fromDay, 6), to: new Date(2026, 11, 15 + toDay, 22),
  });
  const base = { start, days: 7, hostFree: 1, premium: 0, premiumPerDay: 0, remote: 0, coins: 0, coinsPerDay: 0, remoteLimit: 10 };

  it('objetivos por prioridad y probabilidad shiny', () => {
    expect(targetFor(1)).toBe(0);
    expect(targetFor(4)).toBe(10);
    expect(shinyChance(20)).toBeCloseTo(1 - 0.95 ** 20);
  });
  it('el pase gratis va como anfitrión al jefe de más prioridad', () => {
    const p = planPasses({ ...base, bosses: [boss('Bajo', 2, 0, 6), boss('Alto', 4, 0, 6)] });
    const alto = p.bosses.find(b => b.boss.name === 'Alto')!;
    expect(alto.host).toBe(7);
    expect(p.bosses.find(b => b.boss.name === 'Bajo')!.host).toBe(0);
  });
  it('compra packs de remotos con monedas y respeta el límite diario', () => {
    const p = planPasses({ ...base, hostFree: 0, coins: 1050, remoteLimit: 2, bosses: [boss('Alto', 4, 0, 6)] });
    expect(p.remoteBought).toBe(6);
    expect(p.coinsLeft).toBe(0);
    expect(p.days[0].items[0]).toMatchObject({ kind: 'remote', n: 2 });
  });
  it('no propone hoy un jefe al que le quedan menos de 30 min', () => {
    const late = { ...boss('Ya se va', 4, 0, 0), to: new Date(+start + 10 * 60_000) };
    const p = planPasses({ ...base, bosses: [late] });
    expect(p.bosses[0].host).toBe(0);
  });
  it('no planifica jefes antes de que empiecen ni pases de más', () => {
    const p = planPasses({ ...base, premium: 5, premiumPerDay: 3, bosses: [boss('Luego', 3, 3, 6)] });
    expect(p.days[0].date.getDate()).toBe(18);
    const b = p.bosses[0];
    expect(b.host + b.premium + b.remote).toBe(6);
    expect(p.freeUnused).toBe(5); // días 15–17 sin jefe y 20–21 con el objetivo ya cubierto
  });
});

describe('ventanas de jefes', () => {
  it('un jefe actual que se va con su evento no se planifica para días siguientes', () => {
    const d = dex();
    const ctx: Ctx = { dex: d, tops: allTops(d), owned: null, now: new Date(2026, 11, 15, 21, 50) };
    const evs = [toEv({ eventID: 'a', name: 'Machamp raids', eventType: 'raid-battles', start: '2026-12-09T06:00:00.000', end: '2026-12-15T22:00:00.000', extraData: { raidbattles: { bosses: [{ name: 'Machamp' }] } } }),
      toEv({ eventID: 'b', name: 'Mewtwo raids', eventType: 'raid-battles', start: '2026-12-16T06:00:00.000', end: '2026-12-22T22:00:00.000', extraData: { raidbattles: { bosses: [{ name: 'Mewtwo' }] } } })];
    const raids = [{ name: 'Machamp', tier: '5-Star Raids', types: [{ name: 'fighting' }] }, { name: 'Snorlax', tier: '5-Star Raids', types: [{ name: 'normal' }] }];
    const w = raidWindows(ctx, evs, raids);
    expect(w.map(b => b.name).sort()).toEqual(['Mewtwo', 'Snorlax']);
    expect(w.find(b => b.name === 'Mewtwo')!.from.getDate()).toBe(16);
  });
});

describe('consejos de eventos', () => {
  const d = dex();
  const ctx: Ctx = { dex: d, tops: allTops(d), owned: null, now: new Date(2026, 11, 15, 12) };
  const ev = (o: Partial<Ev>): Ev => toEv({ eventID: 'x', name: 'X', eventType: 'event', start: '2026-12-20T10:00:00.000', end: '2026-12-20T17:00:00.000', ...o });

  it('el Día de incursiones del Mewtwo Acorazado no promete shiny', () => {
    const i = eventInfo(ctx, ev({ eventType: 'raid-day', name: 'Armored Mewtwo Raid Day' }));
    expect(i.score).toBe(2);
    expect(i.tips[0]).toMatch(/no puede salir shiny/);
  });
  it('el Día de incursiones normal es imprescindible y tiene en cuenta al anfitrión', () => {
    const i = eventInfo(ctx, ev({ eventType: 'raid-day', name: 'Shadow Entei Raid Day' }));
    expect(i.score).toBe(3);
    expect(i.tips.join(' ')).toMatch(/anfitrión/);
  });
  it('un evento terminado puntúa 0 y la Liga no es prioridad', () => {
    expect(eventInfo(ctx, ev({ eventType: 'community-day', end: '2026-12-01T17:00:00.000' })).score).toBe(0);
    expect(eventInfo(ctx, ev({ eventType: 'go-battle-league' })).score).toBe(0);
  });
  it('reconoce jefes Oscuros y con forma', () => {
    expect(bossEntry(d, 'Shadow Machamp')).toMatchObject({ shadow: true, p: { name: 'Machamp' } });
    expect(bossEntry(d, 'Mewtwo (Normal)')!.p.name).toBe('Mewtwo');
  });
  it('un jefe que no tienes sube de prioridad', () => {
    const raid = ev({ eventType: 'raid-battles', name: 'Snorlax in raids', extraData: { raidbattles: { bosses: [{ name: 'Snorlax', canBeShiny: true }] } } });
    const sin = eventInfo(ctx, raid).score;
    const con = eventInfo({ ...ctx, owned: new Set([68]) }, raid).score;
    expect(con).toBeGreaterThanOrEqual(sin);
  });
});

describe('lista rápida y gasto', () => {
  it('lista rápida sin repetidos y a colección', () => {
    const d = dex(), q = quickList(allTops(d));
    expect(new Set(q.map(x => x.label)).size).toBe(q.length);
    const mons = quickMons(q, { [q[0].label]: 40 });
    expect(mons).toHaveLength(1);
    expect(mons[0]).toMatchObject({ level: 40, quick: true });
  });
  it('nombre base', () => {
    expect(baseName('Shadow Alolan Raichu (Normal)')).toBe('raichu');
    expect(baseName('Mega Charizard Y')).toBe('charizard');
  });
  it('calculadora de monedas', () => {
    expect(coinCalc(1300)).toEqual({ packs: 2, passes: 7, single: 1, left: 55 });
  });
  it('plan del mes de incursiones con Día de incursiones', () => {
    const now = new Date(2026, 11, 15);
    const evs = [toEv({ eventID: 'r', name: 'Shadow Entei Raid Day', eventType: 'raid-day', start: '2027-01-10T14:00:00.000', end: '2027-01-10T17:00:00.000' })];
    const p = monthPlan('raids', 10, evs, now);
    expect(p.join(' ')).toMatch(/ticket/);
    expect(monthPlan('pase', 0, [], now).at(-1)).toMatch(/límite/);
  });
});
