// « Par la fenêtre » : repères connus le long du trajet (sommets, lacs, châteaux, viaducs), d'après OpenStreetMap.
// Cherchés d'avance, un tronçon à la fois et seulement là où il fera jour, puis gardés sur le téléphone pour le hors ligne.
import { agent } from './config.js';
import { getJson, setKv, kk } from './store.js';
import { vector, kms, project, timeline, timeAt, pointAt, sunAlt, sideOf } from '../public/calc.js';

const MIN = 60000, STEP = 45, MIRRORS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
// Genre : [test sur les étiquettes, libellé, intérêt, distance maximale en km]
const KINDS = [
  [(t) => t.historic === 'castle' || t.building === 'castle', 'Château', 3, 2.2], [(t) => t.historic === 'fort', 'Fort', 2, 1.5], [(t) => t.historic === 'abbey', 'Abbaye', 3, 2], [(t) => t.historic === 'aqueduct', 'Aqueduc', 3.5, 1.5],
  [(t) => t.building === 'cathedral', 'Cathédrale', 3, 3], [(t) => t.building === 'palace', 'Palais', 2.5, 1.5], [(t) => t.man_made === 'lighthouse', 'Phare', 3, 3], [(t) => t.man_made === 'telescope', 'Radiotélescope', 4, 5],
  [(t) => t.waterway === 'dam', 'Barrage', 1.5, 1.5], [(t) => t.leisure === 'stadium', 'Stade', 1, 1], [(t) => t.man_made === 'bridge', 'Pont', 1, 1], [(t) => t.historic === 'monument', 'Monument', 1, 0.8], [(t) => /attraction|theme_park/.test(t.tourism || ''), 'À voir', 1, 1],
  [(t) => t.natural === 'peak', 'Sommet', 1, 7], [(t) => t.natural === 'water', 'Lac', 4, 1.5], [(t) => /^(bay|strait)$/.test(t.natural || ''), 'Bras de mer', 2.5, 1.5], [(t) => /^(moor|heath)$/.test(t.natural || ''), 'Lande', 4, 2],
];
const CRAFT = ([a, b, c, d]) => `[out:json][timeout:25][bbox:${[a, b, c, d].map((x) => x.toFixed(3)).join()}];(nwr[historic~"^(castle|fort|monument|aqueduct|abbey)$"][wikidata][wikipedia];nwr[natural~"^(water|bay|strait|moor|heath|peak)$"][name][wikidata];nwr[man_made~"^(bridge|lighthouse|telescope)$"][wikidata][wikipedia];nwr[building~"^(cathedral|castle|palace)$"][wikidata];nwr[leisure=stadium][wikidata][wikipedia];nwr[waterway=dam][wikidata];nwr[tourism~"^(attraction|theme_park)$"][wikidata][wikipedia];);out tags bb 1500;`;

// Un élément de la carte vers un repère, ou null. Fonction pure.
export function sight(e, line, cum) {
  const t = e.tags || {}, x = e.bounds, p = e.lat != null ? [e.lat, e.lon] : x && [(x.minlat + x.maxlat) / 2, (x.minlon + x.maxlon) / 2], name = (t['name:fr'] || t.name || '').replace(/ ?\(.*?\)/g, '').trim();
  if (!p || name.length < 3 || /reservoir|réservoir/i.test(name) || name.length > 48) return null;
  const kind = KINDS.find(([f]) => f(t));
  if (!kind) return null;
  const known = Object.keys(t).filter((k) => /^name:|^wikipedia/.test(k)).length, ele = Math.round(parseFloat(t.ele)) || null, far = project(line, cum, p), km = far.km, q = pointAt(line, cum, km);
  // Un lac se voit depuis sa rive : distance au bord, pas au centre. Un centre trop lointain ne dit plus de quel côté on est.
  const off = !x || far.off > 15 ? far.off : vector(q, [Math.max(x.minlat, Math.min(x.maxlat, q[0])), Math.max(x.minlon, Math.min(x.maxlon, q[1]))]).km;
  if (off > kind[3] || !known || (kind[1] === 'Sommet' && !(ele > 500))) return null;
  // Connu ailleurs : beaucoup de langues sur la carte. Un sommet compte aussi par sa hauteur et sa proximité.
  const score = kind[2] + 1.6 * Math.log2(1 + Math.min(known, 40)) + (kind[1] === 'Sommet' ? Math.min(4, ele / 450) - off / 6 : -off / kind[3]);
  // Une lande entoure le train : pas de côté.
  return { km: Math.round(km * 10) / 10, off: Math.round(off * 10) / 10, side: kind[1] === 'Lande' ? null : sideOf(line, cum, km, p), name, kind: kind[1], score: Math.round(score * 10) / 10, ...(kind[1] === 'Sommet' ? { ele } : {}) };
}
// Les meilleurs, bien répartis sur le trajet. Fonction pure.
export function choose(all, length) {
  const gap = Math.max(3, length / 45), out = [];
  for (const v of [...all].sort((a, b) => b.score - a.score || a.km - b.km)) if (out.length < 36 && !out.some((x) => x.name === v.name || Math.abs(x.km - v.km) < gap)) out.push(v);
  return out.sort((a, b) => a.km - b.km);
}
// Tronçons parcourus de jour. Fonction pure.
export function sunny(item, track) {
  const ride = timeline(item, track), end = ride.cum.at(-1), out = [];
  for (let a = 0; a < end - 1; a += STEP) {
    const b = Math.min(end, a + STEP), mid = (a + b) / 2;
    if (Math.max(...[a, mid, b].map((km) => sunAlt(timeAt(ride.marks, km), pointAt(track.line, ride.cum, km)))) < -3) continue;
    const pts = [pointAt(track.line, ride.cum, a), ...track.line.filter((_, n) => ride.cum[n] > a && ride.cum[n] < b), pointAt(track.line, ride.cum, b)], la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
    out.push([Math.min(...la) - 0.06, Math.min(...lo) - 0.1, Math.max(...la) + 0.06, Math.max(...lo) + 0.1]);
  }
  return out;
}
export async function vues(env, trip, now, tid) {
  const key = kk(tid, 'vues'), all = (await getJson(env, key)) || {}, tracks = (await getJson(env, kk(tid, 'tracks'))) || {};
  const list = trip.items.filter((i) => i.type === 'train' && i.stop && tracks[i.id]?.line?.length > 3 && new Date(i.stop) > now && new Date(i.start) < now + 5 * 864e5).sort((a, b) => new Date(a.start) - new Date(b.start));
  const id = (i) => `${i.start}|${tracks[i.id].line.length}`;
  const item = list.find((i) => all[i.id]?.k !== id(i) || (!all[i.id].done && now - (all[i.id].at || 0) > (all[i.id].bad > 12 ? 360 : 2 + 4 * (all[i.id].bad || 0)) * MIN));
  if (!item) return;
  // Une requête toutes les 2 min au plus, tous voyages confondus : le service est public et partagé.
  if (now - ((await getJson(env, 'vues:at'))?.at || 0) < 2 * MIN - 5000) return;
  await setKv(env, 'vues:at', JSON.stringify({ at: now }));
  const track = tracks[item.id], x = all[item.id]?.k === id(item) ? all[item.id] : { k: id(item), next: 0, bad: 0, found: [], list: [] }, parts = sunny(item, track), cum = kms(track.line);
  x.at = now;
  if (parts[x.next]) {
    try {
      const res = await fetch(MIRRORS[(x.next + x.bad) % MIRRORS.length], { method: 'POST', headers: { 'User-Agent': agent(), 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: CRAFT(parts[x.next]) }), signal: AbortSignal.timeout(28000) });
      if (!res.ok) throw new Error(`carte ${res.status} ${new URL(res.url || MIRRORS[0]).host}`);
      const d = await res.json();
      if (d.remark) throw new Error('carte trop lente');
      x.found = choose([...x.found, ...d.elements.map((e) => sight(e, track.line, cum)).filter(Boolean)], cum.at(-1));
      x.list = x.found; x.next++; x.bad = 0;
    } catch (e) { x.bad++; x.err = e.message.slice(0, 60); console.error('fenêtre', item.id, e.message); }
  }
  if (x.next >= parts.length) { x.done = true; delete x.found; }
  all[item.id] = x;
  for (const k of Object.keys(all)) if (!trip.items.some((i) => i.id === k)) delete all[k];
  await setKv(env, key, JSON.stringify(all));
}
