// Trains en circulation autour d'un point, d'après l'horaire et les retards annoncés (Transitous). Ce ne sont pas des positions GPS.
// Le calcul tourne dans un Durable Object : la réponse est trop lourde pour le temps de calcul d'un Worker gratuit.
import { vector, project } from '../public/calc.js';
import { agent } from './config.js';
const KIND = { HIGHSPEED_RAIL: 'tgv', LONG_DISTANCE: 'ic', NIGHT_RAIL: 'ic', REGIONAL_FAST_RAIL: 'ter', REGIONAL_RAIL: 'ter', SUBURBAN: 'ter' };
export const STEP = 30000, SHOTS = 11;
export function unpack(text, digits) {
  const out = [], f = 10 ** digits; let i = 0, lat = 0, lon = 0;
  const next = () => { let r = 0, s = 0, b; do { b = text.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < text.length) { lat += next(); lon += next(); out.push([lat / f, lon / f]); }
  return out;
}
// Part du chemin faite après t secondes : départ et arrivée progressifs, vitesse constante entre les deux.
export function run(t, T, D, a = 0.25) {
  if (t <= 0) return 0; if (t >= T) return 1;
  const d = T * T - (4 * D) / a, acc = d > 0 ? a : (4 * D) / (T * T), v = d > 0 ? ((T - Math.sqrt(d)) * a) / 2 : (acc * T) / 2, up = v / acc;
  return (t < up ? (acc * t * t) / 2 : t > T - up ? D - (acc * (T - t) ** 2) / 2 : (v * up) / 2 + v * (t - up)) / D;
}
// Positions toutes les 30 s entre deux arrêts. Fonction pure.
// Avec une vraie position récente et sur la voie, elle remplace le calcul.
export function shots(s, now, digits = 4, fix = null) {
  const line = unpack(s.polyline, digits), cum = [0], dep = Date.parse(s.departure), arr = Date.parse(s.arrival);
  if (line.length < 2 || !(arr > dep)) return null;
  for (let n = 1; n < line.length; n++) cum.push(cum[n - 1] + vector(line[n - 1], line[n]).km);
  const D = cum.at(-1), hit = fix && now - fix.t < 120000 && now - fix.t > -30000 ? project(line, cum, fix.p) : null, gps = !!hit && hit.off < 0.5 && dep < now;
  const v = gps ? fix.kmh ?? Math.min(300, (D - hit.km) / Math.max(1 / 60, (arr - fix.t) / 3600e3)) : 0;
  const out = []; let n = 1;
  for (let k = 0; k < SHOTS; k++) {
    const km = gps ? Math.min(D, hit.km + (v * (now + k * STEP - fix.t)) / 3600e3) : D * run((now + k * STEP - dep) / 1000, (arr - dep) / 1000, cum.at(-1) * 1000);
    while (n < cum.length - 1 && cum[n] < km) n++;
    const u = cum[n] > cum[n - 1] ? (km - cum[n - 1]) / (cum[n] - cum[n - 1]) : 0;
    out.push([0, 1].map((j) => +(line[n - 1][j] + u * (line[n][j] - line[n - 1][j])).toFixed(4)));
  }
  return { pts: out, kmh: gps ? Math.round(v) : Math.round(D / ((arr - dep) / 3600e3)), ...(gps && { gps: true }) };
}
// Pays qui publient de vraies positions, reliées aux trains par leur identifiant : Finlande (Digitraffic, GPS) et Norvège (Entur).
const FEEDS = [
  { near: ([a, b]) => a > 59.7 && a < 70.2 && b > 20.5 && b < 31.6, id: (t) => t.match(/_fi-digitraffic_(\d+)_/)?.[1],
    load: async () => (await ask('https://rata.digitraffic.fi/api/v1/train-locations/latest/', { 'Digitraffic-User': 'open-european-train-planner' })).map((x) => [String(x.trainNumber), { p: [x.location.coordinates[1], x.location.coordinates[0]], t: Date.parse(x.timestamp), kmh: x.speed }]) },
  { near: ([a, b]) => a > 57.8 && a < 71.3 && b > 4.4 && b < 20.6, id: (t) => t.match(/_no-Entur_(\w+:ServiceJourney:.+)$/)?.[1],
    load: async () => (await ask('https://api.entur.io/realtime/v2/vehicles/graphql', { 'ET-Client-Name': 'open-european-train-planner', 'Content-Type': 'application/json' }, JSON.stringify({ query: '{vehicles(mode:RAIL){lastUpdated location{latitude longitude} speed serviceJourney{id}}}' }))).data.vehicles.filter((x) => x.location && x.serviceJourney?.id).map((x) => [x.serviceJourney.id, { p: [x.location.latitude, x.location.longitude], t: Date.parse(x.lastUpdated), kmh: null }]) },
];
async function ask(url, headers, body) {
  const res = await fetch(url, { method: body ? 'POST' : 'GET', body, headers: { 'User-Agent': agent(), ...headers }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`positions ${res.status}`);
  return res.json();
}
// Sans réponse, on garde l'estimation.
async function fixesNear(p) {
  const f = FEEDS.find((x) => x.near(p)); if (!f) return null;
  try { const all = new Map(await f.load()); return (id) => all.get(f.id(id || '')) || null; } catch (e) { console.error('positions', e.message); return null; }
}
export function pick(list, p, reach, now, fixes = null) {
  const seen = new Set(), out = [];
  for (const s of list) {
    if (!KIND[s.mode] || Date.parse(s.departure) > now + 60000 || Date.parse(s.arrival) < now) continue;
    // Rames couplées, ou même train publié par deux pays : une seule fois.
    const key = [s.departure, s.arrival, s.from.lat.toFixed(2), s.to.lat.toFixed(2)].join(); if (seen.has(key)) continue;
    const x = shots(s, now, 4, fixes?.(s.trips?.[0]?.tripId)); if (!x || Math.min(vector(p, x.pts[0]).km, vector(p, x.pts.at(-1)).km) > reach) continue;
    seen.add(key);
    out.push({ id: s.trips?.[0]?.tripId || null, name: String(s.trips?.[0]?.displayName || s.trips?.[0]?.routeShortName || 'Train').replace(/^EST /, 'Eurostar ').replace(/^TGV INOUI /, 'TGV ').replace(/ \(.*\)$/, '').slice(0, 24), kind: KIND[s.mode], to: s.to.name, start: s.scheduledDeparture, late: Math.max(0, Math.round((Date.parse(s.arrival) - Date.parse(s.scheduledArrival)) / 60000)), live: !!s.realTime, km: vector(p, x.pts[0]).km, ...x });
  }
  return out.sort((a, b) => a.km - b.km).slice(0, 60).map(({ km, ...x }) => x);
}
const kept = new Map();
export async function trainsAround(p, wide, now = Date.now()) {
  const reach = wide ? 100 : 40, c = p.map((x) => Math.round(x * 5) / 5), key = `${c}|${wide}`, old = kept.get(key), dy = reach / 111, dx = dy / Math.cos((c[0] * Math.PI) / 180);
  let list = old && now - old.at < 4 * 60000 ? old.list : null;
  if (!list) {
    const iso = (t) => new Date(t).toISOString().slice(0, 19) + 'Z';
    const res = await fetch(`https://api.transitous.org/api/v5/map/trips?${new URLSearchParams({ min: `${(c[0] - dy).toFixed(3)},${(c[1] - dx).toFixed(3)}`, max: `${(c[0] + dy).toFixed(3)},${(c[1] + dx).toFixed(3)}`, startTime: iso(now), endTime: iso(now + 6 * 60000), zoom: '7', precision: '4' })}`, { headers: { 'User-Agent': agent() }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`trains ${res.status}`);
    list = (await res.json()).filter((s) => KIND[s.mode]);
    if (kept.size > 4) kept.clear();
    kept.set(key, { at: now, list });
  }
  return { at: now, step: STEP, trains: pick(list, p, reach + 15, now, await fixesNear(p)) };
}
