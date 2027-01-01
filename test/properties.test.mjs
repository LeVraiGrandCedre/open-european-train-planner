// Tests par propriétés : au lieu d'exemples choisis, chaque règle est vérifiée sur des milliers de cas tirés au hasard.
// En cas d'échec, fast-check réduit au plus petit contre-exemple. Lancer : npm i && npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fc from 'fast-check';
import * as calc from '../public/calc.js';
import * as carbone from '../public/carbone.js';
import { onPlan } from '../public/gare.js';
import { unzip } from '../public/zip.js';
import { local, thin, latest, trainCard, STATION, bestStop, placeList } from '../src/routes.js';
import { fields, matchTrip } from '../src/live.js';
import { leaveNotes, resNotes, plan, eve, clock, legsToTrace } from '../src/notify.js';
import { daily, zoneOf } from '../src/weather.js';
import { seal, goodEndpoint } from '../src/push.js';
import { sane, rates } from '../src/costs.js';
import * as store from '../src/store.js';

const RUNS = Number(process.env.RUNS || 3000), MIN = 60000;
const check = (prop, n = RUNS) => fc.assert(prop, { numRuns: n });
const close = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

// ================================================= dépenses
const cost = fc.record({ chf: fc.integer({ min: -1_000_000, max: 5_000_000 }).map((n) => n / 100), payer: fc.constantFrom('owner', 'partner'), split: fc.constantFrom('both', 'owner', 'partner') });
const costs = fc.array(cost, { maxLength: 60 });
import { gareOf, quayKeys, GARES } from '../public/gare.js';
import { londonLines, otherLines, inLondon } from '../src/metro.js';
import { unpack, shots, pick, run } from '../src/trains.js';
import { existsSync, readFileSync } from 'node:fs';
test('dépenses : ce que l’un doit est exactement ce que l’autre attend', () => check(fc.property(costs, (c) => { assert.equal(calc.balance(c, 'owner') + calc.balance(c, 'partner'), 0); })));
test('dépenses : l’ordre de saisie ne change rien', () => check(fc.property(costs, (c) => { assert.equal(calc.balance(c, 'owner'), calc.balance([...c].reverse(), 'owner')); })));
test('dépenses : régler le solde remet à zéro', () => check(fc.property(costs, (c) => {
  const s = calc.balance(c, 'owner'); if (!s) return;
  const pay = { chf: Math.abs(s), payer: s > 0 ? 'partner' : 'owner', split: s > 0 ? 'owner' : 'partner' };
  assert.equal(calc.balance([...c, pay], 'owner'), 0);
})));
test('dépenses : solde identique à un calcul exact en entiers, au demi-centime près', () => check(fc.property(costs, (c) => {
  let paid = 0n, owed = 0n; for (const x of c) { const n = BigInt(Math.round(x.chf * 100)) * 2n; if (x.payer === 'owner') paid += n; owed += x.split === 'both' ? n / 2n : x.split === 'owner' ? n : 0n; }
  close(calc.balance(c, 'owner'), Number(paid - owed) / 200, 0.0050001);
})));
test('dépenses : une dépense payée pour soi ne change pas le solde', () => check(fc.property(costs, cost, (c, x) => { assert.equal(calc.balance([...c, { ...x, split: x.payer }], 'owner'), calc.balance(c, 'owner')); })));
test('montants : affichage puis relecture redonnent le même nombre', () => check(fc.property(fc.integer({ min: 0, max: 1e9 }), (n) => { assert.equal(calc.parseAmount(calc.chf(n / 100)), n / 100); assert.equal(calc.parseAmount(calc.chf(n / 100).replace('.', ',')), n / 100); })));

const day = fc.integer({ min: 0, max: 90 }).map((n) => calc.plus('2026-10-18', n));
const full = fc.tuple(cost, day, fc.constantFrom(...calc.CATS, 'versement', null)).map(([c, d, cat]) => ({ ...c, day: d, cat, title: 'x' }));
test('dépenses : les deux parts font exactement le total, versements exclus', () => check(fc.property(fc.array(full, { maxLength: 60 }), (l) => {
  const a = calc.shares(l, 'owner'), b = calc.shares(l, 'partner'); assert.equal(a.total, b.total); assert.equal(calc.cents(a.mine) + calc.cents(b.mine), calc.cents(a.total)); assert.equal(a.other, b.mine);
  assert.deepEqual(calc.shares(l.filter((c) => c.cat !== 'versement'), 'partner'), b);
})));
test('dépenses : payé moins part vaut le solde, au centime près', () => check(fc.property(fc.array(full.filter((c) => c.cat !== 'versement'), { maxLength: 60 }), fc.constantFrom('owner', 'partner'), (l, w) => {
  const paid = l.filter((c) => c.payer === w).reduce((n, c) => n + calc.cents(c.chf), 0); assert.ok(Math.abs(paid - calc.cents(calc.shares(l, w).mine) - calc.cents(calc.balance(l, w))) <= 1);
})));
test('dépenses : la part se recompose, et le solde en sort au centime exact', () => check(fc.property(fc.array(full.filter((c) => c.cat !== 'versement' || (c.split !== 'both' && c.split !== c.payer)), { maxLength: 60 }), fc.constantFrom('owner', 'partner'), (l, w) => {
  const x = calc.sharesOf(l, w), o = calc.sharesOf(l, w === 'partner' ? 'owner' : 'partner'), c = calc.cents;
  assert.equal(c(x.half) + c(x.alone), c(x.mine)); assert.equal(c(x.half) + c(o.half), c(x.common)); assert.equal(c(x.common) + c(x.alone) + c(o.alone), c(calc.shares(l, w).total));
  assert.equal(c(x.paid) + c(x.sent) - c(x.got) - c(x.mine), c(calc.balance(l, w)));
})));
test('remboursement : tout rendre, même en plusieurs fois, ramène le solde et le total au départ', () => check(fc.property(fc.integer({ min: 2, max: 500_000 }), fc.integer({ min: 500, max: 1500 }), fc.constantFrom('owner', 'partner'), fc.constantFrom('both', 'owner', 'partner'), fc.array(fc.integer({ min: 1, max: 99 }), { maxLength: 5 }), (n, rate, payer, split, cuts) => {
  const c = { id: 'c1', title: 'x', cat: 'repas', amount: n / 100, chf: Math.max(1, Math.round((n * rate) / 1000)) / 100, currency: 'GBP', payer, split }, l = [c];
  const give = (amount) => { const left = calc.refundable(c, l); l.push({ ...c, id: `c1-r${l.length}`, amount: -amount, chf: -(amount === left.amount ? left.chf : Math.min(left.chf, calc.cents((amount * c.chf) / c.amount) / 100)) }); };
  for (const q of cuts) { const { amount } = calc.refundable(c, l), a = Math.floor((calc.cents(amount) * q) / 100) / 100; if (a > 0 && a < amount) give(a); }
  give(calc.refundable(c, l).amount);
  assert.deepEqual(calc.refundable(c, l), { amount: 0, chf: 0 }); assert.equal(calc.balance(l, 'owner'), 0); assert.equal(calc.shares(l, 'partner').total, 0); assert.equal(calc.shares(l, 'partner').mine || 0, 0);
})));
test('remboursement : un achat au nom voisin n’est jamais touché, et le cours suit le signe', () => {
  const l = [{ id: 'c1', amount: 5, chf: 5 }, { id: 'c12', amount: 9, chf: 9 }, { id: 'c12-r1', amount: -4, chf: -4 }];
  assert.equal(calc.refundable(l[0], l).amount, 5); assert.equal(calc.refundable(l[1], l).amount, 5);
  assert.equal(calc.keptChf({ currency: 'GBP', amount: -88, chf: 97.26 }, { currency: 'GBP', amount: 88, chf: 97.26 }), -97.26); assert.equal(calc.keptChf({ currency: 'GBP', amount: -5, chf: -5.5, fixed: true }), -5.5);
});
test('jours de pass : le retour passe avant le bonus', () => {
  const T = (id, a, o) => ({ id, type: 'train', day: a.slice(0, 10), start: `${a}+00:00`, ...o }), items = [T('a', '2030-05-01T08:00'), T('n', '2030-05-01T22:00', { stop: '2030-05-02T08:00+00:00' }), T('b', '2030-05-02T12:00'), T('c', '2030-05-03T08:00'), T('d', '2030-05-05T08:00')], at = Date.parse('2030-05-02T09:00Z');
  const p = calc.passPlan(items, { days: 4, bonus: ['2030-05-02'] }, at); assert.deepEqual([p.used, p.must, p.bonus, p.free, p.home, p.planned], [1, 2, 1, 0, true, 4]);
  const q = calc.passPlan(items, { days: 3, bonus: ['2030-05-02'] }, at); assert.deepEqual([q.home, q.free, q.list[1].ok], [true, -1, false]);
  assert.equal(calc.passPlan(items, { days: 3, bonus: ['2030-05-02'] }, Date.parse('2030-05-02T13:00Z')).home, false);
  assert.equal(calc.passPlan(items.map((i) => (i.id === 'b' ? { ...i, pass: false } : i)), { days: 3 }, at).free, 0); assert.equal(calc.passPlan([], null, at).planned, 0);
  check(fc.property(fc.array(fc.record({ d: fc.integer({ min: 1, max: 28 }), b: fc.boolean() }), { maxLength: 12 }), fc.integer({ min: 0, max: 15 }), fc.integer({ min: 1, max: 28 }), (l, n, t) => {
    const D = (x) => `2030-06-${String(x).padStart(2, '0')}`, r = calc.passPlan(l.map((x, k) => T(`x${k}`, `${D(x.d)}T10:00`)), { days: n, bonus: l.filter((x) => x.b).map((x) => D(x.d)) }, Date.parse(`${D(t)}T12:00Z`));
    assert.equal(r.used + r.must + r.bonus, new Set(l.map((x) => x.d)).size); assert.equal(r.free, n - r.planned); assert.equal(r.home, r.used + r.must <= n);
  }));
});
test('boussole : plus court chemin, iPhone et Android', () => {
  check(fc.property(fc.integer({ min: -720, max: 720 }), fc.integer({ min: 0, max: 359 }), (a, b) => { const t = calc.turn(a, b); assert.ok(t >= -180 && t < 180); assert.equal((((t + b - a) % 360) + 360) % 360, 0); }));
  assert.equal(calc.turn(10, 350), 20); assert.equal(calc.turnText(calc.turn(10, 350)), 'Un peu à droite'); assert.equal(calc.turnText(-90), 'À gauche'); assert.equal(calc.turnText(-170), 'Derrière toi');
  assert.equal(calc.headingOf({ webkitCompassHeading: 90, webkitCompassAccuracy: 10 }, 270), 0); assert.equal(calc.headingOf({ webkitCompassHeading: 90, webkitCompassAccuracy: -1 }), null); assert.equal(calc.headingOf({ absolute: true, alpha: 270 }), 90); assert.equal(calc.headingOf({ absolute: false, alpha: 270 }), null);
});
test('réserver avec un pass : la bonne règle par compagnie, rien d’inventé pour les autres', () => {
  const of = (operator, line = '') => calc.seatRule({ operator, line, from: 'London', to: 'Paris' });
  for (const [op, line, need, by] of [['Avanti West Coast', 'Avanti', 'opt', 'gwr'], ['LNER', '', 'opt', 'lner'], ['London North Eastern Railway', '', 'opt', 'lner'], ['Great Western Railway', '', 'opt', 'gwr'], ['DB Fernverkehr AG', 'ICE 71', 'opt', 'db'], ['TGV Lyria 9775', '', 'must', 'pass'], ['SNCF', 'TGV INOUI 6607', 'must', 'pass'], ['SNCF', 'OUIGO Train Classique', 'must', 'pass'], ['Eurostar', '9008', 'must', 'pass'], ['Trenitalia', 'Frecciarossa 9311', 'must', 'pass'], ['ÖBB', 'RJX 162', 'opt', 'obb'], ['SJ', 'X2000 530', 'must', 'sj'], ['ÖBB', 'Nightjet 467', 'must', 'pass'], ['PKP Intercity', 'EIP 1300', 'must', 'pkp']]) { const r = of(op, line); assert.deepEqual([r?.need, r?.by?.key], [need, by], op + line); }
  for (const op of ['ScotRail', 'SBB CFF', 'Nederlandse Spoorwegen', 'TER']) assert.deepEqual([of(op).need, of(op).by], ['no', null], op);
  for (const op of ['', 'Compagnie inconnue', 'Slave', 'Navette']) assert.equal(of(op), null, op);
  assert.equal(calc.seatPrice(of('Avanti West Coast')), 'Gratuit'); assert.equal(calc.seatPrice(of('TGV Lyria'), 'first'), '39 €'); assert.equal(calc.seatPrice(of('DB Fernverkehr')), '5,50 €'); assert.equal(calc.seatPrice(of('SNCF', 'TGV 1')), '10 à 20 €'); assert.equal(calc.seatPrice(of('ÖBB', 'Nightjet')), null);
  for (const op of ['Avanti West Coast', 'LNER', 'TGV', 'DB Fernverkehr', 'Comboios de Portugal']) { const { by } = of(op); assert.ok(by.steps.length && (by.url === null || by.url.startsWith('https://')), op); }
});
test('moments du voyage : toujours un seul, dans l’ordre, et les limites sont nettes', () => {
  const M = 60e3, S = Date.parse('2027-02-03T12:36Z'), E = S + 275 * M, at = (m, more) => calc.phaseOf({ now: S + m * M, start: S, stop: E, ...more });
  assert.deepEqual([-300, -181, -180, -21, -20, -11, -10, -1, 0, 100, 262, 263, 274, 275].map((m) => at(m)), ['later', 'later', 'leave', 'leave', 'station', 'station', 'board', 'board', 'ride', 'ride', 'ride', 'arrive', 'arrive', 'done']);
  assert.equal(at(-60, { km: 0.1 }), 'station'); assert.equal(at(-5, { km: 3 }), 'leave', 'encore loin : on ne dit pas « au départ »'); assert.equal(at(-300, { km: 0.1 }), 'later'); assert.equal(at(-5, { off: true }), 'off'); assert.equal(at(50, { off: true }), 'off');
  const swaps = [{ arr: S + 80 * M, dep: S + 95 * M }]; assert.deepEqual([67, 68, 80, 94, 95, 264].map((m) => at(m, { swaps })), ['ride', 'swap', 'swap', 'swap', 'ride', 'arrive']);
  assert.equal(at(97, { swaps: [{ arr: S + 100 * M, dep: S + 95 * M }] }), 'swap', 'correspondance manquée : on reste au changement');
  const order = ['later', 'leave', 'station', 'board', 'ride', 'arrive', 'done'];
  check(fc.property(fc.integer({ min: -2000, max: 400 }), fc.integer({ min: 0, max: 300 }), (m, d) => order.indexOf(at(m)) <= order.indexOf(at(m + d))));
});
test('confirmation collée : voiture et place retrouvées, dans l’ordre des personnes', () => {
  const r = (s) => calc.readSeats(s).map((x) => `${x.coach}/${x.seat}`);
  assert.deepEqual(r('Coach C, Seat 24'), ['C/24']); assert.deepEqual(r('Coach C Seats 24 and 25'), ['C/24', 'C/25']); assert.deepEqual(r('Coach: K\nSeat: 12A\nCoach: K\nSeat: 13A'), ['K/12A', 'K/13A']);
  assert.deepEqual(r('Voiture 11, place 47'), ['11/47']); assert.deepEqual(r('Voiture 11, places 47 et 48'), ['11/47', '11/48']); assert.deepEqual(r('Wagen 7, Plätze 32, 34'), ['7/32', '7/34']); assert.deepEqual(r('Carrozza 3 Posto 5D'), ['3/5D']);
  assert.deepEqual(r('London Euston (EUS)\nFirst Class Coach: K\nSeat(s): 16 (Table, Window, Near Luggage, Forward)\n17 (Table, Aisle, Near Luggage, Forward)'), ['K/16', 'K/17']);
  assert.deepEqual(r('Seat 24, Coach C'), ['C/24']); assert.deepEqual(r('Carlisle 12:36, 2 adults, Preston 13:47'), []); assert.deepEqual(r(''), []);
});
test('place hors ČD : aucun rappel d’annulation', () => { const item = { id: 'a', start: '2027-02-04T12:00+00:00', stop: '2027-02-04T14:00+00:00', res: [{ id: 'r', role: 'seat', leg: 0, train: 'Avanti', start: '2027-02-04T12:00+00:00', free: false }] }; assert.deepEqual(resNotes(item, { cancelled: true }, Date.parse('2027-02-04T10:00Z')), []); });
test('écran britannique : retard, minuit, suppression, classes', () => {
  const B = (o) => britishRow({ trainServices: [{ std: '23:58', etd: 'On time', ...o }] }, '23:58');
  assert.equal(B().depDelay, 0); assert.equal(B({ etd: '00:07' }).depDelay, 9); assert.equal(B({ etd: 'Delayed' }).depDelay, null); assert.equal(B({ etd: 'Cancelled' }).cancelled, true); assert.equal(B({ length: 6 }).count, 6); assert.equal(B().count, null);
  const r = B({ formation: { coaches: [{ number: 'A', coachClass: 'First' }, { number: 'B', coachClass: 'Mixed' }, { number: 'C', coachClass: 'Standard' }] } });
  assert.equal(r.count, 3); assert.equal(calc.classLine(r.cars), '1re : voitures A, B · 2e : voitures B, C'); assert.equal(britishRow({}, '10:00'), null);
});
test('dépenses : le groupement ne perd rien, et la somme des groupes fait le total', () => check(fc.property(fc.array(full, { maxLength: 60 }), day, (l, t) => {
  const g = calc.costGroups(l, t, '2026-12-08'); assert.equal(g.flatMap((x) => x.list).length, l.length); assert.equal(new Set(g.map((x) => x.key)).size, g.length);
  assert.equal(g.reduce((n, x) => n + calc.cents(x.sum), 0), calc.cents(calc.shares(l, 'partner').total)); const d = g.map((x) => x.key).filter((k) => k.length === 10); assert.deepEqual(d, [...d].sort().reverse());
})));
test('cours : corriger une dépense garde son cours, un montant débité saisi à la main prime', () => check(fc.property(cost, fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 1, max: 1e6 }), (x, a, b) => {
  const c = { chf: Math.abs(x.chf) || 1 }, old = { amount: a / 100, currency: 'GBP', day: '2027-02-08', chf: c.chf, fixed: 0 }, next = { ...old, chf: undefined, fixed: false };
  assert.equal(calc.keptChf(next, old), old.chf); close(calc.keptChf({ ...next, amount: b / 100 }, old), (b * old.chf) / a, 0.0051 + 1e-9 * b * old.chf / a);
  assert.equal(calc.keptChf({ ...next, day: '2026-12-09' }, old), null); assert.equal(calc.keptChf({ ...next, currency: 'EUR' }, old), null); assert.equal(calc.keptChf(next, { ...old, fixed: 1 }), null);
  assert.equal(calc.keptChf({ ...next, chf: b / 100, fixed: true }, old), b / 100); assert.equal(calc.keptChf({ ...next, currency: 'CHF' }, old), a / 100);
})));
test('cours : une valeur aberrante est toujours écartée', () => check(fc.property(fc.double({ min: 0.5, max: 2, noNaN: true }), fc.double({ min: -0.5, max: 0.5, noNaN: true }), (r, e) => { if (Math.abs(Math.abs(e) - 0.04) < 1e-6) return; assert.equal(sane({ GBP: r * (1 + e), EUR: r }, { GBP: r, EUR: r }), Math.abs(e) < 0.04); for (const x of [NaN, 0, -1, Infinity, undefined]) assert.equal(sane({ GBP: x, EUR: 1 }, null), false); })));
test('catégories : intitulés courants bien classés, et toujours une catégorie valable', () => {
  for (const [t, k] of Object.entries({ 'Pass Interrail Ben': 'transport', 'Réservations Eurostar aller-retour': 'transport', 'Réservation Lyria Lausanne → Paris': 'transport', 'Caledonian Sleeper': 'transport', 'Hotel Central, Lyon': 'logement', 'Chambre à Milan (2 nuits)': 'logement', 'Auberge de Vienne (2 nuits)': 'logement', Pub: 'repas', 'Fish and chips': 'repas', Café: 'repas', 'Thé': 'repas', 'Tesco sandwich': 'courses', Supermarché: 'courses', 'Entrée château': 'sorties', 'Billets musée': 'sorties', Métro: 'transport', Parapluie: 'divers', Theatre: 'sorties', Parapente: 'divers' })) assert.equal(calc.guess(t), k, t);
  check(fc.property(fc.string(), (t) => { assert.ok(calc.CATS.includes(calc.guess(t))); }));
});

// ================================================= heures
const time = fc.tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 })).map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
const delta = fc.integer({ min: -5000, max: 5000 });
test('heures : décaler de a puis de b vaut décaler de a+b, et l’inverse annule', () => check(fc.property(time, delta, delta, (t, a, b) => { assert.equal(calc.shift(calc.shift(t, a), b), calc.shift(t, a + b)); assert.equal(calc.shift(calc.shift(t, a), -a), t); assert.match(calc.shift(t, a), /^([01]\d|2[0-3]):[0-5]\d$/); })));
test('heures : téléphone et serveur calculent pareil', () => check(fc.property(time, delta, (t, a) => { assert.equal(clock(`2026-12-08T${t}+01:00`, a), calc.shift(t, a)); })));
const instant = fc.integer({ min: Date.UTC(2024, 0, 1) / MIN, max: Date.UTC(2030, 0, 1) / MIN }).map((m) => m * MIN), zone = fc.constantFrom('Europe/London', 'Europe/Paris', 'Europe/Zurich', 'Europe/Dublin');
test('fuseaux : l’heure locale écrite désigne toujours le même instant, été comme hiver', () => check(fc.property(instant, zone, (t, z) => { assert.equal(Date.parse(local(t, z)), t); })));
test('fuseaux : écart antisymétrique entre deux villes', () => check(fc.property(instant, zone, zone, (t, a, b) => { const x = calc.zoneGap(local(t, a), local(t, b)); assert.equal(x + calc.zoneGap(local(t, b), local(t, a)), 0); assert.ok(Math.abs(x) <= 60); })));
test('dates : plus(d, a) puis plus(b) vaut plus(a+b)', () => check(fc.property(fc.integer({ min: 0, max: 2000 }), fc.integer({ min: -400, max: 400 }), fc.integer({ min: -400, max: 400 }), (n, a, b) => { const d = calc.plus('2025-01-01', n); assert.equal(calc.plus(calc.plus(d, a), b), calc.plus(d, a + b)); })));

// ================================================= programme
const item = fc.record({ n: fc.integer({ min: 0, max: 8 }), at: fc.option(fc.integer({ min: 0, max: 1439 })), dur: fc.integer({ min: 5, max: 1400 }), nights: fc.integer({ min: 1, max: 4 }), type: fc.constantFrom('train', 'walk', 'hotel', 'note', 'plan') }).map((x) => {
  const day = calc.plus('2026-12-08', x.n), start = x.at == null && x.type !== 'hotel' && x.type !== 'train' ? undefined : local(Date.parse(`${day}T00:00+01:00`) + (x.at ?? 900) * MIN, 'Europe/Paris');
  return { day, type: x.type, title: 'x', start, stop: start && local(Date.parse(start) + (x.type === 'hotel' ? x.nights * 1440 : x.type === 'train' ? x.dur : Math.min(x.dur, 1439 - (x.at ?? 900))) * MIN, 'Europe/Paris') };
});
const trip = fc.array(item, { maxLength: 25 }).map((l) => l.map((i, n) => ({ ...i, id: `i${n}` })));
test('programme : aucune étape perdue, aucune en double dans un même jour', () => check(fc.property(trip, (l) => {
  const days = calc.dayList(l), seen = new Set();
  for (const d of days) { const x = calc.onDay(l, d).map((i) => i.id); assert.equal(new Set(x).size, x.length); x.forEach((id) => seen.add(id)); }
  assert.equal(seen.size, l.length);
  assert.deepEqual(days, [...days].sort());
})));
test('programme : un hôtel apparaît chaque nuit du séjour, jamais le jour du départ, et toujours en dernier', () => check(fc.property(trip, (l) => {
  for (const h of l.filter((i) => i.type === 'hotel')) for (let d = h.day; d <= h.stop.slice(0, 10); d = calc.plus(d, 1)) assert.equal(calc.onDay(l, d).some((i) => i.id === h.id), d === h.day || d < h.stop.slice(0, 10));
  for (const d of calc.dayList(l)) { const t = calc.onDay(l, d).map((i) => i.type === 'hotel'); assert.deepEqual(t, [...t].sort((a, b) => a - b)); }
})));
test('programme : les heures d’un jour sont dans l’ordre', () => check(fc.property(trip, (l) => { for (const d of calc.dayList(l)) { const t = calc.onDay(l, d).filter((i) => i.day === d && i.start && i.type !== 'hotel').map((i) => +new Date(i.start)); assert.deepEqual(t, [...t].sort((a, b) => a - b)); } })));

// ================================================= distances et tracés
const point = fc.tuple(fc.double({ min: 45, max: 59, noNaN: true }), fc.double({ min: -8, max: 9, noNaN: true }));
const near = fc.tuple(point, fc.double({ min: -0.3, max: 0.3, noNaN: true }), fc.double({ min: -0.3, max: 0.3, noNaN: true })).map(([p, a, b]) => [p, [p[0] + a, p[1] + b]]);
const hav = ([a, b], [c, d]) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
test('distance : moins de 0,1 % d’écart avec la formule exacte sur la sphère, et symétrique', () => check(fc.property(near, ([a, b]) => { const k = calc.vector(a, b).km; close(k, hav(a, b), 1e-3 * hav(a, b) + 1e-6); close(k, calc.vector(b, a).km, 1e-9); })));
test('direction : l’aller et le retour sont opposés, et la flèche mène vers la cible', () => check(fc.property(near, ([a, b]) => {
  const { km, deg } = calc.vector(a, b); if (km < 0.01) return;
  assert.ok(deg >= 0 && deg <= 360); { const back = (deg - calc.vector(b, a).deg + 540) % 360; close(Math.min(back, 360 - back), 0, 1e-6); }
  const r = Math.PI / 180, step = km / 2 / 6371 / r, mid = [a[0] + step * Math.cos(deg * r), a[1] + step * Math.sin(deg * r) / Math.cos((a[0] + b[0]) / 2 * r)];
  assert.ok(hav(mid, b) < km * 0.51);
  assert.ok(calc.DIRS.includes(calc.dir(deg)));
})));
const encode = (pts, p) => { let o = '', la = 0, lo = 0; const put = (v) => { let n = v < 0 ? -2 * v - 1 : 2 * v; while (n >= 32) { o += String.fromCharCode((n % 32 | 32) + 63); n = Math.floor(n / 32); } o += String.fromCharCode(n + 63); }; for (const [a, b] of pts) { const x = Math.round(a * 10 ** p), y = Math.round(b * 10 ** p); put(x - la); put(y - lo); la = x; lo = y; } return o; };
test('tracés : coder puis décoder redonne les mêmes points', () => check(fc.property(fc.array(point, { maxLength: 40 }), fc.constantFrom(5, 6), (pts, p) => { const out = calc.decode(encode(pts, p), p); assert.equal(out.length, pts.length); out.forEach((q, n) => { close(q[0], pts[n][0], 0.51 * 10 ** -p + 1e-12); close(q[1], pts[n][1], 0.51 * 10 ** -p + 1e-12); }); })));
test('tracés : l’allègement garde les extrémités et ne s’écarte jamais de plus que la tolérance', () => check(fc.property(fc.array(point, { minLength: 2, maxLength: 60 }), fc.double({ min: 0.0001, max: 1, noNaN: true }), (pts, eps) => {
  const out = thin(pts, eps, 12);
  const dist = (p, a, b) => { const dx = b[1] - a[1], dy = b[0] - a[0], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[1] - a[1]) * dx + (p[0] - a[0]) * dy) / l)) : 0; return Math.hypot(p[1] - a[1] - u * dx, p[0] - a[0] - u * dy); };
  for (const [x, y] of [[out[0], pts[0]], [out.at(-1), pts.at(-1)]]) { close(x[0], y[0], 1e-9); close(x[1], y[1], 1e-9); }
  assert.ok(out.length <= pts.length);
  for (const p of pts) assert.ok(out.length < 2 || Math.min(...out.slice(1).map((b, n) => dist(p, out[n], b))) <= eps + 1e-9);
})));

// ================================================= notifications, minute par minute
const legs = fc.record({ type: fc.constantFrom('ch', 'uk', 'es', 'ti'), night: fc.boolean(), dur: fc.integer({ min: 20, max: 800 }), late: fc.array(fc.integer({ min: 0, max: 90 }), { minLength: 1, maxLength: 6 }), quay: fc.array(fc.option(fc.constantFrom('1', '2', '4', '12a')), { minLength: 1, maxLength: 4 }), hole: fc.integer({ min: 0, max: 20 }), jitter: fc.integer({ min: 0, max: 59 }) });
const drive = (x, live) => {
  const t0 = Date.parse('2026-12-08T12:00:00Z'), it = { id: 't', type: 'train', title: 'T', from: 'A', to: 'B', start: local(t0, 'Europe/Paris'), stop: local(t0 + x.dur * MIN, 'Europe/London'), live: { type: x.type }, seats: x.night ? { owner: { room: '9' } } : {} };
  let st = null; const sent = new Map(), log = [];
  for (let m = -180; m < x.dur + 120; m++) { const now = t0 + m * MIN + x.jitter * 1000, d = live(m), r = plan(it, null, d, st, now); st = r.state; for (const o of r.out) if (!sent.has(o.key)) { sent.set(o.key, m); log.push({ m, d, ...o }); } }
  return log;
};
test('notifications : un seul rappel de départ, au bon moment, et quatre messages au plus par train si rien ne bouge', () => check(fc.property(legs, fc.integer({ min: 0, max: 90 }), (x, late) => {
  const l = drive(x, () => ({ depDelay: late, arrDelay: late, platform: '4' })), k = x.night || x.type === 'es' ? 't:board' : 't:15', n = l.filter((o) => /:(15|board)$/.test(o.key));
  assert.equal(n.length, 1); assert.equal(n[0].key, k); if (k === 't:15') { close(n[0].m, late - 15, 1); assert.match(n[0].title, /^Départ dans 1[45] min$/); }
  assert.ok(l.length <= 4, l.map((o) => o.key).join());
}), 400));
test('notifications : sans aucune donnée en direct, le départ est quand même annoncé à l’horaire prévu, et l’arrivée pour qui dort à bord', () => check(fc.property(legs, fc.constantFrom({ unknown: true }, { error: true }, { nokey: true }, null), (x, d) => { const l = drive(x, () => d); assert.equal(l.filter((o) => /:(15|board)$/.test(o.key)).length, 1); const a = l.filter((o) => o.key === 't:arr'); assert.equal(a.length, x.night ? 1 : 0); if (x.night) close(a[0].m, x.dur - 10, 1); assert.ok(!l.some((o) => /retard|quai|annule/.test(o.key))); }), 400));
test('notifications : données instables, jamais de minute négative, ni de rafale', () => check(fc.property(legs, (x) => {
  const l = drive(x, (m) => (Math.abs(m) % 23 < x.hole % 7 ? { error: true } : { depDelay: x.late[Math.abs(Math.floor(m / 17)) % x.late.length], arrDelay: x.late[Math.abs(Math.floor(m / 31)) % x.late.length], platform: x.quay[Math.abs(Math.floor(m / 40)) % x.quay.length] }));
  for (const o of l) { assert.ok(!/-\d|NaN|undefined|null/.test(o.title + o.body), o.title + o.body); }
  assert.ok(l.length <= 45, `${l.length} messages`);
}), 400));
test('notifications : un train supprimé est annoncé une fois, puis silence', () => check(fc.property(legs, fc.integer({ min: -170, max: -16 }), (x, when) => { const l = drive(x, (m) => (m >= when ? { cancelled: true } : { depDelay: 0 })); const n = l.findIndex((o) => o.key === 't:annule'); assert.ok(n >= 0 && n === l.length - 1); close(l[n].m, when, 1); }), 400));
test('correspondance : silence tant qu’on n’est pas arrivé, puis les bons rappels ; alerte si le retard la menace', () => check(fc.property(fc.integer({ min: 20, max: 200 }), fc.integer({ min: 5, max: 89 }), fc.integer({ min: 0, max: 100 }), (dur, gap, late) => {
  const t0 = Date.parse('2026-12-08T06:00:00Z'), I = (id, a, b) => ({ id, type: 'train', title: id, from: 'A', to: 'B', start: local(t0 + a * MIN, 'Europe/Paris'), stop: local(t0 + b * MIN, 'Europe/Paris'), live: { type: 'ch' } });
  const a = I('a', 0, dur), b = I('b', dur + gap, dur + gap + 60), L = { arrDelay: late, depDelay: 0 }, N = { depDelay: 0, platform: '4' }, land = dur + late; let sa = null, sb = null; const got = new Map();
  for (let m = -70; m < dur + gap + late + 60; m++) { const now = t0 + m * MIN, x = plan(a, b, L, sa, now, { nextLive: N, directNext: true }), y = plan(b, null, N, sb, now, { prev: a, prevLive: L, direct: true }); sa = x.state; sb = y.state; for (const o of [...x.out, ...y.out]) if (!got.has(o.key)) got.set(o.key, { m, ...o }); }
  for (const k of ['b:60', 'b:15']) if (got.has(k)) assert.ok(got.get(k).m >= land, `${k} à ${got.get(k).m}, arrivée ${land}`);
  if (gap - late >= 15) assert.ok(got.has('b:15')); assert.match(got.get('a:arr').body, gap < late ? /Correspondance menacée \d\d:\d\d, quai 4/ : /Correspondance \d\d:\d\d, quai 4/);
  assert.equal([...got.keys()].some((k) => k.startsWith('b:corresp')), late > 0 && gap - late < 5); assert.equal(got.has('b:corresp:manque'), gap - late < 0);
}), 1500));
const resCase = fc.record({ late: fc.option(fc.integer({ min: 0, max: 120 })), prevLate: fc.option(fc.integer({ min: 0, max: 120 })), gap: fc.integer({ min: 4, max: 60 }), after: fc.integer({ min: 5, max: 180 }), off: fc.option(fc.integer({ min: -170, max: 200 })), jitter: fc.integer({ min: 0, max: 59 }) });
const runRes = (x, role) => {
  const t0 = Date.parse('2026-12-08T12:00:00Z'), I = (m) => local(t0 + m * MIN, 'Europe/Berlin'), item = { id: 'i', start: I(-100), stop: I(200), legs: [{ mode: 'train', line: 'ICE 1', start: I(-100), stop: I(-x.gap) }, { mode: 'walk' }, { mode: 'train', line: 'ICE 2', start: I(0), stop: I(200) }], res: [{ id: 'r', role, leg: 1, train: 'ICE 3', start: role === 'backup' ? I(x.after) : I(0) }] };
  const limit = t0 + (role === 'backup' ? x.after : 0) * MIN - 15 * MIN, got = new Map();
  for (let m = -300; m < 260; m++) { const now = t0 + m * MIN + x.jitter * 1000, live = x.late == null && x.prevLate == null && x.off == null ? null : { legs: [{ dep: 0, arr: x.prevLate }, { dep: x.late, arr: x.late, cancelled: x.off != null && m >= x.off }] }; for (const o of resNotes(item, live, now)) if (!got.has(o.key)) got.set(o.key, { now, m, live, ...o }); }
  return { t0, limit, got: Object.fromEntries([...got].map(([k, v]) => [k.split(':').at(-1), v])) };
};
test('place de secours : jamais d’invitation à l’annuler si le train est supprimé, raté ou pas encore parti, ni après le délai', () => check(fc.property(resCase, (x) => {
  const { t0, limit, got } = runRes(x, 'backup'), late = x.late || 0, missed = x.prevLate != null && x.prevLate - x.gap > late - 2;
  for (const o of Object.values(got)) assert.ok(o.now < limit);
  for (const k of ['annule', 'encore']) if (got[k]) { assert.ok(got[k].now >= t0 + late * MIN); assert.ok(!missed); assert.ok(!(x.off != null && got[k].m >= x.off)); }
  if (missed && x.after > 20) assert.ok(got.garde);
  // Train parti à l'heure ou presque, délai encore ouvert : le rappel d'annulation part toujours.
  if (!missed && x.off == null && x.after - 15 - late > 6) assert.ok(got.annule, JSON.stringify(got));
}), 3000));
test('place réservée : proposée à l’annulation seulement si le train est supprimé ou raté, avant le délai', () => check(fc.property(resCase, (x) => {
  const { limit, got } = runRes(x, 'seat'), missed = x.prevLate != null && x.prevLate - x.gap > (x.late || 0) - 2;
  assert.deepEqual(Object.keys(got).filter((k) => k !== 'libre'), []); if (got.libre) { assert.ok(got.libre.now < limit); assert.ok(missed || (x.off != null && got.libre.m >= x.off)); } if (missed) assert.ok(got.libre);
}), 3000));
test('réservation : le délai suit l’horaire prévu, un retard ne le repousse jamais', () => check(fc.property(fc.integer({ min: 0, max: 300 }), (late) => { const r = { start: '2026-12-08T14:36+01:00', role: 'backup' }, i = { start: '2026-12-08T13:37+01:00', stop: '2026-12-08T16:00+01:00', title: 'x' }; assert.equal(calc.resState(i, r, { depDelay: late, arrDelay: late }, 0).limit, Date.parse('2026-12-08T14:21+01:00')); })));
test('veille : un seul message, à 20 h heure locale, pour le premier départ du lendemain', () => check(fc.property(fc.integer({ min: 0, max: 1439 }), zone, (at, z) => {
  const s = Date.parse('2026-12-10T00:00:00Z') + at * MIN, it = { id: 'a', type: 'train', title: 'T', day: local(s, z).slice(0, 10), start: local(s, z) }; let n = [];
  for (let t = s - 2 * 864e5; t < s; t += MIN) { const e = eve([it], t); if (e) n.push([e.key, local(t, z)]); }
  assert.equal(new Set(n.map((x) => x[0])).size, 1); assert.equal(n[0][1].slice(11, 16), '20:00'); assert.equal(calc.plus(n[0][1].slice(0, 10), 1), it.day);
}), 150));

// ================================================= météo
test('météo : min ≤ max, bornes respectées, chaque heure de pluie comptée une seule fois', () => check(fc.property(fc.array(fc.tuple(fc.integer({ min: -20, max: 35 }), fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: 40 })), { minLength: 12, maxLength: 100 }), zone, fc.integer({ min: 0, max: 60 }), (v, z, hourly) => {
  const t0 = Date.parse('2026-12-08T00:00:00Z'); let t = t0; let total = 0;
  const s = v.map(([a, r, w], n) => { const one = n < hourly, x = { time: new Date(t).toISOString(), data: { instant: { details: { air_temperature: a, wind_speed: w } }, ...(one ? { next_1_hours: { summary: { symbol_code: 'rain' }, details: { precipitation_amount: r / 10 } } } : {}), next_6_hours: { summary: { symbol_code: 'cloudy' }, details: { precipitation_amount: r / 10 } } } }; total += r / 10; t += (one ? 1 : 6) * 3600e3; return x; });
  const d = Object.values(daily(s, z)); for (const x of d) { assert.ok(x.min <= x.max); assert.ok(x.min >= -20 && x.max <= 35); assert.ok(x.rain >= 0 && x.wind >= 0); }
  close(d.reduce((n, x) => n + x.rain, 0), total, 0.051 * d.length + 1e-6);
}), 1000));
test('météo : au plus quatre villes par jour, distantes d’au moins 25 km', () => check(fc.property(fc.array(fc.tuple(point, point), { minLength: 1, maxLength: 8 }), (l) => { const it = l.map(([a, b], n) => ({ id: `${n}`, type: 'train', day: '2026-12-08', from: `A${n}`, to: `B${n}`, start: `2026-12-08T0${n}:00+01:00`, stop: `2026-12-08T0${n}:50+01:00`, path: [a, b] })); const p = calc.weatherPlaces(it, {}, '2026-12-08'); assert.ok(p.length >= 1 && p.length <= 4); for (const a of p) for (const b of p) if (a !== b) assert.ok(calc.vector(a.p, b.p).km >= 25); assert.ok(calc.vector(p.at(-1).p, it.at(-1).path[1]).km < 25); })));

// ================================================= formats binaires
const varint = (n) => { let x = BigInt.asUintN(64, BigInt(n)); const o = []; do { let b = Number(x & 127n); x >>= 7n; if (x) b |= 128; o.push(b); } while (x); return o; };
const field = (n, v) => (Array.isArray(v) ? [...varint(n * 8 + 2), ...varint(v.length), ...v] : [...varint(n * 8), ...varint(v)]);
test('flux Eurostar : entiers relus exactement, négatifs compris', () => check(fc.property(fc.integer({ min: 1, max: 500 }), fc.oneof(fc.integer(), fc.maxSafeInteger().map(Math.abs)), (n, v) => { assert.deepEqual(fields(new Uint8Array(field(n, v))), [[n, v]]); })));
test('flux Eurostar : le bon train est trouvé parmi d’autres, avec son retard et son quai', () => check(fc.property(fc.uniqueArray(fc.integer({ min: 1000, max: 9999 }), { minLength: 1, maxLength: 12 }), fc.nat(), fc.integer({ min: -30, max: 300 }), fc.integer({ min: 1, max: 13 }), (ids, k, late, q) => {
  const S = (t) => [...Buffer.from(t)], want = ids[k % ids.length];
  const buf = ids.flatMap((id) => field(2, field(3, [...field(1, field(1, S(`${id}-1228`))), ...field(2, field(3, field(1, (id === want ? late : 999) * 60))), ...field(2, [...field(2, field(1, (id === want ? late : 999) * 60)), ...field(6, field(1, S(`st_pancras_international_${q}`)))])])));
  assert.deepEqual(matchTrip(new Uint8Array(buf), `${want}-1228`), { cancelled: false, platform: null, arrPlatform: String(q), depDelay: late, arrDelay: late }); assert.equal(matchTrip(new Uint8Array(buf), '1-1228'), null);
}), 800));
test('flux Eurostar : des octets quelconques ne bloquent jamais la lecture', () => check(fc.property(fc.uint8Array({ maxLength: 300 }), (b) => { try { fields(b); } catch (e) { assert.ok(e instanceof Error); } })));
test('zip : des octets quelconques donnent une erreur, pas un blocage', async () => fc.assert(fc.asyncProperty(fc.uint8Array({ maxLength: 400 }), async (b) => { try { await unzip(new Blob([b])); } catch (e) { assert.ok(e instanceof Error); } }), { numRuns: 500 }));

// ================================================= chiffrement
test('notifications : seul le téléphone destinataire peut lire le message', async () => fc.assert(fc.asyncProperty(fc.string({ maxLength: 600 }), async (text) => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const auth = crypto.randomBytes(16);
  const m = Buffer.from(await seal({ p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') }, text)), as = m.subarray(21, 86);
  const open = (key) => { const hk = (i, s, x, l) => Buffer.from(crypto.hkdfSync('sha256', i, s, x, l)), ikm = hk(key.computeSecret(as), auth, Buffer.concat([Buffer.from('WebPush: info\0'), key.getPublicKey(), as]), 32), d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, m.subarray(0, 16), 'Content-Encoding: aes128gcm\0', 16), hk(ikm, m.subarray(0, 16), 'Content-Encoding: nonce\0', 12)); d.setAuthTag(m.subarray(-16)); return Buffer.concat([d.update(m.subarray(86, -16)), d.final()]).subarray(0, -1).toString(); };
  assert.equal(open(ua), Buffer.from(text).toString()); const other = crypto.createECDH('prime256v1'); other.generateKeys(); assert.throws(() => open(other));
}), { numRuns: 150 }));
const fakeEnv = () => { const kv = new Map(), r2 = new Map(); return { r2, kv, DB: { prepare: (q) => ({ bind: (...a) => ({ run: async () => { if (/INSERT OR IGNORE/.test(q) && !kv.has('filekey')) kv.set('filekey', a[0]); }, first: async () => (kv.has(a[0]) ? { v: kv.get(a[0]) } : null) }) }) }, MEDIA: { put: async (k, v) => r2.set(k, Buffer.from(v)), get: async (k) => (r2.has(k) ? { arrayBuffer: async () => { const b = r2.get(k); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } } : null) } }; };
test('billets : relus à l’identique, illisibles dans le stockage, et toute modification est détectée', async () => fc.assert(fc.asyncProperty(fc.uint8Array({ minLength: 20, maxLength: 3000 }), fc.nat(), async (data, k) => {
  const env = fakeEnv(); await store.putFile(env, 'a', data); const raw = env.r2.get('a');
  assert.deepEqual(new Uint8Array(await store.getFile(env, { key: 'a', enc: 1 })), data); assert.equal(raw.includes(Buffer.from(data.slice(0, 16))), false);
  raw[k % raw.length] ^= 1 + (k % 255); await assert.rejects(store.getFile(env, { key: 'a', enc: 1 }));
}), { numRuns: 300 }));
test('notifications : aucune adresse hors des services officiels n’est acceptée', () => check(fc.property(fc.webUrl(), fc.constantFrom('web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com'), fc.domain(), (u, good, d) => { assert.equal(goodEndpoint(u), false); assert.equal(goodEndpoint(`https://${good}/x`), true); for (const t of [`http://${good}/x`, `https://${good}.${d}/x`, `https://${d}/${good}`, `https://${good}@${d}/`, `https://x${good.replace(/^[^.]+\./, '')}.${d}`]) assert.equal(goodEndpoint(t), false, t); })));
test('transferts : on part toujours du dernier endroit connu vers la gare du train suivant', () => check(fc.property(trip, (l) => { const t = { items: l.map((i) => (i.type === 'train' ? { ...i, path: [[1, 1], [2, 2]] } : i)) }; for (const x of legsToTrace(t, {}).filter((y) => y.a)) { assert.deepEqual(x.a, [2, 2]); assert.deepEqual(x.b, [1, 1]); } })));
const trackLine = fc.array(fc.tuple(fc.double({ min: -0.2, max: 0.2, noNaN: true }), fc.double({ min: -0.2, max: 0.2, noNaN: true })), { minLength: 2, maxLength: 40 }).map((d) => { let p = [47, 5]; return [p, ...d.map(([a, b]) => (p = [p[0] + a, p[1] + b + 0.001]))]; });
test('position : sur la ligne, un point revient au bon kilomètre, sans écart', () => check(fc.property(trackLine, fc.double({ min: 0, max: 1, noNaN: true }), (l, u) => {
  const cum = calc.kms(l), km = u * cum.at(-1), p = calc.pointAt(l, cum, km), q = calc.project(l, cum, p); assert.ok(q.off < 0.02, `${q.off}`); assert.ok(q.km <= km + 0.05); close(calc.vector(calc.pointAt(l, cum, q.km), p).km, 0, 0.02);
})));
test('position : le train avance toujours, part à 0 et finit au bout ; heure et kilomètre sont inverses', () => check(fc.property(trackLine, fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 8 }), fc.integer({ min: 30, max: 1300 }), fc.integer({ min: 0, max: 60 }), instant, zone, zone, (l, us, dur, lateMin, t0, za, zb) => {
  const cum = calc.kms(l), i = { from: 'A', to: 'B', start: local(t0, za), stop: local(t0 + dur * MIN, zb) }, at = [...us].sort((a, b) => a - b);
  const calls = at.map((u, n) => { const p = calc.pointAt(l, cum, u * cum.at(-1)); return [`s${n}`, ...p, local(t0 + Math.round(u * dur) * MIN, p[0] > 49.9 && p[1] < 1.45 !== (l[0][0] > 49.9 && l[0][1] < 1.45) ? zb : za).slice(11, 16)]; });
  const { stops } = calc.timeline(i, { line: l, calls }, 0, lateMin); let last = -1;
  assert.equal(stops[0].km, 0); assert.equal(stops.at(-1).km, cum.at(-1));
  for (let k = 1; k < stops.length; k++) { assert.ok(stops[k].at >= stops[k - 1].at); assert.ok(stops[k].km >= stops[k - 1].km - 1e-9); }
  for (let m = -10; m <= dur + lateMin + 10; m += 3) { const km = calc.kmAt(stops, t0 + m * MIN); assert.ok(km >= last - 1e-9 && km >= 0 && km <= cum.at(-1) + 1e-9); last = km; }
  assert.equal(calc.kmAt(stops, stops.at(-1).at), cum.at(-1));
}), 1500));
test('CO2 : proportionnel à la distance, et le train toujours sous l’avion sur les longs trajets', () => check(fc.property(point, point, fc.constantFrom('TGV Lyria 1', 'Eurostar 1', 'LNER', 'Trajet'), (a, b, title) => { const c = carbone.carbon({ type: 'train', title, path: [a, b] }); assert.ok(c.km >= 0 && c.train >= 0); if (c.plane) { assert.ok(calc.vector(a, b).km >= 300); assert.ok(c.train < c.plane); } else assert.ok(calc.vector(a, b).km < 300); assert.equal(carbone.carbon({ type: 'walk', path: [a, b] }), null); })));
test('tracés : une boucle n’est pas aplatie', () => { assert.ok(thin([[45, 0], [45, 1], [46, 1], [45, 0]], 0.01).length === 4); });
test('zones : Royaume-Uni et continent bien séparés', () => { for (const [p, z] of [[[51.5, -0.1], 'London'], [[56.8, -5.1], 'London'], [[55.9, -3.2], 'London'], [[48.9, 2.3], 'Paris'], [[46.5, 6.6], 'Paris'], [[46.2, 6.1], 'Paris']]) assert.equal(zoneOf(p), `Europe/${z}`); });

test('un train attrapé grâce à son retard n’est pas compté comme manqué', () => {
  const r = [{ start: '2026-12-08T07:18:00+01:00', stop: '2026-12-08T07:24:00+01:00' }, { start: '2026-12-08T07:05:00+01:00', stop: '2026-12-08T11:38:00+01:00', depDelay: 31 }];
  assert.equal(calc.legLate(r, 1, null), 31); assert.equal(calc.legLate(r, 1, 25), 25); assert.equal(calc.legLate(r, 1, 0), 0); assert.equal(calc.legLate(r, 0, null), 0);
  assert.equal(calc.legLate([r[0], { ...r[1], start: '2026-12-08T07:30:00+01:00' }], 1, null), 0);
});

test('grande vitesse : passages sur la ligne, heures croissantes, arrêts inchangés', async () => {
  const { eurostar, fastOf } = await import('../src/highspeed.js');
  const go = { title: 'Eurostar', from: 'Paris', to: 'Londres', start: '2026-12-08T14:42+01:00', stop: '2026-12-08T15:57+00:00', path: [[48.8809, 2.3554], [51.5314, -0.1261]] };
  const track = eurostar(go), back = eurostar({ ...go, path: [...go.path].reverse() });
  assert.deepEqual(track.line[0], back.line.at(-1)); assert.equal(eurostar({ ...go, title: 'TGV' }), null);
  track.fast = fastOf(go, track);
  assert.equal(track.fast.length, 2); assert.ok(track.fast.every(([a, b, v]) => b > a && v === 300));
  // Un train lent sur le même tracé n'est jamais annoncé.
  assert.deepEqual(fastOf({ ...go, stop: '2026-12-08T20:57+00:00' }, track), []);
  fc.assert(fc.property(fc.integer({ min: 0, max: 90 }), (late) => {
    const r = calc.timeline(go, track, late, late), plain = calc.timeline(go, { ...track, fast: [] }, late, late);
    assert.deepEqual(r.stops, plain.stops);
    r.marks.forEach((m, n) => n && assert.ok(m.at >= r.marks[n - 1].at && m.km >= r.marks[n - 1].km));
    for (const f of calc.fastRuns(r, track.fast)) { assert.ok(f.from < f.to && f.from >= r.stops[0].at && f.to <= r.stops.at(-1).at); const kmh = (f.b - f.a) / ((f.to - f.from) / 3600e3); assert.ok(kmh > 150 && kmh < f.v, String(kmh)); }
  }));
});
test('heure locale au passage d’une frontière horaire', () => {
  const i = { start: '2026-12-08T14:42+01:00', stop: '2026-12-08T16:00+00:00' }, line = [[48.88, 2.35], [51.53, -0.12]], t = Date.parse('2026-12-08T15:27:20Z');
  assert.equal(calc.timeThere(i, line, line[0], t), '16:27'); assert.equal(calc.timeThere(i, line, [51.09, 1.05], t), '15:27');
});
test('arrêts : l’heure d’arrivée fait foi, et le train attend jusqu’au départ', () => {
  const i = { from: 'Lausanne', to: 'Paris', start: '2026-12-08T07:19+01:00', stop: '2026-12-08T11:08+01:00' }, line = [[46.5, 6.6], [46.7, 6.4], [47.3, 5], [48.8, 2.4]], at = (h, late = 0) => Date.parse(`2026-12-08T${h}+01:00`) + late * MIN;
  const track = { line, calls: [['Vallorbe', 46.7, 6.4, '07:57', '07:54'], ['Dijon', 47.3, 5, '09:34', '09:30']] };
  for (const late of [0, 5]) {
    const r = calc.timeline(i, track, late, late), v = r.stops[1];
    assert.equal(v.time, '07:54'); assert.equal(v.dep, '07:57'); assert.equal(v.at, at('07:54', late));
    for (const h of ['07:54', '07:55', '07:57']) assert.ok(Math.abs(calc.kmAt(r.marks, at(h, late)) - v.km) < 1e-6);
    assert.ok(calc.kmAt(r.marks, at('07:59', late)) > v.km && calc.kmAt(r.marks, at('07:52', late)) < v.km);
  }
});
test('flux SNCF : le bon train, le bon jour, rien sur un flux coupé', async () => {
  const { sncfTrip } = await import('../src/live.js');
  const vi = (n) => { const o = []; do { o.push((n % 128) + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }, b = (n, x) => [...vi(n * 8 + 2), ...vi(x.length), ...x], v = (n, x) => [...vi(n * 8), ...vi(x)], t = (x) => [...new TextEncoder().encode(x)];
  const start = Date.parse('2026-12-08T07:19+01:00'), ev = (late, min) => [...v(1, late * 60), ...v(2, start / 1000 + (min + late) * 60)];
  const train = (id, off = 0) => b(2, [...b(1, t(id)), ...b(3, [...b(1, b(1, t(id))), ...b(2, [...b(3, ev(1, off)), ...b(4, t('StopPoint:OCELyria-85011205'))]), ...b(2, [...b(2, ev(5, off + 35)), ...b(4, t('StopPoint:OCELyria-85011031'))])])]);
  const buf = new Uint8Array([...b(1, t('2.0')), ...train('OCESN19218F1_X'), ...train('OCESN9218F1187_X', 1440), ...train('OCESN9218F1187_X'), ...train('OCESN9266F1_X')]);
  const r = sncfTrip(buf, '9218', start);
  assert.deepEqual([r.stops.get('8501120').dep, r.stops.get('8501103').arr, r.cancelled], [1, 5, false]);
  assert.equal(sncfTrip(buf, '9999', start), null);
});
test('météo ici : température du moment et prochaine pluie', async () => {
  const { current } = await import('../src/weather.js');
  const t0 = Date.parse('2026-12-08T08:00Z'), s = (h, rain, code = 'cloudy') => ({ time: new Date(t0 + h * 3600e3).toISOString(), data: { instant: { details: { air_temperature: 3.4 - h, wind_speed: 5 } }, next_1_hours: { summary: { symbol_code: code }, details: { precipitation_amount: rain } } } });
  const now = t0 + 90 * MIN;
  assert.deepEqual(current([s(0, 0), s(1, 0, 'fair_day'), s(2, 0), s(3, 1.2, 'rain')], now), { t: 2, sky: 'fair', wet: false, next: new Date(t0 + 3 * 3600e3).toISOString(), wind: 18 });
  assert.equal(current([s(0, 0), s(1, 2, 'rain'), s(2, 1)], now).next, null); // il pleut déjà
  assert.equal(current([s(0, 0), s(1, 0), s(9, 3)], now).next, null); // trop loin
});
test('budget : Guest s’arrête le premier, Owner le dernier, jamais au-dessus du plafond', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { spend, usage, cap, LIMITS } = await import('../src/budget.js');
  const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE tp_rate (k TEXT PRIMARY KEY, n INTEGER, reset_at INTEGER)');
  const env = { DB: { prepare: (q) => ({ bind: (...a) => ({ first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }) }) }) } };
  const drain = async (who, id) => { let n = 0; while (await spend(env, who, id)) n++; return n; };
  assert.equal(await drain('guest', 'ch'), cap('ch', 'guest')); assert.equal(await spend(env, 'guest', 'ch'), false);
  assert.equal(await drain('partner', 'ch'), cap('ch', 'partner') - cap('ch', 'guest')); assert.equal(await drain('owner', 'ch'), LIMITS.ch.max - cap('ch', 'partner'));
  assert.equal(await spend(env, 'owner', 'ch'), false); assert.equal((await usage(env, 'owner')).find((q) => q.id === 'ch').used, LIMITS.ch.max);
  assert.equal(await spend(env, 'owner', 'ch', 1000), false);
  // Trains britanniques : 10 par minute au plus, et Owner passe encore quand Guest ne peut plus.
  const j = await drain('guest', 'rtt'); assert.ok(j <= 6); assert.equal(await spend(env, 'owner', 'rtt'), true);
  db.exec('UPDATE tp_rate SET reset_at = 0'); assert.equal(await spend(env, 'guest', 'ch'), true); assert.equal((await usage(env, 'guest')).find((q) => q.id === 'ch').used, 1);
});
test('Eurostar : heures du billet, départ conseillé, rappels', () => {
  const e = { id: 'e', type: 'train', title: 'Eurostar 9999 · Paris → Londres', start: '2027-05-12T14:42+02:00' }, g = calc.gates(e), at = (x) => Date.parse(`2027-05-12T${x}+02:00`);
  assert.deepEqual([g.goal, g.due, g.close, g.dueText, g.closeText], [at('13:27'), at('13:42'), at('14:12'), '13:42', '14:12']);
  assert.equal(calc.gates({ ...e, title: 'Eurostar 9300 · Paris → Bruxelles' }), null); assert.equal(calc.gates({ ...e, title: 'TGV · Paris → Londres' }), null);
  const r = (a, b, transfers = 0, cancelled = false) => ({ start: `2027-05-12T${a}+02:00`, stop: `2027-05-12T${b}+02:00`, transfers, legs: [{ mode: 'train', cancelled }] });
  const list = [r('12:40', '13:00'), r('12:59', '13:15'), r('13:04', '13:26', 1), r('13:10', '13:30'), r('13:06', '13:20', 0, true)];
  assert.equal(latest(list, g.goal, at('12:00')).start.slice(11, 16), '12:59'); assert.equal(latest(list, g.goal, at('13:08')), null);
  const w = { go: '2027-05-12T12:59+02:00', min: 16, legs: [{ mode: 'train', line: 'D' }], k: e.start };
  const s = (x, here) => calc.leaveState(e, w, at(x), here);
  assert.deepEqual([s('12:00'), s('12:59'), s('13:20', true), s('14:12'), s('14:42'), calc.leaveState(e, null, at('12:00'))], ['wait', 'go', 'here', 'closed', null, 'plain']);
  const n = (x, way = w) => leaveNotes(e, way, at(x)).map((m) => m.key);
  assert.deepEqual([n('12:30'), n('12:40'), n('12:58'), n('12:59'), n('13:45'), n('12:40', { ...w, k: 'autre' }), n('12:40', null)], [[], ['e:pars20'], [], [], [], [], []]);
});
test('Gares : le bon plan, le bon quai', () => {
  const id = (n, p) => gareOf(n, p)?.id;
  assert.deepEqual([id('London St Pancras', [51.531, -0.1263]), id('London Kings Cross', [51.5309, -0.1233]), id('London Euston'), id('Paris', [48.8443, 2.3743]), id('Berlin Hbf'), id('Hamburg Hbf (S-Bahn)'), id('Frankfurt(Main)Hbf'), id('Praha hl.n.')], ['london-st-pancras', 'london-kings-cross', 'london-euston', 'paris-lyon', 'berlin', 'hamburg', 'frankfurt', 'praha']);
  assert.deepEqual([id('Yverdon-les-Bains', [46.7816, 6.6410]), id('Euston Square'), id(''), id('Lausanne', [48.8, 2.3])], [undefined, undefined, undefined, undefined]);
  assert.deepEqual([quayKeys('7', ['7', '17']), quayKeys('5AB', ['5']), quayKeys('8', ['8e', '8w', '18']), quayKeys('8E', ['8e', '8w']), quayKeys('99', ['9']), quayKeys(null, ['1']), quayKeys('A', ['A'])], [['7'], ['5'], ['8e', '8w'], ['8e'], [], [], ['A']]);
  for (const g of Object.keys(GARES)) { const f = new URL(`../public/gares/${g}.svg`, import.meta.url); assert.ok(existsSync(f), g); assert.doesNotMatch(readFileSync(f, 'utf8'), /<script|onload|href|NaN/, g); }
});
test('Métros : directions, perturbations, trains passés ou supprimés', () => {
  const now = Date.parse('2027-05-12T17:00:00Z'), a = (lineId, platformName, destinationName, m) => ({ lineId, platformName, destinationName: `${destinationName} Underground Station`, naptanId: 'x', stationName: 'Euston Underground Station', expectedArrival: new Date(now + m * 60000).toISOString() });
  const l = londonLines([a('victoria', 'Southbound - Platform 6', 'Brixton', 4), a('victoria', 'Southbound - Platform 6', 'Brixton', 1), a('victoria', 'Northbound - Platform 3', 'Walthamstow Central', -2)], [{ id: 'victoria', name: 'Victoria', lineStatuses: [{ statusSeverity: 10 }] }, { id: 'central', name: 'Central', lineStatuses: [{ statusSeverity: 9, statusSeverityDescription: 'Minor Delays', reason: 'CENTRAL LINE: Minor delays.' }] }], now);
  assert.deepEqual([l[0].state, l[0].dirs.length, l[0].dirs[0].to, l[0].dirs[0].quay, l[0].dirs[0].way, l[0].dirs[0].times.length], [null, 1, 'Brixton', '6', 'vers le sud', 2]);
  assert.deepEqual(l[1].state, { label: 'Légers retards', text: ['Minor delays.'] });
  const s = (mode, routeShortName, headsign, m, x = {}) => ({ mode, routeShortName, headsign, realTime: true, routeColor: 'a0006e', place: { name: 'Gare du Nord', departure: new Date(now + m * 60000).toISOString() }, ...x });
  const o = otherLines([s('SUBWAY', '4', 'Bagneux', 2), s('REGIONAL_RAIL', 'D', 'SOIE', 3, { tripTo: { name: 'Melun' } }), s('REGIONAL_RAIL', 'RE1', 'Magdeburg', 3), s('SUBWAY', '5', 'Bobigny', 2, { cancelled: true })], now);
  assert.deepEqual(o.map((x) => [x.line, x.dirs[0].to]), [['4', 'Bagneux'], ['RER D', 'Melun']]);
  assert.ok(inLondon([51.53, -0.12]) && !inLondon([48.88, 2.35]));
});
test('Vitesse : GPS d’abord, calcul ensuite, sauts écartés', () => {
  const p = (t, lat, acc = 10, speed = null) => ({ t, p: [lat, 0], acc, speed });
  assert.equal(Math.round(calc.speedOf(p(0, 50, 10, 83.3), null)), 300); assert.equal(calc.speedOf(p(0, 50, 10, -1), null), null); assert.equal(calc.speedOf(p(0, 50, 10, 200), null), null);
  assert.ok(Math.abs(calc.speedOf(p(4000, 50.003), p(0, 50)) - 300) < 3); assert.equal(calc.speedOf(p(4000, 50.003, 200), p(0, 50)), null); assert.equal(calc.speedOf(p(1000, 50.001), p(0, 50)), null); assert.equal(calc.speedOf(p(60000, 50.04), p(0, 50)), null);
  const v = (...l) => l.map((x, n) => ({ t: n * 1000, v: x }));
  assert.equal(calc.topSpeed(v(290, 295, 380, 296, 297)), 296); assert.equal(calc.topSpeed(v(100), 250), 250); assert.equal(calc.topSpeed([]), 0);
});
// Exemples inventés : hôtels et trajets de toute l'Europe, dans plusieurs langues et formats de facture.
test('dépenses : catégories sur des libellés variés', () => {
  const nights = ['Hotel Adler, Innsbruck', 'Ibis Wien Hauptbahnhof (3 nuits)', 'Motel One München (2 nuits)', 'Generator Hostel, Copenhagen', 'Scandic Hotel, Göteborg (2 nuits)', 'Moxy Berlin Ostbahnhof (2 nuits)', 'Hotel Bristol, Bergen', 'Station Hotel, Aberdeen', 'Premier Inn York (2 nuits)', 'Lakeside Hotel, Windermere', 'Hotel Astoria, Bologna', 'Meininger Hotel, Bruxelles', 'Hotel Europa, Ljubljana (2 nuits)', 'Hostel One, Praha', 'Park Hotel, Cardiff (2 nuits)', 'Hotel Continental, Zagreb', 'Harbour Hotel, Galway', 'Auberge de jeunesse, Bordeaux', 'Hotel Terminus, Narvik', 'City Hotel, Rotterdam (2 nuits)', 'NH Hotel, Zaragoza', 'Hotel Metropol, Warszawa', 'Chambre chez l’habitant, Inverness', 'Castle View Hotel, Conwy (2 nuits)', 'Hotel Schweizerhof, Chur', 'Central Hotel, Hamburg', 'Hotel Garibaldi, Palermo', 'Riverside Hotel, Limerick (2 nuits)'];
  const rides = ['Train Nightjet Wien → Roma', 'Train Oslo → Bergen', 'Eurostar Bruxelles → London', 'Pass Interrail Nora', 'Pass Interrail TK', 'Pass Interrail Léo', 'TGV Lyon → Barcelona', 'Réservation Frecciarossa Milano → Napoli', 'Ferry Holyhead → Dublin', 'Train Praha → Budapest', 'Réservation Snälltåget Malmö → Berlin', 'TGV Lyria Zürich → Paris', 'LNER York → Aberdeen', 'Avanti Chester → London', 'Train Inverness → Kyle of Lochalsh', 'Ferry Kiel → Göteborg', 'Night Riviera Sleeper, London → Penzance', 'Réservations Renfe Madrid → Sevilla', 'Tram Lisboa', 'Bus Split → Mostar'];
  for (const t of nights) assert.equal(calc.guess(t), 'logement', t);
  for (const t of rides) assert.equal(calc.guess(t), 'transport', t);
});
test('Trains autour : positions, sens, croisement, doublons', () => {
  const pack = (l, d) => { let out = '', a = 0, b = 0; const f = 10 ** d, w = (n) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); }; for (const [x, y] of l) { const p = Math.round(x * f), q = Math.round(y * f); w(p - a); w(q - b); a = p; b = q; } return out; };
  const pts = [[50, 2.5], [50.5, 2.7], [51, -0.1]]; assert.deepEqual(unpack(pack(pts, 4), 4), pts);
  const now = Date.parse('2027-05-12T14:00:00Z'), iso = (m) => new Date(now + m * 60000).toISOString();
  const seg = (name, a, b, dep, arr, x = {}) => ({ mode: 'HIGHSPEED_RAIL', trips: [{ displayName: name }], from: { name: 'A', lat: a[0], lon: a[1] }, to: { name: 'B', lat: b[0], lon: b[1] }, departure: iso(dep), arrival: iso(arr), scheduledDeparture: iso(dep), scheduledArrival: iso(arr), polyline: pack([a, b], 4), ...x });
  const S = [49, 2], N = [51, 2], line = [S, N], cum = calc.kms(line), L = cum[1];
  const h = shots(seg('x', S, N, -30, 30), now); assert.ok(Math.abs(h.pts[0][0] - 50) < 0.001 && Math.abs(h.kmh - L) < 2 && h.pts.length === 11);
  const list = pick([seg('EST 1', S, N, -40, 20), seg('EST 2', N, S, -20, 40), seg('EST 3', S, N, -20, 40), seg('EST 2b', N, S, -20, 40), seg('EST 4', S, N, 10, 70), seg('EST 5', S, N, -70, -10), seg('bus', S, N, -30, 30, { mode: 'BUS' })], [50, 2], 200, now);
  assert.deepEqual(list.map((t) => t.name).sort(), ['Eurostar 1', 'Eurostar 2', 'Eurostar 3']);
  const o = calc.onLine(line, cum, L / 2, L, { at: now, step: 30000, trains: list }, now); // moi : au milieu, vers le nord
  assert.deepEqual(o.map((t) => [t.name, t.same, t.gap > 0]), [['Eurostar 1', true, true], ['Eurostar 2', false, true], ['Eurostar 3', true, false]]);
  assert.ok(Math.abs(o[1].meet / 60000 - 5) < 0.5, String(o[1].meet)); // 1/6 de la ligne à refermer à deux fois la vitesse
  assert.equal(calc.onLine(line, cum, L / 2, L, { at: now, step: 30000, trains: list }, now, (t) => t.name === 'Eurostar 2').length, 2);
  const far = pick([seg('EST 9', [49, 4], [51, 4], -30, 30)], [50, 2], 200, now); assert.equal(calc.onLine(line, cum, L / 2, L, { at: now, step: 30000, trains: far }, now).length, 0);
});
test('Fiche d’un train : retards, quais, message', () => {
  const s = (name, dep, was, x = {}) => ({ name, tz: 'Europe/Paris', departure: dep, scheduledDeparture: was, ...x });
  const c = trainCard({ agencyName: 'SNCF VOYAGEURS', realTime: true, from: s('Lille', '2027-05-12T08:10:00Z', '2027-05-12T08:00:00Z', { track: '7' }), intermediateStops: [s('Arras', '2027-05-12T08:40:00Z', '2027-05-12T08:30:00Z', { cancelled: true })], to: { name: 'Paris', tz: 'Europe/Paris', arrival: '2027-05-12T09:00:00Z', scheduledArrival: '2027-05-12T09:00:00Z' }, alerts: [{ headerText: 'Travaux' }, { headerText: 'Travaux' }] });
  assert.deepEqual([c.op, c.live, c.notes, c.stops.map((x) => [x.name, x.time, x.late, x.quay, x.off])], ['SNCF', true, ['Travaux'], [['Lille', '10:00', 10, '7', false], ['Arras', '10:30', 10, null, true], ['Paris', '11:00', 0, null, false]]]);
});
test('Croisement : départ progressif, fenêtre, côté', () => {
  check(fc.property(fc.integer({ min: 120, max: 9000 }), fc.integer({ min: 1000, max: 600000 }), (T, D) => { let last = 0; for (let k = 0; k <= 20; k++) { const f = run((T * k) / 20, T, D); assert.ok(f >= last - 1e-9 && f <= 1 + 1e-9, `${T} ${D} ${k} ${f}`); last = f; } close(run(T / 2, T, D), 0.5, 1e-6); close(last, 1, 1e-9); }), 500);
  assert.ok(run(200, 1680, 98000) < 200 / 1680 / 2); // il sort lentement de la gare
  assert.deepEqual([80000, -100000, 100000, -160000, null].map(calc.passing), [true, true, false, false, false]);
  assert.deepEqual([[50, 3], [46.5, 6.6], [51.5, -0.1], [52.5, 13.4], [50.94, 6.96], [48.14, 11.56], [47.27, 11.4]].map(calc.oncomingSide), ['right', 'right', 'right', 'left', 'left', 'left', 'left']);
});
test('Vraies positions : elles remplacent le calcul si elles sont récentes et sur la voie', () => {
  const now = Date.parse('2027-05-12T14:00:00Z'), iso = (m) => new Date(now + m * 60000).toISOString(), s = { departure: iso(-30), arrival: iso(30), polyline: '_qo]_c^_qo]_c^' };
  const line = unpack(s.polyline, 4), mid = line.length > 1 && [0, 1].map((k) => (line[0][k] + line[1][k]) / 2), at = (f) => shots(s, now, 4, f);
  const q = [0, 1].map((k) => line[0][k] + 0.25 * (line[1][k] - line[0][k]));
  assert.ok(!at(null).gps && Math.abs(at(null).pts[0][0] - mid[0]) < 0.001);
  const g = at({ p: q, t: now, kmh: 120 }); assert.ok(g.gps && g.kmh === 120 && Math.abs(g.pts[0][0] - q[0]) < 0.001 && Math.abs(calc.vector(g.pts[0], g.pts[2]).km - 2) < 0.05);
  assert.ok(!at({ p: q, t: now - 300000, kmh: 120 }).gps); assert.ok(!at({ p: [q[0] + 0.5, q[1] - 0.5], t: now, kmh: 120 }).gps);
});

// ================================================= bienvenue
import { welcome } from '../src/notify.js';
const ride_ = (start, stop) => ({ id: 'x', type: 'train', start, stop, from: 'Aville', to: 'Beville', path: [[50, 6], [51, 6]] });
test('Bienvenue : à l’arrivée réelle, jamais entre deux trains proches, avec l’heure et la monnaie si elles changent', () => {
  const i = { ...ride_('2027-03-01T14:00+01:00', '2027-03-01T15:30+00:00'), to: 'London St Pancras' }, end = Date.parse(i.stop), w = (now, next, live, x) => welcome(i, next, live, now, x);
  assert.equal(w(end + MIN, null, null), null);
  const m = w(end + 3 * MIN, { type: 'hotel', title: 'Hôtel', start: '2027-03-01T18:00+00:00' }, null, { sky: { t: 7, sky: 'rain' }, fx: { GBP: 1.07 } });
  assert.equal(m.title, 'Bienvenue à Londres'); assert.equal(m.body, 'Il est 15:33, une heure de moins · 7°, pluie · £1 = 1.07 CHF · Ensuite : Hôtel');
  assert.equal(w(end + 3 * MIN, null, { arrDelay: 20 }), null); assert.ok(w(end + 23 * MIN, null, { arrDelay: 20 }).body.includes('15:53'));
  assert.equal(w(end + 3 * MIN, { type: 'train', title: 'B', start: '2027-03-01T16:00+00:00' }, null), null); assert.equal(w(end + 3 * MIN, null, { cancelled: true }), null);
  assert.equal(welcome(i, null, null, end + 3 * MIN, { trains: [{ item: 0, km: 1000, train: 5, plane: 100 }, { item: i, km: 612, train: 4, plane: 90 }] }).body, '1’612 km et 2 trains. 9 kg de CO₂, contre 190 kg en avion.');
});
test('retards : annoncés dès 5 min, puis seulement s’ils bougent de 10 min', () => {
  const x = { type: 'ch', night: false, dur: 60, jitter: 0 }, say = (f) => drive(x, (m) => ({ depDelay: f(m), arrDelay: f(m) })).filter((o) => o.key.includes(':retard')).length;
  assert.equal(say(() => 4), 0); assert.equal(say((m) => (m < -100 ? 0 : m < -90 ? 6 : m < -80 ? 9 : 12)), 1); assert.equal(say((m) => (m < -100 ? 6 : 20)), 2); assert.equal(say((m) => (m < -100 ? 12 : 0)), 2);
});
test('plan de gare : une position se pose au bon endroit, distances et angles conservés', () => check(fc.property(fc.double({ min: 0, max: 360, noNaN: true }), fc.double({ min: -300, max: 300, noNaN: true }), fc.double({ min: -300, max: 300, noNaN: true }), (deg, east, north) => {
  const r = deg * Math.PI / 180, geo = [51.5, -0.13, Math.cos(r), -Math.sin(r), Math.sin(r), Math.cos(r), 40, 90].join(' '), p = [51.5 + north / 110574, -0.13 + east / (111320 * Math.cos(51.5 * Math.PI / 180))], q = onPlan(geo, p);
  assert.ok(Math.abs(Math.hypot(q[0] - 40, q[1] - 90) - Math.hypot(east, north)) < 0.01); assert.equal(onPlan(undefined, p), null); assert.equal(onPlan('1 2 3', p), null);
}), 300));
// ================================================= acheter, repères
import { fare, readBritish, readSwiss, readFrench, sourceOf } from '../src/fares.js';
import { belgian, finnish, britishRow } from '../src/live.js';
import { spotNotes } from '../src/notify.js';
test('acheter : un vendeur par suite de trains, la Suisse aux CFF, la Grande-Bretagne sur la page de tarifs du trajet, jamais de lien douteux', () => {
  const T = (o) => ({ mode: 'train', from: 'A', to: 'B', start: '2026-11-19T10:02+01:00', ...o });
  const b = calc.toBuy([T({ operator: 'SBB', uic: '8501120', uicTo: '8507000', to: 'Bern' }), { mode: 'walk' }, { mode: 'metro', operator: 'M1' }, T({ operator: 'BLS', uic: '8507000', uicTo: '8503000', to: 'Zürich HB' }), T({ operator: 'SNCF VOYAGEURS', line: 'TGV Lyria 9765', to: 'Paris' }), T({ operator: 'Avanti West Coast', crs: 'EUS', crsTo: 'GLC' }), T({ operator: 'LNER', crs: 'GLC', crsTo: 'EDB' }), T({ operator: 'Caledonian Sleeper', crs: 'EUS', crsTo: 'FTW' }), T({ operator: 'Inconnu', url: 'javascript:alert(1)' }), T({ operator: 'Petit train', url: 'https://petit.example' })]);
  assert.deepEqual(b.map((x) => x.shop?.name || null), ['CFF', 'TGV Lyria', 'BR Fares', 'Caledonian Sleeper', null, 'Petit train']);
  assert.equal(b[0].to, 'Zürich HB'); const u = new URL(b[0].shop.url); assert.deepEqual(JSON.parse(u.searchParams.get('stops')).map((x) => x.value), ['8501120', '8503000']); assert.equal(u.searchParams.get('time'), '"10:02"'); assert.deepEqual(calc.toBuy(undefined), []);
});
const north = { line: Array.from({ length: 21 }, (_, n) => [50 + (n * 100) / 20 / 111.195, 6]) };
test('repères : annoncés une fois, dans les 5 min, du bon côté, et seulement à qui les a cochés', () => check(fc.property(fc.double({ min: 50.12, max: 50.85, noNaN: true }), fc.boolean(), fc.subarray(['owner', 'partner']), fc.integer({ min: 0, max: 60 }), (lat, east, who, late) => {
  const i = { ...ride_('2027-01-10T12:00+01:00', '2027-01-10T13:00+01:00'), path: [north.line[0], north.line.at(-1)], spots: [{ id: 'a', n: 'Tour', p: [lat, 6 + (east ? 0.03 : -0.03)], who }] }, sent = new Map();
  for (let t = +new Date(i.start) - 9 * MIN; t < +new Date(i.stop) + 90 * MIN; t += MIN) for (const m of spotNotes(i, { depDelay: late, arrDelay: late }, north, t)) if (!sent.has(m.key + m.only)) sent.set(m.key + m.only, { t, ...m });
  assert.deepEqual([...sent.values()].map((m) => m.only).sort(), [...who].sort()); const at = calc.spotsAlong(i, north, late, late)[0].at;
  for (const m of sent.values()) { assert.equal(m.title, `Tour, à ${east ? 'droite' : 'gauche'}`); assert.ok(at - m.t > 0 && at - m.t <= 5 * MIN); }
}), 300));
test('repères : import KML, GPX, GeoJSON et texte ; le reste est ignoré', () => {
  const one = [{ n: 'Ben & Nevis', p: [56.797, -5.004] }];
  assert.deepEqual(calc.readSpots('<kml><Placemark><name><![CDATA[Ben & Nevis]]></name><Point><coordinates> -5.004,56.797,0</coordinates></Point></Placemark><Placemark><name>Ligne</name><LineString/></Placemark></kml>'), one);
  assert.deepEqual(calc.readSpots('<gpx><wpt lat="56.797" lon="-5.004"><name>Ben &amp; Nevis</name></wpt></gpx>'), one);
  assert.deepEqual(calc.readSpots(JSON.stringify({ features: [{ geometry: { type: 'Point', coordinates: [-5.004, 56.797] }, properties: { name: 'Ben & Nevis' } }, { geometry: null }] })), one);
  assert.deepEqual(calc.readSpots('Ben & Nevis, 56.797, -5.004\nn’importe quoi\nFaux, 156, 3\nBen & Nevis; 56.797; -5.004'), one);
  check(fc.property(fc.string(), (s) => { for (const x of calc.readSpots(s)) assert.ok(x.n && x.p.every(Number.isFinite)); }), 500);
});
// ================================================= prix, pass ou billets

const rng = fc.option(fc.tuple(fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 200 })).map(([a, b]) => [a, a + b]), { nil: null, freq: 6 });
const rowArb = (r) => fc.record({ day: fc.integer({ min: 0, max: 75 }).map((n) => new Date(Date.UTC(2027, 2, 1 + n)).toISOString().slice(0, 10)), ticket: fc.record({ second: r, first: r }), fee: fc.record({ second: r, first: r }) });
const known_ = rng.filter(Boolean), mid_ = (x) => (x[0] + x[1]) / 2;
test('pass ou billets : jamais pire que tout au pass, jours permis respectés, chaque trajet payé une fois', () => check(fc.property(fc.array(rowArb(known_), { minLength: 1, maxLength: 12 }), fc.constantFrom('youth', 'adult', 'senior'), fc.constantFrom('second', 'first'), (rows, age, cls) => {
  const { tickets, pass } = calc.compare(rows, age, cls), days = [...new Set(rows.map((r) => r.day))];
  assert.equal(tickets.sum[0], rows.reduce((s, r) => s + r.ticket[cls][0], 0)); assert.equal(tickets.missing, 0);
  if (!pass) return;
  const p = pass.pass, n = (d) => Date.parse(d) / 864e5;
  assert.ok(!p.days || pass.used.length <= p.days); assert.ok(n(pass.used.at(-1)) - n(pass.used[0]) < p.span);
  assert.deepEqual([...pass.used, ...pass.rest].sort(), days.sort());
  const want = pass.price + rows.reduce((s, r) => s + r[pass.used.includes(r.day) ? 'fee' : 'ticket'][cls][0], 0); assert.ok(Math.abs(pass.sum[0] - want) < 1e-6);
  // Recherche exhaustive sur les pass : aucun ne fait mieux en couvrant tout le voyage d'un coup.
  const all = days.sort(), len = n(all.at(-1)) - n(all[0]);
  for (const q of calc.PASSES) if (len < q.span && (!q.days || all.length <= q.days)) assert.ok(mid_(pass.sum) <= calc.passPrice(q, age, cls) + rows.reduce((s, r) => s + mid_(r.fee[cls]), 0) + 1e-6);
}), 600));
test('verdict : ferme seulement si les fourchettes ne se croisent pas, et rien d’inconnu n’est caché', () => check(fc.property(fc.array(rowArb(rng), { minLength: 1, maxLength: 8 }), (rows) => {
  const r = calc.compare(rows, 'adult', 'second'), v = calc.verdict(r), lost = rows.filter((x) => !x.ticket.second).length;
  assert.equal(r.tickets.missing, lost);
  if (v.best === 'pass') assert.ok(!r.pass.missing && r.pass.sum[1] <= r.tickets.sum[0]);
  if (v.best === 'tickets') assert.ok(!lost && (!r.pass || r.tickets.sum[1] <= r.pass.sum[0]));
  if (r.pass && !r.pass.missing && !v.best) assert.ok(v.over > 0);
}), 600));
test('réservations : ČD par train, DB pour tout le trajet, rien hors des grandes lignes allemandes', () => {
  const ice = { mode: 'train', operator: 'DB Fernverkehr AG', line: 'ICE 1' };
  assert.equal(calc.seatsGermany([{ operator: 'SBB', line: 'IC 1' }]), null); assert.deepEqual(calc.seatsGermany([ice, { operator: 'DB Regio' }, ice], 'first'), { n: 2, cd: 6.12, db: 6.9 });
  assert.deepEqual(calc.passFee(ice).second, [0, 0]); assert.equal(calc.passFee({ operator: 'Compagnie inconnue' }), null); assert.equal(calc.passFee({ operator: 'ÖBB', line: 'Nightjet 1' }), null);
  assert.deepEqual(calc.passFee({ operator: 'Eurostar', from: 'Bruxelles', to: 'Paris' }).second, [27, 32]); assert.ok(calc.passPrice(calc.PASSES[0], 'youth', 'first') > calc.passPrice(calc.PASSES[0], 'youth', 'second'));
});
test('prix : lecture des sources, billets d’une autre compagnie écartés, réponse gardée, budget respecté', async () => {
  const t = 'STANDARD · RETURNS · Valid via any permitted route\n   Public: adult £9.00\nSTANDARD · SINGLES · Rouge services only · fares priced by ROUGE\n   Public: adult £20.00, child £10\nSTANDARD · SINGLES · Valid only via York — tickets\n   Public: adult £1,040.80, child £2\nFIRST CLASS · SINGLES · Valid via any permitted route\n   Public: adult £80.00\nPlusBus · X\n   Public: adult £2.00';
  assert.deepEqual([readBritish(t, 'Bleu Rail').second, readBritish(t, 'Rouge').second, readBritish(t, '').first], [[1040.8, 1040.8], [20, 1040.8], [80, 80]]);
  assert.equal(readBritish(t, 'Rouge').back, 9); assert.equal(readSwiss({ code: 404 }), null); assert.deepEqual(readSwiss({ currency: 'CHF', fares: { '2nd': { full: 10, halfFare: 5 } } }).half.second, [5, 5]);
  assert.equal(readFrench([{ transporteur: 'OUIGO', classe: '2', profil_tarifaire: 'Tarif Normal', prix_minimum: 5, prix_maximum: 9 }], 'autre').second, null);
  assert.equal(sourceOf({ op: 'Eurostar', crs: 'AAA', crsTo: 'BBB' }), null); assert.equal(sourceOf({ op: 'SNCF', line: 'TER 1' }), null);
  const old = globalThis.fetch, m = new Map(); let calls = 0, open = true;
  globalThis.fetch = async () => { calls++; return Response.json({ result: { content: [{ text: t }] } }); };
  try {
    const q = { op: 'Bleu Rail', crs: 'AAA', crsTo: 'BBB', day: '2027-05-01', time: '10:00', a: [0, 0], b: [0, 0] }, s = { get: async (k) => m.get(k), set: async (k, v) => m.set(k, v), take: async () => open }, now = Date.UTC(2027, 3, 1);
    await fare(q, s, now); await fare(q, s, now + 864e5); assert.equal(calls, 1); open = false; assert.equal(await fare({ ...q, crsTo: 'CCC' }, s, now), null); assert.equal(calls, 1);
    open = true; globalThis.fetch = async () => { throw new Error('coupé'); }; assert.deepEqual((await fare(q, s, now + 40 * 864e5)).first, [80, 80]);
  } finally { globalThis.fetch = old; }
});
test('mise à jour : tous les fichiers portent la même version, sinon le téléphone refuse le mélange', async () => {
  const { readFile } = await import('node:fs/promises'), read = (f) => readFile(new URL(`../public/${f}`, import.meta.url), 'utf8'), v = (await read('sw.js')).match(/VERSION = '([\d.]+)'/)[1];
  for (const f of ['app.js', 'map.js', 'calc.js', 'gare.js', 'carbone.js', 'zip.js', 'app.css', 'index.html']) assert.ok((await read(f)).includes(`v${v} */`), `${f} n'est pas en ${v}`);
});
test('lieux : jamais la page du voisin ; la notification dit de quel lieu elle parle', () => {
  const P = (...t) => t.map((title) => ({ title }));
  assert.equal(calc.sameName('Rannoch Moor', P('Glen Etive')), null); assert.equal(calc.sameName('Loch Trèig', P('Loch Lomond', 'Loch Treig')).title, 'Loch Treig'); assert.equal(calc.sameName('Ben Nevis', P('Glen Nevis (hôtel)', 'Ben Nevis')).title, 'Ben Nevis'); assert.equal(calc.sameName('Ben More', P('Ben Vorlich')), null);
  const i = { ...ride_('2027-01-10T12:00+01:00', '2027-01-10T13:00+01:00'), path: [north.line[0], north.line.at(-1)], spots: [{ id: 'a', n: 'Tour', p: [50.5, 6], who: ['partner'] }] }, at = calc.spotsAlong(i, north, 0, 0)[0].at;
  assert.equal(spotNotes(i, { depDelay: 0, arrDelay: 0 }, north, at - 3 * MIN)[0].spot, 'a');
});
test('vélo : chaque train reçoit une réponse, et l’inconnu reste « à vérifier »', () => {
  check(fc.property(fc.string(), fc.string(), fc.constantFrom('up', 'bag'), (operator, line, how) => { const r = calc.bikeRule({ operator, line, from: 'A', to: 'B' }, how); assert.ok(['ok', 'book', 'no', 'ask'].includes(r.s) && r.t); }));
  const s = (operator, line, how, to = 'B') => calc.bikeRule({ operator, line, from: 'London', to }, how).s;
  assert.deepEqual([s('SNCF VOYAGEURS', 'TGV Lyria 1', 'up'), s('SNCF VOYAGEURS', 'TGV Lyria 1', 'bag'), s('Eurostar', '', 'up', 'Paris Nord'), s('Eurostar', '', 'up', 'Bruxelles-Midi'), s('SNCF VOYAGEURS', 'TER 1', 'up'), s('SNCF VOYAGEURS', 'TGV INOUI 1', 'up'), s('Compagnie X', '', 'up')], ['no', 'ok', 'no', 'book', 'ok', 'book', 'ask']);
});
test('rames : classes lues ou tues, jamais inventées ; lien seulement vers un train numéroté d’une compagnie couverte', () => {
  const u = (a, b) => ({ seatsFirstClass: String(a), seatsCoupeFirstClass: '0', seatsSecondClass: String(b), seatsCoupeSecondClass: '0' }), S = (name, ...unit) => ({ origin: { name, standardname: name }, composition: { units: { unit } } });
  const d = { composition: { segments: { segment: [S('Aa', u(0, 0), u(16, 70), u(0, 100)), S('Bé', u(0, 90))] } } };
  assert.deepEqual(belgian(d, 'Aa').map((x) => x.t + x.c), ['locomotive', 'coach1,2', 'coach2']); assert.equal(belgian(d, 'Bé').length, 1); assert.deepEqual(belgian({}, 'x'), []); assert.deepEqual(finnish(null), []);
  assert.equal(calc.classLine(belgian(d, 'Aa')), '1re dans 1 voiture sur 2 · 2e dans 2 voitures sur 2'); assert.equal(calc.classLine(belgian(d, 'Bé')), '2e classe seulement'); assert.equal(calc.classLine(finnish({ journeySections: [{ wagons: [{ salesNumber: 1 }] }] })), null);
  assert.equal(calc.classLine([11, 12, 13].map((n) => ({ n: String(n), c: [1] })).concat({ n: '14', c: [2] })), '1re : voitures 11 à 13 · 2e : voiture 14');
  const p = (operator, line, start = '2026-12-17T10:00+01:00') => calc.wagonPage({ mode: 'train', operator, line, start }); assert.match(p('DB Fernverkehr AG', 'ICE 173'), /zeme=DB&cislo=173&rok=2027/); assert.match(p('SNCF VOYAGEURS', 'TGV INOUI 6611', '2026-12-01T10:00+01:00'), /cislo=6611&rok=2026/);
  for (const x of [p('DB Regio', 'RE 5'), p('Inconnue', 'IC 12'), p('SBB', 'IC1'), p('DB Fernverkehr AG', '')]) assert.equal(x, null);
});

// ================================================= tracé étape par étape, sources nationales
import { sameJourney } from '../src/routes.js';
import { readFinnish, readNorwegian, readBelgian, hasDirect } from '../src/pays.js';
test('tracé : même heure de départ mais autre ville, refusé', () => {
  const P = (n) => [50 + n, 4], G = (a, b, at) => ({ mode: 'REGIONAL_RAIL', scheduledStartTime: at, from: { lat: P(a)[0], lon: 4 }, to: { lat: P(b)[0], lon: 4 } }), L = (a, b, at) => ({ mode: 'train', a: P(a), b: P(b), start: at }), W = { mode: 'walk' };
  const t1 = '2030-01-01T10:00:00Z', t2 = '2030-01-01T12:00:00Z', mine = [W, L(0, 1, t1), W, L(1, 2, t2)];
  assert.ok(sameJourney({ legs: [{ mode: 'WALK' }, G(0, 1, t1), G(1, 2, t2)] }, mine)); assert.ok(!sameJourney({ legs: [G(0, 2, t1)] }, mine)); assert.ok(!sameJourney({ legs: [G(0, 3, t1), G(3, 2, t2)] }, mine)); assert.ok(!sameJourney({ legs: [G(0, 1, t1), G(1, 2, t1)] }, mine));
});
test('sources nationales : retard, quai, train inconnu', () => {
  const l = { mode: 'train', start: '2030-01-01T10:00+02:00', stop: '2030-01-01T11:30+02:00' };
  const fi = [{ cancelled: false, timeTableRows: [{ type: 'DEPARTURE', scheduledTime: '2030-01-01T08:00:00Z', liveEstimateTime: '2030-01-01T08:07:00Z', commercialTrack: '5' }, { type: 'ARRIVAL', scheduledTime: '2030-01-01T09:30:00Z', commercialTrack: '2' }] }];
  assert.deepEqual(readFinnish(fi, l), { dep: 7, arr: null, platform: '5', arrPlatform: '2', cancelled: false }); assert.equal(readFinnish([], l), null); assert.equal(readFinnish(fi, { ...l, start: '2030-01-01T10:05+02:00' }), null);
  const no = { data: { trip: { tripPatterns: [{ legs: [{ mode: 'rail', realtime: true, aimedStartTime: l.start, expectedStartTime: '2030-01-01T10:03+02:00', aimedEndTime: l.stop, expectedEndTime: l.stop, fromEstimatedCall: { quay: { publicCode: '8' } }, toEstimatedCall: { cancellation: true } }] }] } } };
  assert.deepEqual(readNorwegian(no, l), { dep: 3, arr: 0, platform: '8', arrPlatform: null, cancelled: true }); assert.equal(readNorwegian({}, l), null);
  const s = (x) => String(+new Date(x) / 1000), be = { stops: { stop: [{ scheduledDepartureTime: s(l.start), departureDelay: '120', platform: '7' }, { scheduledArrivalTime: s(l.stop), arrivalDelay: '0', platform: '?' }] } };
  assert.deepEqual(readBelgian(be, l), { dep: 2, arr: 0, platform: '7', arrPlatform: null, cancelled: false }); assert.equal(readBelgian(null, l), null);
  assert.ok(hasDirect({ mode: 'train', operator: 'VR', line: 'IC 27' })); assert.ok(!hasDirect({ mode: 'bus', operator: 'VR', line: '27' })); assert.ok(!hasDirect({ mode: 'train', operator: 'NMBS/SNCB', line: '' }));
});

test('CO2 : énergie, pays, double emploi', () => {
  for (const [c, p] of Object.entries({ CH: [46.517, 6.629], FR: [48.85, 2.35], GB: [51.5, -0.1], LU: [49.6, 6.13], BE: [50.84, 4.34], PL: [52.23, 21], NO: [59.91, 10.75], PT: [38.71, -9.13], GR: [37.99, 23.72] })) assert.equal(carbone.countryAt(p), c, c);
  const T = (title, a, b, o) => carbone.carbon({ type: 'train', title, path: [a, b], ...o }), g = (c) => (c.train * 1000) / c.km;
  const north = T('ScotRail', [56.82, -5.1], [57, -5.83]), belt = T('ScotRail', [55.86, -4.25], [55.95, -3.19]); assert.deepEqual(Object.keys(north.parts), ['di']); assert.deepEqual(Object.keys(belt.parts), ['el']); assert.ok(g(north) > 3 * g(belt));
  const night = T('Caledonian Sleeper', [51.53, -0.13], [56.82, -5.1]), back = T('Caledonian Sleeper', [56.82, -5.1], [51.53, -0.13]); assert.ok(night.parts.el[0] > night.parts.di[0]); assert.ok(Math.abs(night.train - back.train) < 0.5);
  assert.ok(g(T('IC', [52.23, 21], [50.06, 19.94])) > 8 * g(T('IC', [48.85, 2.35], [45.76, 4.85]))); assert.equal(Object.keys(carbone.GRID).join(), Object.keys(carbone.LAND).join());
  const two = T('Trajet', [50.84, 4.34], [48.85, 2.35], { legs: [{ mode: 'train', operator: 'SNCB', a: [50.84, 4.34], b: [50.63, 3.07] }, { mode: 'coach', operator: 'x', a: [50.63, 3.07], b: [48.85, 2.35] }] }); assert.deepEqual(Object.keys(two.parts).sort(), ['el', 'road']);
  const I = (id, a, b, custom) => ({ id, type: 'train', custom, start: `2030-01-01T${a}:00Z`, stop: `2030-01-01T${b}:00Z` }), r = carbone.taken([I('p', '16:00', '20:00'), I('m', '12:00', '17:00', true), I('z', '21:00', '22:00')]); assert.deepEqual([r.out.map((i) => i.id), r.off.map((i) => i.id)], [['m', 'z'], ['p']]);
});
test('via : les identifiants de gare de toute l’Europe passent, rien d’autre', () => {
  for (const id of ['gb-national-rail_910GYORK', 'be-sncb_S8814001', 'at-Railway-Current-Reference-Data-2026_Pat:49:1349', 'ch-opentransportdataswiss27_Parentch:1:sloid:5300', 'fr-horaires-sncf_FR::LMU:8d3fa4b0-cb0a-11e8-8bfa-f784c1c7c611:']) assert.ok(STATION.test(id), id);
  for (const id of ['York', '53.9,-1.1', 'a b_c', 'x_a,y_b', '', `gb_${'x'.repeat(200)}`, '&via=1_2']) assert.ok(!STATION.test(id), id);
});
test('via un lieu sans gare : la gare d’abord, sinon l’arrêt le mieux desservi', () => {
  const at = [56.68, -5.1], bus = { stopId: 'g_1', modes: ['BUS'], lat: 56.681, lon: -5.1, importance: 0.000005 }, coach = { stopId: 'g_2', modes: ['COACH'], lat: 56.682, lon: -5.106, importance: 0.0014 }, rail = { stopId: 'g_3', modes: ['REGIONAL_RAIL'], lat: 56.69, lon: -5.12, importance: 0.0003 };
  assert.equal(bestStop([bus, coach], at).stopId, 'g_2'); assert.equal(bestStop([coach, rail, bus], at).stopId, 'g_3'); assert.equal(bestStop([], at), null); assert.equal(bestStop([{ stopId: 'g_4', lat: 1, lon: 1 }], at), null);
});
test('recherche de lieu : le village avant les rues qui portent son nom', () => {
  const x = (name, o) => ({ name, country: 'GB', type: 'PLACE', lat: 1, lon: 1, areas: [{ name: o.area || 'Z', default: true }], ...o });
  const got = placeList([x('Glencoe Road', { type: 'STOP', id: 'a_1', modes: ['BUS'], area: 'A' }), x('Glencoe', { country: 'US', category: 'town' }), x('GLENCOE', { category: 'power_pole' }), x('Glencoe', { category: 'village', area: 'Highland' }), x('Glencoe', { category: 'pub_16', area: 'B' })], 'glencoe ');
  assert.deepEqual(got.map((p) => p.area), ['Highland', 'A', 'B']); assert.equal(got[1].road, true); assert.equal(got[0].id, undefined);
});
test('bilan : le prévu ne compte jamais comme fait', () => {
  const c = (km, kg, ...l) => ({ km, train: kg, lands: Object.fromEntries(l.map((x) => [x, 1])) }), rows = [{ c: c(100, 4, 'CH', 'FR'), from: 0, to: 10 }, { c: c(200, 10, 'GB', 'FR'), from: 20, to: 40 }, { c: c(300, 6, 'FR'), from: 50, to: 60 }];
  const at = (t) => { const x = carbone.soFar(rows, t); return [x.km, x.kg, x.trains, [...x.lands].sort().join()]; };
  assert.deepEqual(at(-1), [0, 0, 0, '']); assert.deepEqual(at(15), [100, 4, 1, 'CH,FR']); assert.deepEqual(at(30), [200, 9, 2, 'CH,FR,GB']); assert.deepEqual(at(60), [600, 20, 3, 'CH,FR,GB']);
  let last = -1; for (let t = -5; t < 70; t++) { const { km } = carbone.soFar(rows, t); assert.ok(km >= last && km <= 600); last = km; }
});
test('Suède : quai, retard et suppression du bon train, rien si les heures ne collent pas', async () => {
  const { readSwedish } = await import('../src/pays.js');
  const r = (ActivityType, t, o = {}) => ({ ActivityType, AdvertisedTimeAtLocation: `2027-02-03T${t}:00.000+01:00`, ...o }), d = (...l) => ({ RESPONSE: { RESULT: [{ TrainAnnouncement: l }] } }), l = { start: '2027-02-03T09:17+01:00', stop: '2027-02-03T12:30+01:00' };
  assert.deepEqual(readSwedish(d(r('Avgang', '09:17', { TrackAtLocation: '12b', EstimatedTimeAtLocation: '2027-02-03T09:24:00.000+01:00' }), r('Ankomst', '10:05'), r('Ankomst', '12:30', { TrackAtLocation: '3' })), l), { dep: 7, arr: null, platform: '12b', arrPlatform: '3', cancelled: false });
  assert.equal(readSwedish(d(r('Avgang', '09:17', { Canceled: true, TrackAtLocation: 'x' })), l).cancelled, true); assert.equal(readSwedish(d(r('Avgang', '09:17', { TrackAtLocation: 'x' })), l).platform, null);
  assert.equal(readSwedish(d(r('Avgang', '09:40')), l), null); assert.equal(readSwedish({}, l), null);
});
test('Suède : ordre des voitures lu tel qu’annoncé, jamais deviné', async () => {
  const { swedishOrder } = await import('../src/pays.js'), l = { start: '2027-02-03T09:17+01:00' }, d = (...t) => ({ RESPONSE: { RESULT: [{ TrainAnnouncement: [{ ActivityType: 'Avgang', AdvertisedTimeAtLocation: '2027-02-03T09:17:00.000+01:00', TrainComposition: t.map((Description) => ({ Description })) }] }] } });
  assert.deepEqual(swedishOrder(d('Vagnsordning Lok-6-5-4'), l).map((c) => c.n || c.t), ['locomotive', '6', '5', '4']); assert.deepEqual(swedishOrder(d('Långt tåg.', 'Vagnsordning 3-2-1'), l).map((c) => c.n), ['3', '2', '1']);
  assert.deepEqual(swedishOrder(d('Långt tåg.'), l), []); assert.deepEqual(swedishOrder({}, l), []);
});

test('Lieux : « New Castle » trouve la gare de Newcastle', () => {
  const x = (name, o) => ({ name, lat: 54, lon: -1, country: 'GB', areas: [{ name: o.area, default: true }], ...o });
  const got = placeList([x('New Castle', { category: 'castle_14', area: 'Monmouthshire' }), x('Newcastle', { type: 'STOP', id: 'gb_N', modes: ['LONG_DISTANCE'], area: 'Newcastle upon Tyne' })], 'New Castle');
  assert.equal(got[0].id, 'gb_N');
});

test('Cours : celui du jour n’est pas figé, la BCE ne l’a peut-être pas encore publié', async () => {
  const kept = new Map(), real = globalThis.fetch;
  const env = { DB: { prepare: (q) => ({ bind: (k, v) => ({ first: async () => (kept.has(k) ? { v: kept.get(k) } : null), run: async () => { kept.set(k, v); } }) }) } };
  globalThis.fetch = async (url) => (String(url).includes('frankfurter') ? Response.json({ rates: { CHF: 1.1 } }) : new Response('', { status: 500 }));
  try {
    const today = new Date().toISOString().slice(0, 10);
    await rates(env, today);
    assert.ok(!kept.has(`fx:GBP:${today}`));
    await rates(env, '2026-01-05');
    assert.equal(kept.get('fx:GBP:2026-01-05'), '1.1');
  } finally { globalThis.fetch = real; }
});

test('Heure de recherche : lue à l’heure du lieu de départ, changements d’heure compris', async () => {
  const { instant, zoneOf } = await import('../public/calc.js');
  const at = (w, z) => instant(w, z).toISOString().slice(0, 16);
  assert.equal(at('2027-02-03T08:00', zoneOf('GB')), '2027-02-03T08:00');
  assert.equal(at('2027-02-03T08:00', zoneOf('CH')), '2027-02-03T07:00');
  assert.equal(at('2027-07-01T08:00', zoneOf('GB')), '2027-07-01T07:00');
  assert.equal(at('2027-03-28T03:30', zoneOf('CH')), '2027-03-28T01:30');
  assert.equal(at('2027-10-31T04:00', zoneOf('FR')), '2027-10-31T03:00');
  assert.equal(zoneOf(null), null);
});

test('Étape en double : gardée une fois, et un train n’est pas sa propre correspondance', async () => {
  const { unique, follows } = await import('../public/calc.js');
  const a = { id: 'x1', type: 'train', start: '2027-02-09T16:02+00:00', stop: '2027-02-09T17:27+00:00' };
  assert.equal(unique([a, { ...a }]).length, 1);
  assert.equal(follows(a, { ...a }), false);
  assert.equal(follows(a, { ...a, id: 'x2', start: '2027-02-09T17:40+00:00' }), true);
  assert.equal(follows(a, { id: 'h', type: 'hotel', start: '2027-02-09T18:00+00:00' }), false);
});

test('Même train sous deux identifiants ou étape validée deux fois : gardé une fois', async () => {
  const { unique } = await import('../public/calc.js');
  const a = { id: 't4', type: 'train', day: '2027-02-10', title: 'A', from: 'Stirling', to: 'Perth', start: '07:50', stop: '11:30' };
  assert.deepEqual(unique([a, { ...a, id: 'x1', title: 'B' }]).map((i) => i.id), ['t4']);
  assert.equal(unique([a, { ...a, id: 'x2', start: '11:40', stop: '15:34' }]).length, 2);
  const p = { id: 'x3', type: 'plan', day: '2027-02-10', title: 'Repas' };
  assert.equal(unique([p, { ...p, id: 'x4' }]).length, 1);
  assert.equal(unique([p, { ...p, id: 'x5', title: 'Musée' }]).length, 2);
  assert.equal(unique([p, { ...p, title: 'Dîner' }])[0].title, 'Dîner');
});



// ---- Allemagne : lecture de l'API Timetables de Deutsche Bahn, sur des réponses inventées au vrai format
const DE = { a: [50.1071, 8.6638], b: [52.5256, 13.3695], line: 'ICE 692', start: '2027-03-10T10:14:00+01:00', stop: '2027-03-10T14:26:00+01:00' };
const DE_PLAN = { 8000105: `<timetable station="Frankfurt(Main)Hbf"><s id="-77-2703100850-5"><tl f="F" t="p" o="80" c="ICE" n="692"/><ar pt="2703101010" pp="7"/><dp pt="2703101014" pp="7" ppth="Fulda|Berlin Hbf"/></s><s id="12-2703101014-1"><tl c="RE" n="4512"/><dp pt="2703101014" pp="3" l="50"/></s></timetable>`,
  8011160: `<timetable/>`, 8098160: `<timetable station="Berlin Hbf (tief)"><s id="-77-2703100850-11"><tl c="ICE" n="692"/><ar pt="2703101426" pp="2"/></s></timetable>` };
const DE_NOW = { 8000105: `<timetable><s id="-77-2703100850-5" eva="8000105"><m id="r1" t="h"/><dp ct="2703101031" cp="9"><m id="r2" t="d" c="38"/></dp></s><s id="12-2703101014-1"><dp cs="c" clt="2703100900"/></s></timetable>`, 8098160: `<timetable><s id="-77-2703100850-11"><ar ct="2703101441"/></s></timetable>` };
const withGermany = async (fn, over) => {
  const g = await import('../src/allemagne.js'), was = globalThis.fetch, asked = []; g.setGerman('clientclientclient1:secretsecretsecret1');
  globalThis.fetch = async (url, init) => { asked.push([String(url), init]); if (over) return over(url); const [, kind, eva] = String(url).match(/\/(plan|fchg)\/(\d+)/); const t = (kind === 'plan' ? DE_PLAN : DE_NOW)[eva]; return new Response(t || '', { status: t ? 200 : 404 }); };
  try { return await fn(g, asked); } finally { globalThis.fetch = was; g.setGerman(''); }
};
test('Allemagne : gare la plus proche, quais souterrains compris, rien ailleurs', async () => {
  const { germanStation } = await import('../src/allemagne.js');
  assert.deepEqual(germanStation(DE.b), ['8011160', '8098160']); assert.equal(germanStation([50.943, 6.9587])[0], '8000207');
  for (const p of [[46.5168, 6.6291], [48.8768, 2.3592], [51.5308, -0.1260], [47.5476, 7.5896], null]) assert.equal(germanStation(p), null);
});
test('Allemagne : heure de la gare, été comme hiver', async () => {
  const { germanTime } = await import('../src/allemagne.js');
  assert.equal(germanTime('2027-01-10T23:30:00Z'), '2701110030'); assert.equal(germanTime('2027-07-10T08:05:00Z'), '2707101005'); assert.equal(germanTime('2027-03-10T10:14:00+01:00'), '2703101014');
});
test('Allemagne : retard, changement de quai et arrivée au quai souterrain', () => withGermany(async (g, asked) => {
  assert.deepEqual(await g.german(DE), { dep: 17, arr: 15, platform: '9', arrPlatform: '2', cancelled: false, db: true });
  assert.match(asked[0][0], /\/plan\/8000105\/270310\/10$/); assert.equal(asked[0][1].headers['DB-Client-Id'], 'clientclientclient1'); assert.equal(asked[0][1].headers['DB-Api-Key'], 'secretsecretsecret1');
}));
test('Allemagne : ligne régionale, suppression, et bout étranger laissé à l’agrégateur', () => withGermany(async (g) => {
  const r = await g.german({ ...DE, line: 'RE 50', b: [47.5476, 7.5896] });
  assert.deepEqual(r, { dep: null, arr: null, platform: '3', arrPlatform: null, cancelled: true, db: true, part: true });
  assert.deepEqual(g.fill({ dep: 4, arr: null, platform: '9', arrPlatform: null, cancelled: false, part: true }, { dep: 1, arr: 6, platform: '7', arrPlatform: '5', cancelled: false }), { dep: 4, arr: 6, platform: '9', arrPlatform: '5', cancelled: false });
}));
test('Allemagne : un autre train à la même minute n’est jamais pris pour le bon', () => withGermany(async (g) => {
  assert.equal(await g.german({ ...DE, line: 'ICE 999', b: null }), null); assert.equal(await g.german({ ...DE, line: '', b: null }), null); assert.equal(await g.german({ ...DE, line: 'IC 692', b: null }), null);
}));
test('Allemagne : sans changement publié, le quai prévu et un retard inconnu', async () => {
  const { readStops, readEvent } = await import('../src/allemagne.js'), [s] = readStops(DE_PLAN[8000105]);
  assert.deepEqual(readEvent(s, 'dp', []), { late: null, platform: '7', cancelled: false });
});
test('Allemagne : les trains de correspondance cités dans un passage ne sont pas lus', async () => {
  const { readStops } = await import('../src/allemagne.js');
  const s = readStops('<timetable><s id="1-2703101014-2"><conn id="c" ts="1"><s id="9-9-9"><dp ct="2703101200"/></s></conn><ref><tl c="IC" n="1"/></ref><tl c="ICE" n="2"/><dp pt="2703101014"/></s></timetable>');
  assert.equal(s.length, 1); assert.equal(s[0].tl.n, '2'); assert.equal(s[0].dp.pt, '2703101014'); assert.deepEqual(readStops(''), []);
});
test('Allemagne : clé refusée, service muet et quota', async () => {
  await withGermany(async (g) => assert.equal(await g.germanOk('a:b'), false), () => new Response('', { status: 401 }));
  await withGermany(async (g) => assert.equal(await g.germanOk('a:b'), null), () => new Response('', { status: 503 }));
  await withGermany(async (g) => { assert.equal(g.germanKey('court', 'x'), null); let n = 0; for (let i = 0; i < 80; i++) n += await g.germanOk('a:b') ? 1 : 0; assert.ok(n <= 50, `${n} appels`); }, () => new Response('<timetable/>'));
});
