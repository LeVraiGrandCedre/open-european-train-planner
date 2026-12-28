// Passages d'un trajet sur une ligne à grande vitesse : le tracé du train est comparé aux lignes relevées dans OpenStreetMap.
import { LGV, EUROSTAR } from './highspeed-lines.js';
import { decode, vector, pointAt, timeline } from '../public/calc.js';

// Eurostar Paris-Londres : tracé par Lille, dans le sens du trajet. Rien pour les autres trains.
export function eurostar(item) {
  if (!/eurostar/i.test(item.title) || !item.path) return null;
  const line = decode(EUROSTAR, 4), at = (p, q) => vector(p, q).km < 5, [a, b] = [item.path[0], item.path.at(-1)];
  return at(a, line[0]) && at(b, line.at(-1)) ? { line, calls: [] } : at(b, line[0]) && at(a, line.at(-1)) ? { line: line.reverse(), calls: [] } : null;
}
let lines = null;
const load = () => (lines ??= Object.entries(LGV).flatMap(([v, list]) => list.map((s) => { const p = decode(s, 4), y = p.map((x) => x[0]), x = p.map((q) => q[1]); return { v: +v, p, box: [Math.min(...y) - 0.01, Math.min(...x) - 0.01, Math.max(...y) + 0.01, Math.max(...x) + 0.01] }; })));
// Vitesse de la ligne rapide qui passe à moins de 350 m du point, 0 sinon.
function speedAt(q, list) {
  const kx = Math.cos((q[0] * Math.PI) / 180);
  let best = 0;
  for (const { v, p, box } of list) {
    if (v <= best || q[0] < box[0] || q[1] < box[1] || q[0] > box[2] || q[1] > box[3]) continue;
    for (let n = 1; n < p.length; n++) {
      const [a, b] = [p[n - 1], p[n]], dx = (b[1] - a[1]) * kx, dy = b[0] - a[0], len = dx * dx + dy * dy, u = len ? Math.max(0, Math.min(1, ((q[1] - a[1]) * kx * dx + (q[0] - a[0]) * dy) / len)) : 0;
      if (Math.hypot((q[1] - a[1]) * kx - u * dx, q[0] - a[0] - u * dy) * 111.2 < 0.35) { best = v; break; }
    }
  }
  return best;
}
export function fastOf(item, track) {
  const { stops, cum } = timeline(item, track), all = load(), km = cum.at(-1), runs = [];
  if (!(km > 20)) return [];
  const y = track.line.map((p) => p[0]), x = track.line.map((p) => p[1]), list = all.filter(({ box }) => box[0] < Math.max(...y) && box[2] > Math.min(...y) && box[1] < Math.max(...x) && box[3] > Math.min(...x));
  if (!list.length) return [];
  for (let k = 0; k <= km; k += 1) {
    const v = speedAt(pointAt(track.line, cum, k), list);
    if (!v) continue;
    // Moins de 20 km d'interruption : c'est le même passage (traversée de Lille, raccordement).
    if (runs.length && k - runs.at(-1)[1] <= 20) { runs.at(-1)[1] = k; runs.at(-1)[2] = Math.max(runs.at(-1)[2], v); } else runs.push([k, k, v]);
  }
  // Un train lent sur la voie d'à côté ne compte pas : il faut au moins 110 km/h de moyenne entre les arrêts qui encadrent.
  return runs.filter(([a, b]) => {
    const s = stops.findLast((z) => z.km <= a + 1) || stops[0], e = stops.find((z) => z.km >= b - 1) || stops.at(-1);
    return b - a >= 15 && (e.km - s.km) / ((e.at - s.at) / 3600e3) >= 110;
  });
}
