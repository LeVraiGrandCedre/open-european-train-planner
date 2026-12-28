// Lignes à grande vitesse (≥ 250 km/h) d'après OpenStreetMap, © contributeurs OpenStreetMap, licence ODbL.
// Entrée : réponses Overpass de way["highspeed"="yes"]["railway"="rail"](zone);out tags geom;
// node construire.mjs reponse1.json … > ../src/lgv.js
import { readFileSync } from 'node:fs';
import { thin } from '../../src/routes.js';
import { vector } from '../../public/calc.js';
const ways = new Map();
for (const f of process.argv.slice(2)) for (const e of JSON.parse(readFileSync(f)).elements) ways.set(e.id, e);
const kmh = (t = '') => (/mph/.test(t) ? Math.round(parseInt(t, 10) * 1.609) : parseInt(t, 10) || 0);
let list = [...ways.values()].map((e) => ({ v: Math.max(...['', ':forward', ':backward'].map((k) => kmh(e.tags[`maxspeed${k}`]))), p: e.geometry.map((g) => [g.lat, g.lon]) })).filter((w) => w.v >= 250 && w.p.length > 1);
// Bout à bout, à vitesse égale.
const key = (p) => p.map((x) => x.toFixed(6)).join(), ends = new Map(), put = (w) => { for (const k of [key(w.p[0]), key(w.p.at(-1))]) ends.set(k, [...(ends.get(k) || []), w]); };
list.forEach(put);
const chains = [];
for (const w of list) {
  if (w.used) continue; w.used = true;
  let p = w.p;
  for (const side of [0, 1]) { for (;;) { const k = key(p.at(-1)), n = (ends.get(k) || []).find((x) => !x.used && x.v === w.v); if (!n) break; n.used = true; p = [...p, ...(key(n.p[0]) === k ? n.p : [...n.p].reverse()).slice(1)]; } p = [...p].reverse(); }
  chains.push({ v: w.v, p, km: p.reduce((s, x, n) => s + (n ? vector(p[n - 1], x).km : 0), 0) });
}
// Une seule des deux voies : on ne garde un morceau que s'il s'écarte de plus de 80 m de ce qui l'est déjà.
const cell = (p) => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)}`, grid = new Map();
const near = (p) => { const [a, b] = cell(p).split(',').map(Number); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of grid.get(`${a + i},${b + j}`) || []) if (vector(p, s).km < 0.08) return true; return false; };
const dense = (p) => p.flatMap((x, n) => { if (!n) return [x]; const d = vector(p[n - 1], x).km, k = Math.max(1, Math.ceil(d / 0.06)); return [...Array(k)].map((_, i) => [0, 1].map((c) => p[n - 1][c] + ((i + 1) / k) * (x[c] - p[n - 1][c]))); });
const out = [];
for (const c of chains.sort((a, b) => b.km - a.km)) {
  let run = [];
  const flush = () => { if (run.length > 8) out.push({ v: c.v, p: thin(run, 0.0008) }); run = []; };
  const pts = dense(c.p), fresh = pts.map((x) => !near(x));
  pts.forEach((x, n) => (fresh[n] ? run.push(x) : flush())); flush();
  pts.forEach((x) => { const k = cell(x); grid.set(k, [...(grid.get(k) || []), x]); });
}
// Paris-Londres par Lille et le tunnel : les données d'horaires font passer l'Eurostar par Boulogne. Calculé une fois (plus court chemin sur ces mêmes voies), dans eurostar.json.
const es = JSON.parse(readFileSync(new URL('./eurostar.json', import.meta.url)));
const enc = (p) => { let s = '', a = [0, 0]; for (const x of p) for (const k of [0, 1]) { const v = Math.round(x[k] * 1e4), d = v - a[k]; a[k] = v; let u = d < 0 ? -2 * d - 1 : 2 * d; do { s += String.fromCharCode((u >= 32 ? 32 + (u % 32) : u) + 63); u = Math.floor(u / 32); } while (u > 0); } return s; };
const by = {}; for (const o of out) (by[o.v] ??= []).push(enc(o.p));
console.log(`// Produit par tools/lgv/construire.mjs. © contributeurs OpenStreetMap, ODbL. Vitesse maximale en km/h, puis tracés encodés (précision 4).\nexport const LGV = ${JSON.stringify(by)};\nexport const EUROSTAR = ${JSON.stringify(enc(es))};`);
console.error(chains.length, 'chaînes', out.length, 'tracés', out.reduce((n, o) => n + o.p.length, 0), 'points');
