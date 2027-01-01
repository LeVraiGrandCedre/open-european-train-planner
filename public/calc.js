/* v6.0 */
// Calculs du carnet, sans page ni réseau : les mêmes fonctions sont vérifiées par tools/tests-voyage.
// ================= RÉGLAGES de comportement. Une valeur change ici, tout le carnet et le serveur suivent.
export const SET = {
  go: 84, // glisser à droite de plus de … pixels déclenche l'action
  tab: 84, // largeur d'un bouton découvert en glissant à gauche
  toast: 7000, // durée d'un message, ms
  here: 0.15, // à moins de … km, on est arrivé
  walkMax: 2.5, // au-delà de … km, plus de temps à pied affiché
  pace: 78, // marche, mètres par minute
  detour: 1.3, // chemin réel par rapport au vol d'oiseau
  gareZoom: 0.22, // demi-largeur montrée autour d'une gare, km
};
// Minutes à pied pour une distance à vol d'oiseau.
export const onFoot = (km) => Math.max(1, Math.round((km * 1000 * SET.detour) / SET.pace));
export const MIN = 60000;
export const hm = (s) => s?.slice(11, 16);
export const plus = (d, n) => new Date(Date.parse(`${d}T12:00Z`) + n * 864e5).toISOString().slice(0, 10);
// Décale une heure écrite « HH:MM » de n minutes, en restant sur 24 h.
export function shift(time, n) {
  const [a, b] = time.split(':').map(Number), t = (((a * 60 + b + n) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
export function span(ms) {
  const m = Math.max(0, Math.round(ms / MIN));
  return m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(m / 1440)} jours`;
}
// Écart de fuseau entre deux instants écrits avec leur décalage, en minutes.
export function zoneGap(a, b) {
  const off = (s) => { const m = s?.match(/([+-])(\d\d):(\d\d)$/); return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null; };
  const x = off(a), y = off(b);
  return x == null || y == null ? 0 : y - x;
}

// Une heure choisie « AAAA-MM-JJTHH:MM » est celle du lieu de départ, pas celle du téléphone : depuis la Suisse, 08:00 à Glasgow reste 08:00 à Glasgow.
const ZONES = { 'Europe/London': ['GB', 'IE', 'PT'], 'Europe/Helsinki': ['FI', 'EE', 'LV', 'LT', 'RO', 'BG', 'GR'], 'Europe/Istanbul': ['TR'] };
export const zoneOf = (country) => (country ? Object.keys(ZONES).find((z) => ZONES[z].includes(country)) || 'Europe/Zurich' : null);
export function instant(wall, zone) {
  if (!zone) return new Date(wall);
  const want = Date.parse(`${wall.slice(0, 16)}Z`), f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const read = (t) => { const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value])); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}Z`); };
  // Deux passes : la seconde tombe juste de part et d'autre d'un changement d'heure.
  let t = want - (read(want) - want);
  t = want - (read(t) - t);
  return new Date(t);
}

// ---- programme
// Jamais deux fois la même étape : ni le même identifiant (la dernière version gagne), ni le même train aux mêmes heures (la première reste).
// Ajoutée deux fois, une étape se prenait pour sa propre correspondance.
export function unique(items) {
  const seen = new Set();
  return [...new Map((items || []).map((i) => [i.id, i])).values()].filter((i) => {
    const k = JSON.stringify([i.type, i.day, i.start, i.stop, ...(i.type === 'train' && i.from ? [i.from, i.to] : [i.title])]);
    return !seen.has(k) && !!seen.add(k);
  });
}
// Deux trains qui s'enchaînent : le second part après l'arrivée du premier, moins de 90 min plus tard.
export function follows(a, b) {
  if (a?.type !== 'train' || b?.type !== 'train') return false;
  const gap = new Date(b.start) - new Date(a.stop);
  return gap >= 0 && gap < 90 * MIN;
}
export const sorted = (items) => [...items].sort((a, b) => a.day.localeCompare(b.day) || (a.start ? +new Date(a.start) : Infinity) - (b.start ? +new Date(b.start) : Infinity) || 0);
export function dayList(items) {
  const all = items.flatMap((i) => [i.day, i.type !== 'hotel' && i.start && i.stop ? i.stop.slice(0, 10) : i.day]).sort(), out = [];
  if (all.length) for (let d = all[0]; d <= all.at(-1) && out.length < 60; d = plus(d, 1)) out.push(d);
  return out;
}
// Un train de nuit apparaît aussi le matin de l'arrivée ; un hôtel, chaque soir du séjour, en dernier.
export function onDay(items, d) {
  const list = sorted(items).filter((i) => i.day === d || (i.stop && i.day < d && (i.type === 'hotel' ? i.stop.slice(0, 10) > d : i.type === 'train' && i.stop.slice(0, 10) === d)));
  return [...list.filter((i) => i.type === 'train' && i.day < d), ...list.filter((i) => i.type !== 'hotel' && i.day === d), ...list.filter((i) => i.type === 'hotel')];
}

// ---- vitesse, en km/h. Celle du GPS si le téléphone la donne ; sinon la distance entre deux positions précises. null si on ne sait pas.
export function speedOf(p, last) {
  const ok = (v) => (Number.isFinite(v) && v >= 0 && v < 420 ? v : null);
  if (p.speed != null && p.speed >= 0) return ok(p.speed * 3.6);
  if (!last || p.acc > 60 || last.acc > 60) return null;
  const dt = (p.t - last.t) / 1000;
  return dt >= 2 && dt <= 30 ? ok(vector(last.p, p.p).km / (dt / 3600)) : null;
}
// Le record ne retient qu'une vitesse confirmée par la mesure voisine : un saut du GPS ne compte pas.
export function topSpeed(list, best = 0) {
  for (let n = 1; n < list.length; n++) { const [a, b] = [list[n - 1], list[n]]; if (b.t - a.t < 20000 && Math.abs(a.v - b.v) <= 15) best = Math.max(best, Math.min(a.v, b.v)); }
  return best;
}

// ---- les autres trains de ma ligne
// Position d'un train entre deux instantanés.
export function shotAt(t, at, step, now) {
  const f = Math.max(0, Math.min(t.pts.length - 1, (now - at) / step)), n = Math.min(t.pts.length - 2, Math.floor(f)), u = f - n;
  return [0, 1].map((k) => t.pts[n][k] + u * (t.pts[n + 1][k] - t.pts[n][k]));
}
// Dans combien de temps on se croise : je garde ma vitesse, l'autre suit ses instantanés. Négatif : c'est déjà fait.
function meetIn(gap, kmh, t, line, cum, data, now) {
  if (kmh + t.kmh < 20) return null;
  if (gap > 0) {
    const end = data.at + data.step * (t.pts.length - 1); let last = gap, km0 = project(line, cum, shotAt(t, data.at, data.step, now)).km - gap;
    for (let at = now + data.step; at <= end; at += data.step) {
      const g = project(line, cum, shotAt(t, data.at, data.step, at)).km - km0 - (kmh * (at - now)) / 3600e3;
      if (g <= 0) return at - now - data.step + (data.step * last) / (last - g);
      last = g;
    }
  }
  return (gap / (kmh + t.kmh)) * 3600e3;
}
// L'heure est à une ou deux minutes près : on regarde un peu avant et un peu après.
export const passing = (meet) => meet != null && meet < 90000 && meet > -150000;
// Le train d'en face passe à droite là où on roule à gauche (France, Belgique, Suisse, Grande-Bretagne, Italie), à gauche ailleurs.
export const oncomingSide = (p) => ((p[1] > 7.75 && p[0] > 47.6) || (p[1] > 6.2 && p[0] > 49.45) || (p[1] > 9.6 && p[0] > 46.8) || (p[0] > 51.45 && p[1] > 3.3) || (p[0] < 42.4 && p[1] < 3.3) || p[1] > 14 ? 'left' : 'right');
// Ceux qui roulent sur ma voie ou celle d'à côté : devant (km > 0) ou derrière, même sens ou en face, et quand on se croise.
export function onLine(line, cum, km, kmh, data, now, skip = () => false) {
  const out = [];
  for (const t of data.trains) {
    if (skip(t)) continue;
    const a = project(line, cum, t.pts[0]), b = project(line, cum, t.pts.at(-1)), c = project(line, cum, shotAt(t, data.at, data.step, now));
    if (a.off > 0.9 || c.off > 0.9 || b.off > 25 || Math.abs(b.km - a.km) < 0.3) continue;
    const same = b.km > a.km, gap = c.km - km;
    if (Math.abs(gap) < 0.4 && same) continue;
    out.push({ ...t, same, gap, meet: same ? null : meetIn(gap, kmh, t, line, cum, data, now) });
  }
  // Une même rame publiée deux fois se suit elle-même à moins de 5 km : on n'en garde qu'une.
  return out.sort((x, y) => y.gap - x.gap).filter((t, n, all) => !all.slice(0, n).some((o) => o.same === t.same && o.kmh > 120 && Math.abs(o.gap - t.gap) < 5));
}

// ---- Eurostar vers ou depuis Londres : contrôles avant d'embarquer.
// Le billet demande d'être là 60 min avant, les portiques ferment 30 min avant ; on vise 15 min de plus.
export function gates(i) {
  if (i?.type !== 'train' || !i.start || !/eurostar/i.test(i.title) || !/lond(res|on)/i.test(i.title)) return null;
  const t = +new Date(i.start);
  return { goal: t - 75 * MIN, due: t - 60 * MIN, close: t - 30 * MIN, dueText: shift(hm(i.start), -60), closeText: shift(hm(i.start), -30) };
}
// « RER D », « métro 5 », « à pied ».
export const rideText = (legs) => legs.map((l) => (l.mode === 'walk' ? 'à pied' : l.mode === 'train' && /^[A-E]$/.test(l.line) ? `RER ${l.line}` : l.mode === 'metro' && /^\d+(bis)?$/.test(l.line) ? `métro ${l.line}` : l.line)).filter(Boolean).join(', ');
// Où on en est : sur place, large, à partir maintenant, ou trop tard pour passer. « way » : dernier trajet calculé.
export function leaveState(i, way, now, here = false) {
  const g = gates(i);
  if (!g || now >= +new Date(i.start)) return null;
  if (now >= g.close) return 'closed';
  if (here) return 'here';
  if (!way?.go) return 'plain';
  return now < +new Date(way.go) ? 'wait' : 'go';
}

// ---- où en est le voyageur : une seule règle pour toutes les compagnies, et l'écran suit.
// later : plus tard. leave : bientôt, pas encore à la gare. station : à la gare. board : dans les dix dernières minutes.
// ride : en route. swap : un changement approche ou se fait. arrive : bientôt arrivé. off : train supprimé. done : terminé.
// km : distance à la gare de départ, null sans position fraîche. swaps : [{ arr, dep }], heures réelles.
export const PHASE = { near: 0.4, leave: 180, station: 20, board: 10, swap: 12, arrive: 12 };
export function phaseOf({ now, start, stop, km = null, swaps = [], off = false }) {
  if (now >= stop) return 'done';
  if (off) return 'off';
  const left = (start - now) / MIN;
  if (left > 0) {
    if (left > PHASE.leave) return 'later';
    const there = km == null ? left <= PHASE.station : km < PHASE.near;
    return !there ? 'leave' : left <= PHASE.board ? 'board' : 'station';
  }
  const next = swaps.find((c) => Math.max(c.arr, c.dep) > now);
  if (next && next.arr - now <= PHASE.swap * MIN) return 'swap';
  return !next && stop - now <= PHASE.arrive * MIN ? 'arrive' : 'ride';
}

// ---- lieux
export function vector([a, b], [c, d]) {
  const r = Math.PI / 180, x = (d - b) * r * Math.cos((a + c) / 2 * r), y = (c - a) * r;
  return { km: Math.hypot(x, y) * 6371, deg: (Math.atan2(x, y) / r + 360) % 360 };
}
export const DIRS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
export const dir = (deg) => DIRS[Math.round(deg / 45) % 8];
// ---- boussole. Écart entre le cap du téléphone et la cible : de -180 (gauche) à 180 (droite).
export const turn = (deg, heading) => ((((deg - heading + 180) % 360) + 360) % 360) - 180;
export const turnText = (t) => (Math.abs(t) < 15 ? 'Tout droit' : Math.abs(t) > 135 ? 'Derrière toi' : `${Math.abs(t) < 60 ? 'Un peu à ' : 'À '}${t < 0 ? 'gauche' : 'droite'}`);
// Cap du haut de l'écran, en degrés depuis le nord. iPhone : cap prêt à l'emploi. Android : angle absolu, compté dans l'autre sens. null si le capteur ne connaît pas le nord.
export function headingOf(e, angle = 0) {
  const raw = Number.isFinite(e.webkitCompassHeading) ? (e.webkitCompassAccuracy < 0 ? null : e.webkitCompassHeading) : e.absolute && Number.isFinite(e.alpha) ? 360 - e.alpha : null;
  return raw == null ? null : (((raw + angle) % 360) + 360) % 360;
}
// Virgule ou point selon la langue de l'interface.
export const COMMA = 'décimale ,'.at(-1);
export const far = (km) => (km < 0.995 ? `${Math.round(km * 100) * 10} m` : `${km.toFixed(1).replace('.', COMMA)} km`);
// ---- où en est le train, d'après l'horaire ou le GPS
export function kms(line) { const out = [0]; for (let n = 1; n < line.length; n++) out.push(out[n - 1] + vector(line[n - 1], line[n]).km); return out; }
// Point de la ligne le plus proche de p, à partir du kilomètre « min » : kilomètre et écart à la voie.
export function project(line, cum, p, min = 0) {
  let best = { km: min, off: Infinity };
  const kx = Math.cos((p[0] * Math.PI) / 180);
  for (let n = 1; n < line.length; n++) {
    if (cum[n] < min) continue;
    const [a, b] = [line[n - 1], line[n]], dx = (b[1] - a[1]) * kx, dy = b[0] - a[0], len = dx * dx + dy * dy;
    let u = len ? Math.max(0, Math.min(1, ((p[1] - a[1]) * kx * dx + (p[0] - a[0]) * dy) / len)) : 0;
    if (cum[n] > cum[n - 1]) u = Math.max(u, (min - cum[n - 1]) / (cum[n] - cum[n - 1]));
    const off = vector(p, [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]).km;
    if (off < best.off) best = { km: cum[n - 1] + u * (cum[n] - cum[n - 1]), off };
  }
  return best;
}
export function pointAt(line, cum, km) {
  if (km <= 0) return line[0];
  const n = cum.findIndex((x) => x >= km);
  if (n < 1) return line.at(-1);
  const u = cum[n] > cum[n - 1] ? (km - cum[n - 1]) / (cum[n] - cum[n - 1]) : 0;
  return [0, 1].map((k) => line[n - 1][k] + u * (line[n][k] - line[n - 1][k]));
}
// Départ, arrêts et arrivée avec leur instant et leur kilomètre. Les arrêts n'ont qu'une heure locale : le jour se déduit de l'ordre.
export function timeline(i, track, depLate = 0, arrLate = 0) {
  const line = track.line, cum = kms(line), t0 = Date.parse(i.start), t1 = Date.parse(i.stop), uk = (p) => p[0] > 49.9 && p[1] < 1.45;
  const zone = (p) => (uk(p) === uk(line[0]) ? i.start : i.stop).slice(16);
  const out = [{ name: i.from, time: hm(i.start), at: t0 + depLate * MIN, km: 0 }];
  let last = t0, km = 0;
  for (const [name, lat, lon, leave, come] of track.calls || []) {
    const time = come || leave;
    let at = Date.parse(`${i.start.slice(0, 10)}T${time}${zone([lat, lon])}`) - 864e5;
    while (at < last) at += 864e5;
    if (!(at <= t1)) continue;
    last = at; km = project(line, cum, [lat, lon], km).km;
    // L'arrivée fait foi pour l'arrêt ; le train repart « stay » plus tard.
    const stay = come && leave !== come ? (((Date.parse(`2000-01-01T${leave}Z`) - Date.parse(`2000-01-01T${come}Z`)) / MIN + 1440) % 1440) * MIN : 0;
    if (at + stay <= t1) last = at + stay;
    out.push({ name, time, at: at + arrLate * MIN, km, ...(stay && at + stay <= t1 ? { dep: leave, stay } : {}) });
  }
  out.push({ name: i.to, time: hm(i.stop), at: t1 + arrLate * MIN, km: cum.at(-1) });
  for (let n = 1; n < out.length; n++) out[n].at = Math.max(out[n].at, out[n - 1].at);
  return { stops: out, cum, marks: pace(out, track.fast || []) };
}
// Entre deux arrêts, le train ne roule pas à vitesse égale : une ligne à grande vitesse se parcourt plus vite que le reste.
function pace(stops, fast) {
  const marks = [stops[0]];
  for (let n = 1; n < stops.length; n++) {
    const b = stops[n], a = { km: stops[n - 1].km, at: Math.min(b.at, stops[n - 1].at + (stops[n - 1].stay || 0)) }, cuts = [a.km, ...fast.flat().filter((x, k) => k % 3 < 2 && x > a.km && x < b.km), b.km].sort((x, y) => x - y);
    const cost = cuts.slice(1).map((k, m) => { const mid = (k + cuts[m]) / 2, f = fast.find(([x, y]) => mid >= x && mid <= y); return (k - cuts[m]) / (f ? f[2] * 0.88 : 125); }), sum = cost.reduce((x, y) => x + y, 0);
    if (stops[n - 1].stay) marks.push(a);
    let done = 0;
    cost.slice(0, -1).forEach((c, m) => { done += c; marks.push({ km: cuts[m + 1], at: a.at + (sum ? done / sum : 0) * (b.at - a.at) }); });
    marks.push(b);
  }
  return marks;
}
// Passages à grande vitesse : entrée, sortie, vitesse maximale de la ligne.
export const fastRuns = (r, fast) => (fast || []).map(([a, b, v]) => ({ a, b, v, from: timeAt(r.marks, a), to: timeAt(r.marks, b) }));
// Heure affichée à un endroit du trajet : celle du pays traversé, comme pour les arrêts.
export function timeThere(i, line, p, ms) {
  const uk = (q) => q[0] > 49.9 && q[1] < 1.45, z = (uk(p) === uk(line[0]) ? i.start : i.stop).slice(16), off = /^[+-]/.test(z) ? (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(4, 6)) : 0;
  return new Date(ms + off * MIN).toISOString().slice(11, 16);
}
// Kilomètre atteint à l'instant « now », et l'inverse : instant prévu à un kilomètre.
const mix = (list, x, from, to) => {
  if (x <= list[0][from]) return list[0][to];
  if (x >= list.at(-1)[from]) return list.at(-1)[to];
  const n = list.findLastIndex((s) => s[from] <= x), a = list[n], b = list[n + 1];
  return b[from] > a[from] ? a[to] + ((x - a[from]) / (b[from] - a[from])) * (b[to] - a[to]) : b[to];
};
export const kmAt = (stops, now) => mix(stops, now, 'at', 'km');
export const timeAt = (stops, km) => mix(stops, km, 'km', 'at');

// ---- places réservées chez ČD : remboursées en entier jusqu'à 15 min avant le départ PRÉVU du train réservé, retard ou pas.
const FREE = 15 * MIN;
// Retard d'un tronçon au départ. Un train choisi parce qu'il était déjà en retard part « avant » l'arrivée du précédent
// si l'on s'en tient à l'horaire : sans nouvelle du direct, on garde alors le retard connu lors de l'ajout.
export const legLate = (rides, n, known) => known ?? (n > 0 && Date.parse(rides[n].start) < Date.parse(rides[n - 1].stop) ? rides[n].depDelay || 0 : 0);
// État d'une réservation « de secours » (train suivant) ou « place » par rapport au tronçon qu'elle concerne.
export function resState(item, r, live, now) {
  const rides = (item.legs || []).filter((l) => l.mode !== 'walk'), legs = rides.length ? rides : [{ start: item.start, stop: item.stop }], n = Math.min(r.leg || 0, legs.length - 1);
  const at = (k) => live?.legs?.[k] || (k === 0 && !live?.legs ? { dep: live?.depDelay, arr: legs.length === 1 ? live?.arrDelay : null, cancelled: live?.cancelled } : null);
  const me = at(n), before = n > 0 ? at(n - 1) : null, limit = Date.parse(r.start) - FREE;
  const dep = Date.parse(legs[n].start) + legLate(legs, n, me?.dep) * MIN, come = n > 0 ? Date.parse(legs[n - 1].stop) + (before?.arr || 0) * MIN : null;
  const off = !!me?.cancelled || !!before?.cancelled, missed = come != null && before?.arr != null && come > dep - 2 * MIN;
  return { limit, dep, late: me?.dep ?? null, sure: me?.dep != null, off, missed, gone: now >= dep + 2 * MIN, open: now < limit && !r.off, train: legs[n].line || item.title };
}

// Tracé encodé (format « polyline ») vers une liste de [latitude, longitude].
export function decode(points, precision = 6) {
  const out = [], k = 10 ** precision;
  let i = 0, lat = 0, lon = 0;
  const next = () => { let r = 0, s = 0, b; do { b = points.charCodeAt(i++) - 63; r += (b & 31) * 2 ** s; s += 5; } while (b >= 32); return r % 2 ? -(r + 1) / 2 : r / 2; };
  while (i < points.length) { lat += next(); lon += next(); out.push([lat / k, lon / k]); }
  return out;
}

// ---- dépenses. Tout se calcule en centimes entiers : aucun arrondi ne se perd.
export const cents = (n) => Math.round(n * 100);
export const chf = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
// Solde du point de vue de « who », en francs. Positif : l'autre lui doit de l'argent.
export function balance(costs, who) {
  let half = 0; // demi-centimes, pour partager un centime impair sans le perdre
  for (const c of costs) {
    const theirs = c.split === 'both' ? cents(c.chf) : c.split === c.payer ? 0 : 2 * cents(c.chf);
    half += c.payer === who ? theirs : -theirs;
  }
  // Même arrondi que « shares » : payé moins part tombe toujours juste.
  return (who === 'partner' ? Math.ceil(half / 2) : Math.floor(half / 2)) / 100 || 0;
}
// Ce que le voyage coûte en tout et à chacun, versements exclus. Les deux parts font toujours le total.
export const isTransfer = (c) => c.cat === 'versement' || (!c.cat && c.title === 'Remboursement');
// Un remboursement reçu d'un commerçant est une dépense négative : le solde, les parts et les totaux suivent d'eux-mêmes.
// Rattaché à un achat, son identifiant commence par celui de l'achat : « c12-r1 ».
export const isRefund = (c) => !isTransfer(c) && c.amount < 0;
export const refundsOf = (c, costs) => costs.filter((x) => isRefund(x) && x.id.startsWith(`${c.id}-r`));
// Ce qui reste remboursable, dans la monnaie de l'achat et en francs, au cours de l'achat : tout rendre ramène exactement à zéro.
export function refundable(c, costs, except = null) {
  const back = refundsOf(c, costs).filter((x) => x.id !== except), left = (k) => (cents(c[k]) + back.reduce((n, x) => n + cents(x[k]), 0)) / 100;
  return { amount: Math.max(0, left('amount')), chf: Math.max(0, left('chf')) };
}
export function shares(costs, who) {
  let total = 0, half = 0;
  for (const c of costs) {
    if (isTransfer(c)) continue;
    total += cents(c.chf);
    half += c.split === 'both' ? cents(c.chf) : c.split === who ? 2 * cents(c.chf) : 0;
  }
  const mine = who === 'partner' ? Math.floor(half / 2) : Math.ceil(half / 2);
  return { total: total / 100 || 0, mine: mine / 100 || 0, other: (total - mine) / 100 || 0 };
}
// D'où sort la part de quelqu'un : la moitié du commun, plus ce qui n'est que pour lui.
export function sharesOf(costs, who) {
  const real = costs.filter((c) => !isTransfer(c)), sum = (l) => l.reduce((n, c) => n + cents(c.chf), 0), own = real.filter((c) => c.split === who);
  const { mine } = shares(costs, who), alone = sum(own), common = sum(real.filter((c) => c.split === 'both'));
  return { common: common / 100, half: (cents(mine) - alone) / 100 || 0, own, alone: alone / 100, mine, paid: sum(real.filter((c) => c.payer === who)) / 100, sent: sum(costs.filter((c) => isTransfer(c) && c.payer === who)) / 100, got: sum(costs.filter((c) => isTransfer(c) && c.payer !== who)) / 100 };
}
// Montant en francs quand aucun nouveau cours n'est nécessaire, sinon null. Corriger un intitulé ne change pas le cours déjà appliqué.
export function keptChf(c, old) {
  if (c.currency === 'CHF') return c.amount;
  if (c.chf && c.chf > 0 === c.amount > 0 && (c.fixed ?? true)) return cents(c.chf) / 100;
  if (!old || old.fixed || old.currency !== c.currency || old.day !== c.day) return null;
  return old.amount === c.amount ? old.chf : cents((c.amount * old.chf) / old.amount) / 100;
}
// Catégorie devinée d'après l'intitulé ; elle reste modifiable.
const GUESS = [
  ['courses', /\b(courses|super ?march|supermarket|tesco|sainsbury|co-?op|lidl|aldi|migros|denner|carrefour|monoprix|franprix|pharmac|boots|m&s|waitrose|spar)/],
  ['logement', /\b(hotel|hostel|auberge|airbnb|chambre|logement|nuits?\b|b&b|consigne)/],
  ['transport', /\b(train|bus|metro|tube|taxi|uber|bolt|rer|tram|ferry|interrail|eurostar|lyria|tgv|sleeper|lner|scotrail|avanti|ember|oyster|tfl|navigo|parking|essence|location de voiture|reservation)/],
  ['repas', /\b(resto|restaurant|repas|dejeuner|diner|petit-?dej|brunch|pub|bar\b|biere|pinte|pint|cafe|coffee|the\b|snack|sandwich|pizza|burger|fish|curry|pret\b|greggs|boulangerie|glace|whisky|apero|kebab|nando)/],
  ['sorties', /\b(musee|museum|gallery|galerie|entree|visite|concert|theatre|cinema|spectacle|chateau|castle|distillerie|distillery|tour\b|excursion|expo|billets?\b|tickets?\b)/],
];
export const CATS = ['transport', 'logement', 'repas', 'courses', 'sorties', 'divers'];
export function guess(title) {
  const t = String(title || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return GUESS.find(([, r]) => r.test(t))?.[0] || 'divers';
}
// Liste groupée : aujourd'hui et jours du voyage du plus récent au plus ancien, puis ce qui est daté plus tard, puis l'avant-départ.
export function costGroups(costs, today, start) {
  const out = new Map(), at = (c) => (c.day > today ? 'plus-tard' : start && c.day < start && c.day !== today ? 'avant' : c.day);
  for (const c of [...costs].sort((a, b) => b.day.localeCompare(a.day))) out.set(at(c), [...(out.get(at(c)) || []), c]);
  const rank = (k) => (k === 'avant' ? 2 : k === 'plus-tard' ? 1 : 0);
  if (out.has('plus-tard')) out.get('plus-tard').reverse();
  return [...out].sort(([a], [b]) => rank(a) - rank(b)).map(([key, list]) => ({ key, list, sum: list.reduce((n, c) => n + (isTransfer(c) ? 0 : cents(c.chf)), 0) / 100 }));
}
export const parseAmount = (x) => Number(String(x ?? '').replace(/[’'\s]/g, '').replace(',', '.'));

// ---- météo d'un jour : les villes où l'on passe, sans doublon à moins de 25 km, la ville du soir en dernier.
// Nom de ville court, en français.
export const city = (s) => String(s || '').replace(/ \(.*/, '').replace(/^London\b.*/, 'Londres').replace(/^Edinburgh\b.*/, 'Édimbourg').replace(/^(Paris|Glasgow)\b.*/, '$1').trim();
export function weatherPlaces(items, geo, d) {
  const out = [];
  const add = (p, name) => {
    if (!p || !name) return;
    const n = out.findIndex((x) => vector(x.p, p).km < 25);
    if (n >= 0) out.push({ ...out.splice(n, 1)[0] }); else out.push({ p, name });
  };
  for (const i of onDay(items, d)) {
    if (i.type === 'train' && i.path && i.from) { if (i.day === d && !out.length) add(i.path[0], city(i.from)); if (i.stop?.slice(0, 10) === d) add(i.path.at(-1), city(i.to)); }
    const g = geo?.[i.id];
    if (g?.lat) add([g.lat, g.lon], city(i.title.split(',').at(-1)));
  }
  return out.slice(-4);
}
export const spot = ([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`;

// ---- acheter : la compagnie vend sans frais d'intermédiaire. Les prix ne sont pas comparés. { name, url, note }
const SHOPS = [
  [/eurostar/i, 'Eurostar', 'https://www.eurostar.com/'], [/caledonian/i, 'Caledonian Sleeper', 'https://www.sleeper.scot/'], [/lyria/i, 'TGV Lyria', 'https://www.tgv-lyria.com/'],
  [/flix/i, 'FlixBus', 'https://www.flixbus.com/'], [/blablacar/i, 'BlaBlaCar Bus', 'https://www.blablacar.fr/bus'], [/national express/i, 'National Express', 'https://www.nationalexpress.com/'], [/megabus/i, 'megabus', 'https://uk.megabus.com/'],
  [/ouigo es/i, 'Ouigo España', 'https://www.ouigo.com/es/'], [/iryo/i, 'iryo', 'https://iryo.eu/'], [/renfe/i, 'Renfe', 'https://www.renfe.com/'],
  [/trenitalia|frecciarossa/i, 'Trenitalia', 'https://www.trenitalia.com/'], [/italo/i, 'Italo', 'https://www.italotreno.com/'],
  [/sncf|ouigo|tgv|\bter\b|intercit[ée]s/i, 'SNCF Connect', 'https://www.sncf-connect.com/'],
  [/european sleeper/i, 'European Sleeper', 'https://www.europeansleeper.eu/'], [/regiojet/i, 'RegioJet', 'https://regiojet.com/'], [/öbb|österreichische|nightjet/i, 'ÖBB', 'https://shop.oebbtickets.at/'], [/westbahn/i, 'WESTbahn', 'https://westbahn.at/'],
  [/české dráhy|\bčd\b|ceske drahy/i, 'ČD', 'https://www.cd.cz/'], [/deutsche bahn|\bdb\b|db fernverkehr|db regio/i, 'DB', 'https://www.bahn.de/'], [/sncb|nmbs/i, 'SNCB', 'https://www.belgiantrain.be/'], [/^ns\b|nederlandse spoorwegen/i, 'NS', 'https://www.ns.nl/'],
  [/pkp/i, 'PKP Intercity', 'https://www.intercity.pl/'], [/^sj\b|^sj ab/i, 'SJ', 'https://www.sj.se/'], [/^vr\b/i, 'VR', 'https://www.vr.fi/'], [/^vy\b|^sj nord|go-ahead nordic/i, 'Entur', 'https://entur.no/'], [/dsb/i, 'DSB', 'https://www.dsb.dk/'],
];
export function shopOf(l) {
  const name = `${l.operator || ''} ${l.line || ''}`, known = SHOPS.find(([re]) => re.test(name));
  // Un train intérieur suit le pays, pas le nom : les CFF vendent toute la Suisse, BR Fares toute la Grande-Bretagne, page du trajet ouverte.
  if (l.uic && l.uicTo) return { name: 'CFF', url: `https://www.sbb.ch/fr?stops=${encodeURIComponent(JSON.stringify([{ value: l.uic, type: 'ID', label: l.from }, { value: l.uicTo, type: 'ID', label: l.to }]))}&date=${encodeURIComponent(`"${l.start.slice(0, 10)}"`)}&time=${encodeURIComponent(`"${l.start.slice(11, 16)}"`)}`, note: 'Regarde les billets dégriffés' };
  if (l.crs && l.crsTo && l.mode === 'train' && !/caledonian/i.test(name)) return { name: 'BR Fares', url: `https://www.brfares.com/!fares?orig=${l.crs}&dest=${l.crsTo}`, note: 'Prix officiel, sans frais' };
  if (known) return { name: known[1], url: known[2], note: '' };
  return /^https?:\/\/[\w.-]+/.test(l.url || '') ? { name: l.operator || 'Site de la compagnie', url: l.url, note: '' } : null;
}
// Un billet par vendeur et par suite de trains : [{ shop, from, to, start }]. Métros, trams et bus de ville à part.
export function toBuy(legs) {
  const out = [];
  for (const l of (legs || []).filter((x) => x.mode === 'train' || x.mode === 'coach')) {
    const last = out.at(-1), shop = shopOf(l);
    if (last && shop && last.shop?.name === shop.name) { last.legs.push(l); last.to = l.to; continue; }
    out.push({ shop, from: l.from, to: l.to, start: l.start, legs: [l] });
  }
  return out.map(({ legs: all, ...x }) => ({ ...x, legs: all, shop: all.length > 1 && all[0].uic && x.shop ? shopOf({ ...all[0], to: x.to, uicTo: all.at(-1).uicTo }) : x.shop }));
}

// ---- repères le long d'un train, choisis par le voyageur : { id, n: nom, p: [lat, lon], who: [à qui l'annoncer] }
export function sideOf(line, cum, km, p) {
  const a = pointAt(line, cum, Math.max(0, km - 0.6)), b = pointAt(line, cum, Math.min(cum.at(-1), km + 0.6)), kx = Math.cos((a[0] * Math.PI) / 180);
  return (b[1] - a[1]) * kx * (p[0] - a[0]) - (b[0] - a[0]) * (p[1] - a[1]) * kx > 0 ? 'gauche' : 'droite';
}
// Où, quand et de quel côté : dans l'ordre du trajet. wide : le lieu entoure le train.
export function spotsAlong(item, track, dep = 0, arr = 0) {
  if (!track?.line || !item.stop) return (item.spots || []).map((s) => ({ ...s, at: null, side: null }));
  const ride = timeline(item, track, dep, arr);
  return (item.spots || []).map((s) => { const { km, off } = project(track.line, ride.cum, s.p); return { ...s, km, off, at: timeAt(ride.marks, km), side: s.wide || off < 0.05 ? null : sideOf(track.line, ride.cum, km, s.p) }; }).sort((a, b) => a.km - b.km);
}
// Liste importée : KML (Google My Maps), GPX, GeoJSON, ou une ligne « Nom, latitude, longitude ».
export function readSpots(text) {
  const out = [], t = String(text || ''), un = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(#39|apos);/g, '’').trim();
  const add = (n, la, lo) => { const p = [Number(la), Number(lo)], name = un(String(n || '')).replace(/\s+/g, ' ').slice(0, 60); if (name && la !== '' && lo !== '' && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && out.length < 200 && !out.some((x) => x.n === name && x.p[0] === p[0])) out.push({ n: name, p: p.map((x) => Math.round(x * 1e5) / 1e5) }); };
  if (/<Placemark[\s>]/.test(t)) for (const m of t.split(/<Placemark[\s>]/).slice(1)) { const c = m.match(/<Point>[\s\S]*?<coordinates>\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)/); if (c) add(m.match(/<name>([\s\S]*?)<\/name>/)?.[1], c[2], c[1]); }
  else if (/<wpt[\s>]/.test(t)) for (const m of t.split(/<wpt[\s>]/).slice(1)) add(m.match(/<name>([\s\S]*?)<\/name>/)?.[1], m.match(/lat="(-?[\d.]+)"/)?.[1] ?? '', m.match(/lon="(-?[\d.]+)"/)?.[1] ?? '');
  else if (/^\s*[{[]/.test(t)) { let d = null; try { d = JSON.parse(t); } catch {} for (const f of d?.features || []) if (f?.geometry?.type === 'Point') add(f.properties?.name || f.properties?.title, f.geometry.coordinates[1], f.geometry.coordinates[0]); }
  else for (const l of t.split(/\r?\n/)) { const m = l.match(/^\s*"?(.+?)"?\s*[,;\t]\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\t]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/); if (m) add(m[1], m[2], m[3]); }
  return out;
}

// ================================================= pass ou billets
// Interrail Global Pass, prix CFF en CHF, jeune puis adulte, 1re puis 2e. Senior : 10 % de moins que l'adulte. Adulte dès 22 jours : déduit du tarif jeune (25 % de moins), à quelques francs près.
// days : jours de voyage à choisir ; span : durée totale. Un pass continu couvre tous les jours de sa durée.
export const PASSES = [
  { id: '4', days: 4, span: 30, youth: [262, 202], adult: [349, 269] }, { id: '5', days: 5, span: 30, youth: [294, 228], adult: [393, 303] }, { id: '7', days: 7, span: 30, youth: [353, 272], adult: [471, 362] },
  { id: '10', days: 10, span: 60, youth: [414, 319], adult: [552, 425] }, { id: '15', days: 15, span: 60, youth: [512, 395], adult: [683, 526] },
  { id: 'c15', span: 15, youth: [440, 340], adult: [588, 453] }, { id: 'c22', span: 22, youth: [542, 418], adult: [723, 557] }, { id: 'c1', span: 30, youth: [645, 496], adult: [860, 661] }, { id: 'c2', span: 60, youth: [764, 589], adult: [1019, 785] }, { id: 'c3', span: 91, youth: [885, 682], adult: [1180, 909] },
];
export const passPrice = (p, age, cls) => { const n = cls === 'first' ? 0 : 1; return age === 'youth' ? p.youth[n] : age === 'senior' ? Math.round(p.adult[n] * 0.9) : p.adult[n]; };

// Jours d'un pass Interrail « x jours » : un jour est pris dès qu'on monte dans un train ce jour-là, autant de trains qu'on veut.
// Un train de nuit ne compte que le jour du départ. Ce qui sert à rentrer passe avant les jours bonus.
export function passPlan(items, pass, now) {
  const total = Number(pass?.days) || 0, by = new Map();
  for (const i of items || []) {
    if (i.type !== 'train' || i.pass === false || !i.start) continue;
    const legs = (i.legs || []).filter((l) => l.mode === 'train');
    for (const l of legs.length ? legs : [i]) { const d = l.start.slice(0, 10), x = by.get(d) || { day: d, items: [], done: false }; if (!x.items.includes(i)) x.items.push(i); if (new Date(l.start) <= now) x.done = true; by.set(d, x); }
  }
  const list = [...by.values()].sort((a, b) => a.day.localeCompare(b.day)), used = list.filter((x) => x.done).length;
  for (const x of list) x.state = x.done ? 'used' : pass?.bonus?.includes(x.day) ? 'bonus' : 'must';
  const must = list.filter((x) => x.state === 'must').length;
  let room = total - used - must; // ce qui reste pour le plaisir une fois le retour garanti
  const home = room >= 0;
  for (const x of list) if (x.state === 'bonus') { x.ok = room > 0; room -= 1; }
  return { total, list, used, must, bonus: list.filter((x) => x.state === 'bonus').length, home, free: room, planned: list.length };
}

// Supplément avec un pass, en euros, [2e], [1re] : relevés de Seat61, fin 2026. null : inconnu, à saisir. Seuls les suppléments obligatoires comptent.
const FEES = [
  [/caledonian|sleeper|nightjet|couchette|nuit/i, null], [/lyria/i, [29, 29], [39, 39]], [/frecc|trenitalia fr/i, [13, 13], [13, 13]], [/regiojet/i, [1.3, 2.8], [1.3, 2.8]],
  [/ouigo (train )?classique/i, [5, 10], [5, 10]], [/tgv|ouigo|inoui/i, [10, 20], [10, 20]], [/intercit[ée]s/i, [0, 20], [0, 20]], [/\beip\b/i, [10, 10], [10, 10]],
];
const INCLUDED = /sbb|cff|\bbls\b|s[üu]dostbahn|\bsob\b|mbc|tpf|tpg|rhätische|db fernverkehr|deutsche bahn|\bdb\b|\bice\b|öbb|railjet|\brjx?\b|nederlandse|^ns\b|sncb|nmbs|\bter\b|dsb|scotrail|lner|avanti|lumo|northern|transpennine|great western|gwr|crosscountry|české dráhy|\bčd\b/i;
export function passFee(l) {
  const name = `${l.operator || ''} ${l.line || ''}`;
  if (/eurostar/i.test(name)) return /london|londres/i.test(`${l.from} ${l.to}`) ? { second: [35, 35], first: [40, 43] } : { second: [27, 32], first: [32, 37] };
  const f = FEES.find(([re]) => re.test(name));
  if (f) return f[1] ? { second: f[1], first: f[2] } : null;
  return INCLUDED.test(name) || (l.crs && l.crsTo) || (l.uic && l.uicTo) ? { second: [0, 0], first: [0, 0] } : null;
}
// Grandes lignes allemandes : la place est facultative. ČD la vend environ 3 € par train ; à la DB, un seul prix pour tout le trajet, changements compris.
export const isGerman = (l) => /db fernverkehr|\bice\b/i.test(`${l.operator || ''} ${l.line || ''}`);
export function seatsGermany(legs, cls = 'second') {
  const n = (legs || []).filter(isGerman).length;
  return n ? { n, cd: Math.round(n * 3.06 * 100) / 100, db: cls === 'first' ? 6.9 : 5.5 } : null;
}

// ================================================= réserver une place avec un pass
// Une règle par compagnie, d'après Seat61 (relevé du 1er janvier 2027). need : must (obligatoire), opt (facultative), no (sans réservation).
// price : [2e], [1re], en « cur ». Sans prix : il dépend du train. by : où réserver. null : on ne sait pas, et on le dit.
const BY = {
  gwr: { name: 'gwr.com', url: 'https://www.gwr.com/', steps: ['Connecte-toi (compte gratuit).', 'My account, puis My journeys.', 'Make a reservation, puis Next.', 'Choisis ton train et {cls}.', 'Note la voiture et la place.'], note: 'Le site de GWR réserve pour toutes les compagnies britanniques. Aucune carte demandée. Le guichet le fait aussi, jusqu’à 2 h avant environ.' },
  lner: { name: 'lner.co.uk', url: 'https://www.lner.co.uk/travel-information/make-a-reservation', steps: ['Comme référence de réservation, écris Interrail.', 'Choisis ton train et {cls}.', 'Choisis ta place sur le plan.'], note: 'Possible jusqu’à 5 min avant que le train quitte sa première gare.' },
  pass: { name: 'Interrail', url: 'https://www.interrail.com/en/book-reservations/how-do-i-book-seats', steps: ['Ouvre le service de réservation Interrail et connecte-toi.', 'Cherche ton train, avec ton pass en {cls}.', 'Paie la réservation seule, sans billet.'], note: 'Environ 2 € de frais par personne et par train. Les places pour les pass sont limitées.' },
  db: { name: 'bahn.de', url: 'https://www.bahn.de/', steps: ['Cherche ton train.', 'Choisis la réservation de place seule, sans billet, en {cls}.'], note: 'Un seul prix pour tout le trajet, changements compris. Chez ČD (cd.cz), compte environ 3 € par train.' },
  obb: { name: 'oebb.at', url: 'https://www.oebb.at/', steps: ['Cherche ton train.', 'Choisis la réservation de place seule, en {cls}.'] },
  sj: { name: 'sj.se', url: 'https://www.sj.se/', steps: ['Cherche ton train.', 'Comme voyageur, choisis Interrail.', 'Prends une place en {cls}.'], note: 'Sans frais.' },
  entur: { name: 'entur.no', url: 'https://entur.no/', steps: ['Cherche ton train.', 'Choisis Interrail, puis la place seule.'] },
  pkp: { name: 'intercity.pl', url: 'https://www.intercity.pl/en/', steps: ['Cherche ton train.', 'Choisis Interrail et {cls}.'], note: 'Ouvert 30 jours avant le départ.' },
  regiojet: { name: 'regiojet.com', url: 'https://regiojet.com/', steps: ['Cherche ton train.', 'Choisis le tarif Interrail.'] },
  mav: { name: 'jegy.mav.hu', url: 'https://jegy.mav.hu/', steps: ['Cherche ton train.', 'Applique la réduction pour pass international, en {cls}.'], note: 'Sans frais.' },
  irish: { name: 'irishrail.ie', url: 'https://www.irishrail.ie/', steps: ['Cherche ton train.', 'Réserve la place seule.'], note: 'En 2e classe seulement.' },
  desk: { name: 'au guichet', url: null, steps: ['Demande une place au guichet d’une grande gare, avec ton pass.'], note: 'Pas de réservation en ligne.' },
};
const SEATS = [
  [/eurostar/i, 'must', null, 'EUR', 'pass'], [/lyria/i, 'must', [[29, 29], [39, 39]], 'EUR', 'pass'],
  [/caledonian|sleeper|nightjet|couchette|\bnuit\b|night riviera/i, 'must', null, 'EUR', 'pass'],
  [/ouigo (train )?classique/i, 'must', [[5, 10], [5, 10]], 'EUR', 'pass'], [/intercit[ée]s/i, 'ask', [[10, 20], [10, 20]], 'EUR', 'pass'], [/tgv|ouigo|inoui/i, 'must', [[10, 20], [10, 20]], 'EUR', 'pass'],
  [/\blner\b|north eastern/i, 'opt', [[0, 0], [0, 0]], 'GBP', 'lner'], [/avanti|great western|\bgwr\b|cross ?country|east midlands|\bemr\b|transpennine/i, 'opt', [[0, 0], [0, 0]], 'GBP', 'gwr'],
  [/db fernverkehr|\bice\b/i, 'opt', [[5.5, 5.5], [6.9, 6.9]], 'EUR', 'db'], [/railjet|\brjx?\b/i, 'opt', [[3, 3], [3, 3]], 'EUR', 'obb'],
  [/frecc/i, 'must', [[13, 13], [13, 13]], 'EUR', 'pass'], [/\bave\b/i, 'must', [[10, 10], [13, 13]], 'EUR', 'pass'],
  [/\bx ?2000\b/i, 'must', [[7, 7], [17, 17]], 'EUR', 'sj'], [/\bvy tog|sj nord|go-ahead nord/i, 'must', [[50, 90], [50, 90]], 'NOK', 'entur'],
  [/\beip\b/i, 'must', [[43, 43], [43, 43]], 'PLN', 'pkp'], [/pkp intercity/i, 'must', [[3, 3], [3, 3]], 'PLN', 'pkp'], [/regiojet/i, 'must', [[1.3, 2.8], [1.3, 2.8]], 'EUR', 'regiojet'],
  [/m[áa]v\b/i, 'ask', [[0.75, 2.5], [0.75, 2.5]], 'EUR', 'mav'], [/irish rail|iarnr/i, 'opt', [[0, 2.5], [0, 2.5]], 'EUR', 'irish'], [/comboios|alfa pendular/i, 'must', [[5, 5], [5, 5]], 'EUR', 'desk'],
  [/sbb|cff|schweizerische|\bbls\b|s[üu]dostbahn|\bsob\b|\btpf\b|\btpg\b|\bmbc\b|scotrail|northern|nederlandse|^ns\b|\bter\b|s-bahn|db regio/i, 'no'],
];
export function seatRule(l) {
  const f = SEATS.find(([re]) => re.test(`${l?.operator || ''} ${l?.line || ''}`.trim())); if (!f) return null;
  const [, need, p, cur, by] = f, euro = by === 'pass' && /eurostar/i.test(`${l.operator || ''} ${l.line || ''}`) ? passFee(l) : null;
  return { need, price: euro ? { second: euro.second, first: euro.first } : p ? { second: p[0], first: p[1] } : null, cur, by: by ? { key: by, ...BY[by] } : null };
}
// « Gratuit », « 10 à 20 € ». null : le prix dépend du train.
export function seatPrice(rule, cls = 'second') {
  const p = rule?.price?.[cls]; if (!p) return null;
  const n = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2).replace('.', ',')), unit = { EUR: '€', GBP: '£', NOK: 'NOK', PLN: 'PLN' }[rule.cur];
  return p[1] === 0 ? 'Gratuit' : p[0] === 0 ? `Jusqu’à ${n(p[1])} ${unit}` : p[0] === p[1] ? `${n(p[0])} ${unit}` : `${n(p[0])} à ${n(p[1])} ${unit}`;
}
// Les places d'une confirmation collée : « Coach C, Seat 24 », « Voiture 11, place 47 », « Wagen 7, Platz 32 ». Une par personne, dans l'ordre.
export function readSeats(text) {
  const t = String(text || '').slice(0, 4000).replace(/\(s\)/gi, '').replace(/\([^)]*\)/g, ',').replace(/\s+/g, ' '), id = '([A-Z]{0,2}\\d{0,3}[A-Z]?)', sep = '\\s*(?:n[o°]\\.?|number|nr\\.?|:|-)?\\s*';
  const coach = new RegExp(`\\b(?:coach|carriage|car|voiture|wagen|carrozza|coche|vagn)${sep}${id}(?![\\w])`, 'gi'), seat = new RegExp(`\\b(?:seats?|places?|si[eè]ges?|sitzpl[aä]tze?|platz|pl[aä]tze|posto|posti|asiento|plaza|plats)${sep}((?:[A-Z]?\\d{1,3}[A-Z]?)(?:\\s*(?:,|&|\\+|and|et|und|e|y)\\s*[A-Z]?\\d{1,3}[A-Z]?(?!\\w))*)(?!\\w)`, 'gi');
  const all = [...[...t.matchAll(coach)].filter((m) => m[1]).map((m) => ({ at: m.index, coach: m[1].toUpperCase() })), ...[...t.matchAll(seat)].map((m) => ({ at: m.index, seats: m[1].split(/\s*(?:,|&|\+|\band\b|\bet\b|\bund\b|\be\b|\by\b)\s*/i).filter(Boolean) }))].sort((a, b) => a.at - b.at);
  const out = []; let now = null, held = [];
  for (const x of all) {
    if (x.coach) { now = x.coach; for (const s of held) out.push({ coach: now, seat: s }); held = []; }
    else for (const s of x.seats) { const v = s.toUpperCase(); if (now) out.push({ coach: now, seat: v }); else held.push(v); }
  }
  return out.filter((x, n) => out.findIndex((y) => y.coach === x.coach && y.seat === x.seat) === n);
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1]], mid = (x) => (x[0] + x[1]) / 2;
// rows : { day, ticket: { second, first }, fee: { second, first } }, montants en CHF, [min, max] ou null si inconnu.
export function compare(rows, age, cls) {
  const sum = (list) => list.reduce((s, x) => (x ? { sum: add(s.sum, x), missing: s.missing } : { ...s, missing: s.missing + 1 }), { sum: [0, 0], missing: 0 });
  const days = [...new Set(rows.map((r) => r.day))].sort(), of = (d) => rows.filter((r) => r.day === d), num = (d) => Date.parse(d) / 864e5;
  const t = Object.fromEntries(days.map((d) => [d, sum(of(d).map((r) => r.ticket[cls]))])), f = Object.fromEntries(days.map((d) => [d, sum(of(d).map((r) => r.fee[cls]))]));
  const total = (list) => list.reduce((s, x) => ({ sum: add(s.sum, x.sum), missing: s.missing + x.missing }), { sum: [0, 0], missing: 0 });
  const tickets = total(days.map((d) => t[d]));
  // Un jour dont on ignore le prix du billet va au pass d'abord ; sinon, le jour où le pass fait gagner le plus.
  const gain = (d) => (t[d].missing && !f[d].missing ? Infinity : f[d].missing && !t[d].missing ? -Infinity : mid(t[d].sum) - mid(f[d].sum));
  let pass = null;
  for (const p of PASSES) for (const start of days) {
    const inside = days.filter((d) => num(d) >= num(start) && num(d) < num(start) + p.span).sort((a, b) => gain(b) - gain(a));
    const used = (p.days ? inside.slice(0, p.days) : inside).filter((d) => gain(d) > 0 || (gain(d) === -Infinity ? false : t[d].missing));
    if (!used.length) continue;
    const price = passPrice(p, age, cls), r = total([{ sum: [price, price], missing: 0 }, ...days.map((d) => (used.includes(d) ? f[d] : t[d]))]), o = { ...r, pass: p, price, used: used.sort(), rest: days.filter((d) => !used.includes(d)) };
    if (!pass || o.missing < pass.missing || (o.missing === pass.missing && mid(o.sum) < mid(pass.sum))) pass = o;
  }
  return { tickets, pass };
}
// Le verdict n'est ferme que si les fourchettes ne se croisent pas. Billets manquants : le seuil au-delà duquel le pass gagne.
export function verdict({ tickets, pass }) {
  if (!pass) return { best: tickets.missing ? null : 'tickets' };
  if (pass.missing) return { best: null, missing: pass.missing };
  if (tickets.missing) { const over = pass.sum[1] - tickets.sum[0]; return over <= 0 ? { best: 'pass', by: null } : { best: null, over, missing: tickets.missing }; }
  if (pass.sum[1] < tickets.sum[0]) return { best: 'pass', by: mid(tickets.sum) - mid(pass.sum) };
  if (tickets.sum[1] <= pass.sum[0]) return { best: 'tickets', by: mid(pass.sum) - mid(tickets.sum) };
  return { best: null, close: true, over: mid(pass.sum) };
}

// Page d'encyclopédie d'un lieu : seulement si elle porte son nom, sinon on lirait la page du voisin.
const plainName = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function sameName(name, pages) {
  const n = plainName(name), words = n.split(' ').filter((w) => w.length > 2 && !/^(the|des|les|sur|mont|lac|loch|ben|chateau|cathedrale|saint)$/.test(w));
  return pages.find((p) => plainName(p.title) === n) || pages.find((p) => { const t = plainName(p.title).split(' '); return words.length > 0 && words.every((w) => t.includes(w)); }) || null;
}

// ================================================= vélo
// Règles des compagnies (Seat61, Eurostar et SNCF, décembre 2026). s : ok, book (à réserver), no, ask (à vérifier). how : up (monté) ou bag (en housse).
const BIKES = [
  [/lyria/i, ['no', 'Jamais monté'], ['ok', 'Gratuit, housse de 120 × 90 cm au plus']],
  [/eurostar/i, null, null],
  [/ouigo (train )?classique/i, ['ask', 'À vérifier chez Ouigo'], ['ask', 'À vérifier chez Ouigo']], [/ouigo/i, ['no', 'Jamais monté'], ['ask', 'Conditions à voir à l’achat']],
  [/\bter\b/i, ['ok', 'Souvent gratuit ; réservation dans certaines régions l’été'], ['ok', 'Gratuit, 120 × 90 cm au plus']],
  [/tgv|inoui|intercit[ée]s|sncf/i, ['book', 'Certains trains seulement, environ 10 €, avec le billet'], ['ok', 'Gratuit, 130 × 90 cm au plus']],
  [/frecc/i, ['no', 'Jamais monté'], ['ok', 'Dans une housse fermée']],
  [/railjet|\brjx?\b/i, ['book', 'Place 3 €, plus un billet vélo d’environ 9 €'], ['ask', 'À vérifier chez ÖBB']],
  [/\bice\b/i, ['book', 'Certains ICE seulement, environ 10 €'], ['ask', 'À vérifier à la DB']], [/db fernverkehr/i, ['book', 'Environ 10 €'], ['ask', 'À vérifier à la DB']],
  [/nightjet|european sleeper/i, ['book', 'À ajouter en réservant'], ['ask', 'À vérifier']],
  [/sbb|cff|schweizerische|\bbls\b|s[üu]dostbahn/i, ['ok', 'Carte journalière vélo 15 CHF ; place à réserver dans certains IC de mars à octobre'], ['ask', 'À vérifier aux CFF']],
  [/sncb|nmbs/i, ['ok', 'Billet vélo d’environ 5 €'], ['ask', 'À vérifier à la SNCB']], [/nederlandse|^ns\b/i, ['ok', 'Hors pointe, 8,50 € par jour'], ['ask', 'À vérifier aux NS']],
];
export function bikeRule(l, how) {
  const name = `${l.operator || ''} ${l.line || ''}`, say = ([s, t]) => ({ s, t }), ends = `${l.from} ${l.to}`;
  if (/eurostar/i.test(name)) {
    if (how === 'bag') return say(['book', 'Gratuit jusqu’à 85 cm. Au-delà, à réserver, 120 × 90 cm au plus']);
    return say(/london|londres/i.test(ends) && /bru[xs]|amsterdam|rotterdam/i.test(ends) ? ['book', 'Certains trains, 45 à 60 £'] : ['no', 'Jamais monté sur ce trajet']);
  }
  const f = BIKES.find(([re, x]) => x && re.test(name));
  return say(f ? f[how === 'bag' ? 2 : 1] : ['ask', `À vérifier${l.operator ? ` : ${l.operator}` : ''}`]);
}

// ================================================= classes d'une rame
// « 1re : voitures 11 à 13 » quand les voitures ont un numéro, sinon « 1re dans 2 voitures sur 3 ». null si la source ne dit rien.
export function classLine(cars) {
  const all = cars.filter((c) => c.c?.length), of = (k) => all.filter((c) => c.c.includes(k));
  if (!all.length) return null;
  if (!of(1).length) return '2e classe seulement';
  const names = (l) => { const n = l.map((c) => c.n); return n.length > 2 && n.every((x, k) => /^\d+$/.test(x) && (!k || Math.abs(x - n[k - 1]) === 1)) ? [Math.min(...n), Math.max(...n)].join(' à ') : n.join(', '); };
  const say = (k, word) => { const l = of(k); return l.length && (all.every((c) => c.n) ? `${word} : ${l.length > 1 ? 'voitures' : 'voiture'} ${names(l)}` : `${word} dans ${l.length} voiture${l.length > 1 ? 's' : ''} sur ${all.length}`); };
  return [say(1, '1re'), say(2, '2e')].filter(Boolean).join(' · ');
}
// Fiche du train sur vagonWEB : la composition prévue, 1re, 2e et bar, pour une grande partie de l'Europe. Seulement les compagnies qu'ils couvrent.
const WAGONS = [[/deutsche bahn|db fernverkehr/i, 'DB'], [/sncf|ouigo/i, 'SNCF'], [/öbb|österreichische/i, 'ÖBB'], [/regiojet/i, 'RJ'], [/české dráhy|^čd/i, 'ČD'], [/pkp/i, 'PKPIC'], [/^máv|mav-start|máv-start/i, 'MÁV'], [/zssk|železničná spoločnosť/i, 'ZSSK'], [/^sj\b/i, 'SJ'], [/^vr\b/i, 'VR'], [/^cfr\b/i, 'CFR'], [/slovenske železnice|^sž/i, 'SŽ'], [/hžpp|hž putnički/i, 'HŽPP'], [/comboios de portugal|^cp\b/i, 'CP'], [/sbb|cff|schweizerische/i, 'SBB']];
export function wagonPage(l) {
  const line = String(l.line || ''), num = line.match(/(?:^|\s)(\d{2,5})$/)?.[1], code = WAGONS.find(([re]) => re.test(l.operator || ''))?.[1];
  if (l.mode !== 'train' || !num || !code || /^(S|RE|RB|TER|U)\b/.test(line)) return null;
  // L'année d'horaire commence à la mi-décembre.
  const [y, m, d] = l.start.slice(0, 10).split('-').map(Number);
  return `https://www.vagonweb.cz/razeni/vlak.php?${new URLSearchParams({ zeme: code, cislo: num, rok: String(m === 12 && d >= 13 ? y + 1 : y), lang: 'en' })}`;
}

// ---- tour à pied : partir d'ici, passer partout, revenir. Le plus proche d'abord, puis on décroise (2-opt).

// ---- journée en ville : le temps sur place par genre, et les déplacements estimés entre deux lieux.

// ---- horaires d'ouverture, format OpenStreetMap (les formes courantes). Ce qu'on ne sait pas lire reste inconnu.

// ---- ce qui cloche dans une journée. « rows » vient de planDay ; « trains » : départs du jour { dep (minutes), p (gare), name }.

// ---- répartir les lieux sans jour. days : [{ day, near: [points], from, start, end, places: [déjà prévus] }].

// ---- à deux : chacun dit ce dont il a envie (1), ou pas (-1). Qui propose un lieu en a envie.
export const votesOf = (x) => x.votes || (x.by ? { [x.by]: 1 } : {});
export const both = (x) => Object.values(votesOf(x)).filter((v) => v > 0).length > 1;

// ---- import d'une liste (écrite par une IA ou à la main), lue sans IA.
// ---- réponse d'une IA : des lieux en JSON, avec ce qu'elle en sait. Lue même entourée de texte, ponctuée de citations ou coupée.
const say = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim().slice(0, n) : '');

// Le résultat ressemble-t-il au nom demandé ? La plupart des mots en commun, hors articles et nom de la ville.
// « loose » : un seul mot suffit, pour proposer sans choisir.
export function likeName(asked, found, city = '', loose = false) {
  const words = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['the', 'les', 'des', 'and', 'cafe', 'coffee', 'museum', 'musee', 'restaurant', 'bar'].includes(w));
  const skip = new Set(words(city)), a = [...new Set(words(asked).filter((w) => !skip.has(w)))], b = new Set(words(found)), n = a.filter((w) => b.has(w)).length;
  return a.length ? n >= (loose ? 1 : Math.ceil(a.length * 0.6)) : words(found).join(' ') === words(asked).join(' ');
}
