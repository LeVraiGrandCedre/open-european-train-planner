// Itinéraires porte à porte dans toute l'Europe : Transitous (données ouvertes, sans clé, usage non commercial).
// Sert aussi de deuxième source pour les trains du programme quand la première ne répond pas.
import { decode, vector, onFoot, SET, kms, project } from '../public/calc.js';
import { eurostar } from './highspeed.js';
import { direct } from './pays.js';
import { fill } from './allemagne.js';
import { agent } from './config.js';

const API = 'https://api.transitous.org/api';
const ask = async (path, q, ttl) => {
  const res = await fetch(`${API}${path}?${new URLSearchParams(q)}`, { headers: { 'User-Agent': agent() }, signal: AbortSignal.timeout(12000), cf: { cacheTtl: ttl, cacheEverything: true } });
  if (!res.ok) throw new Error(`source ${res.status}`);
  return res.json();
};
// Marche acceptée jusqu'à 45 min : les jours fériés, les bus de ville ne roulent pas toujours.
const FEET = { maxPreTransitTime: '2700', maxPostTransitTime: '2700' };
export const COORD = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/;

// Tous les pays d'Europe reliés au rail, îles comprises.
const EUROPE = /^(GB|IE|FR|CH|LI|BE|NL|LU|DE|AT|IT|SM|VA|MC|AD|ES|PT|DK|SE|NO|FI|EE|LV|LT|PL|CZ|SK|HU|SI|HR|BA|RS|ME|MK|XK|AL|GR|BG|RO|MD|UA|TR|IS|MT|CY)$/;
const RAILS = /RAIL|LONG_DISTANCE|SUBURBAN|SUBWAY|TRAM/;
const TOWN = /^(place|city|town|village|hamlet|suburb|quarter|locality|isolated_dwelling|island)/, plain = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// « New Castle » et « Newcastle » sont le même nom : espaces et tirets ne comptent pas.
const joined = (x) => plain(x).replace(/ /g, '');
// Le nom exact d'abord (localité, puis gare) : sinon un village passe après toutes les rues qui portent son nom.
export function placeList(list, q) {
  const seen = new Set(), out = [], tier = (x) => (joined(x.name) !== joined(q) ? 2 : x.type === 'STOP' ? ((x.modes || []).some((m) => RAILS.test(m)) ? 0 : 1) : TOWN.test(x.category || '') ? 0 : 2);
  for (const x of list.map((x, n) => ({ x, n, t: tier(x) })).sort((a, b) => a.t - b.t || a.n - b.n).map((y) => y.x)) {
    if ((x.country && !EUROPE.test(x.country)) || /^(power|parking)/.test(x.category || '')) continue;
    const area = (x.areas || []).find((a) => a.default)?.name || (x.areas || []).filter((a) => a.adminLevel >= 6).at(0)?.name || '', k = `${x.name}|${area}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ name: x.name, area: area === x.name ? '' : area, stop: x.type === 'STOP', ...(x.type === 'STOP' && x.id ? { id: x.id, ...((x.modes || []).some((m) => RAILS.test(m)) ? {} : { road: true }) } : {}), lat: x.lat, lon: x.lon });
  }
  return out.slice(0, 8);
}
const isStation = (x, q) => x.type === 'STOP' && joined(x.name) === joined(q) && (x.modes || []).some((m) => RAILS.test(m));
export async function places(q, near) {
  const find = (text) => ask('/v1/geocode', { text, language: 'fr', numResults: '40', ...(near ? { place: near, placeBias: '3' } : {}) }, 86400);
  let list = await find(q);
  // La source ne fait pas ce rapprochement : sans gare à ce nom, on redemande en un seul mot.
  if (/^\p{L}+[ -]\p{L}+$/u.test(q) && !list.some((x) => isStation(x, q) && (!x.country || EUROPE.test(x.country)))) list = [...await find(q.replace(/[ -]/, '')), ...list];
  return placeList(list, q);
}

// Heure locale avec décalage, comme dans l'itinéraire : 2026-12-08T10:45+00:00
const formats = new Map();
export function local(iso, tz) {
  const d = new Date(iso), z = tz || 'Europe/Zurich';
  if (!formats.has(z)) formats.set(z, new Intl.DateTimeFormat('en-GB', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  const p = Object.fromEntries(formats.get(z).formatToParts(d).map((x) => [x.type, x.value]));
  const off = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(d / 60000) * 60000) / 60000), a = Math.abs(off);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}${off < 0 ? '-' : '+'}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
const late = (l, a, b) => (l.realTime && l[a] && l[b] ? Math.round((new Date(l[a]) - new Date(l[b])) / 60000) : null);
// « 2 (U5) » : la ligne est déjà affichée à côté.
const quayOf = (t) => String(t || '').replace(/\s*\(.*\)$/, '') || null;
const clean = (n) => String(n || '').replace(/ Hall [\d -]+$/, '');
const MODE = (l) => (l.mode === 'WALK' ? 'walk' : /RAIL|LONG_DISTANCE|HIGHSPEED|SUBURBAN/.test(l.mode) ? 'train' : /SUBWAY|METRO/.test(l.mode) ? 'metro' : l.mode === 'TRAM' ? 'tram' : /COACH/.test(l.mode) ? 'coach' : l.mode === 'BUS' ? 'bus' : 'other');
// Numéro international d'une gare suisse : « sloid:3000 » devient 8503000.
const uic = (id) => { const n = String(id || '').match(/^ch-.*sloid:(\d{1,5})(:|$)/)?.[1]; return n ? `85${n.padStart(5, '0')}` : undefined; };
function leg(l, tz) {
  const zf = l.from.tz || tz, zt = l.to.tz || tz;
  return {
    mode: MODE(l),
    from: clean(l.from.name), to: clean(l.to.name), start: local(l.scheduledStartTime || l.startTime, zf), stop: local(l.scheduledEndTime || l.endTime, zt),
    depDelay: late(l, 'startTime', 'scheduledStartTime'), arrDelay: late(l, 'endTime', 'scheduledEndTime'), platform: quayOf(l.from.track), arrPlatform: quayOf(l.to.track),
    line: /^[A-Z]{2}\d{5,}/.test(l.displayName || '') ? '' : l.displayName || l.routeShortName || '', operator: l.agencyName || '', headsign: l.headsign || '', cancelled: !!l.cancelled,
    // Tracé allégé (environ 300 m) : la carte des résultats ne redemande rien à la source.
    ...(l.legGeometry?.points ? { geo: thin(path(l), 0.003, 3) } : {}),
    a: [l.from.lat, l.from.lon], b: [l.to.lat, l.to.lon], crs: /^gb-/.test(l.from.stopId || '') && /^[A-Z]{3}$/.test(l.from.stopCode || '') ? l.from.stopCode : null, ch: /^ch-/.test(l.from.stopId || ''), ...(/^se-/.test(l.from.stopId || '') || /^se-/.test(l.to.stopId || '') ? { se: true } : {}), chTo: /^ch-/.test(l.to.stopId || ''), uic: uic(l.from.stopId), uicTo: uic(l.to.stopId), url: /^https?:/.test(l.agencyUrl || '') ? l.agencyUrl.slice(0, 120) : undefined, crsTo: /^gb-/.test(l.to.stopId || '') && /^[A-Z]{3}$/.test(l.to.stopCode || '') ? l.to.stopCode : null, dist: l.distance ? Math.round(l.distance) : null,
  };
}
// Lieu où passer sans connaître son arrêt (village, hôtel, adresse) : d'abord à 2 km, puis à 6. Une gare passe avant tout, sinon l'arrêt le mieux desservi.
export function bestStop(list, at) {
  const all = list.filter((x) => x.stopId && x.modes?.length), rail = all.filter((x) => x.modes.some((m) => /RAIL|LONG_DISTANCE|SUBURBAN/.test(m))), score = (x) => (x.importance || 0) / (1 + vector(at, [x.lat, x.lon]).km);
  return (rail.length ? rail : all).reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
}
export async function stopNear(at) {
  const [lat, lon] = at.split(',').map(Number);
  for (const km of [2, 6]) {
    const a = km / 111, b = a / Math.cos((lat * Math.PI) / 180), s = bestStop(await ask('/v1/map/stops', { min: `${(lat - a).toFixed(4)},${(lon - b).toFixed(4)}`, max: `${(lat + a).toFixed(4)},${(lon + b).toFixed(4)}` }, 86400), [lat, lon]);
    // Sans train à cet arrêt, on n'y passe qu'en car : ils sont alors toujours compris.
    if (s) return { id: s.parentId || s.stopId, road: !s.modes.some((m) => RAILS.test(m)) };
  }
  return null;
}
export const STATION = /^[\w.-]{2,120}_[^\s,]{1,120}$/;
// coach=false : sans les cars longue distance (le pass Interrail couvre les trains).
// via : gare imposée, et minutes sur place ; à 0, rester dans le même train compte aussi.
export async function routes(from, to, time, arrive, coach, via, stay = 0) {
  const data = await ask('/v5/plan', { fromPlace: from, toPlace: to, time, numItineraries: '8', language: 'fr', ...FEET, ...(via ? { via, ...(stay ? { viaMinimumStay: String(stay) } : {}) } : {}), ...(arrive ? { arriveBy: 'true' } : {}), ...(coach ? {} : { transitModes: 'RAIL,SUBWAY,TRAM,BUS,FERRY' }) }, 60);
  return (data.itineraries || []).slice(0, 12).map((i) => {
    const tz = i.legs.find((l) => l.from.tz)?.from.tz;
    // Les marches de moins d'une minute aux extrémités n'apprennent rien.
    const legs = i.legs.map((l) => leg(l, tz)).filter((l) => l.mode !== 'walk' || new Date(l.stop) - new Date(l.start) > 90000);
    return { start: local(i.startTime, tz), stop: local(i.endTime, i.legs.findLast((l) => l.to.tz)?.to.tz || tz), transfers: i.transfers, legs };
  }).filter((i) => i.legs.length);
}
// Prochains départs autour d'un point : tous les transports, dans l'ordre, une ligne et une direction groupées.
export async function nearby(at) {
  const { stopTimes } = await ask('/v5/stoptimes', { center: at, radius: '400', n: '60', language: 'fr' }, 30), out = new Map();
  for (const s of stopTimes || []) {
    const p = s.place, when = p.departure || p.scheduledDeparture;
    if (!when || new Date(when) < Date.now() - 30000) continue;
    const name = s.displayName || s.routeShortName || '', line = /^[A-Z]{2}\d{5,}/.test(name) ? '' : name, k = `${line}|${s.headsign}`;
    if (!out.has(k)) out.set(k, { mode: MODE(s), line, to: clean(s.headsign), stop: clean(p.name), track: quayOf(p.track), times: [] });
    const g = out.get(k);
    if (g.times.length < 3) g.times.push({ at: when, late: s.realTime && p.scheduledDeparture ? Math.round((new Date(when) - new Date(p.scheduledDeparture)) / 60000) : null, off: !!(s.cancelled || p.cancelled) });
  }
  return [...out.values()].slice(0, 24);
}
// Trajet en plusieurs trains, hors de Suisse : retard, quais et suppression de chaque tronçon.
export async function legsLive(item) {
  const rides = item.legs.filter((l) => l.mode !== 'walk').slice(0, 6), at = (p) => `${p[0]},${p[1]}`;
  // En route, seuls les trains des 3 prochaines heures comptent : on ménage un service bénévole.
  const reach = +new Date(rides[0].start) - Date.now() > 3 * 3600e3 ? 24 : 3;
  const legs = await Promise.all(rides.map(async (l) => {
    const dep = +new Date(l.start), end = +new Date(l.stop);
    if (end < Date.now() - 1800e3 || dep - Date.now() > reach * 3600e3) return null;
    // Source nationale d'abord, l'agrégateur ensuite.
    const own = await direct(l); if (own && !own.part) return own;
    try {
      const its = (await ask('/v5/plan', { fromPlace: at(l.a), toPlace: at(l.b), time: new Date(dep - 120000).toISOString(), numItineraries: '4' }, 60)).itineraries || [];
      const m = its.flatMap((i) => i.legs).find((x) => x.mode !== 'WALK' && Math.abs(new Date(x.scheduledStartTime) - dep) < 60000 && Math.abs(new Date(x.scheduledEndTime) - end) < 15 * 60000);
      return fill(own, m ? { dep: late(m, 'startTime', 'scheduledStartTime'), arr: late(m, 'endTime', 'scheduledEndTime'), platform: quayOf(m.from.track), arrPlatform: quayOf(m.to.track), cancelled: !!m.cancelled, notes: notesOf(m) } : null);
    } catch (e) { console.error('tronçon', e.message); return own; }
  }));
  if (!legs.some(Boolean)) return null;
  const notes = [...new Set(legs.flatMap((l) => l?.notes || []))].slice(0, 3);
  return { legs, ...(legs.some((l) => l?.db) ? { db: true } : {}), ...(notes.length ? { notes } : {}), platform: legs[0]?.platform || null, depDelay: legs[0]?.dep ?? null, arrPlatform: legs.at(-1)?.arrPlatform || null, arrDelay: legs.at(-1)?.arr ?? null, cancelled: legs.some((l) => l?.cancelled) };
}
// Messages de l'exploitant joints à un tronçon (travaux, incident, météo).
export const notesOf = (l) => [...new Set((l?.alerts || []).map((a) => String(a.headerText || a.descriptionText || '').slice(0, 200)).filter(Boolean))].slice(0, 2);
// Même train retrouvé par son heure de départ entre les deux gares.
export async function sameTrain(item) {
  if (!item.path) return null;
  const ride = item.legs?.find((l) => l.mode === 'train'), own = ride && (await direct(ride));
  const mine = own && { platform: own.platform, arrPlatform: own.arrPlatform, depDelay: own.dep, arrDelay: own.arr, cancelled: own.cancelled, ...(own.db ? { db: true } : {}) };
  if (own && !own.part) return mine;
  const at = (p) => `${p[0]},${p[1]}`, dep = +new Date(item.start);
  const data = await ask('/v5/plan', { fromPlace: at(item.path[0]), toPlace: at(item.path.at(-1)), time: new Date(dep - 20 * 60000).toISOString(), numItineraries: '4', transitModes: 'RAIL' }, 60).catch((e) => { if (mine) return {}; throw e; });
  for (const i of data.itineraries || []) for (const l of i.legs) {
    if (l.mode === 'WALK' || Math.abs(new Date(l.scheduledStartTime) - dep) > 60000) continue;
    const end = Math.abs(new Date(l.scheduledEndTime) - new Date(item.stop)) < 20 * 60000;
    return fill(mine, { platform: quayOf(l.from.track), arrPlatform: end ? quayOf(l.to.track) : null, depDelay: late(l, 'startTime', 'scheduledStartTime'), arrDelay: end ? late(l, 'endTime', 'scheduledEndTime') : null, cancelled: !!l.cancelled, ...(notesOf(l).length ? { notes: notesOf(l) } : {}) });
  }
  return mine;
}

// ---- tracé réel et arrêts, pour la carte
// Allège le tracé (Douglas-Peucker, environ 150 m).
export function thin(pts, eps = 0.0014, digits = 4) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const todo = [[0, pts.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [y1, x1] = pts[a], [y2, x2] = pts[b], dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
    let far = 0, at = 0;
    // Distance au segment, et non à la droite : un tracé en boucle garde sa forme.
    for (let n = a + 1; n < b; n++) {
      const u = len ? Math.max(0, Math.min(1, ((pts[n][1] - x1) * dx + (pts[n][0] - y1) * dy) / len)) : 0;
      const d = Math.hypot(pts[n][1] - x1 - u * dx, pts[n][0] - y1 - u * dy);
      if (d > far) { far = d; at = n; }
    }
    if (far > eps) { keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return pts.filter((_, n) => keep[n]).map(([a, b]) => [Math.round(a * 10 ** digits) / 10 ** digits, Math.round(b * 10 ** digits) / 10 ** digits]);
}
const path = (l) => decode(l.legGeometry.points, l.legGeometry.precision);
const calls = (l) => (l.intermediateStops || []).map((s) => [clean(s.name), Math.round(s.lat * 1e4) / 1e4, Math.round(s.lon * 1e4) / 1e4, local(s.scheduledDeparture || s.scheduledArrival, s.tz).slice(11, 16), local(s.scheduledArrival || s.scheduledDeparture, s.tz).slice(11, 16)]);
export async function trackOf(item) {
  const at = (p) => `${p[0]},${p[1]}`, dep = +new Date(item.start), end = +new Date(item.stop);
  const known = eurostar(item);
  if (known) return known;
  const plan = async (a, b, t, extra) => (await ask('/v5/plan', { fromPlace: at(a), toPlace: at(b), time: new Date(t).toISOString(), numItineraries: '4', ...extra }, 3600)).itineraries?.flatMap((i) => i.legs).filter((l) => l.mode !== 'WALK' && l.legGeometry?.points) || [];
  const rail = { transitModes: 'RAIL' }, a = item.path[0], b = item.path.at(-1);
  if (item.legs) {
    const rides = rideDeps(item.legs), found = await journey(item.legs);
    if (rides.some((l) => !found.get(l)?.legGeometry)) return null;
    const legs = rides.map((l) => found.get(l)), lines = legs.map((l) => thin(path(l), 0.0006));
    // « parts » : où finit chaque train dans le tracé, pour les montrer un par un.
    return { line: lines.flat(), parts: lines.map((l) => l.length), calls: legs.flatMap((l, n) => [...(n ? [[clean(l.from.name), l.from.lat, l.from.lon, local(l.scheduledStartTime, l.from.tz).slice(11, 16)]] : []), ...calls(l)]) };
  }
  const same = (l) => Math.abs(new Date(l.scheduledStartTime) - dep) < 60000;
  const direct = (await plan(a, b, dep - 20 * 60000, rail)).find((l) => same(l) && Math.abs(new Date(l.scheduledEndTime) - end) < 20 * 60000);
  if (direct) return { line: thin(path(direct)), calls: calls(direct) };
  // Train de nuit écossais : la rame se sépare à Édimbourg, le calculateur le connaît en deux morceaux.
  if (!/sleeper/i.test(item.title)) return null;
  const mid = [55.9524, -3.1882];
  const first = (await plan(a, b, dep - 20 * 60000, {})).find(same), last = (await plan(mid, b, end - 5.5 * 3600e3, rail)).find((l) => Math.abs(new Date(l.scheduledEndTime) - end) < 20 * 60000);
  if (!first || !last) return null;
  const up = path(first), gap = (p) => (p[0] - mid[0]) ** 2 + ((p[1] - mid[1]) * 0.56) ** 2;
  const cut = up.reduce((m, p, n) => (gap(p) < gap(up[m]) ? n : m), 0);
  return { line: [...thin(up.slice(0, cut + 1)), ...thin(path(last))], calls: [...calls(first).filter((c) => c[1] < 55.5), ['Edinburgh', mid[0], mid[1], local(last.scheduledStartTime, 'Europe/London').slice(11, 16)], ...calls(last)] };
}

// ---- voie réellement empruntée : quand le GPS du voyageur est loin du tracé (le calculateur prend le plus court,
// le train en prend parfois un autre), on repasse par la gare la plus proche de lui. Vaut partout où passe Transitous.
const HEAVY = /RAIL|LONG_DISTANCE|SUBURBAN/;
const dist = (line, p) => project(line, kms(line), p).off;
export async function retrace(item, track, at) {
  const line = track.line;
  if (!(line?.length > 1) || dist(line, at) < 0.8) return null;
  const box = (km) => { const a = km / 111, b = a / Math.cos((at[0] * Math.PI) / 180); return { min: `${(at[0] - a).toFixed(4)},${(at[1] - b).toFixed(4)}`, max: `${(at[0] + a).toFixed(4)},${(at[1] + b).toFixed(4)}` }; };
  let near = [];
  for (const km of [3, 10]) {
    near = (await ask('/v1/map/stops', box(km), 86400)).filter((s) => s.modes?.some((m) => HEAVY.test(m))).sort((a, b) => vector(at, [a.lat, a.lon]).km - vector(at, [b.lat, b.lon]).km);
    if (near.length) break;
  }
  // Le morceau à refaire : entre les deux arrêts desservis qui encadrent l'endroit.
  const index = (p) => line.reduce((best, q, n) => (vector(p, q).km < vector(p, line[best]).km ? n : best), 0);
  const marks = [0, ...(track.calls || []).map((c) => index([c[1], c[2]])), line.length - 1].sort((a, b) => a - b), here = index(at);
  const i0 = marks.findLast((n) => n < here) ?? 0, i1 = marks.find((n) => n > here) ?? line.length - 1, a = line[i0], b = line[i1];
  const rail = async (from, to) => {
    const data = await ask('/v5/plan', { fromPlace: from.join(), toPlace: to.join(), time: new Date(item.start).toISOString(), numItineraries: '6', transitModes: 'RAIL' }, 3600);
    return (data.itineraries || []).map((i) => i.legs.filter((l) => l.mode !== 'WALK' && l.legGeometry?.points).flatMap(path))
      .filter((g) => g.length > 1 && vector(from, g[0]).km < 1.5 && vector(to, g.at(-1)).km < 1.5)
      .sort((x, y) => kms(x).at(-1) - kms(y).at(-1))[0];
  };
  for (const s of near.slice(0, 2)) {
    const first = await rail(a, [s.lat, s.lon]), last = first && (await rail([s.lat, s.lon], b));
    if (!last) continue;
    const piece = thin([...first, ...last], 0.0006);
    // Il doit passer là où est le voyageur, sans faire un détour démesuré.
    if (dist(piece, at) > 0.5 || kms(piece).at(-1) > kms(line.slice(i0, i1 + 1)).at(-1) * 1.6 + 3) continue;
    const next = [...line.slice(0, i0), ...piece, ...line.slice(i1 + 1)];
    let seen = 0;
    const parts = track.parts?.map((n) => { const holds = i0 >= seen && i0 < seen + n; seen += n; return holds ? n + next.length - line.length : n; });
    return { ...track, line: next, ...(parts ? { parts } : {}) };
  }
  return null;
}

// ---- à pied, ou en ville : chemin réel entre deux points
const brief = (l) => ({ mode: MODE(l), line: l.displayName || l.routeShortName || '', min: Math.round((new Date(l.endTime) - new Date(l.startTime)) / 60000), to: clean(l.to.name), headsign: l.headsign || '', start: local(l.startTime, l.from.tz) });
export async function walk(from, to) {
  const d = (await ask('/v5/plan', { fromPlace: from, toPlace: to, time: new Date().toISOString(), directModes: 'WALK', transitModes: 'FERRY', numItineraries: '1', maxDirectTime: '5400' }, 300)).direct?.[0];
  const legs = d?.legs.filter((l) => l.legGeometry) || [];
  return legs.length ? { min: Math.round(d.duration / 60), dist: Math.round(legs.reduce((n, l) => n + (l.distance || 0), 0)), line: legs.flatMap((l) => thin(path(l), 0.00004, 5)) } : null;
}
// Transfert du programme : à pied si c'est court, sinon le meilleur trajet, cars compris.
export async function transfer(a, b, start) {
  const at = (p) => `${p[0]},${p[1]}`;
  if (vector(a, b).km < 2) { const w = await walk(at(a), at(b)); if (w) return { ...w, line: w.line, legs: [{ mode: 'walk', min: w.min }] }; }
  const its = (await ask('/v5/plan', { fromPlace: at(a), toPlace: at(b), time: new Date(start).toISOString(), numItineraries: '4', ...FEET }, 3600)).itineraries || [];
  const best = its.filter((x) => new Date(x.startTime) - new Date(start) < 4 * 3600e3).sort((x, y) => new Date(x.endTime) - new Date(y.endTime) || x.transfers - y.transfers)[0];
  if (!best) return null;
  return { min: Math.round(best.duration / 60), line: best.legs.filter((l) => l.legGeometry).flatMap((l) => thin(path(l), l.mode === 'WALK' ? 0.00004 : 0.0003, 5)), legs: best.legs.map(brief).filter((l) => l.mode !== 'walk' || l.min > 1) };
}
// Quand partir pour être à « b » avant « goal » : le départ le plus tardif qui convient, le plus simple à 10 min près. Fonction pure.
export function latest(list, goal, now) {
  const ok = list.filter((r) => +new Date(r.stop) <= goal && +new Date(r.start) >= now - 60000 && !r.legs.some((l) => l.cancelled)), last = Math.max(...ok.map((r) => +new Date(r.start)));
  return ok.filter((r) => last - new Date(r.start) <= 10 * 60000).sort((x, y) => x.transfers - y.transfers || (new Date(x.stop) - new Date(x.start)) - (new Date(y.stop) - new Date(y.start)))[0] || null;
}
export async function leaveBy(a, b, goal, zone, now = Date.now()) {
  const at = (p) => `${p[0]},${p[1]}`, { km } = vector(a, b);
  const iso = (t) => { const m = zone.match(/([+-])(\d\d):(\d\d)/), off = (m[1] === '-' ? -1 : 1) * (m[2] * 60 + +m[3]); return new Date(t + off * 60000).toISOString().slice(0, 16) + zone; };
  if (km < 1.5) {
    const w = await walk(at(a), at(b)).catch(() => null), min = w?.min || onFoot(km);
    return { go: iso(goal - min * 60000), come: iso(goal), min, dist: w?.dist || Math.round(km * 1000 * SET.detour), legs: [{ mode: 'walk', min }], lines: w ? [{ mode: 'walk', line: w.line }] : [], at: now };
  }
  let r = latest(await routes(at(a), at(b), new Date(goal).toISOString(), true, false), goal, now);
  // Trop tard pour être large : le premier qui arrive.
  if (!r) r = (await routes(at(a), at(b), new Date(now).toISOString(), false, false)).filter((x) => !x.legs.some((l) => l.cancelled)).sort((x, y) => new Date(x.stop) - new Date(y.stop))[0];
  // Dessin du chemin : facultatif, l'heure compte plus que la carte.
  const drawn = r ? await shape(r.legs).catch(() => []) : [];
  return r ? { lines: drawn.map((l) => ({ mode: l.mode, line: l.g ? thin(decode(l.g, l.p), 0.0001, 5) : l.line })), go: r.start, come: r.stop, min: Math.round((new Date(r.stop) - new Date(r.start)) / 60000), legs: r.legs.filter((l) => l.mode !== 'walk').map((l) => ({ mode: l.mode, line: l.line })), at: now } : null;
}
// Fiche d'un train croisé en route : origine, arrêts, retards, quais, messages.
export function trainCard(leg) {
  const stops = [leg.from, ...(leg.intermediateStops || []), leg.to].map((s, n, all) => {
    const last = n === all.length - 1, at = last ? s.arrival : s.departure || s.arrival, was = last ? s.scheduledArrival : s.scheduledDeparture || s.scheduledArrival;
    return { name: clean(s.name), at, time: local(was || at, s.tz).slice(11, 16), late: Math.round((new Date(at) - new Date(was || at)) / 60000) || 0, quay: quayOf(s.track), off: !!s.cancelled };
  });
  return { op: String(leg.agencyName || '').replace(/^SNCF VOYAGEURS$/, 'SNCF'), live: !!leg.realTime, stops, notes: [...new Set((leg.alerts || []).map((a) => a.descriptionText || a.headerText).filter(Boolean))].slice(0, 2).map((t) => t.slice(0, 400)) };
}
export const trainInfo = async (id) => trainCard((await ask('/v5/trip', { tripId: id, language: 'fr' }, 60)).legs[0]);
// ---- le train qu'on attend : d'où il vient et où l'horaire le place, avant qu'il arrive
export function comingCard(leg, a, b) {
  const all = [leg.from, ...(leg.intermediateStops || []), leg.to], near = (s, p) => vector([s.lat, s.lon], p).km;
  const board = all.findIndex((s) => near(s, a) < 1.5);
  if (board < 0 || !all.some((s, n) => n > board && near(s, b) < 2.5)) return null;
  const stops = all.slice(0, board + 1).map((s) => {
    const come = s.arrival || s.departure, leave = s.departure || s.arrival, was = s.scheduledDeparture || s.scheduledArrival || leave;
    return { name: clean(s.name), lat: s.lat, lon: s.lon, come, leave, time: local(s.scheduledArrival || was, s.tz).slice(11, 16), dep: local(was, s.tz).slice(11, 16), late: Math.round((new Date(leave) - new Date(was)) / 60000) || 0, quay: quayOf(s.track) };
  });
  return { board, stops, live: !!leg.realTime, g: leg.legGeometry?.points || null, p: leg.legGeometry?.precision };
}
// Le train d'un tronçon, retrouvé au tableau de la gare de départ : « use » rend null si ce n'est pas lui.
async function tripOf(a, start, use) {
  const list = (await ask('/v5/stoptimes', { center: `${a[0]},${a[1]}`, radius: '600', time: new Date(start - 60000).toISOString(), n: '12', mode: 'RAIL', language: 'fr' }, 60)).stopTimes || [];
  const same = list.filter((x) => x.tripId && Math.abs(Date.parse(x.place?.scheduledDeparture) - start) < 60000).slice(0, 3);
  for (const x of same) {
    const got = use((await ask('/v5/trip', { tripId: x.tripId, language: 'fr' }, 60)).legs[0]);
    if (got) return got;
  }
  return null;
}
const ends = (item, ride) => ({ a: ride?.a || item.path?.[0], b: ride?.b || item.path?.at(-1), start: Date.parse(ride?.start || item.start) });
export async function comingTrain(item) {
  const { a, b, start } = ends(item, item.legs?.find((l) => l.mode !== 'walk'));
  return a && b && start ? tripOf(a, start, (leg) => comingCard(leg, a, b)) : null;
}
// ---- le reste du parcours : les arrêts avant qu'on monte, et après qu'on est descendu
export function runSides(leg, a, b) {
  const all = [leg.from, ...(leg.intermediateStops || []), leg.to], near = (s, p) => vector([s.lat, s.lon], p).km;
  const board = all.findIndex((s) => near(s, a) < 1.5), off = all.findIndex((s, n) => n > board && near(s, b) < 2.5);
  if (board < 0 || off < 0) return null;
  const stop = (s) => ({ name: clean(s.name), time: local(s.scheduledDeparture || s.scheduledArrival || s.departure || s.arrival, s.tz).slice(11, 16) });
  return { before: all.slice(0, board).map(stop), after: all.slice(off + 1).map(stop) };
}
export async function runTrain(item) {
  const rides = item.legs?.filter((l) => l.mode !== 'walk') || [];
  const side = async (ride) => { const { a, b, start } = ends(item, ride); return a && b && start ? tripOf(a, start, (leg) => runSides(leg, a, b)) : null; };
  // Avec des changements : ce qui précède vient du premier train, la suite du dernier.
  const first = await side(rides[0]), last = rides.length > 1 ? await side(rides.at(-1)) : first;
  return first || last ? { before: first?.before ?? null, after: last?.after ?? null } : null;
}
// ---- tracé d'un trajet, étape par étape
// « legs » : [{ mode, a, b, start }]. On redemande le trajet, et on n'accepte qu'une réponse où TOUS les départs sont les mêmes :
// deux trajets peuvent partir à la même minute et passer par des villes différentes.
const rideDeps = (legs) => legs.filter((l) => l.mode !== 'WALK' && l.mode !== 'walk');
export function sameJourney(it, legs) {
  const a = rideDeps(it.legs), b = rideDeps(legs);
  return a.length === b.length && a.every((l, n) => Math.abs(new Date(l.scheduledStartTime || l.startTime) - new Date(b[n].start)) < 60000 && vector([l.from.lat, l.from.lon], b[n].a).km < 1.5 && vector([l.to.lat, l.to.lon], b[n].b).km < 1.5);
}
const pt = (p) => `${p[0]},${p[1]}`;
async function journey(legs) {
  const rides = rideDeps(legs), coach = rides.some((l) => l.mode === 'coach');
  const its = (await ask('/v5/plan', { fromPlace: pt(legs[0].a), toPlace: pt(legs.at(-1).b), time: new Date(+new Date(legs[0].start) - 60000).toISOString(), numItineraries: '8', ...FEET, ...(coach ? {} : { transitModes: 'RAIL,SUBWAY,TRAM,BUS,FERRY' }) }, 300)).itineraries || [];
  const whole = its.find((x) => sameJourney(x, legs));
  if (whole) { const got = rideDeps(whole.legs); return new Map(rides.map((l, n) => [l, got[n]])); }
  // Sinon, chaque train est cherché seul.
  const out = new Map();
  for (const l of rides.slice(0, 5)) {
    const list = (await ask('/v5/plan', { fromPlace: pt(l.a), toPlace: pt(l.b), time: new Date(+new Date(l.start) - 60000).toISOString(), numItineraries: '5' }, 300)).itineraries || [];
    const m = list.flatMap((x) => x.legs).find((x) => x.mode !== 'WALK' && x.legGeometry?.points && sameJourney({ legs: [x] }, [l]));
    if (m) out.set(l, m);
  }
  return out;
}
// Rend une ligne par étape, dans l'ordre reçu. « rough » : tracé inconnu, simple trait entre les deux gares.
export async function shape(legs) {
  const found = rideDeps(legs).length ? await journey(legs) : new Map();
  return legs.map((l) => {
    const m = found.get(l);
    return m?.legGeometry?.points ? { mode: l.mode, g: m.legGeometry.points, p: m.legGeometry.precision, calls: calls(m) } : { mode: l.mode, line: [l.a, l.b], ...(l.mode === 'walk' ? {} : { rough: true }) };
  });
}
