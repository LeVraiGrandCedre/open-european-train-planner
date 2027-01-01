/* v6.0 */
import { unzip } from '/zip.js';
import * as carte from '/map.js';
import { plan, gareOf } from '/gare.js';
import { COMMA, MIN, hm, plus, shift as shiftTime, span, zoneGap, sorted, dayList, onDay as dayItems, vector, dir, far, decode, chf, balance as settle, cents, shares, sharesOf, isRefund, refundsOf, refundable, phaseOf, seatRule, seatPrice, readSeats, passPlan, turn, instant, zoneOf, turnText, headingOf, SET, onFoot, keptChf, guess, costGroups, isTransfer, CATS, parseAmount, timeline, fastRuns, timeThere, kmAt, kms, project, pointAt, resState, legLate, weatherPlaces, spot, gates, leaveState, rideText, speedOf, topSpeed, shotAt, onLine, passing, unique, oncomingSide, toBuy, spotsAlong, readSpots, sameName, compare, verdict, passFee, seatsGermany, isGerman, bikeRule, classLine, wagonPage, city as cityName } from '/calc.js';
import { carbon, taken, soFar, CO2, GRID, LAND, countryAt } from '/carbone.js';

const VERSION = '6.0';
const $ = (s) => document.querySelector(s);
// Couleur d'un réglage de app.css : « hue('red') ». Rien n'est écrit en dur ailleurs.
const looks = getComputedStyle(document.documentElement), hue = (name) => looks.getPropertyValue(`--${name}`).trim();
const main = $('#main');
const SHELL = 'tp-shell-v1', DATA = 'tp-data-v1';
// Personnes, envoyées par le serveur. PAIR : un ou deux voyageurs du voyage commun.
let NAMES = {}, PAIR = [];
const both = () => PAIR.map((x) => NAMES[x]).join(' & ');
// Voyage affiché : « main » est le voyage commun. home : l'accueil, avec tous ses voyages.
let tid = 'main', home = false;
const withTrip = (path, t = tid) => (t === 'main' ? path : `${path}${path.includes('?') ? '&' : '?'}t=${t}`);
let me = null, tab = 'day', day = null, pos = null, posAt = 0, speed = null, posError = false, focus = null;
const live = {};

// Construit des éléments sans jamais injecter de HTML.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'href' && !/^(https:|tel:|mailto:|shortcuts:|intent:)/.test(v)) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}
// ---- pictogrammes, dessinés pour le carnet (trait de 2 sur une grille de 24)
const ICONS = {
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3 2',
  train: 'M7 3h10a3 3 0 0 1 3 3v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a3 3 0 0 1 3-3ZM4 11h16M12 3v8M8 14.5h.01M16 14.5h.01M8 18l-2 3M16 18l2 3',
  walk: 'M13 4.5h.01M9 21l2.5-6-2.5-3 1-4.5 3 1 1.5 3 3 1M10 7.5 7 9.5V13M11.5 15l3 2 1 4',
  hotel: 'M3 5v14M3 16h18M21 19v-6a3 3 0 0 0-3-3h-7v6M7 12.5h.01',
  note: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.500 9.700l5.900-.9Z',
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20.500c.6-4 3.600-6 7.500-6s6.900 2 7.500 6',
  key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM11 12.500 20 3.500M16.500 7l3 3',
  bike: 'M6 13.5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM18 13.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM6 17l3.500-8h6L18 17M9.500 9l4 8M8 6h3M15.500 9l-1-3.500h3',
  speed: 'M4.5 18a9 9 0 1 1 15 0M12 13l4-5M12 13h.01',
  plan: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21ZM12 9.500h.01',
  ticket: 'M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4ZM14 6v2M14 11v2M14 16v2',
  day: 'M5 5h14v15H5ZM5 10h14M9 3v4M15 3v4', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14',
  today: 'M6 4v16M6 6.500h.01M6 12h.01M6 17.500h.01M10.500 6.500H20M10.500 12H17M10.500 17.500H20',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', part: 'M8 7.500a3.500 3.500 0 0 1 6.300-1M8.500 2v1.500M3.500 7.500H5M4.600 3.600l1 1M8 20h9a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 7 13.200 3.450 3.450 0 0 0 8 20Z', cloud: 'M7 19h10a4.500 4.500 0 0 0 .7-8.950A6 6 0 0 0 6 11.200 3.950 3.950 0 0 0 7 19Z', rain: 'M7 15h10a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 6.500 8 3.550 3.550 0 0 0 7 15ZM8 18l-1 3M12.500 18l-1 3M17 18l-1 3', snow: 'M7 15h10a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 6.500 8 3.550 3.550 0 0 0 7 15ZM8 19h.01M12 21h.01M16 19h.01', fog: 'M7 12h10a4 4 0 0 0 .3-7.950A5.500 5.500 0 0 0 6.500 5.200 3.450 3.450 0 0 0 7 12ZM4 16h16M6 20h12', storm: 'M7 14h10a4 4 0 0 0 .6-7.950A5.500 5.500 0 0 0 6.500 7 3.550 3.550 0 0 0 7 14ZM12.500 14l-2.500 4h4l-2.500 4',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z', belloff: 'M6 16V11a6 6 0 0 1 9-5.200M18 11v5l2 2H7M10 21h4M4 4l16 16',
  wallet: 'M4 7.500A2.500 2.500 0 0 1 6.500 5H17v3M4 7.500V17a2 2 0 0 0 2 2h14V8H4.500M16.500 13.500h.01', prev: 'M15 5l-7 7 7 7',
  more: 'M5 12h.01M12 12h.01M19 12h.01', ok: 'M5 12.500l4.500 4.500L19 7.500', copy: 'M9 9h11v11H9ZM5 15H4V4h11v1',
  out: 'M8 16 17 7M9 7h8v8', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', up: 'M5 15l7-7 7 7', arrow: 'M12 20V5M5.500 11.500 12 5l6.500 6.500', me: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3',
  route: 'M6 19h.01M18 5h.01M6 16V9a3 3 0 0 1 6 0v6a3 3 0 0 0 6 0V8', board: 'M4 5h16v11H4ZM8 9h8M8 12h5M9 20h6', coach: 'M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1ZM4 12h16M7.500 14.500h.01M16.500 14.500h.01M6 17v3M18 17v3', metro: 'M4 18 8 6l4 8 4-8 4 12M2.500 18h3M18.500 18h3',
  find: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.500 15.500 20 20', gear: 'M4 7h9M17 7h3M15 4.500v5M4 17h3M11 17h9M9 14.500v5', money: 'M3 7h18v10H3ZM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5ZM6 12h.01M18 12h.01', plus: 'M12 5v14M5 12h14', swap: 'M8 4v15M4.500 15.500 8 19l3.500-3.500M16 20V5M12.500 8.500 16 5l3.500 3.500',
  pass: 'M4 7h16v10H4ZM8 7v10M12 11h5M12 14h3',
  repas: 'M7 3v7a2.5 2.5 0 0 1-5 0V3M4.500 3v18M20 21V3c-3 1-4.500 4-4.500 7.500V14H20', courses: 'M4 9h16l-1.500 11h-13ZM8.500 9 11 4M15.500 9 13 4', sorties: 'M4 20h16M5.500 20V10M10 20V10M14 20V10M18.500 20V10M3.500 10h17L12 4Z', divers: 'M4 4h8l8 8-8 8-8-8ZM8.500 8.500h.01',
  close: 'M6 6l12 12M18 6 6 18', phone: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3ZM11 18h2',
  home: 'M4 5h7v7H4ZM13 5h7v4h-7ZM13 11h7v8h-7ZM4 14h7v5H4Z',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z', info: 'M12 4a8 8 0 1 0 .01 0M12 11v5M12 8v.01', leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-13 14M5 21c1-5 4-8 9-10',
  heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20Z', cafe: 'M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5ZM17 10.500h1a2.500 2.500 0 0 1 0 5h-1.300M9 3v2.500M13 3v2.500', bar: 'M6 4h10l-1 16H7ZM6.500 9h9M16 8h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2.300',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4ZM10 21h4',
};
function icon(name, deg) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'i'); svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name] || ICONS.plan);
  if (deg != null) svg.style.transform = `rotate(${deg}deg)`;
  svg.append(path);
  return svg;
}
// Une couleur par moyen de transport : elle change avec l'étape en cours.
const TONES = [[/lyria|tgv|ice/i, hue('red')], [/eurostar/i, hue('navy')], [/sleeper/i, hue('pine')], [/scotrail/i, hue('violet')], [/lner|avanti/i, hue('plum')]];
const tone = (i) => (!i ? hue('black') : i.type === 'walk' ? hue('blue') : i.type === 'hotel' ? hue('brown') : i.type === 'train' ? TONES.find(([r]) => r.test(i.title))?.[1] || hue('red') : hue('star'));
const kind = (i) => (ICONS[i.type] ? i.type : 'plan');

async function api(path, options = {}, t = tid) {
  let res;
  try { res = await fetch(`/api/${withTrip(path, t)}`, { ...options, headers: { 'X-App': '1', ...options.headers } }); }
  catch { throw new Error('Pas de réseau'); }
  if (!res.ok || !res.headers.get('X-App')) throw Object.assign(new Error((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`), { status: res.status });
  return res.json();
}
// Les lieux des versions d'avant restent enregistrés sur le serveur : l'app ne les renvoie jamais, donc ne les efface pas.
const post = (path, data, method = 'POST', t = tid) => api(path, { method, body: JSON.stringify(path === 'trip' && data?.places ? { ...data, places: undefined } : data) }, t);

// ---- temps
const items = () => sorted(me.trip?.items || []);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const good = (i) => { const d = live[i.id]; return d && !d.error && !d.unknown && !d.early && !d.nokey && !d.none ? d : null; };
const depDelay = (i) => good(i)?.depDelay || 0;
const feedArr = (i) => { const d = good(i); return d ? d.arrDelay ?? d.depDelay ?? 0 : 0; };
// Seul le retard annoncé compte : la position GPS, trompeuse sous un tunnel, n'en fabrique pas.
const arrDelay = (i) => feedArr(i);
const startOf = (i) => +new Date(i.start) + depDelay(i) * MIN;
const endOf = (i) => (i.stop ? +new Date(i.stop) + arrDelay(i) * MIN : i.start ? +new Date(i.start) + 60 * MIN : +new Date(`${plus(i.day, 1)}T00:00`));
const days = () => dayList(items());
const current = () => { const d = days(), t = today(); return d.includes(t) ? t : t < d[0] ? d[0] : d.at(-1); };
const onDay = (d) => dayItems(items(), d);
const nextItem = () => items().filter((i) => i.start && i.type !== 'hotel' && i.type !== 'note').sort((a, b) => new Date(a.start) - new Date(b.start)).find((i) => endOf(i) > Date.now());

// ---- lieux
// Où aller pour cette étape : la gare de départ, la gare du train suivant pour un transfert, ou l'adresse.
// Un point du tracé peut porter le nom de sa gare ([lat, lon, « Londres », « r »]) : pour calculer, seulement lat et lon.
const ll = (p) => p.slice(0, 2);
function target(i) {
  if (i.type === 'train') return i.path && Date.now() < startOf(i) ? { p: ll(i.path[0]), name: i.from } : null;
  if (i.type === 'walk') {
    const t = items().filter((x) => x.type === 'train' && x.path && new Date(x.start) > new Date(i.start)).sort((a, b) => new Date(a.start) - new Date(b.start))[0];
    return t ? { p: ll(t.path[0]), name: t.from } : null;
  }
  const g = me.geo?.[i.id], address = addressOf(i), name = i.title.split(/,| \(/)[0];
  return g?.lat ? { p: [g.lat, g.lon], name, address } : address ? { name, address } : null;
}
function near(t) {
  if (!pos || !t?.p) return null;
  const { km, deg } = vector(pos, t.p);
  return km > 40 ? null : { here: km < SET.here, km, deg, walk: km < SET.walkMax ? onFoot(km) : null, dist: far(km), dir: dir(deg) };
}
// ---- boussole : la flèche suit le téléphone. L'iPhone demande une permission, au toucher seulement.
let heading = null, sensing = false, frame = 0;
const dials = new Set();
const spin = (el, to) => { el.r = el.r == null ? to : el.r + turn(to, el.r); el.style.transform = `rotate(${el.r.toFixed(1)}deg)`; };
function aim(d) {
  const deg = pos ? vector(pos, d.p).deg : d.deg;
  spin(d.rose, -(heading ?? 0)); spin(d.needle, deg - (heading ?? 0));
  if (d.say) { const t = heading == null ? null : turn(deg, heading); d.say.textContent = t == null ? dir(deg) : turnText(t); d.el.classList.toggle('on', t != null && Math.abs(t) < 15); if (pos) d.far.textContent = far(vector(pos, d.p).km); }
}
function onTurn(e) {
  const v = headingOf(e, screen.orientation?.angle || 0); if (v == null) return;
  // Le capteur tremble : on lisse un peu.
  heading = heading == null ? v : (heading + turn(v, heading) * 0.35 + 360) % 360;
  frame ||= requestAnimationFrame(() => { frame = 0; for (const d of dials) { if (d.el.isConnected) { d.seen = true; aim(d); } else if (d.seen || Date.now() - d.at > 5000) dials.delete(d); } });
}
const turnEvent = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
async function sense() {
  if (sensing || !window.DeviceOrientationEvent) return sensing;
  try { if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false; } catch { return false; }
  sensing = true; store('tp-boussole', '1'); addEventListener(turnEvent, onTurn);
  return true;
}
document.addEventListener('visibilitychange', () => { if (!sensing) return; if (document.hidden) removeEventListener(turnEvent, onTurn); else addEventListener(turnEvent, onTurn); });
setTimeout(() => { if (store('tp-boussole') || !window.DeviceOrientationEvent?.requestPermission) sense(); }, 1500);
function dial(p, deg, big) {
  const rose = h('span', { class: 'rose' }, [0, 90, 180, 270].map((x) => h('i', {}, dir(x)[0].toUpperCase()))), needle = icon('arrow', 0), el = h('span', { class: `dial${big ? ' big' : ''}` }, rose, needle), d = { el, rose, needle, p, deg, at: Date.now(), ...(big && { say: h('b', { class: 'aim' }), far: h('span', { class: 'aimfar' }) }) };
  dials.add(d); aim(d);
  return big ? [el, d.say, d.far] : el;
}
async function compass(t) {
  const ok = sense(), note = h('p', { class: 'note' });
  sheet(t.name || 'Boussole', h('div', { class: 'compass' }, dial(t.p, vector(pos, t.p).deg, true)), note);
  const on = await ok;
  setTimeout(() => { if (heading == null) note.textContent = on ? 'Pas de boussole sur cet appareil : le haut de l’écran est le nord.' : 'Sans accès aux mouvements du téléphone, le haut de l’écran est le nord.'; }, on ? 1200 : 0);
}
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
const apple = () => (store('tp-plans') || (/iPhone|iPad|Mac/.test(navigator.userAgent) ? 'apple' : 'google')) === 'apple';
function goUrl(t, mode = 'transit') {
  const to = t.address || (t.p ? `${t.p[0]},${t.p[1]}` : t.name);
  return apple() ? `https://maps.apple.com/?${new URLSearchParams({ daddr: to, dirflg: mode === 'walking' ? 'w' : 'r' })}` : `https://www.google.com/maps/dir/?${new URLSearchParams({ api: 1, destination: to, travelmode: mode })}`;
}
// Adresse d'un hôtel ou d'une étape : celle saisie, sinon celle du lien « Plan ».
function addressOf(i) {
  if (i.address) return i.address;
  for (const [, u] of i.links || []) try { const q = new URL(u).searchParams.get('query'); if (q) return q; } catch {}
  return null;
}
const goButton = (t, cls) => { const w = near(t)?.walk; return h('a', { class: `btn ${cls}`, href: goUrl(t, w ? 'walking' : 'transit'), target: '_blank', rel: 'noopener noreferrer' }, icon('out'), 'Y aller'); };
// ---- ma position. Chaque nouvelle demande peut rouvrir la question d'autorisation de l'iPhone : un seul suivi, relancé seulement s'il s'est vraiment tu.
let posAcc = 999;
let watch = null, asked = 0, waiting = false, tries = 0;
const FAR = 90000;
const fresh = () => pos && Date.now() - posAt < FAR;
function gotPosition(p) {
  const first = !pos;
  pos = [p.coords.latitude, p.coords.longitude]; posAcc = p.coords.accuracy ?? 999; posAt = Date.now(); posError = waiting = false; if (Date.now() - asked > 30000) tries = 0; noteSpeed(p);
  carte.locate(pos);
  document.dispatchEvent(new Event('position'));
  if (first && tab === 'day' && !stack.length) render();
  loadHere();
  freshWay();
  loadLeave();
  offTrack();
}
// À bord, et le GPS s'obstine à côté du tracé : ce n'est pas la voie prise. On demande la bonne.
let astray = [], retraced = 0;
async function offTrack() {
  const now = Date.now(), i = me?.trip && !me.viewer && items().find((x) => x.type === 'train' && x.stop && now >= startOf(x) && now < endOf(x)), line = i && me.tracks?.[i.id]?.line;
  if (!line || posAcc > 120) return;
  if (project(line, kms(line), pos).off < 0.8) { astray = []; return; }
  astray = [...astray.filter((t) => now - t < 3 * MIN), now];
  if (astray.length < 3 || now - astray[0] < 15000 || now - retraced < 5 * MIN || !navigator.onLine) return;
  retraced = now;
  try {
    const { track } = await api('retrace', { method: 'POST', body: JSON.stringify({ id: i.id, at: pos.map((x) => x.toFixed(5)).join() }) });
    if (track) { me.tracks[i.id] = track; astray = []; if (!stack.length) render(); }
  } catch {}
}
// Vitesses des 20 dernières minutes, gardées le temps que l'app est ouverte ; le record de chaque train reste sur le téléphone.
const pace = []; let lastFix = null;
function noteSpeed(p) {
  const fix = { t: Date.now(), p: pos, acc: p.coords.accuracy ?? 999, speed: p.coords.speed }, v = speedOf(fix, lastFix);
  if (!lastFix || fix.t - lastFix.t >= 2000 || p.coords.speed != null) lastFix = fix;
  speed = v == null ? null : v / 3.6;
  if (v == null || fix.acc > 100) return;
  pace.push({ t: fix.t, v }); while (pace.length && fix.t - pace[0].t > 20 * MIN) pace.shift();
  const i = items().find((x) => x.type === 'train' && fix.t >= startOf(x) && fix.t < endOf(x));
  if (i) { const all = store('tp-vmax') ? JSON.parse(store('tp-vmax')) : {}, best = Math.round(topSpeed(pace.filter((x) => x.t >= startOf(i)).slice(-6), all[i.id] || 0)); if (best > (all[i.id] || 0)) store('tp-vmax', JSON.stringify({ ...all, [i.id]: best })); }
}
const kmhNow = () => (speed != null && Date.now() - posAt < 8000 ? Math.round(speed * 3.6) : null);
const noPosition = (e) => { posError = e.code === 1; waiting = false; };
function askPosition() {
  const geo = navigator.geolocation;
  if (!geo) return;
  asked = Date.now(); waiting = true;
  if (watch != null) geo.clearWatch(watch);
  // Dernière position connue acceptée : première réponse rapide, puis le GPS précise.
  watch = geo.watchPosition(gotPosition, noPosition, { enableHighAccuracy: true, maximumAge: 15000 });
}
// Relance espacée (1, 2, 4, 8 puis 15 min), jamais pendant que l'iPhone attend une réponse.
setInterval(() => {
  if (document.hidden || posError || !asked) return;
  if (pos) carte.locate(pos, !fresh());
  if (!pos || waiting) return;
  const quiet = Math.min(15, 2 ** tries) * MIN;
  if (Date.now() - posAt > quiet && Date.now() - asked > quiet) { tries++; askPosition(); }
}, 5000);
// Au retour dans l'app : le suivi reprend souvent seul. On lui laisse 6 s avant de redemander.
function resumePosition() {
  if (posError) return;
  if (!asked) return askPosition();
  const back_ = Date.now();
  if (pos) carte.locate(pos, !fresh());
  setTimeout(() => { if (!document.hidden && !posError && posAt < back_ && Date.now() - posAt > MIN && Date.now() - asked > MIN) askPosition(); }, 6000);
}

// ---- feuilles et visionneuse (le geste retour ferme la dernière ouverte)
const stack = [];
let held = false;
const wheel = () => Boolean(document.activeElement?.matches('main input[type=time]'));
// Une seule fenêtre visible à la fois : celle du dessous s'efface, puis revient où elle en était.
let closing = 0;
const raise = (dlg, again) => { dlg.gone_?.(); dlg.classList.toggle('again', !!again); if (!dlg.open) dlg.showModal(); dlg.focus({ preventScroll: true }); };
function open(dlg, closed) {
  // Une fermeture est en cours : on attend qu'elle soit finie, sinon elle emporterait la nouvelle fenêtre.
  if (closing) return addEventListener('popstate', () => open(dlg, closed), { once: true });
  const top = stack.at(-1);
  if (top?.dlg === dlg) return raise(dlg, true);
  if (top) { top.y = top.dlg.scrollTop; top.dlg.close(); }
  const old = stack.findIndex((x) => x.dlg === dlg);
  if (old >= 0) { stack.push(...stack.splice(old, 1)); return raise(dlg); }
  stack.push({ dlg, closed }); raise(dlg); offer();
  history.pushState({ n: stack.length }, '');
}
addEventListener('popstate', () => {
  closing = Math.max(0, closing - 1);
  const gone = stack.pop(); if (!gone) return;
  sink(gone.dlg);
  const top = stack.at(-1); if (top) { raise(top.dlg, true); top.dlg.scrollTop = top.y || 0; }
  gone.closed?.(); settle_(); played();
  offer();
});
// Nouvelle version installée : la page se recharge seule si l'on n'est pas au milieu de quelque chose, sinon un bouton le propose, visible même par-dessus une fenêtre.
let renewed = null;
const reload = () => { renewed = null; location.replace('/'); };
function offer() {
  if (!renewed) return;
  const el = $('#renew') || h('div', { id: 'renew', role: 'status' }, h('span', {}, 'Nouvelle version prête'), h('button', { onclick: reload }, 'Mettre à jour'));
  (stack.at(-1)?.dlg || document.body).append(el);
}
function newer(v) {
  if (v === VERSION) return;
  renewed = v;
  if ($('#splash') || (document.hidden && !stack.length)) return reload();
  offer();
}
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.version) { e.source?.postMessage({ mine: VERSION }); newer(e.data.version); } });
navigator.serviceWorker?.startMessages?.();
document.addEventListener('visibilitychange', () => { if (renewed && !stack.length) reload(); });
const back = () => { if (stack.length > closing) { closing++; history.back(); } };
// ---- mouvement : un écran redessiné glisse de l'ancien état au nouveau, au lieu de sauter.
const still = matchMedia('(prefers-reduced-motion: reduce)'), GLIDE = { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' };
const BLOCKS = 'li, .door_, section > *, .panel > *, .tlist_ > *, .want_, .undo_, .set_, .alert';
const newborn = new Map(), clockNow = () => document.timeline.currentTime || 0;
// Où est chaque bloc, sous un nom qui survit au nouveau dessin.
function shot(root) {
  const out = new Map(), seen = {};
  for (const el of root.querySelectorAll(BLOCKS)) {
    if (el.closest('.hero, .mini, .meteo, .ride, details:not([open]) > :not(summary)')) continue;
    const r = el.getBoundingClientRect(); if (!r.height) continue;
    const name = el.matches('.door_') ? `ville ${el.dataset.day}` : el.dataset.id || el.dataset.day || (el.tagName === 'LI' ? el.querySelector('b')?.textContent || el.textContent : `${el.tagName}.${el.classList[0] || ''}`);
    seen[name] = (seen[name] || 0) + 1;
    out.set(`${name}#${seen[name]}`, { el, top: r.top, end: r.bottom, text: el.matches('.door_') ? el.textContent : null });
  }
  return out;
}
function glide(root, before) {
  if (still.matches || document.hidden || !before?.size) return;
  const after = shot(root), moved_ = new Map(), now = clockNow(), seen = (a, b) => b > -40 && a < innerHeight + 40;
  for (const [key, a] of after) {
    let up = a.el.parentElement; while (up && up !== root && !moved_.has(up)) up = up.parentElement;
    const base = moved_.get(up) ?? 0;
    // Un bloc qui arrive emmène son contenu.
    if (base === 'new') continue;
    const b = before.get(key), age = now - (newborn.get(key) ?? -1e9);
    if (!b || age < 300) {
      moved_.set(a.el, 'new'); if (!b) newborn.set(key, now);
      if (seen(a.top, a.end)) { const m = a.el.animate([{ opacity: 0, transform: 'translateY(14px) scale(.97)' }, {}], GLIDE); if (b) m.currentTime = age; }
      continue;
    }
    const d = b.top - a.top, own = d - base;
    moved_.set(a.el, Math.abs(own) > 1 ? d : base);
    if (Math.abs(own) > 1 && (seen(a.top, a.end) || seen(b.top, b.end))) a.el.animate([{ transform: `translateY(${own}px)` }, {}], GLIDE);
    if (a.text !== b.text) a.el.animate([{}, { transform: 'scale(1.03)' }, {}], { duration: 420, delay: 120, easing: 'ease-in-out' });
  }
  for (const [k, t] of newborn) if (now - t > 2000) newborn.delete(k);
}
// Changer d'écran : le contenu vient du côté où l'on va.
function arrive(root, side = 0) {
  if (still.matches || document.hidden || $('#splash')) return;
  for (const el of root.children) el.animate([{ opacity: 0, transform: side ? `translateX(${side * 36}px)` : 'translateY(10px)' }, {}], { duration: 260, easing: GLIDE.easing });
}
// Une fenêtre fermée redescend ; elle n'est déjà plus là pour le reste de la page.
function sink(dlg) {
  dlg.close();
  if (dlg.id !== 'sheet' || still.matches || document.hidden || stack.length) return;
  dlg.classList.add('leaving');
  const m = dlg.animate([{ boxShadow: '0 0 0 100vmax rgba(10,10,10,.5)' }, { transform: 'translateY(100%)', boxShadow: '0 0 0 100vmax rgba(10,10,10,0)' }], { duration: 240, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
  dlg.gone_ = () => { m.cancel(); dlg.classList.remove('leaving'); dlg.gone_ = null; };
  m.finished.then(() => dlg.gone_?.(), () => {});
}
// Clavier ouvert : les feuilles se posent au-dessus de lui, pas derrière.
const vv = window.visualViewport, fitKeys = () => { const css = document.documentElement.style, kb = Math.max(0, innerHeight - vv.height - vv.offsetTop); css.setProperty('--kb', `${kb > 80 ? kb : 0}px`); css.setProperty('--vvh', `${vv.height}px`); css.setProperty('--vvt', `${vv.offsetTop}px`); };
if (vv) { vv.addEventListener('resize', fitKeys); vv.addEventListener('scroll', fitKeys); fitKeys(); }
// iPhone installé : après le clavier ou un retour dans l'app, iOS peut garder la page décalée, avec la barre du bas
// au milieu de l'écran. Un aller-retour d'un point le force à tout replacer.
const settle_ = () => setTimeout(() => { if (document.activeElement?.matches('input:not([type=radio],[type=checkbox]), textarea, select')) return; const y = scrollY; document.body.style.minHeight = 'calc(100lvh + 2px)'; scrollTo(0, y > 0 ? y - 1 : y + 1); void document.body.offsetHeight; scrollTo(0, y); document.body.style.minHeight = ''; if (vv) fitKeys(); }, 300);
document.addEventListener('focusout', settle_);
document.addEventListener('visibilitychange', () => { if (!document.hidden) settle_(); });
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('cancel', (e) => { e.preventDefault(); back(); });
  d.addEventListener('click', (e) => { if (e.target === d) back(); });
  // Le focus va à la feuille elle-même : pas de cadre sur la croix à l'ouverture.
  d.tabIndex = -1;
  d.querySelector('.close').append(icon('close'));
  d.querySelector('.close').onclick = back;
}
function sheet(title, ...body) {
  delete $('#sbody').dataset.item;
  if ($('#sbody .mapbox')) $('#map').append($('.mapbox'));
  const box_ = $('#sheet'), was_ = box_.open && !box_.classList.contains('full') ? box_.offsetHeight : 0, swap = box_.open && $('#stitle').textContent !== title, old_ = was_ && !swap ? shot($('#sbody')) : null;
  $('#sheet').classList.remove('full'); $('#stitle').textContent = title;
  $('#sbody').replaceChildren(...body.flat(3).filter(Boolean));
  open($('#sheet'), () => { if (/^(day|map)$/.test(tab) || (tab === 'go' && store('tp-vue') === 'carte')) { framed = ''; render(); } });
  $('#sheet').scrollTop = 0;
  if (still.matches) return;
  if (swap) $('#sbody').animate([{ opacity: 0, transform: 'translateX(24px)' }, {}], { duration: 240, easing: GLIDE.easing });
  const d = was_ ? box_.offsetHeight - was_ : 0;
  if (Math.abs(d) > 2) box_.animate([{ transform: `translateY(${d}px)`, boxShadow: `0 ${Math.abs(d)}px 0 ${hue('white')}` }, { transform: 'none', boxShadow: `0 ${Math.abs(d)}px 0 ${hue('white')}` }], GLIDE);
  // Même fiche complétée : seul ce qui est nouveau apparaît.
  if (old_?.size) for (const [k, a] of shot($('#sbody'))) if (!old_.has(k) && !a.el.parentElement.closest('li')) a.el.animate([{ opacity: 0 }, {}], { duration: 260 });
}
let lock = null, blobs = [], docAwake = null;
async function openDoc(doc) {
  const body = $('#vbody');
  $('#vtitle').textContent = doc.title;
  const ride = me.trip?.items.find((i) => i.id === doc.item);
  $('#vpass').replaceChildren(...(ride && needsPass(ride) ? [passLink('')] : []));
  body.className = '';
  body.replaceChildren();
  // L'iPhone relâche l'écran allumé dès qu'on quitte l'app : on le redemande au retour, un billet montré ne doit pas s'éteindre.
  let alive = true;
  const awake = () => { if (alive && !document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (alive) { lock?.release().catch(() => {}); lock = l; } else l.release(); }).catch(() => {}); };
  document.removeEventListener('visibilitychange', docAwake);
  docAwake = awake;
  document.addEventListener('visibilitychange', awake);
  open($('#viewer'), () => { alive = false; document.removeEventListener('visibilitychange', awake); body.replaceChildren(); blobs.forEach(URL.revokeObjectURL); blobs = []; lock?.release().catch(() => {}); });
  awake();
  try {
    const images = doc.files.filter((f) => f.type.startsWith('image/')), out = [];
    for (const f of images.length ? images : doc.files) {
      const res = await fetch(f.url).catch(() => null);
      if (!res?.ok) throw new Error('Ce fichier n’est pas encore sur ce téléphone.');
      if (f.type === 'application/pdf') out.push(...(await renderPdf(await res.arrayBuffer())));
      else { const u = URL.createObjectURL(await res.blob()); blobs.push(u); out.push(h('img', { src: u, alt: doc.title })); }
    }
    lens.reset(); body.replaceChildren(h('div', { class: 'pages' }, out)); lens.set(1);
  } catch (e) { body.replaceChildren(h('p', { class: 'warn' }, e.message)); }
}
// Lecteur : le billet seul s'agrandit (pincer, ou toucher deux fois), l'interface ne bouge pas.
const lens = (() => {
  const box = $('#vbody');
  let z = 1, pinch = null, tap = 0;
  const base = () => Math.min(box.clientWidth, 900);
  // Point du billet (à l'échelle 1) qui se trouve en x, y ; il reste sous les doigts pendant tout le geste.
  const point = (x, y) => [(box.scrollLeft + x - (box.firstElementChild?.offsetLeft || 0)) / z, (box.scrollTop + y) / z];
  function set(to, x = box.clientWidth / 2, y = box.clientHeight / 2, p = point(x, y)) {
    const page = box.firstElementChild;
    if (!page?.classList.contains('pages')) return;
    z = Math.max(1, Math.min(6, to)); page.style.width = `${base() * z}px`;
    box.scrollLeft = p[0] * z + page.offsetLeft - x; box.scrollTop = p[1] * z - y;
  }
  const mid = (t) => { const r = box.getBoundingClientRect(), a = t[0], b = t[1] || t[0]; return [(a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top]; };
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  box.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { e.preventDefault(); pinch = { d: gap(e.touches), z, p: point(...mid(e.touches)) }; tap = 0; } }, { passive: false });
  box.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    set((pinch.z * gap(e.touches)) / pinch.d, ...mid(e.touches), pinch.p);
  }, { passive: false });
  box.addEventListener('touchend', (e) => {
    if (pinch) { if (e.touches.length < 2) pinch = null; return; }
    if (e.changedTouches.length !== 1 || e.touches.length) return;
    const t = e.changedTouches[0], now = Date.now();
    if (now - tap.at < 300 && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) < 30) { e.preventDefault(); set(z > 1.2 ? 1 : 2.8, ...mid([t])); tap = 0; } else tap = { at: now, x: t.clientX, y: t.clientY };
  });
  box.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); const r = box.getBoundingClientRect(); set(z * Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  // Safari agrandit la page entière par ses propres gestes : bloqués dans le lecteur.
  for (const g of ['gesturestart', 'gesturechange']) $('#viewer').addEventListener(g, (e) => e.preventDefault());
  addEventListener('resize', () => set(z));
  return { set, reset: () => { z = 1; }, get z() { return z; } };
})();
$('#vzoom').append(icon('plus'));
$('#vzoom').onclick = () => lens.set(lens.z > 4 ? 1 : lens.z * 1.8);
async function renderPdf(data) {
  const pdfjs = await import('/vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), viewport = page.getViewport({ scale: pdf.numPages > 4 ? 2.4 : 4 });
    const canvas = h('canvas', { width: viewport.width, height: viewport.height });
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    pages.push(canvas);
  }
  return pages;
}

// ---- jour
// « Avanti West Coast Avanti » : la ligne porte le nom de la compagnie, on ne le dit qu'une fois.
const onceNamed = (s) => { const w = s.split(' '); return w.length > 2 && w.at(-1).toLowerCase() === w[0].toLowerCase() ? w.slice(0, -1).join(' ') : s; };
const split = (i) => { const [a, ...b] = i.title.split(' · '); return b.length ? [b.join(' · '), onceNamed(a)] : [a, null]; };
const seatOf = (i) => i.seats?.[me.who];
const docsFor = (i) => me.docs.filter((d) => d.item === i.id);
const late = (n) => (n > 0 ? h('em', {}, `+${n}`) : null);
const shift = (iso, n) => shiftTime(hm(iso), n);
// Heure prévue ; en retard, elle est barrée et l'heure réelle ressort.
const clock = (iso, n) => (n > 0 ? h('time', { class: 'late' }, h('s', {}, hm(iso)), h('em', {}, shift(iso, n))) : h('time', {}, hm(iso) || ''));
// Même règle pour une heure locale déjà lue (« 13:54 ») : partout, un retard se lit pareil.
const when = (t, n) => (n > 0 && t ? h('time', { class: 'late' }, h('s', {}, t), h('em', {}, shiftTime(t, n))) : h('time', {}, t || ''));
// Voitures arrêt par arrêt : une rame qui s'accroche ou se détache en route change le compte.
const carsChange = (rows) => rows.map((r, k) => k > 0 && r.cars && rows[k - 1].cars && r.cars !== rows[k - 1].cars && { k, name: r.name, was: rows[k - 1].cars, now: r.cars }).filter(Boolean);
// La plaque de quai : partout, la toucher ouvre le plan de la gare.
const plate = (g, ...q) => (q.some(Boolean) || g) && h(g ? 'button' : 'span', { class: 'quay', ...(g && { 'aria-label': `Plan de ${g.label}`, onclick: () => gareView({ ...g, quay: q.filter(Boolean).at(-1) }) }) }, !q.some(Boolean) ? h('small', {}, 'Plan') : [h('small', {}, 'Quai'), ...q.filter(Boolean).flatMap((x, n) => (n ? [h('small', {}, '→'), x] : [x]))]);
const lasts = (i) => (i.start && i.stop ? span(new Date(i.stop) - new Date(i.start)) : null);
const changesText = (i) => { const n = changesOf(i).length; return n ? `${n} changement${n > 1 ? 's' : ''}` : 'direct'; };
const duration = (i) => lasts(i) && h('p', { class: 'dur' }, icon('speed'), h('b', {}, lasts(i)), h('span', {}, `de trajet, ${changesText(i)}`));
const leg = (i, moving) => {
  if (!i.from) return null;
  const d = good(i), now = Date.now(), swaps = changesOf(i), end = swaps.length + 2, gap = zoneGap(i.start, i.stop), out = [];
  const put = (r, time, text, quay) => { for (const x of [time, text, quay]) if (x) { x.style.gridRow = r; out.push(x); } };
  put(1, clock(i.start, depDelay(i)), h('span', {}, i.from, sectorOf(i) && !moving && h('small', { class: 'sector' }, `Voiture ${seatOf(i).coach} : secteur ${sectorOf(i)}`)), plate(gareOf(i.from, i.path?.[0]), d?.platform));
  swaps.forEach((c, n) => {
    put(n + 2, h('div', { class: 'two-t' }, when(c.arr, c.late), when(c.dep, c.on)), h('span', { class: 'swap-at' }, h('b', {}, c.name), h('small', { class: c.off || c.min < 4 ? 'tight' : null }, c.off ? 'Train suivant supprimé' : c.min < 0 ? 'Correspondance menacée' : `Changement, ${c.min} min`), c.line && h('small', {}, c.line)), plate(gareOf(c.name), c.out, c.quay));
    const o = h('i', { class: 'node' }); o.style.gridRow = n + 2; out.push(o);
  });
  put(end, clock(i.stop, arrDelay(i)), h('span', { class: 'b' }, i.to, gap !== 0 && h('small', {}, `heure locale, ${gap < 0 ? '−' : '+'}${Math.abs(gap) / 60} h`)), plate(gareOf(i.to, i.path?.at(-1)), d?.arrPlatform));
  // Le point avance d'un repère à l'autre, au rythme de chaque train.
  const marks = [[startOf(i), startOf(i)], ...swaps.map((c) => [c.arrAt, c.stop]), [endOf(i), endOf(i)]], k = Math.max(0, marks.findLastIndex((m) => m[0] <= now)), next = marks[k + 1];
  const f = !next ? 1 : Math.max(0, Math.min(1, (now - marks[k][1]) / (next[0] - marks[k][1] || 1))), dot = h('i');
  dot.style.top = `${Math.min(100, (100 * (k + f)) / (marks.length - 1))}%`;
  const rail = h('div', { class: 'rail' }, moving && dot); rail.style.gridRow = `1 / ${end + 1}`;
  return [duration(i), h('div', { class: 'leg' }, rail, out)];
};
const seatText = (s) => s && `Voiture\u00a0${s.coach} · ${s.room ? `Cabine\u00a0${s.room}` : `Place\u00a0${s.seat}`}`;
// Sans billet à nous, le billet est le pass : le bouton ouvre l'app Interrail.
// Organiser le voyage, ou seulement ses propres étapes quand on est invité à ajouter.
const canEdit = (i) => !me.viewer || (me.adds && i.by === me.who);
const ticketButtons = (i) => !docsFor(i).length && APPS[i.app] ? [appLink(i.app)] : !docsFor(i).length && tid !== 'main' && !me.viewer && i.type === 'train' ? [h('button', { class: 'line', onclick: () => ticketWhere(i) }, icon('ticket'), 'Billet')] : !docsFor(i).length && needsPass(i) ? [passLink('primary', 'Mon pass')] : docsFor(i).map((d, n, all) => h('button', { class: 'primary', onclick: () => openDoc(d) }, icon('ticket'), all.length > 1 ? `Billet ${n + 1}` : 'Billet'));
function deck(i) {
  const of_ = /voiture\s*(\w+)/i.exec(i.plan?.title || '')?.[1];
  if (!i.plan?.rows.some((r) => r.includes(String(seatOf(i)?.seat))) || (of_ && of_ !== String(seatOf(i).coach))) return null;
  const pal = me.who === 'owner' ? 'partner' : 'owner', mine = String(seatOf(i)?.seat || ''), other = String(i.seats?.[pal]?.seat || ''), f = formOf(i);
  const letter = mine ? { [mine]: 'Toi', [other]: NAMES[pal] } : {}, a = facing(i, mine), b = facing(i, other);
  // Retourner le plan comme la rame : les deux axes, sinon la gauche deviendrait la droite.
  const rows = f?.flip ? [...i.plan.rows].reverse().map((r) => [...r].reverse()) : i.plan.rows;
  const way = (x) => (x === 'avant') === (f.dir === 'right') ? '→' : '←', say = (x) => (x === 'avant' ? 'dans le sens de la marche' : 'dos à la marche');
  return [h('div', { class: 'deck', role: 'img', 'aria-label': `Ta place ${mine}, à côté ${other}` },
    rows.map((row) => h('div', { class: row.length ? 'deckrow' : 'aisle' }, row.map((c) => { const x = c && c !== 'T' && (c === mine ? a : c === other ? b : null); return h('i', { class: c === mine ? 'me' : c === other ? 'other' : c === 'T' ? 'table' : c ? null : 'gap' }, c === 'T' ? '' : c, letter[c] && c && h('small', {}, x ? `${letter[c]} ${way(x)}` : letter[c])); })))),
    a && h('p', { class: 'ways' }, h('b', {}, `Tu es ${say(a)}`), b && a !== b && `, ${NAMES[pal]} ${say(b)}`, f.sure ? '.' : '. Sens habituel, à confirmer à bord.')];
}
// Bandeau de retard : combien, quelle heure maintenant, et ce qu'il reste pour la suite.
// « brief » : l'heure d'arrivée barrée dit déjà le retard ; le bandeau ne garde que ce qui menace la suite.
function delayBar(i, brief) {
  const d = good(i), moving = Date.now() >= startOf(i), n = moving ? feedArr(i) : depDelay(i);
  const swap = moving && changesOf(i).find((c) => c.arrAt > Date.now()), spare = swap ? swap.min : null;
  if (d?.cancelled || !d) return d?.cancelled ? h('div', { class: 'delay' }, h('b', {}, 'Supprimé'), h('span', {}, 'Cherche un autre train dans Trajets.')) : null;
  if (n < 1) return h('p', { class: 'ontime' }, icon('ok'), 'À l’heure');
  const iso = moving ? i.stop : i.start, next = items().find((x) => x.type === 'train' && x.start && new Date(x.start) > new Date(i.start));
  const left = next && new Date(next.start) - new Date(i.stop) < 12 * 3600e3 ? startOf(next) - endOf(i) : null;
  if (brief && spare == null && !(left != null && left < 60 * MIN)) return null;
  return h('div', { class: 'delay' }, h('b', {}, `+${n} min`), h('span', {}, moving ? 'Retard annoncé' : `Départ à ${shift(iso, n)} au lieu de ${hm(iso)}`,
    spare != null && h('small', { class: spare < 4 ? 'tight' : null }, spare < 0 ? `Correspondance à ${swap.name} menacée` : `Il reste ${spare} min pour changer à ${swap.name}`),
    !swap && left != null && h('small', { class: left < 60 * MIN ? 'tight' : null }, left < 0 ? `${split(next)[1] || 'Train suivant'} : correspondance manquée` : `Il reste ${span(left)} avant ${split(next)[1] || 'le train suivant'}`)));
}
// ---- Eurostar : quand partir d'ici pour les contrôles
const gateTrain = (i) => (gates(i) ? i : i?.type === 'walk' ? (() => { const n = items().filter((x) => x.type === 'train' && x.start && new Date(x.start) > new Date(i.start)).sort((a, b) => new Date(a.start) - new Date(b.start))[0]; return gates(n) ? n : null; })() : null);
const wayTo = (e) => { const w = me.leave?.[e.id]; return w?.k === e.start && w.go ? w : null; };
const atGates = (e) => !!(pos && fresh() && e.path && vector(pos, e.path[0]).km < 0.35);
let leaving = null;
async function loadLeave() {
  const e = items().find((i) => gates(i) && new Date(i.start) - Date.now() < 12 * 3600e3 && gates(i).close > Date.now());
  if (!e?.path || !fresh() || !navigator.onLine || document.hidden || leaving?.busy) return;
  const { km } = vector(pos, e.path[0]);
  if (km > 60 || (leaving?.id === e.id && Date.now() - leaving.at < (vector(pos, leaving.from).km > 0.3 ? 1 : 5) * MIN)) return;
  leaving = { id: e.id, from: pos, at: Date.now(), busy: true };
  try { const w = await api(`leave?${new URLSearchParams({ id: e.id, from: pos.map((x) => x.toFixed(4)).join() })}`); if (w) { me.leave = { ...me.leave, [e.id]: { ...w, k: e.start } }; if (tab === 'day' && !stack.length) render(); } } catch {}
  leaving.busy = false;
}
// L'étape qui mène à l'Eurostar : un compte à rebours, puis les heures dans l'ordre.
function gateView(i) {
  const e = i.type === 'walk' && gateTrain(i), g = e && gates(e), w = e && wayTo(e), now = Date.now(), s = e && new Date(e.start) - now < 24 * 3600e3 && leaveState(e, w, now, atGates(e));
  if (!s || s === 'closed') return null;
  const late_ = now >= g.due, until = (t) => (t - now < MIN ? '1 min' : span(t - now));
  const count = s === 'wait' ? [until(+new Date(w.go)), 'avant de partir'] : s === 'go' ? ['Pars', 'maintenant'] : late_ ? [until(g.close), 'avant la fermeture des portiques'] : [until(g.due), 'avant les contrôles'];
  const walk = w && (w.legs.every((l) => l.mode === 'walk') ? `${w.min} min à pied` : `${rideText(w.legs)}, ${w.min} min`), door = /paris/i.test(e.from) ? '1er étage, face à la voie 17' : 'Suis « Eurostar departures »';
  const steps = [...(s === 'wait' || s === 'go' ? [[hm(w.go), 'Départ', walk], [hm(w.come), split(i)[0].split('→').at(-1).replace(/,.*/, '').trim(), door]] : []), [g.dueText, 'Contrôles', s === 'here' ? door : null], [g.closeText, 'Portiques fermés']];
  return { e, w, s, count, steps, title: split(i)[0].split('→').at(-1).replace(/,.*/, '').trim() };
}
function gateSteps(v) {
  const out = v.steps.flatMap(([time, name, more], n) => { const t = h('time', {}, time), x = h('span', {}, h('b', {}, name), more && h('small', {}, more)), o = n > 0 && n < v.steps.length - 1 && h('i', { class: 'node' }); for (const q of [t, x, o]) if (q) q.style.gridRow = n + 1; return [t, x, o].filter(Boolean); });
  const rail = h('div', { class: 'rail' }); rail.style.gridRow = `1 / ${v.steps.length + 1}`;
  return h('div', { class: 'leg gates' }, rail, out);
}
const gateLines = (v) => (v?.w?.lines || []).filter((l) => l.line.length > 1).map((l) => Object.assign([...l.line], { walk: l.mode === 'walk' }));
const gateMap = (v) => {
  const lines = gateLines(v), all = lines.flat();
  if (!all.length || v.s === 'here') return null;
  const host = h('button', { class: 'mini', 'aria-label': 'Ouvrir la carte', onclick: () => { back(); focus = all; go('map'); } });
  setTimeout(() => { if (!host.isConnected) return; carte.mount(host, false); carte.show({ lines, calls: [], stops: [[...v.e.path[0].slice(0, 2), v.title]], me: pos, focus: all, tight: true }, true).catch(() => host.remove()); }, 0);
  return host;
};
// Sur le train lui-même : une ligne, tant qu'on peut encore passer.
function gateLine(i) {
  const g = gates(i), w = g && wayTo(i), s = g && new Date(i.start) - Date.now() < 24 * 3600e3 && leaveState(i, w, Date.now(), atGates(i));
  return !s || s === 'closed' ? null : h('p', { class: 'say' }, s === 'go' ? `Pars maintenant, ${rideText(w.legs)}, ${w.min} min. ` : s === 'wait' ? `Pars à ${hm(w.go)}. ` : '', `Contrôles à ${g.dueText}, portiques fermés à ${g.closeText}.`);
}
// Composition des rames connues, voiture de tête en premier. Sources : vagonWEB et LNER.
// À l'aller le train roule vers la droite, au retour vers la gauche ; sans certitude sur le sens, aucune flèche.
// Tête du train selon la direction, d'après les schémas officiels Lyria et Eurostar et vagonWEB (sous réserve d'exceptions).
// head : première ou dernière voiture de la liste. L'aller roule vers la droite, le retour vers la gauche.
const FORMS = [
  [/lyria/i, { cars: ['11', '12', '13', '14', '15', '16', '17', '18'], first: 3, bar: ['14'], decks: 2 }, [[/→ paris/i, 'first', 'right'], [/paris →/i, 'last', 'left']]],
  [/eurostar/i, { cars: Array.from({ length: 16 }, (_, n) => String(n + 1)), firsts: ['1', '2', '3', '14', '15', '16'], bar: ['8', '9'] }, [[/→ (londres|london)/i, 'first', 'right'], [/→ paris/i, 'last', 'left']]],
  [/lner/i, { cars: ['M', 'L', 'K', 'J', 'H', 'G', 'C', 'B', 'A'], first: 3 }, [[/→ (londres|london)/i, 'first', 'left']]],
];
// L'ancienne rame Eurostar (e300) : 18 voitures, 1re et Plus au milieu. Eurostar ne la publie pas : on la choisit avec la place.
const E300 = { cars: Array.from({ length: 18 }, (_, n) => String(n + 1)), firsts: ['7', '8', '9', '10', '11', '12'], bar: ['6', '13'] };
const isE300 = (i) => i.rame === 'e300' || Number(seatOf(i)?.coach) > 16;
// Composition réelle du jour quand elle est publiée (réseau suisse et trains communs), sinon la composition habituelle.
const rames = {};
const realCars = (i, n = 0) => rames[i.id]?.list.find((x) => x.leg === n)?.cars;
async function loadRame(i) {
  const soon = new Date(i.start) - Date.now();
  if (!navigator.onLine || soon > 10 * 3600e3 || endOf(i) < Date.now() || !(i.live?.type === 'ch' || i.live?.type === 'uk' || i.legs?.some((l) => l.ch || l.se || l.crs || /sncb|nmbs|^vr\b/i.test(l.operator || ''))) || rames[i.id]?.at > Date.now() - (realCars(i) ? 15 : 2) * MIN) return false;
  try { const list = await api(`rame/${i.id}`); if (!Array.isArray(list)) return false; rames[i.id] = { at: Date.now(), list }; return rames[i.id].list.some((x) => x.cars || x.count); } catch { return false; }
}
const sectorOf = (i) => realCars(i)?.find((c) => c.n && c.n === String(seatOf(i)?.coach))?.s;
const formOf0 = (i) => { const x = FORMS.find(([r]) => r.test(i.title)), way = x?.[2].find(([r]) => r.test(i.title)); return x && { ...x[1], ...(/eurostar/i.test(i.title) && isE300(i) && E300), head: way?.[1], dir: way?.[2], flip: !!way && (way[1] === 'first') === (way[2] === 'right') }; };
function formOf(i) {
  const f = formOf0(i), real = realCars(i)?.filter((c) => c.n).map((c) => c.n);
  if (!f || !real || !f.cars.includes(real[0])) return f;
  const head = f.cars.indexOf(real[0]) < f.cars.length / 2 ? 'first' : 'last', dir = f.dir || 'right';
  return { ...f, head, dir, flip: (head === 'first') === (dir === 'right'), sure: true };
}
// Un siège face à une tablette regarde vers elle : dans le sens de la marche ou non. null si on ne sait pas.
function facing(i, seat) {
  const f = formOf(i), row = i.plan?.rows.find((r) => r.includes(String(seat)));
  if (!f?.head || !row || !seat) return null;
  const n = row.indexOf(String(seat)), right = row[n + 1] === 'T', left = row[n - 1] === 'T';
  return right === left ? null : right === (f.head === 'last') ? 'avant' : 'arrière';
}
// Rame du jour : voitures dans l'ordre, classes, et lettre du secteur de quai où chacune s'arrête.
function rame(i, n = 0) {
  const cars = realCars(i, n), mine = !n && String(seatOf(i)?.coach || '');
  if (!cars) return null;
  const right = (formOf0(i)?.dir || 'right') === 'right', list = right ? [...cars].reverse() : cars, decks = formOf0(i)?.decks === 2, low = decks && /basse/i.test(i.plan?.title || '');
  const groups = list.reduce((g, c) => { if (g.at(-1)?.s === c.s) g.at(-1).k += c.t === 'locomotive' ? 0.45 : 1; else g.push({ s: c.s, k: c.t === 'locomotive' ? 0.45 : 1 }); return g; }, []);
  // Certaines sources ne disent pas quel bout est devant : on ne l'invente pas.
  const loose = rames[i.id]?.list.find((x) => x.leg === n)?.loose;
  return h('div', { class: 'consist names real' }, !loose && h('p', { class: right ? 'right' : 'left' }, right ? 'Sens de la marche →' : '← Sens de la marche'),
    h('div', { class: 'cars' }, list.map((c) => h('span', { class: [mine && c.n === mine && 'mine', mine && c.n === mine && low && 'low', decks && c.t !== 'locomotive' && 'two', c.c.includes(1) && 'one', c.t === 'restaurant' && 'bar-car', c.t === 'locomotive' && 'loco', c.x && 'shut'].filter(Boolean).join(' ') }, h('i'), h('small', {}, c.n || (c.t === 'restaurant' ? 'Bar' : '\u00a0'))))),
    groups.some((g) => g.s) && h('div', { class: 'sectors' }, groups.map((g) => { const x = h('b', { class: g.s && g.s === (mine && sectorOf(i)) ? 'on' : null }, g.s || ''); x.style.flex = g.k; return x; })),
    h('p', { class: 'day' }, mine && sectorOf(i) ? h('b', {}, `Voiture ${mine} : secteur ${sectorOf(i)}. `) : '', [classLine(cars), 'composition du jour'].filter(Boolean).join(' · ')));
}
function consist(i) {
  const real = rame(i);
  if (real) return real;
  const s = seatOf(i), f = formOf(i);
  if (!s || !f?.cars.includes(s.coach)) return null;
  const low = f.decks === 2 && /basse/i.test(i.plan?.title || '');
  const cars = f.cars.map((c, n) => h('span', { class: [c === s.coach && 'mine', f.decks === 2 && 'two', c === s.coach && low && 'low', (f.firsts ? f.firsts.includes(c) : n < f.first) && 'one', f.bar?.includes(c) && 'bar-car'].filter(Boolean).join(' ') }, h('i'), h('small', {}, c)));
  return h('div', { class: 'consist names', role: 'img', 'aria-label': `Voiture ${s.coach}, ${f.cars.indexOf(s.coach) + 1}e sur ${f.cars.length}` },
    f.dir && h('p', { class: f.dir }, f.dir === 'right' ? 'Sens de la marche →' : '← Sens de la marche'),
    h('div', { class: 'cars' }, f.flip ? cars.reverse() : cars));
}
const floor = (i) => (/basse/i.test(i.plan?.title || '') ? 'En bas' : /haute/i.test(i.plan?.title || '') ? 'En haut' : null);
// Compte à rebours : le chiffre d'abord, à la seconde dans les dix dernières minutes.
function countdown(i) {
  const now = Date.now(), train = i.type === 'train', moving = now >= startOf(i), swap = moving && train && changesOf(i).find((c) => c.stop > now), off = swap && swap.arrAt <= now;
  const ms = (swap ? (off ? swap.stop : swap.arrAt) : moving ? endOf(i) : startOf(i)) - now;
  if (good(i)?.cancelled) return ['Supprimé', ''];
  const big = ms > 0 && ms < MIN ? '1 min' : span(ms);
  return [big, swap ? (off ? `pour changer à ${swap.name}${swap.quay ? `, quai ${swap.quay}` : ''}` : `avant de changer à ${swap.name}`) : train ? (moving ? 'avant l’arrivée' : 'avant le départ') : moving ? 'devant toi' : 'avant de commencer'];
}
// ---- météo
const SKY = [[/thunder/, 'storm', 'orage'], [/sleet/, 'snow', 'neige fondue'], [/snow/, 'snow', 'neige'], [/rain/, 'rain', 'pluie'], [/fog/, 'fog', 'brouillard'], [/^cloudy/, 'cloud', 'couvert'], [/partly/, 'part', 'nuageux'], [/clear|fair/, 'sun', 'dégagé']];
const sky = (code) => SKY.find(([r]) => r.test(code || '')) || [null, 'cloud', ''];
// Le temps qu'il fait là où je suis, pour aujourd'hui. Rafraîchi toutes les 30 min, ou 10 min si j'ai bougé.
let here = null;
try { const x = JSON.parse(localStorage.getItem('tp-ici') || 'null'); if (x?.w) here = x; } catch {}
async function loadHere() {
  if (!pos || !navigator.onLine || document.hidden) return;
  const k = pos.map((x) => x.toFixed(1)).join(), age = Date.now() - (here?.at || 0);
  if (here?.busy || age < 10 * MIN || (here?.k === k && age < 30 * MIN)) return;
  here = { ...here, busy: true };
  try { here = { k, at: Date.now(), w: await api(`sky?at=${k}`) }; store('tp-ici', JSON.stringify(here)); if (tab === 'day' && !stack.length) render(); } catch { here = { ...here, busy: false, at: Date.now() - 25 * MIN }; }
}
const hereNow = () => here?.w && Date.now() - here.at < 2 * 3600e3 && here.w;
const forecast = (p, d) => me.meteo?.[spot(p)]?.days?.[d];
function weatherBar(d, now_) {
  // Dans « Maintenant » : ici et ce qui vient, pas les villes déjà quittées.
  const todo = now_ && items().filter((i) => endOf(i) > Date.now() && i.day <= d), coming = (p) => !todo || (!(fresh() && vector(pos, p).km < 25) && todo.some((i) => [i.path?.at(-1), startOf(i) > Date.now() && i.path?.[0], me.geo?.[i.id]?.lat && [me.geo[i.id].lat, me.geo[i.id].lon]].some((q) => q && vector(q, p).km < 25)));
  const list = weatherPlaces(items(), me.geo, d).filter((x) => coming(x.p)).map((x) => ({ ...x, w: forecast(x.p, d) })).filter((x) => x.w);
  const now = d === today() && hereNow(), hour = now?.next && new Date(now.next) > Date.now() ? new Intl.DateTimeFormat('fr-CH', { hour: 'numeric' }).format(new Date(now.next)).replace(/\D.*/, '') : null;
  return (list.length > 0 || now) && h('ul', { class: 'meteo' }, now && h('li', {}, h('button', { 'aria-label': `Ici, ${sky(now.sky)[2]}, ${now.t} degrés, voir le détail`, onclick: () => weatherSheet('Ici', pos || here.k.split(',').map(Number)) }, icon(sky(now.sky)[1]), h('div', {}, h('b', {}, `${now.t}°`), h('span', {}, 'Ici'), (hour || now.wind >= 50) && h('span', { class: now.wind >= 50 ? 'warn' : null }, now.wind >= 50 ? `vent ${now.wind} km/h` : `${/snow|sleet/.test(now.sky) ? 'neige' : 'pluie'} vers ${hour} h`)), icon('next'))), list.map(({ name, p, w }) => h('li', {}, h('button', { 'aria-label': `${name}, ${sky(w.sky)[2]}, ${w.min} à ${w.max} degrés, voir le détail`, onclick: () => weatherSheet(name, p) }, icon(sky(w.sky)[1]),
    h('div', {}, h('b', {}, `${w.max}°`, h('small', {}, ` ${w.min}°`)), h('span', {}, name), (w.rain >= 0.5 || w.wind >= 50) && h('span', { class: w.wind >= 50 ? 'warn' : null }, [w.rain >= 0.5 && `${w.rain >= 10 ? Math.round(w.rain) : String(w.rain).replace('.', COMMA)} mm`, w.wind >= 50 && `vent ${w.wind} km/h`].filter(Boolean).join(', '))), icon('next')))));
}

// Le détail d'un lieu affiché : heure par heure, puis les jours suivants. Sans réseau, les jours gardés sur le téléphone.
const mm = (n) => `${n >= 10 ? Math.round(n) : String(Math.round(n * 10) / 10).replace('.', COMMA)} mm`;
async function weatherSheet(name, p) {
  const box = h('div', { class: 'wsheet' }), saved = me.meteo?.[spot(p)]?.days || {};
  const paint = (w, note) => {
    const list = Object.entries(w?.days || saved).filter(([d]) => d >= today()).slice(0, 7);
    box.replaceChildren(...[
      w?.t != null && h('div', { class: 'wnow' }, icon(sky(w.sky)[1]), h('b', {}, `${w.t}°`), h('p', {}, sky(w.sky)[2], h('small', {}, `vent ${w.wind} km/h`))),
      note && h('p', { class: 'said', role: 'status' }, note),
      w?.hours?.length && [h('h3', {}, 'Heure par heure'), h('ol', { class: 'whours' }, w.hours.map((x) => h('li', { 'aria-label': `${new Date(x.at).getHours()} h, ${x.t} degrés, ${sky(x.sky)[2]}` }, h('small', {}, `${new Date(x.at).getHours()} h`), icon(sky(x.sky)[1]), h('b', {}, `${x.t}°`), h('span', {}, x.rain >= 0.1 ? mm(x.rain) : ''))))],
      list.length > 0 && [h('h3', {}, 'Les prochains jours'), h('ul', { class: 'wdays' }, list.map(([d, x]) => h('li', {}, h('span', {}, dayName(d)), icon(sky(x.sky)[1]), h('small', {}, [x.rain >= 0.5 && mm(x.rain), x.wind >= 40 && `vent ${x.wind}`].filter(Boolean).join(', ')), h('b', {}, `${x.max}°`, h('small', {}, ` ${x.min}°`)))))],
    ].flat(3).filter(Boolean));
  };
  paint(null, 'Chargement…'); sheet(name, box);
  try { paint(await api(`sky?at=${p.map((x) => x.toFixed(2)).join()}`)); } catch { paint(null, 'Pas de réseau : voici la dernière prévision gardée.'); }
}

// ---- le train qu'on attend. Gardé sur le téléphone : dans les Highlands, le réseau manque souvent.
const coming = new Map();
const comingOf = (i) => { if (!coming.has(i.id)) { let x = null; try { x = JSON.parse(store(`tp-vient-${i.id}`) || 'null'); } catch {} coming.set(i.id, x?.start === i.start ? x : null); } return coming.get(i.id); };
const awaited = (i) => i?.type === 'train' && i.path && startOf(i) > Date.now() && startOf(i) - Date.now() < 6 * 3600e3;
const tried = new Map();
async function loadComing(i) {
  if (!navigator.onLine || Date.now() - (tried.get(i.id) || 0) < 90e3) return comingOf(i);
  tried.set(i.id, Date.now());
  try { const { train } = await api(`coming/${i.id}`); if (train) { const x = { ...train, start: i.start, got: Date.now() }; coming.set(i.id, x); store(`tp-vient-${i.id}`, JSON.stringify(x)); } } catch {}
  return comingOf(i);
}
// Le reste du parcours du train. Gardé sur le téléphone dès qu'il est connu.
async function loadRun(i) {
  const key = `tp-run-${i.id}`;
  try { const x = JSON.parse(store(key) || 'null'); if (x?.start === i.start) return x; } catch {}
  if (!navigator.onLine || Date.now() - (tried.get(key) || 0) < 5 * MIN) return null;
  tried.set(key, Date.now());
  try { const { run } = await api(`run/${i.id}`); if (!run) return null; const x = { ...run, start: i.start }; store(key, JSON.stringify(x)); return x; } catch { return null; }
}
function runRows(i) {
  if (i.type !== 'train' || !i.path) return [];
  const before = h('div', {}), after = h('div', {});
  // Le passé se déplie vers le haut : les arrêts paraissent au-dessus du bouton, qui ne bouge pas sous le doigt.
  const past = (list, title) => {
    const ol = h('ol', { class: 'tstops', hidden: true }, list.map((s) => h('li', {}, h('time', {}, s.time), h('span', {}, s.name))));
    const b = h('button', { 'aria-expanded': 'false', onclick: () => {
      const box = $('#sbody'), roll = [box, box.parentNode].find((x) => x.scrollHeight > x.clientHeight) || box, y = b.getBoundingClientRect().top;
      ol.hidden = !ol.hidden; b.setAttribute('aria-expanded', String(!ol.hidden));
      roll.scrollTop += b.getBoundingClientRect().top - y;
    } }, h('span', {}, title), h('small', {}, `${list.length} arrêt${list.length > 1 ? 's' : ''}`), icon('next'));
    return h('div', { class: 'run up' }, ol, b);
  };
  const part = (host, list, title, none, up) => list && host.replaceChildren(list.length ? up ? past(list, title(list)) : h('details', { class: 'run' }, h('summary', {}, h('span', {}, title(list)), h('small', {}, `${list.length} arrêt${list.length > 1 ? 's' : ''}`), icon('next')), h('ol', { class: 'tstops' }, list.map((s) => h('li', {}, h('time', {}, s.time), h('span', {}, s.name))))) : h('p', { class: 'note' }, none));
  loadRun(i).then((x) => {
    if (!x) return;
    part(before, x.before, (l) => `Avant toi, depuis ${l[0].name}`, `Ce train part de ${i.from}.`, true);
    part(after, x.after, (l) => `Après toi, jusqu’à ${l.at(-1).name}`, `${i.to.replace(/ \(\d.*/, '')} est le terminus.`);
  });
  return [before, after];
}
function trainNow(x, now = Date.now()) {
  if (!x) return null;
  const st = x.stops, t = (s) => Date.parse(s), here_ = st[x.board], first = st[0];
  const line = x.g ? decode(x.g, x.p) : st.map((s) => [s.lat, s.lon]), cum = kms(line);
  let km = 0; const at = st.map((s) => (km = project(line, cum, [s.lat, s.lon], km).km));
  const out = (say, sub, k, more) => ({ say, sub, line, p: pointAt(line, cum, k), n: st.findLastIndex((s, n) => at[n] <= k + 0.05), ...more });
  if (!x.board) return out(`Ton train part de ${first.name}`, 'Il ne vient pas d’ailleurs', 0, { here: true });
  if (now >= t(here_.come)) return out(`Ton train est à ${here_.name}`, here_.quay ? `Quai ${here_.quay}` : 'D’après l’horaire', at[x.board], { here: true });
  if (now < t(first.leave)) return out(`Pas encore parti de ${first.name}`, `Départ à ${first.dep}`, 0);
  const n = st.findLastIndex((s, k) => k < x.board && t(s.leave) <= now), k = Math.max(0, n), a = st[k], b = st[k + 1], wait = span(t(here_.come) - now);
  if (now >= t(b.come)) return out(`À ${b.name}`, `Ici dans ${wait}`, at[k + 1], { run: `${b.name}, ici dans ${wait}` });
  const u = Math.max(0, Math.min(1, (now - t(a.leave)) / (t(b.come) - t(a.leave) || 1)));
  return out(`Entre ${a.name} et ${b.name}`, `Ici dans ${wait}`, at[k] + u * (at[k + 1] - at[k]), { run: `Vers ${b.name}, ici dans ${wait}` });
}
// Directement dans la carte du train : la petite carte tant qu'il roule vers moi, puis seulement le quai.
function comingMini(i) {
  if (!awaited(i)) return null;
  const box = h('div', { class: 'vmini' });
  let host = null, say = null;
  const paint = () => {
    const x = comingOf(i), s = trainNow(x); if (!s) return;
    if (!s.run) {
      const quay = good(i)?.platform || x.stops[x.board].quay;
      host = null;
      return box.replaceChildren(...[h('p', {}, s.here ? quay && !good(i)?.platform && `Départ quai ${quay}` : s.say)].filter((p) => p.textContent));
    }
    if (host) { say.textContent = s.run; return carte.train(s.p); }
    say = h('span', {}, s.run); host = h('div', { class: 'mini' });
    box.replaceChildren(h('button', { 'aria-label': 'Voir les arrêts de ton train', onclick: () => comingSheet(i.id) }, host, say));
    const mine = host, st = x.stops[x.board], to = [st.lat, st.lon];
    setTimeout(() => { if (!mine.isConnected) return; carte.mount(mine, false); carte.show({ lines: [s.line], calls: [], stops: [[...to, st.name]], train: s.p, me: pos, focus: [s.p, to, [to[0] - 0.012, to[1]], [to[0] + 0.012, to[1]]], tight: true }, true).catch(() => mine.remove()); }, 0);
  };
  paint(); loadComing(i).then(paint);
  const timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); if (!document.hidden) loadComing(i).then(paint); }, 10000);
  return box;
}
async function comingSheet(id) {
  const i = items().find((x) => x.id === id); if (!i) return;
  const head = h('div', { class: 'vient', 'aria-live': 'polite' }), host = h('div', { class: 'mini big' }), list = h('ol', { class: 'tstops' }), note = h('p', { class: 'note' }), box = h('div', {}, head, host, list, note);
  let drawn_ = false;
  const paint = () => {
    const x = comingOf(i), s = trainNow(x);
    if (!s) return;
    head.replaceChildren(h('b', {}, s.say), h('span', {}, s.sub));
    list.replaceChildren(...x.stops.map((st, n) => h('li', { class: n === x.board ? 'next' : n <= s.n ? 'gone' : null }, when(n ? st.time : st.dep, st.late), h('span', {}, st.name, n === x.board && h('small', {}, `Tu montes ici, départ à ${st.dep}`)), st.quay && h('small', {}, `quai ${st.quay}`))));
    note.textContent = x.live ? 'Position estimée d’après l’horaire et les retards annoncés, pas un GPS.' : 'Position estimée d’après l’horaire prévu : aucun suivi en direct pour ce train.';
    if (drawn_) carte.train(s.p);
    else if (host.isConnected) { drawn_ = true; carte.mount(host, true); carte.show({ lines: [s.line], calls: [], stops: x.stops.filter((_, n) => !n || n === x.board).map((st) => [st.lat, st.lon, st.name]), train: s.p, me: pos, focus: [s.p, [x.stops[x.board].lat, x.stops[x.board].lon], ...(x.board ? s.line.filter((_, n) => !(n % 20)).slice(0, 0) : [])], tight: true }, true).catch(() => host.remove()); }
  };
  head.append(h('span', { role: 'status' }, 'Recherche de ton train…'));
  sheet(`${split(i)[1] || split(i)[0]} de ${hm(i.start)}`, box);
  paint(); await loadComing(i);
  if (!box.isConnected) return;
  if (!comingOf(i)) { host.remove(); return head.replaceChildren(h('span', {}, navigator.onLine ? 'Ce train n’a pas été retrouvé dans l’horaire.' : 'Il faut du réseau pour le trouver.')); }
  paint();
  const timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); if (!document.hidden) loadComing(i).then(paint); }, 10000);
}
// Un train touché sur la carte : d'où il vient, où il va.
async function trainSheet(id) {
  const show = wait('Train');
  try {
    const d = await api(`train?${new URLSearchParams({ id })}`), now = Date.now(), at = d.stops.findLastIndex((x) => new Date(x.at) <= now), name = near_?.data?.trains.find((x) => x.id === id)?.name;
    $('#stitle').textContent = name || 'Train';
    show(h('p', { class: 'vient' }, h('b', {}, `${d.stops[0].name} → ${d.stops.at(-1).name}`), h('span', {}, [d.op, d.live ? 'suivi en direct' : 'horaire prévu'].filter(Boolean).join(' · '))),
      h('ol', { class: 'tstops' }, d.stops.map((x, n) => h('li', { class: n <= at ? 'gone' : n === at + 1 ? 'next' : null }, when(x.time, x.late), h('span', {}, x.off ? h('s', {}, x.name) : x.name), x.quay && h('small', {}, `quai ${x.quay}`)))));
  } catch (e) { show(h('p', { class: 'said warn' }, e.message)); }
}
// Un arrêt touché sur la carte : mes trains d'ici, la météo, le plan, y aller.
function stationSheet(name, p) {
  const at = (q) => q && vector(q, p).km < 1, mine = items().filter((i) => i.type === 'train' && i.path && endOf(i) > Date.now() && (at(i.path[0]) || at(i.path.at(-1))));
  const g = gareOf(name, p), w = forecast(p, today()), to = { name, lat: p[0], lon: p[1] };
  const find_ = (from, dest) => { search.from = from; search.to = dest; search.when = ''; back(); go('go'); if (dest) find(); };
  sheet(name,
    mine.length > 0 && h('ul', { class: 'rows' }, mine.slice(0, 4).map((i) => h('li', {}, h('button', { class: 'row', onclick: () => details(i) }, badge(i), h('span', { class: 'txt' }, h('b', {}, split(i)[0]), h('small', {}, [dayName(i.day), at(i.path[0]) ? `départ ${hm(i.start)}` : `arrivée ${hm(i.stop)}`].join(', '))), icon('next'))))),
    h('div', { class: 'menu' },
      w && act(sky(w.sky)[1], `Météo : ${w.max}° ${w.min}°`, { onclick: () => weatherSheet(name, p) }),
      g && act('plan', 'Plan de la gare', { onclick: () => gareView(g) }),
      act('find', 'Trajets depuis ici', { onclick: () => find_(to, null) }),
      act('route', 'Trajet jusqu’ici', { onclick: () => find_(null, to) }),
      act('out', 'Y aller', { href: goUrl({ p }, 'walking'), target: '_blank', rel: 'noopener noreferrer' })));
}

// ---- pass Interrail. Pas d'accès public à l'app : on l'ouvre, et on rappelle de créer le ticket du jour.
const passUrl = () => (/Android/.test(navigator.userAgent) ? 'intent://#Intent;package=org.eurail.railplanner;end' : store('tp-pass') === 'raccourci' ? 'shortcuts://run-shortcut?name=Interrail' : 'https://apps.apple.com/app/id579547877');
// iPhone : l'app n'a pas de lien direct. Au premier appui, on propose le raccourci qui l'ouvre sans passer par l'App Store.
const passProps = () => ({ href: passUrl(), ...(passUrl().startsWith('https') ? { target: '_blank', rel: 'noopener noreferrer' } : {}), onclick: (e) => { if (/iPhone|iPad/.test(navigator.userAgent) && !store('tp-pass')) { e.preventDefault(); passSetting(); } } });
const passLink = (cls, label = 'Pass', pic = 'pass') => h('a', { class: `btn ${cls}`, ...passProps() }, icon(pic), label);
const needsPass = (i) => i.type === 'train' && !me.viewer && !APPS[i.app] && items().some((x) => (x.info || []).some((t) => /\bpass\b/i.test(t)));
function passRow(d) {
  const key = `tp-ticket-${me.who}-${d}`, on = items().some((i) => i.day === d && i.pass !== false && needsPass(i) && endOf(i) > Date.now());
  if (!on || d < today() || d > plus(today(), 1) || store(key)) return null;
  return h('div', { class: 'ask pass' }, icon('pass'), h('a', passProps(), `Crée ton ticket Interrail du ${Number(d.slice(8))}.${d.slice(5, 7)}`), h('button', { onclick: () => { store(key, '1'); render(); } }, 'Fait'));
}

// Compteur des jours de pass : ce qu'il faut garder pour rentrer, et ce qui reste pour le plaisir.
const passNow = (list = items()) => (me.trip?.pass?.days && !me.viewer ? passPlan(list, me.trip.pass, Date.now()) : null);
const nDays = (n) => `${n} jour${n > 1 ? 's' : ''}`;
function passState(p) {
  if (!p.home) return ['bad', `Il manque ${nDays(p.used + p.must - p.total)} pour rentrer`];
  if (p.free < 0) return ['bad', `${nDays(-p.free)} bonus en trop`];
  return ['good', p.must ? 'Assez de jours pour rentrer' : 'Aucun jour à garder'];
}
function passBar(d, small) {
  const p = passNow(); if (!p) return null;
  const n = p.list.findIndex((x) => x.day === d), x = p.list[n], [tone, say] = passState(p);
  if (!x && p.free > 0 && tone === 'good') return null;
  const head = x ? `Jour de pass ${n + 1} sur ${p.total}${x.state === 'bonus' || me.trip.pass.bonus?.includes(d) ? ' · bonus' : ''}` : 'Sans pass ce jour-là';
  if (small && tone === 'good') return h('button', { class: 'chip pday good', 'aria-label': `${head}, ${say}`, onclick: passSheet }, icon('pass'), h('span', {}, x ? `Pass ${n + 1}/${p.total}` : 'Sans pass'));
  return h('button', { class: `ask pday ${tone}`, onclick: passSheet }, icon('pass'), h('span', {}, head, h('small', { class: 'sub' }, x || tone === 'bad' ? say : 'Tous les jours du pass sont pris')), icon('next'));
}
const passSeg = (on) => priced().length > 0 && h('div', { class: 'seg' }, [['days', 'Jours', passSheet], ['price', 'Pass ou billets', priceSheet]].map(([k, label, show]) => h('label', {}, h('input', { type: 'radio', name: 'pvue', checked: k === on, onchange: () => show() }), h('span', {}, label))));
const setPass = (pass) => { const trip = { ...me.trip, pass }; return post('trip', trip, 'PUT').then(() => { me.trip = trip; render(); passSheet(); }).catch((e) => alert(e.message)); };
function passSheet() {
  const p = passNow() || passPlan(items(), null, Date.now()), pass = me.trip.pass || {}, [tone, say] = passState(p), left = Math.max(0, p.free);
  const pick = h('select', { id: 'pjours', onchange: (e) => setPass({ ...pass, days: Number(e.target.value) || undefined }) }, [0, 4, 5, 7, 10, 15].map((n) => h('option', { value: n, selected: n === p.total }, n ? nDays(n) : 'Pas de pass')));
  const dots = [...p.list.map((x) => x.state), ...Array(left).fill('free')], word = { used: 'Utilisé', must: 'Pour rentrer', bonus: 'Bonus' };
  sheet('Pass', passSeg('days'), p.total > 0 && [h('div', { class: `pstate ${tone}` }, h('b', {}, say), h('span', {}, [`${p.used} utilisé${p.used > 1 ? 's' : ''}`, p.must && `${p.must} pour rentrer`, p.bonus && `${p.bonus} bonus`, left ? `${left} libre${left > 1 ? 's' : ''}` : 'aucun libre'].filter(Boolean).join(' · ')), h('div', { class: 'pdots', 'aria-hidden': 'true' }, dots.map((k, n) => h('i', { class: `${k}${n >= p.total ? ' over' : ''}` })))),
    h('div', { class: 'menu pdays' }, days().map((d) => {
      const x = p.list.find((y) => y.day === d), extra = pass.bonus?.includes(d), date = new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-CH', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`));
      if (!x) return h('div', { class: 'pnone' }, h('b', {}, date), h('span', {}, 'Pas de train'), h('small', {}, p.free > 0 ? 'Libre' : 'Bloqué'));
      const rides = h('span', {}, x.items.map((i) => split(i)[0]).join(', '));
      return x.state === 'used' ? h('div', {}, h('b', {}, date), rides, h('small', {}, 'Utilisé')) : h('button', { 'aria-pressed': String(!!extra), onclick: () => setPass({ ...pass, bonus: extra ? pass.bonus.filter((y) => y !== d) : [...(pass.bonus || []), d] }) }, h('b', {}, date), rides, h('small', { class: `ptag ${x.state}${x.ok === false ? ' over' : ''}` }, x.ok === false ? 'Bonus en trop' : word[x.state]));
    })),
    h('p', { class: 'note' }, 'Touche un jour pour passer de « Pour rentrer » à « Bonus ». Un train de nuit ne compte que le jour du départ.')],
  h('label', { for: 'pjours' }, 'Mon pass'), pick);
}
// Avant d'ajouter un trajet : prend-il un jour de trop ?
function passWarn(legs) {
  const now = passNow(), rides = legs.filter((l) => l.mode === 'train'); if (!now || !rides.length) return null;
  const next = passNow([...items(), { id: '?', type: 'train', start: rides[0].start, legs }]);
  if (next.planned === now.planned) return h('p', { class: 'pnote' }, icon('pass'), 'Aucun jour de pass en plus');
  return h('p', { class: `pnote${next.free < 0 ? ' warn' : ''}` }, icon('pass'), next.free < 0 ? (next.home ? 'Prend un jour de trop sur ton pass' : 'Prend un jour de pass gardé pour rentrer') : `Prend un jour de pass, il en reste ${next.free}`);
}

// ---- chemin d'un transfert, dessiné dans l'étape
let live_way = null, asking = 0;
function wayOf(i) {
  const t = target(i), base = me.tracks?.[i.id];
  if (live_way?.id === i.id) return live_way;
  return base?.line ? { ...base, from: null } : t?.p ? { line: null } : null;
}
// Depuis ma position : recalculé si j'ai bougé de plus de 300 m, au plus une fois toutes les 3 min.
async function freshWay() {
  const t = top && top.type !== 'train' && target(top);
  if (!t?.p || !pos || !navigator.onLine || Date.now() - asking < 3 * MIN) return;
  const { km } = vector(pos, t.p);
  if (km > 3 || km < 0.08 || (live_way?.id === top.id && vector(pos, live_way.from).km < 0.3)) return;
  asking = Date.now();
  const id = top.id, from = pos;
  try { const w = await api(`way?${new URLSearchParams({ from: from.map((x) => x.toFixed(5)).join(), to: t.p.map((x) => x.toFixed(5)).join() })}`); if (w) { live_way = { ...w, id, from, legs: [{ mode: 'walk', min: w.min }] }; if (tab === 'day' && !stack.length) render(); } } catch {}
}
function miniMap(i, w, t) {
  if (!w?.line || !t?.p) return null;
  const host = h('button', { class: 'mini', 'aria-label': 'Ouvrir la carte', onclick: () => { focus = [...w.line, ...(pos && vector(pos, t.p).km < 40 ? [pos] : [])]; go('map'); } });
  const line = Object.assign([...w.line], { walk: !w.legs || w.legs.every((l) => l.mode === 'walk') });
  queueMicrotask(() => { if (!host.isConnected) return; carte.mount(host, false); carte.show({ lines: [line], calls: [], stops: [[...t.p, t.name]], me: pos, focus: [...w.line, ...(w.from ? [w.from] : [])], tight: true }, true).catch(() => host.remove()); });
  return host;
}
const chain = (legs) => legs?.some((l) => l.mode !== 'walk') && h('p', { class: 'chain' }, legs.map((l) => h('span', { class: l.mode }, modeIcon(l.mode), l.mode === 'walk' ? `${l.min}` : l.line || MODE[l.mode])));

// Panneau à clapets : seuls les caractères qui changent tournent. Le dernier texte est gardé, pour ne pas tout rejouer à chaque rafraîchissement.
const flaps = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)');
document.addEventListener('visibilitychange', () => { if (!document.hidden) { flaps.clear(); counts.clear(); if (me && tab === 'day' && !stack.length) render(); } });
function flap(key, text, props = {}, tag = 'b') { const e = h(tag, props); e.dataset.flap = key; return setFlap(e, text); }
// Le compte à rebours : de grands chiffres qui roulent comme un compteur, l'unité fixe et plus petite. Seuls les chiffres qui changent bougent.
// Le dernier texte est gardé par étape : un écran redessiné ne rejoue rien. Les clapets restent au tableau des départs.
const counts = new Map();
function setCount(e, text, key = e.dataset.key) {
  const t = String(text ?? ''), was = counts.get(key); if (e.dataset.count === t) return e;
  counts.set(key, t); e.dataset.count = t; e.dataset.key = key; e.setAttribute('role', 'text'); e.setAttribute('aria-label', t);
  if (!/^\d/.test(t)) { e.replaceChildren(t); return e; }
  const old = (was || '').replace(/\D/g, ''), now = t.replace(/\D/g, ''), gap = old.length - now.length, still_ = calm.matches || document.hidden; let n = -1;
  e.replaceChildren(...t.split(/(\d+)/).filter((x) => x.trim()).flatMap((x) => (!/\d/.test(x) ? [h('small', {}, x.trim())] : [...x].map((c) => {
    const k = ++n, from = was == null ? '' : old[k + gap] ?? '', box = h('span', { class: 'dg' }, h('i', {}, c));
    if (from === c || still_) return box;
    // Le chiffre descend : le temps qui reste diminue. L'ancien sort par le bas, le nouveau arrive d'en haut.
    const o = { duration: 420, delay: k * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }, out = from && h('i', { class: 'out' }, from);
    box.classList.add('roll'); if (out) box.append(out);
    const a = box.firstChild.animate([{ transform: 'translateY(-100%)', opacity: 0 }, {}], o); out && out.animate([{}, { transform: 'translateY(100%)', opacity: 0 }], { ...o, fill: 'both' });
    a.finished.catch(() => {}).then(() => { box.classList.remove('roll'); out && out.remove(); });
    return box;
  }))));
  return e;
}
function setFlap(e, text) {
  const key = e.dataset.flap, now = [...String(text ?? '')], before = [...(flaps.get(key) ?? '')];
  if (flaps.get(key) === String(text) && e.childElementCount) return e;
  if (flaps.size > 200) flaps.clear();
  flaps.set(key, String(text)); e.classList.add('flap'); e.setAttribute('role', 'text'); e.setAttribute('aria-label', text);
  // Aligné par la droite : quand « 10 min » devient « 9 min », seul le chiffre bouge.
  const shift = before.length - now.length;
  e.replaceChildren(...now.map((c, n) => {
    const old = before[n + shift] ?? ' ';
    if (c === ' ') return h('span', { class: 'gap', 'aria-hidden': 'true' }, ' ');
    const cell = h('span', { class: 'fl', 'aria-hidden': 'true' }, c);
    if (old === c || calm.matches || document.hidden) return cell;
    // Comme au vrai panneau : les chiffres défilent avant de s'arrêter. Plus longtemps quand le panneau s'allume.
    const turns = 1, seq = [old, ...Array.from({ length: turns - 1 }, (_, k) => String((Number(c) + 10 - (turns - 1 - k)) % 10)), c];
    cell.firstChild.data = old;
    const turn_ = (k) => {
      const parts = [['ot', seq[k]], ['ob', seq[k]], ['nb', seq[k + 1]]].map(([cl, x]) => h('i', { class: cl }, x));
      if (!k) for (const x of parts) x.style.animationDelay = x.className === 'nb' ? `${n * 90 + 150}ms` : `${n * 90}ms`;
      else parts[1].style.animationDelay = '.15s';
      if (k) { parts[0].style.animationDelay = '0s'; parts[2].style.animationDelay = '.15s'; }
      cell.firstChild.data = seq[k + 1];
      parts[2].addEventListener('animationend', () => { parts.forEach((x) => x.remove()); if (k + 2 < seq.length && cell.isConnected) turn_(k + 1); }, { once: true });
      cell.append(...parts);
    };
    turn_(0); return cell;
  }));
  return e;
}
// Le moment du voyage. Les retards comptent, et la position aussi quand elle est fraîche.
const phase = (i) => (i?.type !== 'train' || !i.start ? null : phaseOf({ now: Date.now(), start: startOf(i), stop: endOf(i), off: !!good(i)?.cancelled,
  km: pos && fresh() && i.path ? vector(pos, ll(i.path[0])).km : null, swaps: changesOf(i).map((c) => ({ arr: c.arrAt + (c.late || 0) * MIN, dep: c.stop + (c.on || 0) * MIN })) }));
// L'étape du moment s'ouvre d'elle-même quand elle compte : dès qu'il faut penser à partir, puis tout le trajet. Un geste la replie ou la déplie, jusqu'au moment suivant.
let byHand = null, moment = '';
const wideOn = (i = top) => byHand ?? (i?.type === 'train' ? !/^(later|done)$/.test(phase(i)) : /^(go|here)$/.test(gateView(i || {})?.s || ''));
const momentOf = (i) => (i ? `${i.id}:${phase(i) || gateView(i)?.s || ''}` : '');
let settled = Promise.resolve();
const EASE = { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' };
const below = (box) => { const out = []; for (let e = box.nextElementSibling; e; e = e.nextElementSibling) out.push(e); return out; };
// La hauteur ne s'anime pas (chaque image referait toute la mise en page) : la case se découvre sous un masque, et ce qui suit glisse.
const slide = (box, d, open) => {
  const mask = [`inset(0 0 ${d}px 0 round 16px)`, 'inset(0 0 0px 0 round 16px)'], move = [`translateY(${-d}px)`, 'translateY(0px)'];
  if (!open) { mask.reverse(); move.reverse(); }
  const all = [box.animate({ clipPath: mask }, { ...EASE, fill: 'both' }), ...below(box).map((e) => e.animate({ transform: move }, { ...EASE, fill: 'both' }))];
  return Promise.all(all.map((x) => x.finished.catch(() => {}))).then(() => all);
};
const widen = (on) => {
  const box = $('.now-box'), from = box?.offsetHeight;
  if (!box || calm.matches) { byHand = on; render(); return; }
  if (box.classList.contains('moving')) return;
  if (on) {
    let done; settled = new Promise((ok) => { done = ok; });
    byHand = true; render();
    const next = $('.now-box'); if (!next) return done();
    next.classList.add('moving');
    slide(next, next.offsetHeight - from, true).then((all) => { all.forEach((x) => x.cancel()); next.classList.remove('moving'); done(); });
  } else {
    // On referme d'abord ce qui est à l'écran, puis on pose la case.
    box.classList.add('moving'); scrollTo({ top: 0, behavior: 'smooth' });
    const head = box.querySelector('.tools') ? 0 : 76;
    slide(box, from - head, false).then(() => { byHand = false; render(); });
  }
};
function nowTile(i) {
  const [route] = split(i), train = i.type === 'train', moving = Date.now() >= startOf(i), v = gateView(i), [big, small] = v?.count || countdown(i);
  const say = train && moving && !v && rideView(i, true)?.say, where = say && !say.hidden && say.querySelector('b');
  const head = where ? `${where.textContent}, ${say.querySelector('span').firstChild.textContent}` : train || v ? `${big} ${small}` : route;
  const sub = where ? [`${i.to.replace(/ \(\d.*/, '')} à `, when(hm(i.stop), arrDelay(i))] : train || v ? route : `${big} ${small}`;
  const doc = train && !me.viewer && docsFor(i)[0];
  return h('div', { class: 'now-box now-tile' },
    h('button', { class: 'open_', 'aria-expanded': 'false', onclick: () => widen(true) }, icon(kind(i)), h('span', {}, h('small', {}, train ? (moving ? 'À bord' : 'Prochain train') : moving ? 'Maintenant' : 'Prochaine étape'), h('b', {}, head), h('small', {}, sub)), icon('down')),
    doc && h('button', { class: 'tk', 'aria-label': 'Billet', onclick: () => openDoc(doc) }, icon('ticket')));
}
// Les grands repères d'un coup d'œil : quai, voiture, place. Une case vide se dit, elle ne se devine pas.
const cells = (list, label, onclick) => h('button', { class: 'seat cells', 'aria-label': label, onclick }, list.map(([k, v]) => h('span', {}, h('small', {}, k), v)), icon('next'));
function onQuay(i) {
  const s = seatOf(i) || {}, quay = good(i)?.platform || ridesOf(i)[0]?.platform, g = gareOf(i.from, i.path?.[0]), more = [sectorOf(i) && `Voiture ${s.coach} : secteur ${sectorOf(i)}`, floor(i), !quay && 'Le quai n’est pas encore annoncé'].filter(Boolean);
  return [cells([[quay && !good(i)?.platform ? 'Quai prévu' : 'Quai', quay || '–'], s.coach && ['Voiture', s.coach], (s.room || s.seat) && [s.room ? 'Cabine' : 'Place', s.room || s.seat]].filter(Boolean), g ? `Plan de ${g.label}` : 'Détail du train', () => (g ? gareView({ ...g, quay }) : details(i))), more.length > 0 && h('p', { class: 'say' }, `${more.join('. ')}.`)];
}
// Le changement en cours : d'un quai à l'autre, et le train qui suit.
function onSwap(i) {
  const all = changesOf(i), n = all.findIndex((c) => Math.max(c.arrAt + (c.late || 0) * MIN, c.stop + (c.on || 0) * MIN) > Date.now()), c = all[n]; if (!c) return null;
  const g = gareOf(c.name), mine = (i.res || []).find((x) => x.role === 'seat' && !x.off && x.leg === n + 1);
  return [cells([['Arrivée', c.out || '–'], ['Départ', c.quay || '–'], ['Heure', c.on > 0 ? shiftTime(c.dep, c.on) : c.dep]], g ? `Plan de ${g.label}` : 'Détail du trajet', () => (g ? gareView({ ...g, quay: c.quay }) : details(i))),
    h('p', { class: 'say' }, [c.line, mine?.coach && `voiture ${mine.coach}${mine.seat ? `, place ${mine.seat}` : ''}`, c.min >= 0 && `${c.min} min pour changer`].filter(Boolean).join(' · '))];
}
// Partir à temps : le chemin à pied, et dix minutes pour trouver le quai.
function leaveLine(i, away) {
  if (gates(i) || !away?.walk || away.here) return null;
  const at = startOf(i) - (away.walk + 10) * MIN;
  return h('p', { class: 'say' }, h('b', {}, at <= Date.now() ? 'Pars maintenant' : `Pars à ${new Intl.DateTimeFormat('fr-CH', { hour: '2-digit', minute: '2-digit' }).format(at)}`), `, ${away.walk} min à pied`);
}
const brief = (i) => h('p', { class: 'brief' }, clock(i.start, depDelay(i)), h('span', {}, short(i.from)), clock(i.stop, arrDelay(i)), h('span', {}, short(i.to)));
const otherTrain = (i) => i.path && h('button', { class: 'primary', onclick: () => { search.from = { name: i.from, lat: i.path[0][0], lon: i.path[0][1] }; search.to = { name: i.to.replace(/ \(\d.*/, ''), lat: i.path.at(-1)[0], lon: i.path.at(-1)[1] }; search.when = ''; search.list = null; go('go'); find(); } }, icon('find'), 'Autre train');
let stops_ = null;
function hero(i) {
  const t = target(i), [route, svc] = split(i), train = i.type === 'train', ph = phase(i), moving = ph !== 'off' && Date.now() >= startOf(i), away = near(t), s = seatOf(i);
  const quay_ = /^(station|board)$/.test(ph), v = gateView(i), [big, small] = v?.count || countdown(i), w = train || v ? null : wayOf(i);
  // À bord : où je suis d'abord, le départ ne sert plus.
  const ride = train && moving && !v ? rideView(i, true) : null, direct = ride && !changesOf(i).length, one = !changesOf(i).length;
  // En route, les arrêts sont sous la carte ; près d'un changement ou de l'arrivée, c'est la suite qui compte.
  stops_ = ph === 'ride' && ride ? ride.list : null;
  const acts = ph === 'off' ? [!me.viewer && otherTrain(i)].filter(Boolean) : v?.s === 'here' ? ticketButtons(v.e) : [ticketButtons(i), needsPass(i) && docsFor(i).length > 0 && passLink('line', 'Mon pass'), t && !quay_ && ((away && !docsFor(i).length) || !train) && goButton(t, docsFor(i).length || needsPass(i) ? 'line' : 'primary'),
].flat().filter(Boolean);
  // Toute la carte ouvre le détail, sauf ses boutons et la petite carte.
  const tag = h('p', { class: 'tag' }, train ? { off: 'Supprimé', station: 'Au départ', board: 'Au départ', ride: 'À bord', swap: 'Changement', arrive: 'Bientôt arrivé' }[ph] || 'Prochain train' : i.type === 'hotel' ? 'Ce soir' : v ? `Eurostar de ${hm(v.e.start)}` : moving ? 'Maintenant' : 'Prochaine étape'),
    bar_ = h('div', { class: 'hbar' }, icon(kind(i)), h('h2', {}, svc || (train ? route : i.type === 'hotel' ? 'Hôtel' : v ? v.title : i.type === 'walk' ? 'Correspondance' : 'Étape')), h('button', { class: 'dots', 'aria-label': 'Replier', 'aria-expanded': 'true', onclick: () => widen(false) }, icon('up')));
  const count = train || v ? h('p', { class: `count${ride ? ' then' : ''}` }, setCount(h('b', { id: 'tick' }), big, i.id), h('span', {}, direct ? `avant ${i.to}` : small)) : h('p', { class: 'route' }, route);
  const arrival = ride && h('p', { class: 'arrival' }, h('span', {}, 'Arrivée'), clock(i.stop, arrDelay(i)), plate(gareOf(i.to, i.path?.at(-1)), good(i)?.arrPlatform));
  return h('article', { class: `hero card${ride ? ' aboard' : ''}${/^(swap|arrive)$/.test(ph) ? ' soon_' : ''}`, onclick: (e) => { if (!e.target.closest('button, a, .mini')) details(i); } },
    ride ? h('div', { class: 'atop' }, tag, bar_) : [tag, bar_],
    ride && [ride.say, ph === 'ride' && ride.map],
    ride ? h('div', { class: 'afoot' }, count, arrival) : [count, arrival],
    train && delayBar(i, !!ride),
    ph === 'swap' && onSwap(i),
    quay_ && onQuay(i),
    train && gateLine(i),
    ph === 'leave' && leaveLine(i, away),
    train && !ride && (quay_ && one ? brief(i) : leg(i, moving)),
    train && !moving && ph !== 'off' && ph !== 'board' && comingMini(i),
    v && [gateSteps(v), gateMap(v)],
    !v && !train && !away && i.type !== 'hotel' && h('p', { class: 'say' }, h('span', { id: 'tick' }, big), ` ${small}`),
    !v && !quay_ && ph !== 'off' && away && !away.here && h('div', { class: 'way' }, h('button', { class: 'dialb', 'aria-label': 'Boussole', onclick: () => compass(target(i)) }, dial(target(i).p, away.deg)), h('p', {}, h('b', {}, w?.from ? far(w.dist / 1000) : away.dist), h('span', {}, w?.from ? `${w.min} min à pied` : `${away.dir}${away.walk ? ` · ${away.walk} min à pied` : ''}`))),
    !train && w && h('div', {}, w.legs && !w.from && h('p', { class: 'say' }, `${w.min} min${w.legs.every((l) => l.mode === 'walk') ? ' à pied' : ''}`), !w.from && chain(w.legs), miniMap(i, w, t)),
    !v && !quay_ && away?.here && h('p', { class: 'say' }, 'Tu y es.'),
    s && !quay_ && h('button', { class: 'seat', onclick: () => details(i) }, h('span', {}, h('small', {}, 'Voiture'), s.coach), h('span', {}, h('small', {}, s.room ? 'Cabine' : 'Place'), s.room || s.seat), floor(i) && h('span', { class: 'deckname' }, h('small', {}, 'Étage'), floor(i)), icon('next')),
    !moving && ph !== 'off' && ph !== 'board' && seatDoor(i, 'seat book'),
    !v && !train && i.info?.[0] && h('p', { class: 'say' }, i.info[0]),
    i.warn && h('p', { class: 'alert' }, i.warn),
    h('div', { class: 'acts' }, acts, h('button', { class: 'line more_', onclick: () => details(i) }, icon(train && !stops_ ? 'route' : 'next'), train && !stops_ ? 'Arrêts' : 'Détail')));
}
const badge = (i) => { const b = h('span', { class: 'badge' }, icon(kind(i))); b.style.background = tone(i); return b; };
function row(i, d) {
  const s = seatOf(i), [route, svc] = split(i), night = i.type === 'hotel' && i.day < d;
  const sub = i.type === 'train' ? [lasts(i), svc, seatText(s)].filter(Boolean).join(' · ') : (gateTrain(i) && wayTo(gateTrain(i)) && Date.now() < startOf(gateTrain(i)) && `Pars à ${hm(wayTo(gateTrain(i)).go)} pour les contrôles`) || i.info?.[0];
  const time = i.type === 'hotel' ? (night ? '' : hm(i.start)) : i.day < d ? hm(i.stop) : hm(i.start);
  const spot_ = target(i), more_ = [spot_ && Date.now() < endOf(i) && { icon: 'out', label: 'Y aller', run: () => window.open(goUrl(spot_), '_blank', 'noopener') }, !me.viewer && i.type === 'train' && { icon: 'ticket', label: 'Billet', run: () => (docsFor(i)[0] ? openDoc(docsFor(i)[0]) : ticketWhere(i)) }, canEdit(i) && { icon: 'close', label: 'Retirer', danger: true, run: () => dropStep(i) }].filter(Boolean);
  return swipe(h('li', { class: endOf(i) < Date.now() ? 'done' : null }, h('button', { class: 'row', onclick: () => details(i) },
    badge(i), h('span', { class: 'txt' }, h('b', {}, night ? i.title.split(' (')[0] : route), sub && h('small', {}, sub), i.warn && h('small', { class: 'warn' }, i.warn)), i.type === 'hotel' && time ? h('time', { class: 'from_' }, h('small', {}, 'dès'), time) : !time ? h('time', {}, '') : i.day < d ? clock(i.stop, arrDelay(i)) : clock(i.start, depDelay(i))),
    i.type !== 'train' && i.type !== 'walk' && addressOf(i) && h('a', { class: 'btn dots', 'aria-label': `Y aller : ${i.title}`, href: goUrl(target(i) || { address: addressOf(i) }), target: '_blank', rel: 'noopener noreferrer' }, icon('out'))), null, more_);
}
// Carte dans une fiche : lignes déjà connues, ou tracé demandé à l'ouverture.
function sheetMap(track, load) {
  if (!track?.line && !load) return null;
  const host = h('div', { class: 'mini big' });
  const draw = (lines) => { if (!host.isConnected || !lines.length) return host.remove(); carte.mount(host, true); const all = lines.flat(); return carte.show({ lines, calls: [], stops: [[...all[0], ''], [...all.at(-1), '']], me: pos, focus: all, tight: true }, true); };
  setTimeout(async () => { try { await draw(load ? await load() : [Object.assign([...track.line], { walk: track.legs?.every((l) => l.mode === 'walk') })]); } catch { host.remove(); } }, 0);
  return host;
}
// Rame : combien de voitures, quelles classes, et la page qui la dessine quand personne ne la publie librement.
function unitRow(i) {
  const d = good(i), [, id, date] = String(d?.uid || '').match(/^gb-nr:(\w+):(\d{4}-\d\d-\d\d)$/) || [], out = { target: '_blank', rel: 'noopener noreferrer' };
  if (!id && /eurostar/i.test(i.title)) {
    const old = isE300(i), type = old ? 'e300' : 'e320', num = i.title.match(/\b9\d{3}\b/)?.[0];
    // vagonWEB donne la composition du train (année d'horaire : dès la mi-décembre) ; Seat61, les places dans la voiture.
    const [y, m, d] = i.start.slice(0, 10).split('-').map(Number), year = m === 12 && d >= 13 ? y + 1 : y;
    const row = (href, name, sub) => h('a', { href, ...out }, icon('coach'), h('span', {}, name, h('small', { class: 'sub' }, sub)), icon('out'));
    return [num && row(`https://www.vagonweb.cz/razeni/vlak.php?zeme=EIL&kategorie=ES&cislo=${num}&nazev=Eurostar&rok=${year}&lang=fr`, `Voitures · ES ${num}`, `Rame ${type} choisie · vagonWEB`),
      row(`https://www.seat61.com/reference/trainseatplans/Eurostar-${type}-seat-plan.pdf`, `Plan des places ${type}`, `1re : voitures ${old ? '7 à 12' : '1 à 3, 14 à 16'} · Seat61`)];
  }
  if (!id) {
    const links = (i.legs || []).map((l) => [l, wagonPage(l)]).filter(([, url]) => url).map(([l, url]) => h('a', { href: url, ...out }, icon('coach'), h('span', {}, `Voitures · ${l.line}`, h('small', { class: 'sub' }, '1re, 2e, bar et places · vagonWEB')), icon('out')));
    if (links.length || !ukData(i)) return links;
    const box = h('p', {});
    api(`stops/${i.id}`).then(({ rows }) => { const n = rows.find((r) => r.cars)?.cars, c = carsChange(rows)[0]; if (n) box.replaceChildren(icon('coach'), h('span', {}, c ? `${carsText(c.was)}, ${c.now} à partir de ${c.name}` : carsText(n))); }).catch(() => {});
    return box;
  }
  const count = d.cars || realCars(i)?.length || rames[i.id]?.list.find((x) => x.count)?.count;
  const sub = h('small', { class: 'sub' }, 'Type de train, classe, réservation, service à bord'), b = toBuy(legsOf(i))[0];
  // Aucun billet de 1re vendu sur ce trajet : le train n'en a pas.
  if (b) priceOf(b).then((x) => { const p = x?.price; if (p?.src === 'BR Fares' && p.second && !p.first) sub.textContent = `2e classe seulement · ${sub.textContent}`; }).catch(() => {});
  const label = h('span', {}, count ? carsText(count) : 'Voitures du train', sub);
  api(`stops/${i.id}`).then(({ rows }) => {
    const at_ = (name, from) => rows.findIndex((r, k) => k > from && name.toLowerCase().startsWith(r.name.toLowerCase())), a = at_(i.from, -1), b = at_(i.to, a), mine = rows.slice(Math.max(0, a), b < 0 ? rows.length : b + 1), change = carsChange(mine)[0];
    if (change && label.firstChild) label.firstChild.textContent = `${carsText(change.was)}, ${change.now} à partir de ${change.name}`;
  }).catch(() => {});
  return h('a', { href: `https://www.realtimetrains.co.uk/service/gb-nr:${id}/${date}/detailed`, ...out }, icon('coach'), label, icon('out'));
}
// ---- changements d'un trajet en plusieurs trains
const lineName = (l) => [l.line || l.operator, l.headsign && `vers ${l.headsign}`].filter(Boolean).join(' ');
const changesOf = (i) => { const r = (i.legs || []).filter((l) => l.mode !== 'walk'), v = good(i)?.legs || []; return r.slice(1).map((l, n) => ({ late: v[n]?.arr, on: legLate(r, n + 1, v[n + 1]?.dep), off: !!v[n + 1]?.cancelled, name: l.from, at: l.a, arr: hm(r[n].stop), dep: hm(l.start), min: Math.round((new Date(l.start) - new Date(r[n].stop)) / MIN) + legLate(r, n + 1, v[n + 1]?.dep) - (v[n]?.arr || 0), out: v[n]?.arrPlatform || r[n].arrPlatform, quay: v[n + 1]?.platform || l.platform, line: lineName(l), arrAt: +new Date(r[n].stop), stop: +new Date(l.start) })); };
const changeText = (c, quay = c.quay) => [c.out && quay ? `Quai ${c.out} → quai ${quay}` : quay && `Quai ${quay}`, `${c.min} min`].filter(Boolean).join(' · ');
// ---- où en est le train : carte et arrêts, à l'heure prévue corrigée du retard connu
const rideOf = (i) => {
  const t = me.tracks?.[i.id];
  if (i.type !== 'train' || !(t?.line?.length > 1) || !i.stop) return null;
  // À un changement : arrivée du premier train, puis départ du second, au même endroit.
  const swaps = changesOf(i), calls = (t.calls || []).filter((k) => !swaps.some((c) => c.name === k[0]));
  for (const c of swaps) { const k = calls.findIndex((x) => x[3] > c.arr); calls.splice(k < 0 ? calls.length : k, 0, [c.name, ...c.at, c.arr], [c.name, ...c.at, c.stop < c.arrAt ? c.arr : c.dep]); }
  return timeline(i, { ...t, calls }, depDelay(i), feedArr(i));
};
const trainAt = (i, now = Date.now()) => { const r = rideOf(i); return r && now >= startOf(i) && now <= endOf(i) ? pointAt(me.tracks[i.id].line, r.cum, kmAt(r.marks, now)) : null; };
const ukData = (i) => i.live?.type === 'uk' || ridesOf(i).some((l) => l.crs);
// Realtime Trains demande un crédit visible avec un lien partout où ses données paraissent.
// Les autres sources gratuites demandent la même chose : on les nomme là où elles servent.
function credits(list) {
  const legs = list.flatMap((i) => (i.type === 'train' ? [...ridesOf(i), i] : [])), has = (re) => legs.some((l) => re.test(l.operator || (l.title ? split(l)[1] : '') || ''));
  const all = [list.some(ukData) && ['Realtime Trains', 'https://www.realtimetrains.co.uk/'], ['Transitous', 'https://transitous.org/sources/'], ['MET Norway', 'https://api.met.no/'],
    has(/^vr\b/i) && ['Fintraffic (CC BY 4.0)', 'https://www.digitraffic.fi/en/terms-of-service/'], has(/^(vy|sj nord|sj norge|go-ahead n|flytoget)/i) && ['Entur (NLOD)', 'https://developer.entur.org/'], has(/sncb|nmbs/i) && ['iRail', 'https://docs.irail.be/'], legs.some((l) => l.se) && ['Trafikverket', 'https://www.trafikverket.se/'], (legs.some((l) => l.db) || list.some((i) => i.type === 'train' && good(i)?.db)) && ['Deutsche Bahn (CC BY 4.0)', 'https://developers.deutschebahn.com/']].filter(Boolean);
  return h('p', { class: 'credit' }, 'Données : ', all.map(([name, href], k) => [k > 0 && ' · ', h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, name)]));
}
function rideView(i, small) {
  if (!rideOf(i)) return null;
  const line = me.tracks[i.id].line, host = h('div', small ? { class: 'mini', onclick: () => details(i) } : { class: 'mini big', role: 'button', 'aria-label': 'Ouvrir la carte en grand', onclick: (e) => { if (!e.target.closest('a, button, summary')) onMap(i); } }), say = h('div', { class: 'where', 'aria-live': 'polite' }), list = h('ol', { class: 'ride' });
  let extra = {}, timer, all = false;
  const changes = changesOf(i), rides = (i.legs || []).filter((l) => l.mode !== 'walk');
  // Sur la carte : la même heure que dans la liste, en rouge quand le train est en retard.
  let calls_ = null;
  const drawTimes = (stops, km) => {
    calls_ = (me.tracks[i.id].calls || []).map((c) => {
      const k = stops.findIndex((s) => s.name === c[0]), s = stops[k], time = c[4] || c[3];
      const n = s ? (extra[c[0]]?.delay ?? (s.km > km + 0.3 ? feedArr(i) : 0)) : 0;
      // Sur la petite carte : l'heure du prochain arrêt et de l'arrivée, pas celles de toute la ligne.
      const useful = !small || c[0] === stops.find((y) => y.km > km + 0.3)?.name || c[0] === stops.at(-1).name;
      return [c[0], c[1], c[2], !useful ? '' : n > 0 ? shiftTime(time, n) : time, n > 0];
    });
    if (host.isConnected && host.contains($('.mapbox'))) carte.times(calls_);
  };
  const paint = () => {
    const ride = rideOf(i), { stops: all_, marks, cum } = ride, runs = fastRuns(ride, me.tracks[i.id].fast), stops = all_.filter((s, k) => !k || s.name !== all_[k - 1].name), now = Date.now(), moving = now >= startOf(i) && now < endOf(i);
    // Le GPS prime s'il est récent et colle à la voie ; sinon, l'horaire.
    const gps = moving && fresh() ? project(line, cum, pos) : null, sure = gps?.off < 1;
    const plan = kmAt(marks, now), km = !moving ? (now < startOf(i) ? -1 : Infinity) : sure ? gps.km : plan;
    const n = stops.findIndex((s, k) => k > 0 && s.km > km + 0.3), next = stops[n < 0 ? stops.length - 1 : n];
    const eta = next.at, total = feedArr(i);
    say.hidden = !moving;
    if (moving) say.replaceChildren(h('small', {}, next === stops.at(-1) ? 'Arrivée' : changes.some((c) => c.name === next.name) ? 'Changement' : 'Prochain arrêt'), h('b', {}, next.name), h('span', {}, eta - now < MIN ? 'maintenant' : `dans ${span(eta - now)}`, !small && total > 0 && h('em', {}, `${total} min de retard`)));
    // Vitesse : celle du GPS quand il la donne ; sinon, seulement la ligne sur laquelle on roule.
    const run = moving && runs.find((f) => km >= f.a && km < f.b), kmh = sure && speed != null ? Math.round(speed * 3.6) : null;
    if (moving && !small) say.append(speedBar(i, run, kmh));
    const past = moving && !all ? stops.indexOf(next) - 1 : 0;
    const rows = stops.map((s, k) => {
      const x = extra[s.name] || {}, change = changes.find((c) => c.name === s.name);
      const n_ = (x.delay ?? (k ? (s.km > km + 0.3 ? feedArr(i) : 0) : depDelay(i)));
      const joined = k > 0 && x.cars && extra[stops[k - 1].name]?.cars && x.cars !== extra[stops[k - 1].name].cars && x.cars;
      return { km: s.km, k, el: h('li', { class: [s.km <= km + 0.3 && 'gone', moving && s === next && 'next'].filter(Boolean).join(' ') || null }, h('div', { class: 't' }, when(change ? change.arr : s.time, n_), change ? h('b', {}, when(change.dep, n_)) : s.dep && h('small', {}, when(s.dep, n_))), h('span', {}, s.name.replace(/ \(\d.*/, ''), joined && h('small', { class: 'swapq' }, `${joined} voitures à partir d’ici`), change && h('small', { class: 'swapq' }, changeText(change, x.platform || change.quay)), (change || (!k && rides.length > 1)) && h('small', {}, change ? change.line : lineName(rides[0]))), change || !k || s === stops.at(-1) ? plate(gareOf(s.name, k ? s === stops.at(-1) ? i.path?.at(-1) : null : i.path?.[0]), change ? x.platform || change.quay : x.platform || (k ? good(i)?.arrPlatform : good(i)?.platform)) : x.platform && h('small', {}, `quai ${x.platform}`)) };
    });
    // L'entrée sur une ligne à grande vitesse est une étape comme une autre, sans arrêt.
    for (const f of runs) { const at = rows.findLastIndex((x) => x.km <= f.a + 0.3); rows.splice(at + 1, 0, { km: f.a, k: rows[at].k, el: h('li', { class: f.a <= km ? 'lgv gone' : 'lgv' }, h('time', {}, timeThere(i, line, pointAt(line, cum, f.a), f.from)), h('span', {}, 'Grande vitesse'), h('small', {}, `${f.v} km/h`)) }); }
    if (moving) { const at = Math.max(0, Math.min(rows.length - 2, rows.findLastIndex((x) => x.km <= km))), m = h('i', {}), span_ = rows[at + 1].km - rows[at].km; m.style.top = `${Math.round(100 * Math.min(1, Math.max(0, (km - rows[at].km) / (span_ || 1))))}%`; rows[at].el.append(m); }
    // Long trajet : les arrêts passés se replient, sauf le dernier.
    list.replaceChildren(...[past > 2 && h('li', { class: 'fold' }, h('button', { onclick: () => { all = true; paint(); } }, `${past} arrêts passés`)), ...rows.filter((x) => past <= 2 || x.k >= past).map((x) => x.el)].filter(Boolean));
    carte.train(moving ? pointAt(line, cum, km) : null);
    drawTimes(stops, km);
    return { moving, at: moving ? pointAt(line, cum, km) : null };
  };
  const first = paint();
  setTimeout(async () => {
    await settled;
    if (!host.isConnected) return;
    carte.mount(host, false);
    // En route sur un long trajet : cadrer autour du train, pas sur toute la ligne.
    const close = first.at && kms(line).at(-1) > 80 ? line.filter((p) => vector(p, first.at).km < (small ? 12 : 30)) : [];
    try { await carte.show({ lines: [line], calls: me.tracks[i.id].calls || [], stops: [[...line[0].slice(0, 2), i.from], [...line.at(-1).slice(0, 2), i.to.replace(/ \(\d.*/, '')]], train: first.at, me: pos, focus: close.length > 1 ? [...close, first.at] : line, tight: true }, true); if (calls_) carte.times(calls_); } catch { host.remove(); }
    try { const { rows } = await api(`stops/${i.id}`); extra = Object.fromEntries(rows.map((r) => [r.name, r])); if (host.isConnected || list.isConnected) { paint(); } } catch {}
  }, 0);
  const shown_ = small ? say : list;
  const move = () => { if (shown_.isConnected) paint(); else document.removeEventListener('position', move); };
  document.addEventListener('position', move);
  timer = setInterval(() => { if (!shown_.isConnected) return clearInterval(timer); if (!document.hidden) paint(); }, 5000);
  return { say, map: host, list, moving: first.moving };
}
// ---- à bord : vitesse et trains autour, plein écran
const NSVG = 'http://www.w3.org/2000/svg';
const g_ = (tag, props, ...kids) => { const e = document.createElementNS(NSVG, tag); for (const [k, v] of Object.entries(props || {})) e.setAttribute(k, v); e.append(...kids); return e; };
const inUK = (p) => p && p[0] > 49.95 && p[1] < 1.4;
// Les autres trains de la ligne. Positions déduites de l'horaire et des retards annoncés : à une ou deux minutes près.
let near_ = null;
async function loadTrains(i) {
  const wide = !!(i && me.tracks?.[i.id]?.fast?.length), at = fresh() ? pos : i && trainAt(i);
  if (!at || !navigator.onLine || document.hidden || near_?.busy || (near_?.data && Date.now() - near_.at < 4 * MIN && vector(near_.from, at).km < 25)) return;
  near_ = { ...near_, busy: true };
  try { near_ = { data: await api(`trains?${new URLSearchParams({ at: at.map((x) => x.toFixed(4)).join(), wide: wide ? '1' : '0' })}`), at: Date.now(), from: at, wide }; } catch (e) { near_ = { ...near_, busy: false, error: e.message, at: Date.now() }; }
}
// Mon kilomètre sur la ligne : GPS s'il colle à la voie, sinon horaire.
function myKm(i) {
  const ride = i && rideOf(i), now = Date.now(); if (!ride || now < startOf(i) || now >= endOf(i)) return null;
  const line = me.tracks[i.id].line, gps = fresh() ? project(line, ride.cum, pos) : null, km = gps?.off < 1 ? gps.km : kmAt(ride.marks, now), plan = (km - kmAt(ride.marks, now - MIN)) * 60;
  return { km, line, cum: ride.cum, kmh: kmhNow() ?? Math.max(0, kmAt(ride.marks, now + MIN) - kmAt(ride.marks, now)) * 60, p: gps?.off < 1 ? pos : pointAt(line, ride.cum, km) };
}
const digits = (t) => String(t || '').match(/\d{3,}/)?.[0];
function others(i) {
  const m = myKm(i), d = near_?.data; if (!m || !d || Date.now() - d.at > 5 * MIN) return null;
  const mine = digits(split(i)[1] || i.title), hs = near_.wide && fastRuns(rideOf(i), me.tracks[i.id].fast).some((f) => m.km >= f.a && m.km < f.b);
  return { m, list: onLine(m.line, m.cum, m.km, m.kmh, d, Date.now(), (t) => (mine && digits(t.name) === mine) || Math.abs(Date.parse(t.start) - startOf(i)) < 1000 || (hs && t.kind !== 'tgv')) };
}
const trainDots = (i, sel) => { const o = others(i), d = near_?.data; if (!d || Date.now() - d.at > 5 * MIN) return []; const on = new Map((o?.list || []).map((t) => [t.start + t.name, t.same ? 'same' : 'face'])), mine = i && digits(split(i)[1] || i.title); return d.trains.filter((t) => !(mine && digits(t.name) === mine)).map((t) => [...shotAt(t, d.at, d.step, Date.now()), t.name, sel && t.id === sel ? 'sel' : on.get(t.start + t.name) || 'other', t.id]); };
// Les cartes spécialisées montrent tout le réseau d'un pays.
const atlas = (p) => { const x = inUK(p) ? ['Traksy', 'https://traksy.uk/live'] : p[0] > 42.3 && p[0] < 51.1 && p[1] > -5 && p[1] < 8.2 && !(p[1] > 5.95 && p[0] > 45.9 && p[0] < 47.4) ? ['Carto Tchoo', 'https://carto.tchoo.net/'] : null; return x && h('a', { href: x[1], target: '_blank', rel: 'noopener noreferrer' }, `Tout le réseau sur ${x[0]}`); };
function trainsView(i, host) {
  const map_ = h('div', { class: 'tmap' }), head = h('p', { class: 'tmeet', role: 'status' }), list = h('ol', { class: 'tline' });
  host.replaceChildren(map_, head, list);
  let shown = false, sel = null, info = null, order = '';
  const side = (t) => (t.same ? t.gap > 0 ? 'devant' : 'derrière' : passing(t.meet) ? 'd’un moment à l’autre' : t.gap <= 0 ? 'déjà croisé' : t.meet == null ? 'en face' : `en face dans ${span(t.meet)}`);
  // De quel côté regarder : à droite du train en France ou en Angleterre, donc à gauche pour qui est assis dos à la marche.
  const look = (p) => { const s = oncomingSide(p) === 'right' ? 'droite' : 'gauche'; return seen(i, s).mine ? lookSide(i, s) : `${lookSide(i, s)} dans le sens de la marche`; };
  const dist = (t) => (Math.abs(t.gap) > 20 ? `${Math.round(Math.abs(t.gap))} km` : far(Math.abs(t.gap)));
  // Les lignes restent en place et seuls leurs chiffres changent : sinon un doigt posé tomberait à côté.
  const rows = new Map();
  const row = (t) => {
    const k = t.start + t.name; let x = rows.get(k);
    if (!x) { const km = h('b', {}), when = h('small', {}); x = { km, when, el: h('li', { class: t.same ? 'same' : 'face' }, h('button', { onclick: () => choose(t.id) }, h('i', {}, icon('arrow', t.same ? 0 : 180)), h('span', {}, h('b', {}, t.name), h('small', {}, [`vers ${t.to.replace(/ (Gare|Bahnhof|Underground Station).*$/, '')}`, t.late > 0 && h('em', {}, `+${span(t.late * MIN)}`)].filter(Boolean).flatMap((q, n) => (n ? [' · ', q] : [q])))), h('span', { class: 'mins' }, km, when))) }; rows.set(k, x); }
    x.km.textContent = dist(t); x.when.textContent = side(t); return x.el;
  };
  async function choose(id) {
    if (!id) return;
    sel = id; info = null; order = ''; paint();
    try { const d = await api(`train?${new URLSearchParams({ id })}`); if (sel === id) { info = d; order = ''; paint(); } } catch (e) { if (sel === id) { info = { error: e.message }; order = ''; paint(); } }
  }
  const leave_ = () => { sel = info = null; order = ''; list.scrollTop = 0; paint(); };
  // Fiche d'un train : d'où il vient, où il va, ses arrêts.
  function card(t, on_) {
    const st = info?.stops, now = Date.now(), at = st ? st.findLastIndex((x) => new Date(x.at) <= now) : -1, late_ = st ? (st[Math.min(st.length - 1, at + 1)].late) : t.late;
    return [h('li', { class: 'tback' }, h('button', { onclick: leave_ }, icon('next'), 'Tous les trains')),
      h('li', { class: 'tcard' }, h('h3', {}, t.name), h('p', {}, st ? `${st[0].name} → ${st.at(-1).name}` : `vers ${t.to}`), h('small', {}, [info?.op && !t.name.startsWith(info.op) && info.op, t.kmh > 0 && `${t.kmh} km/h de moyenne ici`].filter(Boolean).join(' · ')),
        h('p', { class: 'tnow' }, late_ > 0 ? h('em', {}, `${span(late_ * MIN)} de retard`) : info?.live || t.live ? 'À l’heure' : 'Pas de suivi en direct, horaire prévu', t.gps && ' · Position GPS', on_ && h('span', { class: 'tside' })),
        info?.error ? h('p', { class: 'said' }, info.error) : !st && h('p', { class: 'said' }, 'Chargement…'),
        st && h('ol', { class: 'tstops' }, st.map((x, n) => h('li', { class: n <= at ? 'gone' : n === at + 1 ? 'next' : null }, when(x.time, x.late), h('span', {}, x.off ? h('s', {}, x.name) : x.name), x.quay && h('small', {}, `quai ${x.quay}`)))),
        info?.notes?.map((n) => h('p', { class: 'tnote' }, n)))];
  }
  const paint = async () => {
    await loadTrains(i);
    if (!list.isConnected) return;
    const o = others(i), dots = trainDots(i, sel);
    if (!shown && dots.length) {
      shown = true; const m = o?.m, c = m?.p || pos; carte.mount(map_, true); carte.tapTrain(choose);
      const line = m?.line || [], close = c ? line.filter((p) => vector(p, c).km < (near_.wide ? 45 : 18)) : line;
      carte.show({ lines: line.length ? [line] : [], calls: [], stops: [], train: c, me: null, focus: close.length > 1 ? close : dots.map((d) => d.slice(0, 2)), tight: true }, true).then(() => carte.others(trainDots(i, sel))).catch(() => map_.remove());
    } else if (shown) { carte.others(dots); if (o) carte.train(o.m.p); }
    if (sel) {
      const t = near_?.data?.trains.find((x) => x.id === sel), on_ = o?.list.find((x) => x.id === sel);
      if (!t) return leave_();
      if (order !== sel) { order = sel; list.replaceChildren(...card(t, on_)); head.hidden = true; list.scrollTop = 0; const d = shotAt(t, near_.data.at, near_.data.step, Date.now()), m = o?.m?.p || pos; if (m) carte.fit([m, d], true); }
      const e = list.querySelector('.tside'); if (e && on_) e.textContent = `${dist(on_)}, ${side(on_)}${on_.meet > MIN ? `, vers ${hm(new Date(Date.now() + on_.meet - new Date().getTimezoneOffset() * MIN).toISOString())}` : ''}`;
      return;
    }
    head.hidden = false;
    if (!o) { head.textContent = !navigator.onLine ? 'Il faut du réseau pour voir les autres trains.' : near_?.error || (near_?.data ? 'Ta position sur la ligne n’est pas encore connue.' : 'Recherche des trains…'); order = ''; return list.replaceChildren(); }
    const meet = o.list.filter((t) => t.meet != null).sort((a, b) => a.meet - b.meet).find((t) => t.meet > -150000), ahead = o.list.filter((t) => t.gap > 0).slice(-6), behind = o.list.filter((t) => t.gap <= 0 && (t.same || t.gap > -15)).slice(0, 4);
    head.textContent = meet && meet.meet < 15 * MIN ? passing(meet.meet) ? `Regarde ${look(o.m.p)} : ${meet.name} passe d’un moment à l’autre` : `${meet.name} en face dans ${span(meet.meet)} environ` : o.list.length ? 'Personne en face pour l’instant' : 'Aucun autre train repéré sur ta ligne';
    const k = [...ahead, null, ...behind].map((t) => (t ? t.start + t.name : '|')).join(), els = [ahead.map(row), behind.map(row)];
    if (k !== order) { order = k; list.replaceChildren(...els[0], h('li', { class: 'mine' }, h('i', {}), h('span', {}, h('b', {}, split(i)[1] || split(i)[0]), h('small', {}, 'Toi'))), ...els[1], h('li', { class: 'note' }, 'Touche un train pour ses arrêts et son retard. Positions estimées d’après l’horaire : un croisement peut arriver 2 ou 3 min plus tôt ou plus tard, et ne dure que 2 ou 3 secondes à grande vitesse.', ' ', atlas(o.m.p))); }
  };
  paint(); const timer = setInterval(() => !document.hidden && paint(), 1000);
  return () => { clearInterval(timer); carte.tapTrain(null); if (shown) carte.others([]); };
}
// Côté de la fenêtre : vu de sa place si on sait dans quel sens elle regarde, sinon dans le sens de la marche.
const seen = (i, side) => { const s = seatOf(i)?.seat, f = s ? facing(i, s) : null; return { mine: !!f, side: !f || f === 'avant' ? side : side === 'droite' ? 'gauche' : 'droite' }; };
const lookSide = (i, side) => { const x = seen(i, side); return x.mine ? `à ta ${x.side}` : `à ${x.side}`; };
function cockpit(i, tab_ = 'speed') {
  const dlg = $('#vite'), body = $('#vtbody'), home_ = $('.mapbox')?.parentNode; let stop = null;
  $('#vttitle').textContent = tab_ === 'trains' ? 'Trains autour' : 'Vitesse';
  const pane = h('div', { class: `vpane ${tab_}` });
  body.replaceChildren(pane);
  let lock = null, alive = true;
  const awake = () => { if (alive && !document.hidden) navigator.wakeLock?.request('screen').then((l) => { if (alive) lock = l; else l.release(); }).catch(() => {}); };
  document.addEventListener('visibilitychange', awake);
  open(dlg, () => { const used = body.contains($('.mapbox')); alive = false; stop?.(); document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); if (home_ && body.contains($('.mapbox'))) (home_.isConnected ? home_ : $('#map')).append($('.mapbox')); body.replaceChildren(); if (!used) return; if ($('#sheet').open && $('#sbody').dataset.item) details(items().find((x) => x.id === $('#sbody').dataset.item) || i); else if (home_?.isConnected && home_ !== $('#map')) render(); else if (tab === 'map') viewMap(false); });
  if (!pos && !posError && !waiting) askPosition();
  awake(); stop = { speed: speedView, trains: trainsView }[tab_](i, pane);
}
function speedView(i, body) {
  const dlg = $('#vite'), R = 150, A0 = 150, SWEEP = 240, at = (f, r) => { const a = ((A0 + SWEEP * f) * Math.PI) / 180; return [180 + r * Math.cos(a), 180 + r * Math.sin(a)]; };
  const arc = (r) => { const [a, b] = [at(0, r), at(1, r)]; return `M${a[0]} ${a[1]}A${r} ${r} 0 1 1 ${b[0]} ${b[1]}`; };
  const fill = g_('path', { d: arc(R), class: 'gfill', pathLength: 100 }), ticks = g_('g', { class: 'gticks' }), cap = g_('path', { class: 'gcap' }), dial = g_('svg', { viewBox: '0 0 360 300', 'aria-hidden': 'true' }, g_('path', { d: arc(R), class: 'gback' }), fill, ticks, cap);
  const num = h('b', {}), unit = h('span', {}, 'km/h'), sub = h('small', {}), line_ = h('p', { class: 'vline' }), curve = g_('svg', { viewBox: '0 0 300 70', preserveAspectRatio: 'none', class: 'vcurve', 'aria-hidden': 'true' }), best = h('b', {}), next = h('b', {}), nextL = h('small', {}, 'Prochain arrêt');
  body.replaceChildren(h('div', { class: 'vdial' }, dial, h('p', { class: 'vnum', role: 'status' }, num, unit, sub)), line_, curve, h('div', { class: 'vfoot' }, h('p', {}, h('small', {}, 'Record du trajet'), best), h('p', {}, nextL, next)));
  let shown_ = 0, top_ = 0, alive = true, limit = null;
  const scale = (max) => { if (max === top_) return; top_ = max; ticks.replaceChildren(); for (let v = 0; v <= max; v += max > 200 ? 50 : 25) { const [a, b, c] = [at(v / max, R - 16), at(v / max, R - 24), at(v / max, R - 42)]; ticks.append(g_('path', { d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}` })); if (v % (max > 200 ? 100 : 50) === 0) ticks.append(Object.assign(g_('text', { x: c[0], y: c[1] + 5 }), { textContent: v })); } };
  const read = () => {
    const v = kmhNow(), ride = i && rideOf(i), now = Date.now(); limit = null;
    if (ride && now >= startOf(i) && now < endOf(i)) {
      const gps = fresh() ? project(me.tracks[i.id].line, ride.cum, pos) : null, km = gps?.off < 1 ? gps.km : kmAt(ride.marks, now), run = fastRuns(ride, me.tracks[i.id].fast).find((f) => km >= f.a && km < f.b), to = ride.stops.find((x, k) => k > 0 && x.km > km + 0.3) || ride.stops.at(-1);
      limit = run?.v || null; const left = to.at + feedArr(i) * MIN - now;
      nextL.textContent = to === ride.stops.at(-1) ? 'Arrivée' : 'Prochain arrêt'; next.textContent = `${to.name.replace(/ \(\d.*/, '')}, ${left < MIN ? 'maintenant' : span(left)}`; next.parentNode.hidden = false;
    } else next.parentNode.hidden = true;
    scale(limit >= 250 || v > 200 ? 350 : top_ === 350 ? 350 : 200);
    if (limit && limit <= top_) { const [a, b] = [at(limit / top_, R + 13), at(limit / top_, R - 13)]; cap.setAttribute('d', `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`); } else cap.setAttribute('d', '');
    line_.textContent = v == null ? (posError ? 'Position bloquée dans les réglages du téléphone.' : 'Pas de GPS ici. Ça revient à la sortie du tunnel, ou près d’une fenêtre.') : limit ? `Ligne à grande vitesse, max. ${limit} km/h` : '';
    sub.textContent = v != null && inUK(pos) ? `${Math.round(v / 1.609344)} mph` : '';
    dlg.classList.toggle('lost', v == null);
    const record = i && store('tp-vmax') ? JSON.parse(store('tp-vmax'))[i.id] : Math.round(topSpeed(pace)); best.textContent = record ? `${record} km/h` : '…';
    // Courbe : un trou quand le GPS s'est tu.
    const from = pace[0]?.t ?? now, end = Math.max(now, from + MIN), parts = []; let prev = 0;
    for (const x of pace) { if (x.t - prev > 20000) parts.push([]); parts.at(-1).push(`${((300 * (x.t - from)) / (end - from)).toFixed(1)} ${(66 - (62 * x.v) / top_).toFixed(1)}`); prev = x.t; }
    curve.replaceChildren(...parts.filter((x) => x.length > 1).map((x) => g_('path', { d: `M${x.join('L')}` })));
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = () => {
    if (!alive) return;
    const v = kmhNow(), goal = v ?? 0; shown_ = still || Math.abs(goal - shown_) < 0.4 ? goal : shown_ + (goal - shown_) * 0.09;
    num.textContent = v == null ? '–' : Math.round(shown_); fill.setAttribute('stroke-dasharray', `${Math.min(100, (100 * shown_) / (top_ || 200)).toFixed(2)} 200`);
    requestAnimationFrame(frame);
  };
  const timer = setInterval(read, 1000);
  read(); requestAnimationFrame(frame);
  return () => { alive = false; clearInterval(timer); dlg.classList.remove('lost'); };
}
// Une vitesse affichée quelque part ouvre toujours le compteur. Les trains autour se cherchent sur la carte.
const speedBar = (i, run, kmh) => h('button', { class: 'fast', onclick: () => cockpit(i) }, icon('speed'), h('span', {}, run ? 'Ligne à grande vitesse' : 'Vitesse'), kmh > 5 ? h('b', {}, `${kmh} km/h`) : run && h('small', {}, `max. ${run.v} km/h`), icon('next'));
document.addEventListener('position', () => { const v = kmhNow(); for (const e of document.querySelectorAll('.kmh')) e.textContent = v > 5 ? `${v} km/h` : e.dataset.idle || 'Vitesse'; });
// ---- la gare : plan par étage et métros
const STEP = 60000;
// Les gares d'une étape : celle où on va, puis celle d'où on vient.
function garesOf(i) {
  const d = good(i), t = target(i), out = [];
  // Une gare sans plan dessiné garde sa carte et ses départs.
  const add = (name, p, quay) => { const g = gareOf(name, p) || (p && name ? { id: `@${p[0].toFixed(3)},${p[1].toFixed(3)}`, label: short(name), p: p.slice(0, 2), bare: true } : null); if (g && !out.some((x) => x.id === g.id)) out.push({ ...g, quay }); };
  if (i.type === 'train') { add(i.from, i.path?.[0], d?.platform); for (const c of changesOf(i)) add(c.name, null, c.quay); add(i.to, i.path?.at(-1), d?.arrPlatform); }
  else if (i.type === 'walk') { const next = items().find((x) => x.type === 'train' && x.start && x.from === t?.name && new Date(x.start) > new Date(i.start)); add(t?.name, t?.p, next && good(next)?.platform); const prev = items().filter((x) => x.type === 'train' && x.stop && new Date(x.stop) <= new Date(i.start)).at(-1); if (prev) add(prev.to, prev.path?.at(-1), good(prev)?.arrPlatform); }
  return out;
}
const gareText = async (id) => { const url = `/gares/${id}.svg`, saved = await caches?.match(url).catch(() => null), res = saved || await fetch(url); if (!res.ok) throw new Error('Plan pas encore sur ce téléphone.'); return res.text(); };
// La gare et ses abords : la vraie carte avec les arrêts de bus, le dessin des quais là où il aide, et les prochains départs.
const METRO = /^(paris|london|berlin|hamburg|munchen|frankfurt|koln|hannover|nurnberg|praha)/;
async function gareView(g, tab_ = 'map') {
  const dlg = $('#gare'), body = $('#gbody'), stage = h('div', { class: 'gplan' }), rail = h('div', { class: 'floors', role: 'group', 'aria-label': 'Étages' }), lines = h('div', { class: 'gmetro' }), field = h('div', { class: 'gmap' }), drawing = h('div', {});
  let timer = null, view = null, tab = tab_, give = null;
  const metro = METRO.test(g.id), here = h('button', { class: 'gme', 'aria-label': 'Ma position', hidden: true, onclick: () => view?.mine() }, icon('me'));
  const locate = () => { if (!body.contains(field)) { document.removeEventListener('position', locate); return clearInterval(spot_); } if (tab === 'map') carte.locate(pos, !fresh()); here.hidden = !view?.place(pos, posAcc, !fresh()); };
  const spot_ = setInterval(locate, 5000); document.addEventListener('position', locate);
  const pick = (name) => {
    tab = name; field.hidden = name !== 'map'; drawing.hidden = name !== 'plan'; lines.hidden = name !== 'lines'; clearInterval(timer);
    if (name === 'map') around(); if (name === 'plan') draw_();
    if (name === 'lines') { load_(); timer = setInterval(() => dlg.open && !document.hidden && load_(), STEP); }
  };
  async function load_() {
    if (!lines.childElementCount) lines.replaceChildren(h('p', { class: 'said' }, 'Chargement…'));
    try { lines.replaceChildren(...(metro ? metroList(await api(`metro?at=${g.p.join()}`)) : [nearList(await api(`near?at=${g.p.map((x) => x.toFixed(5)).join()}`))])); } catch (e) { if (!lines.querySelector('.ml,.nlist')) lines.replaceChildren(h('p', { class: 'said warn' }, navigator.onLine ? e.message : 'Il faut du réseau pour les prochains passages.')); }
  }
  async function around() {
    const d = SET.gareZoom / 111, w = d / Math.cos((g.p[0] * Math.PI) / 180), me_ = pos && fresh() && vector(pos, g.p).km < 1 ? [pos] : [];
    give ||= carte.borrow(); carte.mount(field, true);
    try { await carte.show({ lines: [], calls: [], stops: [[...g.p, g.label]], me: pos, focus: [[g.p[0] - d, g.p[1] - w], [g.p[0] + d, g.p[1] + w], ...me_], tight: true }, true); } catch (e) { field.replaceChildren(h('p', { class: 'said' }, e.message)); }
  }
  async function draw_() {
    if (view || stage.childElementCount) return;
    try {
      const text = await gareText(g.id);
      view = plan(stage, text, { quay: g.quay, metro: /berlin|hamburg|m[uü]nchen|frankfurt|koln|hannover|n[uü]rnberg/.test(g.id) ? 'U' : 'M', onlevel: (n) => { for (const b of rail.children) b.setAttribute('aria-pressed', b.dataset.n === n); } });
      // Les étages portent le nom de ce qu'on y trouve, pas un numéro.
      const name = (l) => (l.quays.length ? `Quais ${quaySpan(l.quays)}` : l.metro ? 'Quais du métro' : 'Accès');
      rail.replaceChildren(...(view.levels.length > 1 ? [...view.levels].sort((a, b) => b.quays.length - a.quays.length).map((l) => { const b = h('button', { onclick: () => view.level(l.n) }, name(l)); b.dataset.n = l.n; return b; }) : []));
      view.level(view.now()); locate(); view.reset();
      if (g.quay && !view.found) stage.append(h('p', { class: 'gsay' }, `Quai ${g.quay} : pas repéré sur ce plan`));
    } catch { stage.replaceChildren(h('p', { class: 'said' }, navigator.onLine ? 'Plan indisponible.' : 'Plan pas encore sur ce téléphone.')); }
  }
  const tabs = [['map', 'Autour'], !g.bare && ['plan', 'Quais'], ['lines', metro ? 'Métro' : 'Départs']].filter(Boolean);
  drawing.append(rail, h('div', { class: 'gwrap' }, stage, here, h('a', { class: 'osm', href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer' }, '© OpenStreetMap')));
  $('#gtitle').textContent = g.label;
  body.replaceChildren(h('div', { class: 'seg' }, tabs.map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'gtab', checked: k === tab_, onchange: () => pick(k) }), h('span', {}, label)))), field, drawing, lines);
  open(dlg, () => { clearInterval(timer); give?.(); body.replaceChildren(); });
  pick(tab_);
}
// « 1 à 8, 11, 12 »
function quaySpan(list) {
  const out = []; let run = [];
  const flush = () => { if (run.length > 2) out.push(`${run[0]} à ${run.at(-1)}`); else out.push(...run); run = []; };
  for (const q of list) { if (run.length && !(+q === +run.at(-1) + 1)) flush(); run.push(q); }
  flush(); if (out.length <= 6) return out.join(', ');
  return [list.filter((q) => /^\d/.test(q)), list.filter((q) => !/^\d/.test(q))].filter((l) => l.length).map((l) => (l.length > 1 ? `${l[0]} à ${l.at(-1)}` : l[0])).join(', ');
}
function metroList(all) {
  const mins = (x) => Math.max(0, Math.round((new Date(x.at) - Date.now()) / MIN)), open_ = all.filter((l) => l.dirs.length || l.state);
  if (!open_.length) return [h('p', { class: 'said' }, 'Aucun métro annoncé ici.')];
  return open_.map((l) => { const tag = h('b', { class: 'mline' }, l.line); tag.style.background = l.color; tag.style.color = l.ink;
    return h('section', { class: 'ml' }, h('h3', {}, tag, l.state && h('span', { class: 'mstate' }, l.state.label)),
      l.state?.text.length > 0 && h('details', {}, h('summary', {}, 'Ce qui se passe'), l.state.text.map((t) => h('p', {}, t))),
      h('ul', {}, l.dirs.filter((d) => d.times.length).map((d) => h('li', {}, h('span', {}, h('b', {}, d.to), h('small', {}, [d.way, d.quay && `quai ${d.quay}`, !d.times[0].live && 'horaire prévu'].filter(Boolean).join(' · '))), h('span', { class: 'mins' }, h('b', {}, mins(d.times[0]) ? `${mins(d.times[0])} min` : 'à quai'), d.times[1] && h('small', {}, `puis ${d.times.slice(1).map(mins).join(', ')}`)))))); });
}
const gareRows = (i) => garesOf(i).map((g) => act('plan', `${g.label}${g.quay ? `, quai ${g.quay}` : ''}`, { onclick: () => gareView(g) }));
// Plans des gares du voyage gardés sur le téléphone.
async function keepPlans() {
  if (!window.caches || !navigator.onLine) return;
  const c = await caches.open('tp-gares-v3'), ids = new Set(items().filter((i) => i.type === 'train' && endOf(i) > Date.now()).flatMap((i) => garesOf(i).filter((g) => !g.bare).map((g) => g.id)));
  for (const id of ids) { const url = `/gares/${id}.svg`; if (!(await c.match(url))) { const res = await fetch(url, { cache: 'reload' }).catch(() => null); if (res?.ok && res.headers.get('X-App')) await c.put(url, res); } }
}
// ---- CO2
const kg = (n) => (n < 10 ? n.toFixed(1).replace('.', COMMA) : String(Math.round(n)));
// Une couleur et un signe par énergie, partout les mêmes.
const POWER = { el: ['Électrique', 'bolt', 'green'], mix: ['Électrique et diesel', 'bolt', 'brown'], di: ['Diesel', 'drop', 'red'], road: ['Autocar', 'coach', 'brown'] };
const kg1 = (n) => `${kg(n)} kg`, kmText = (n) => `${Math.round(n).toLocaleString('fr-CH').replace(/['\u202f\u00a0]/g, '’')} km`;
// Tout le voyage : trajets retenus, totaux, énergies, pays traversés sous caténaire.
function footprint() {
  const { out, off } = taken(items()), list = out.map((i) => [i, carbon(i, me.tracks?.[i.id])]).filter(([, c]) => c), parts = {}, lands = {}, sum = (f, l = list) => l.reduce((n, [i, c]) => n + (f(c, i) || 0), 0);
  for (const [, c] of list) { for (const [k, [km, w]] of Object.entries(c.parts)) { const p = (parts[k] ||= [0, 0]); p[0] += km; p[1] += w; } for (const [l, km] of Object.entries(c.lands)) lands[l] = (lands[l] || 0) + km; }
  const long = list.filter(([, c]) => c.plane), past = long.filter(([i]) => endOf(i) < Date.now());
  return { list, off, parts, lands, done: soFar(list.map(([i, c]) => ({ c, from: startOf(i), to: endOf(i) })), Date.now()), km: sum((c) => c.km), train: sum((c) => c.train), byRail: sum((c) => c.train, long), byAir: sum((c) => c.plane, long), long: long.length, saved: sum((c) => c.plane - c.train, past) };
}
const mainPower = (c) => Object.entries(c.parts).sort((a, b) => b[1][0] - a[1][0])[0]?.[0] || 'el';
const powerIcon = (k) => { const x = h('span', { class: 'pw', role: 'img', 'aria-label': POWER[k][0] }, icon(POWER[k][1])); x.style.background = `var(--${POWER[k][2]})`; return x; };
const strip = (parts, by) => h('div', { class: 'strip', 'aria-hidden': 'true' }, ['el', 'mix', 'di', 'road'].filter((k) => parts[k]).map((k) => { const i = h('i', {}); i.style.flex = Math.max(parts[k][by], 0.0001); i.style.background = `var(--${POWER[k][2]})`; return i; }));
const versus = (f) => f.long > 0 && h('div', { class: 'vs' }, [['Train', f.byRail, 'green'], ['Avion', f.byAir, 'red']].map(([label, n, c]) => { const bar = h('i', {}); bar.style.width = `${Math.max(2, (100 * n) / f.byAir)}%`; bar.style.background = `var(--${c})`; return h('p', {}, h('span', {}, label), h('span', { class: 'jauge' }, bar), h('b', {}, kg1(n))); }));
function carbonSheet() {
  const f = footprint(), byDay_ = new Map();
  for (const x of f.list) byDay_.set(x[0].day, [...(byDay_.get(x[0].day) || []), x]);
  const total = Math.max(0.001, f.train), top_ = Math.max(...[...byDay_.values()].map((l) => l.reduce((n, [, c]) => n + c.train, 0)), 0.001), kinds = ['el', 'mix', 'di', 'road'].filter((k) => f.parts[k]), land = Object.entries(f.lands).filter(([, km]) => km > 5).sort((a, b) => b[1] - a[1]), dirt = Math.max(...land.map(([c]) => GRID[c] || 0), 1);
  const what = (c) => { const k = Object.keys(c.parts); return k.length > 1 ? k.map((x, n) => `${n ? POWER[x][0].toLowerCase() : POWER[x][0]} ${kmText(c.parts[x][0])}`).join(', ') : `${POWER[k[0]]?.[0]}${c.sure ? '' : ', supposé'}, ${kmText(c.km)}`; };
  sheet('CO₂ du voyage', h('p', { class: 'eco' }, h('b', {}, kg1(f.train)), h('span', {}, `par personne, ${kmText(f.km)}`)), f.done.trains > 0 && f.done.km < f.km - 1 && h('p', { class: 'note' }, `Dont ${kg1(f.done.kg)} et ${kmText(f.done.km)} déjà faits, le reste est prévu.`), versus(f),
    f.long > 0 && h('p', { class: 'note' }, `Trajets de plus de ${CO2.planeFrom} km seulement.${f.saved >= 1 ? ` Déjà ${kg1(f.saved)} évités.` : ''}`),
    h('h3', { class: 'group' }, 'Énergie'), h('div', { class: 'energy' }, h('small', {}, 'Kilomètres'), strip(f.parts, 0), h('small', {}, 'CO₂'), strip(f.parts, 1)),
    h('ul', { class: 'kinds' }, kinds.map((k) => h('li', {}, powerIcon(k), h('b', {}, POWER[k][0]), h('span', {}, kmText(f.parts[k][0])), h('span', {}, kg1(f.parts[k][1])), h('small', {}, `${Math.round((f.parts[k][1] * 1000) / f.parts[k][0])} g/km`)))),
    h('h3', { class: 'group' }, 'Jour par jour'), h('div', { class: 'ecodays' }, [...byDay_].map(([d, l]) => { const n = l.reduce((s, [, c]) => s + c.train, 0), bar = h('i', {}), sum_ = {}; bar.style.width = `${Math.max(1.5, (100 * n) / top_)}%`;
      for (const [, c] of l) for (const [k, [km, w]] of Object.entries(c.parts)) { const p = (sum_[k] ||= [0, 0]); p[0] += km; p[1] += w; }
      const st = strip(sum_, 1); st.style.width = bar.style.width;
      return h('details', { class: d > today() ? 'later' : null }, h('summary', {}, h('span', { class: 'when' }, dayShort(d)), h('span', { class: 'cnt' }, `${l.length} trajet${l.length > 1 ? 's' : ''}${d > today() ? `, prévu${l.length > 1 ? 's' : ''}` : ''}`), h('b', {}, kg1(n)), st),
        h('ul', {}, l.map(([i, c]) => h('li', {}, powerIcon(mainPower(c)), h('div', {}, h('b', {}, split(i)[0]), h('small', {}, what(c)), h('small', {}, c.by.join(', '))), h('span', {}, kg1(c.train)))))); })),
    f.off.length > 0 && h('p', { class: 'note' }, `Pas compté, car à la même heure qu’un autre train : ${f.off.map((i) => split(i)[0]).join(', ')}.`),
    land.length > 0 && [h('h3', { class: 'group' }, 'Électricité des pays traversés'), h('ul', { class: 'grid' }, land.map(([c, km]) => { const bar = h('i', {}); bar.style.width = `${Math.max(3, (100 * GRID[c]) / dirt)}%`; bar.style.background = GRID[c] < 100 ? 'var(--green)' : GRID[c] < 300 ? 'var(--brown)' : 'var(--red)'; return h('li', {}, h('b', {}, LAND[c]), h('span', {}, `${GRID[c]} g/kWh`), h('span', { class: 'jauge' }, bar), h('small', {}, kmText(km))); }))],
    h('details', { class: 'more' }, h('summary', {}, icon('info'), h('span', {}, 'D’où viennent les chiffres')), h('div', { class: 'srcs' },
      h('p', {}, 'Britanniques : Office of Rail and Road, avril 2025 à mars 2026, par compagnie. L’électrique et le diesel sont séparés d’après leurs émissions par voiture.'), h('p', {}, 'TGV : SNCF Voyageurs 2026. TER et Intercités : ADEME.'), h('p', {}, `Autres trains électriques : ${CO2.wh} Wh par personne et par km (EcoPassenger), multipliés par l’électricité de chaque pays traversé (Ember, 2025, cycle de vie).`), h('p', {}, `Diesel sans chiffre officiel : ${CO2.diesel} g/km. Avion : ${Math.round(CO2.plane)} g/km, gouvernement britannique 2026, traînées comprises.`), h('p', {}, 'Ordre de grandeur : ces sources ne comptent pas toutes l’amont de la même façon. « Supposé » : ligne sans information sur son énergie.'))));
}
// ---- gérer : tout ce qui concerne le voyage et le compte, au même endroit
function viewBilan() {
  const f = footprint(), p = passNow(), lands = Object.keys(f.lands).length, trains = f.list.length, mapNote = h('small', {}, '…'), check = me.trip?.checklist || [], done = () => check.filter((_, n) => store(`tp-check-${me.who}-${n}`) === '1').length;
  carte.missing(mapPoints()).catch(() => 1).then((n) => { if (mapNote.textContent === '…') mapNote.textContent = n ? 'Télécharger' : 'Enregistrée'; });
  // Avant le départ : le prévu. En route : le fait, sur le prévu. À la fin : le total.
  const over = trains > 0 && f.list.every(([i]) => endOf(i) <= Date.now()), going = f.done.trains > 0 && !over, stat = (now, all, one, many) => [going ? now : all, going ? `sur ${all}${one === 'km' ? ' prévus' : ` ${many}`}` : one === 'km' ? (over ? 'parcourus' : 'prévus') : all === '1' ? one : many];
  const note = h('small', {}, `${done()} sur ${check.length}`), [tone_, say] = p ? passState(p) : [];
  const trip = (me.trips || []).find((y) => y.id === tid);
  const tile = (pic, label, sub, onclick) => h('button', { onclick }, icon(pic), h('b', {}, label), typeof sub === 'string' ? h('small', {}, sub) : sub);
  return h('section', { class: 'panel bilan' },
    trip && h('button', { class: 'bcard tripcard', onclick: () => manage(tid) }, h('span', { class: 'txt' }, h('b', {}, tripName(trip)), h('small', {}, span_(trip.start, trip.stop)), faces(trip)), icon('next')),
    p && h('button', { class: `bcard pday ${tone_}`, onclick: passSheet }, h('span', { class: 'bh' }, icon('pass'), 'Pass', icon('next')), h('b', {}, say), h('div', { class: 'pdots', 'aria-hidden': 'true' }, [...p.list.map((x) => x.state), ...Array(Math.max(0, p.free)).fill('free')].map((k, n) => h('i', { class: `${k}${n >= p.total ? ' over' : ''}` })))),
    h('div', { class: 'tiles' },
      !me.guest && trip && tile('person', 'Personnes', me.viewer ? 'Qui en est' : 'Inviter, droits', () => manage(tid)),
      check.length > 0 && tile('ok', 'À prendre', note, () => sheet('À prendre', h('div', { class: 'menu' }, check.map((t, n) => { const box = h('input', { type: 'checkbox', onchange: (e) => { store(`tp-check-${me.who}-${n}`, e.target.checked ? '1' : ''); note.textContent = `${done()} sur ${check.length}`; } }); box.checked = store(`tp-check-${me.who}-${n}`) === '1'; return h('label', { class: 'check' }, box, t); })))),
      !p && trains > 0 && !me.viewer && tile('pass', 'Pass', 'Jours et prix', passSheet),
      tile('map', 'Carte hors ligne', mapNote, async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { await carte.download(mapPoints(), (n, all) => { mapNote.textContent = `${n}/${all}`; }); mapNote.textContent = 'Enregistrée'; } catch (err) { mapNote.textContent = err.message; }
        b.disabled = false;
      }),
      tile('home', 'Mes voyages', 'Changer de voyage', () => goHome()),
      tile('phone', 'Mon compte', 'Notifications, code', account)),
    trains > 0 && h('button', { class: 'bcard eco1', onclick: carbonSheet }, h('span', { class: 'bh' }, icon('leaf'), 'CO₂ par personne', icon('next')), h('b', { class: 'big' }, kg1(going ? f.done.kg : f.train), going && h('small', {}, `sur ${kg1(f.train)} prévus`)), versus(f), f.long > 0 && h('small', { class: 'vsn' }, `Trajets de plus de ${CO2.planeFrom} km, tout le voyage`), strip(f.parts, 0), h('span', { class: 'keys' }, ['el', 'mix', 'di', 'road'].filter((k) => f.parts[k]).map((k) => { const dot = h('i', {}); dot.style.background = `var(--${POWER[k][2]})`; return h('span', {}, dot, `${POWER[k][0]} ${Math.round((100 * f.parts[k][0]) / f.km)} %`); }))),
    trains > 0 && h('div', { class: 'bstats' }, [stat(kmText(f.done.km), kmText(f.km), 'km'), stat(String(f.done.trains), String(trains), 'train', 'trains'), stat(String(f.done.lands.size), String(lands), 'pays', 'pays')].map(([n, t]) => h('p', {}, h('b', {}, n), h('span', {}, t)))));
}
const act = (name, label, props) => h(props.href ? 'a' : 'button', props, icon(name), h('span', {}, label), icon(props.href ? 'out' : 'next'));
const copyRow = (label, value) => {
  const ic = icon('copy'), b = h('button', { onclick: () => navigator.clipboard.writeText(value).then(() => ic.replaceWith(icon('ok'))).catch(() => {}) }, h('small', { class: 'lab' }, label), h('span', { class: 'val' }, value), ic);
  return b;
};
// Le numéro sous lequel chercher ce train ailleurs. Au Royaume-Uni : le numéro de circulation et la référence Realtime Trains.
function trainNo(i) {
  if (i.type !== 'train') return null;
  const d = good(i), ref = String(d?.uid || '').match(/^gb-nr:(\w+):/)?.[1];
  const lines = ridesOf(i).map((l) => l.line).filter((l) => /\d/.test(l || ''));
  const main_ = d?.num || lines.join(', ') || ref;
  if (!main_) return null;
  const more = h('small', {}, [ref && ref !== main_ && `réf. ${ref}`, `départ ${hm(i.start)}`].filter(Boolean).join(' · '));
  return h('button', { class: 'trainno', 'aria-label': `Copier le numéro du train ${main_}`, onclick: async () => { try { await navigator.clipboard.writeText(d?.num || lines[0] || ref); more.textContent = 'Copié'; } catch {} } }, icon('train'), h('span', {}, 'Train ', h('b', {}, main_)), more);
}
function details(i) {
  const [route, svc] = split(i), t = target(i);
  setTimeout(() => { $('#sbody').dataset.item = i.id; });
  loadRame(i).then((ok) => { if (ok && $('#sheet').open && $('#sbody').dataset.item === i.id) details(i); });
  const v = gateView(i), ride = rideView(i), [before, after] = runRows(i);
  sheet(svc ? `${svc} · ${route}` : route,
    ride?.moving ? [duration(i), ride.say] : [leg(i, Date.now() >= startOf(i)), comingMini(i)], seatOf(i) && h('p', { class: 'seatline' }, seatText(seatOf(i)), floor(i) && ` · ${floor(i)}`),
    !ride?.moving && seatDoor(i, 'ask book'),
    trainNo(i), i.warn && h('p', { class: 'warn said' }, i.warn),
    h('div', { class: 'acts' }, ticketButtons(i), t && goButton(t, 'line'), h('button', { class: 'line', onclick: () => optionsSheet(i) }, icon('more'), 'Options')),
    ride?.moving && [ride.map, before, ride.list, after], consist(i), i.type === 'train' && h('div', { class: 'unit' }, unitRow(i)), deck(i), i.type === 'train' && credits([i]),
    v ? [gateSteps(v), gateMap(v)] : [gateLine(i), i.type === 'walk' && sheetMap(me.tracks?.[i.id]), i.type === 'walk' && chain(me.tracks?.[i.id]?.legs)],
    !v && i.info?.length > 0 && h('ul', { class: 'list' }, i.info.map((x) => h('li', {}, x))),
    i.ride && !docsFor(i).length && buyRows(legsOf(i)),
    ride && !ride.moving && [!trainNow(comingOf(i))?.run && ride.map, before, ride.list, after], !ride && [before, after]);
}
// Tout ce qu'on fait rarement, rangé par sujet.
function optionsSheet(i) {
  const [route, svc] = split(i), t = target(i), known = i.live && i.live.type !== 'es' && i.live.type !== 'ti', eco = carbon(i, me.tracks?.[i.id]);
  const links = (i.links || []).filter(([l]) => !(t && /^(Itinéraire|Plan)$/.test(l)) && !/^(Tableau|La rame)/.test(l));
  const group = (title, ...rows) => { const list = rows.flat(3).filter(Boolean); return list.length > 0 && [h('h3', { class: 'buyh' }, title), h('div', { class: 'menu' }, list)]; };
  sheet('Options',
    h('div', { class: 'menu' }, h('button', { class: 'backrow', onclick: () => details(i) }, icon('prev'), h('span', {}, svc ? `${svc} · ${route}` : route))),
    group('En route',
      i.type !== 'train' && gareRows(i),
      i.type !== 'train' && addressOf(i) && act('plan', addressOf(i), { href: goUrl({ address: addressOf(i) }), target: '_blank', rel: 'noopener noreferrer' }),
      known && act('board', `Départs à ${i.live.type === 'ch' ? i.live.from.split(' ')[0] : i.from}`, { onclick: () => board(i) }),
      known && !rideOf(i) && act('route', 'Arrêts du train', { onclick: () => stops(i) }),
      i.legs && i.legs.length > 1 && act('route', 'Correspondances', { onclick: () => sheet('Correspondances', journey(i.legs)) }),
      i.type === 'train' && i.stop && (!me.viewer || i.spots?.length > 0) && act('eye', i.spots?.length ? `Repères (${i.spots.length})` : 'Repères sur la ligne', { onclick: () => spotSheet(i.id) }),
      t?.p && act('find', 'Trajet jusqu’ici', { onclick: () => { search.to = { name: t.name, lat: t.p[0], lon: t.p[1] }; search.from = null; back(); go('go'); find(); } }),
      unitRow(i)),
    group('Billet et place',
      !me.viewer && (docsFor(i).length > 0 || i.type !== 'train' || tid === 'main' || APPS[i.app]) && act('ticket', docsFor(i).length ? 'Ajouter un billet' : 'Billet', { onclick: () => ticketWhere(i) }),
      !me.viewer && i.type === 'train' && !seatOf(i)?.room && ridesOf(i).length === 1 && act('coach', 'Voiture et place', { onclick: () => seatForm(i) }),
      !me.viewer && i.type === 'train' && resRows(i),
      i.book && act('ticket', i.book.url ? `Gérer sur ${i.book.name}` : `Réservation ${i.book.name}`, { onclick: () => booking(i) }),
      i.type === 'train' && passNow() && h('button', { 'aria-pressed': String(i.pass !== false), onclick: () => patchItem(i, { pass: i.pass === false ? undefined : false }) }, icon('pass'), h('span', {}, 'Avec le pass'), h('small', {}, i.pass === false ? 'Non' : 'Oui'))),
    group('Étape',
      eco && h('button', { onclick: carbonSheet }, icon('leaf'), h('span', {}, 'CO₂'), h('small', {}, `${kg(eco.train)} kg${eco.plane ? `, avion ${kg(eco.plane)} kg` : ''}`)),
      links.map(([label, url]) => act(url.startsWith('tel:') ? 'bell' : 'plan', label, { href: url, target: '_blank', rel: 'noopener noreferrer' })),
      canEdit(i) && h('button', { class: 'danger', onclick: () => confirm(`Retirer « ${i.title} » ?`) && saveTrip({ ...me.trip, gone: [i.id], items: me.trip.items.filter((x) => x.id !== i.id) }) }, 'Retirer cette étape')));
}
// Les codes à recopier sont affichés à côté du lien : la page de l'opérateur ne permet pas de les pré-remplir.
function booking(i) {
  const v = (x) => (typeof x === 'object' ? x[me.who] : x);
  sheet(i.book.name, h('div', { class: 'menu' }, i.book.fields.map(([label, x]) => copyRow(label, v(x)))),
    i.book.url && h('div', { class: 'acts' }, h('a', { class: 'btn primary', href: i.book.url, target: '_blank', rel: 'noopener noreferrer' }, icon('out'), `Ouvrir ${i.book.name}`)));
}
const wait = (title) => { const box = h('div', {}, h('p', { class: 'said', role: 'status' }, 'Chargement…')); sheet(title, box); return (...x) => box.replaceChildren(...x.flat(3).filter(Boolean)); };
async function board(i) {
  const show = wait(`Départs · ${i.from}`);
  try {
    const { rows } = await api(`board/${i.id}`);
    show(rows.length ? h('ul', { class: 'board' }, rows.map((r, n) => h('li', { class: r.time === hm(i.start) && r.to.includes(i.to.split(/[ (]/)[0]) ? 'ours' : null },
      r.delay > 0 ? when(r.time, r.delay) : h('time', {}, flap(`b:${i.id}:${n}:t`, r.time, {}, 'span')), h('span', {}, h('b', {}, r.to), h('small', {}, r.cancelled ? 'Supprimé' : r.line)), r.platform ? flap(`b:${i.id}:${n}:q`, r.platform, {}, 'strong') : h('strong', {})))) : h('p', { class: 'said' }, 'Aucun départ annoncé.'), credits([i]));
  } catch (e) { show(h('p', { class: 'said warn' }, e.message)); }
}
function onMap(i) {
  const t = me.tracks?.[i.id]?.line || i.path;
  focus = t; if (i.day !== day) day = i.day;
  back(); go('map');
}
async function stops(i) {
  const show = wait('Arrêts');
  try {
    let rows = [];
    try { ({ rows } = await api(`stops/${i.id}`)); } catch (e) { if (!me.tracks?.[i.id]?.calls) throw e; }
    // Hors ligne ou trop tôt : les arrêts prévus, déjà sur le téléphone.
    if (!rows.length && me.tracks?.[i.id]?.calls) rows = [{ name: i.from, time: hm(i.start) }, ...me.tracks[i.id].calls.map((c) => ({ name: c[0], time: c[4] || c[3] })), { name: i.to, time: hm(i.stop) }];
    show(rows.length ? h('ul', { class: 'stops' }, rows.map((r) => h('li', {}, when(r.time, r.delay), h('b', {}, r.name), h('small', {}, r.cancelled ? 'supprimé' : r.platform ? `quai ${r.platform}` : '')))) : h('p', { class: 'said' }, 'Pas encore annoncés.'),
      i.path && h('div', { class: 'acts' }, h('button', { class: 'line', onclick: () => onMap(i) }, icon('map'), 'Voir sur la carte')), credits([i]));
  } catch (e) { show(h('p', { class: 'said warn' }, e.message)); }
}
let top = null;
// ---- maintenant : l'étape en cours, les outils qui servent à ce moment-là, et la suite
const tool = (name, label, onclick, cls) => h('button', { onclick }, icon(name), h('span', cls ? { class: cls, 'data-idle': label } : {}, label));
const aboardOf = (i) => i?.type === 'train' && Date.now() >= startOf(i) && Date.now() < endOf(i);
// Trois ou quatre raccourcis, ceux qui servent à cette étape. Tout le reste est dans sa fiche.
function tools(i) {
  const on = aboardOf(i), g = garesOf(i)[0], soon = i.type === 'train' && startOf(i) - Date.now() < 6 * 3600e3;
  return h('div', { class: 'tools' },
    on && tool('speed', 'Vitesse', () => cockpit(i), 'kmh'),
    !on && g && tool('plan', 'Plan', () => gareView(g)),
    !on && soon && i.live && !/^(es|ti)$/.test(i.live.type) && tool('board', 'Départs', () => board(i)),
    !on && tool('find', 'Trajet', () => { search.to = null; search.list = null; search.error = ''; go('go'); }),
    shared() && tool('money', 'Dépense', () => costForm()));
}
function viewEnd() {
  const f = footprint();
  return h('article', { class: 'hero card', onclick: carbonSheet }, h('p', { class: 'tag' }, 'Terminus'), h('p', { class: 'count' }, h('b', {}, kmText(f.km)), h('span', {}, `en ${f.list.length} trains`)), h('p', { class: 'say' }, `${Math.round(f.train)} kg de CO₂${f.byAir > f.byRail ? `, contre ${Math.round(f.byAir + f.train - f.byRail)} kg avec l’avion` : ''}.`));
}
function viewDay() {
  if (!me.trip?.items.length) return h('section', { class: 'panel' }, h('p', { class: 'empty' }, tid === 'main' ? 'Aucun voyage.' : 'Rien pour l’instant.'),
    !me.viewer && h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => go('go') }, icon('find'), 'Chercher un trajet'), h('button', { class: 'line', onclick: stepForm }, 'Ajouter une étape')),
    !me.viewer && tid === 'main' && h('div', { class: 'acts' }, h('button', { class: 'line', onclick: pickZip }, 'Importer un zip')));
  // Aujourd'hui : l'étape du moment en grand, puis la suite. Les autres jours : leur programme.
  const t = today(), now_ = day === t && top, all = onDay(day).filter((i) => i !== now_), past = day === t ? all.filter((i) => i.type !== 'hotel' && endOf(i) < Date.now()) : [], list = all.filter((i) => !past.includes(i));
  const morrow = now_ && !list.length && days().includes(plus(t, 1)) ? onDay(plus(t, 1)).filter((i) => i.day > t && i !== now_).slice(0, 2) : [], over = !nextItem() && !now_ && day === days().at(-1) && day <= t;
  // La journée se lit de haut en bas : le temps qu'il fait, ce qui est passé, maintenant, puis la suite.
  const pass = passNow(), line = (l) => h('ul', { class: 'rows line-day' }, l.map((i) => row(i, i.day > day ? i.day : day)));
  const flow = timeline_(day, list), open = now_ && wideOn(now_), onway = open && /^(ride|swap|arrive)$/.test(phase(now_));
  // En route, le trajet passe devant ; la météo et ce qui est passé descendent.
  const sky_ = h('div', { class: 'glance' }, weatherBar(day, day === t)), gone_ = past.length > 0 && h('details', { class: 'earlier', open: opened_.has('past-day'), ontoggle: (e) => (e.target.open ? opened_.add('past-day') : opened_.delete('past-day')) }, h('summary', {}, h('span', {}, 'Plus tôt'), h('small', {}, past.length), icon('next')), line(past));
  return h('section', { class: 'panel cases' },
    !onway && sky_,
    quotaBar(), passRow(day), pass && passState(pass)[0] === 'bad' && passBar(day),
    !over && pushState() === 'ask' && h('button', { class: 'ask', onclick: enablePush }, icon('bell'), h('span', {}, 'Être prévenu des départs et des retards'), icon('next')),
    !onway && gone_,
    over && h('div', { class: 'current' }, viewEnd()),
    now_ && (open ? [h('div', { class: 'now-box current' }, hero(now_)), tools(now_), onway && stops_ && h('div', { class: 'calls_' }, h('h3', { class: 'next_' }, 'Arrêts'), stops_)] : [nowTile(now_), delayBar(now_, now_.type === 'train' && Date.now() >= startOf(now_)), gateLine(now_), now_.warn && h('p', { class: 'alert' }, now_.warn)]),
    flow.length ? [now_ && h('h3', { class: 'next_' }, 'Ensuite'), h('ul', { class: 'rows line-day flow_' }, flow)] : !now_ && !past.length && h('p', { class: 'empty' }, 'Rien de prévu.'),
    morrow.length > 0 && [h('h3', { class: 'next_' }, 'Demain'), line(morrow)],
    onway && [sky_, gone_],
    credits([...all, ...(now_ ? [now_] : [])]));
}

// « + » : ce qu'on ajoute dépend de l'écran.
function addSheet() {
  if (tab === 'docs') return ticketForm();
  if (tab === 'costs') return costForm();
  const tile = (pic, label, color, onclick) => { const b = h('span', { class: 'badge' }, icon(pic)); b.style.background = hue(color); return h('button', { onclick }, b, h('b', {}, label)); };
  sheet('Ajouter', h('div', { class: 'tiles' },
    tile('train', 'Trajet', 'red', () => { back(); search.when = day === today() || !day ? '' : `${day}T08:00`; search.list = null; search.to = null; search.error = ''; go('go'); }),
    tile('plan', 'Étape', 'violet', stepForm), !me.viewer && tile('ticket', 'Billet', 'blue', () => ticketForm()), !me.viewer && tid === 'main' && tile('money', 'Dépense', 'green', () => costForm())));
}
// ---- y aller : de la gare à l'hôtel, ou jusqu'à une adresse
// D'où mesurer : ma position si elle est fraîche, sinon l'hôtel du jour.
function fromWhere() {
  if (pos && fresh()) return { p: pos, say: 'd’ici' };
  const bed = onDay(day || today()).find((i) => i.type === 'hotel'), p = bed && target(bed)?.p;
  return p ? { p, say: 'de l’hôtel' } : null;
}
// Comment y aller : à pied si c'est près, sinon métro, tram, bus ou train, d'après les horaires publiés (Transitous).
async function howSheet(x, start) {
  const here_ = pos && fresh() && vector(pos, x.p).km < 60 ? { p: pos, say: 'd’ici' } : null, from = start || here_ || fromWhere();
  const km = from ? vector(from.p, x.p).km : null, host = h('div', { class: 'mini big' }), chips = h('div', { class: 'kinds modes', role: 'group', 'aria-label': 'Moyen' }), say = h('div', { class: 'how' }, h('p', { class: 'said', role: 'status' }, 'Calcul du trajet…'));
  const guide = h('a', { class: 'primary', href: goUrl({ p: x.p, name: x.name }, km != null && km < 1.5 ? 'walking' : 'transit'), target: '_blank', rel: 'noopener noreferrer' }, icon('walk'), 'Guider');
  sheet(x.name, chips, host, say, h('div', { class: 'acts' }, guide, h('a', { class: 'line', href: mapsUrl(x), target: '_blank', rel: 'noopener noreferrer' }, icon('find'), 'Google Maps')),
    h('p', { class: 'credit' }, h('a', { href: 'https://transitous.org/sources/', target: '_blank', rel: 'noopener noreferrer' }, 'Transitous')));
  const stop = (text) => { host.remove(); say.replaceChildren(h('p', { class: 'said' }, text)); };
  if (!from) return stop('Active la position pour voir comment y aller.');
  if (km > 60) return stop('C’est loin : cherche le train dans Trajets.');
  const draw = async (line, walking) => { if (!host.isConnected) return; try { carte.mount(host, true); await carte.show({ lines: [Object.assign([...line], { walk: walking })], calls: [], stops: [[...from.p, ''], [...x.p, '']], me: pos, focus: [from.p, ...line, x.p], tight: true }, true); } catch { host.remove(); } };
  const q = { from: from.p.map((n) => n.toFixed(5)).join(), to: x.p.map((n) => n.toFixed(5)).join() };
  const ask = (more) => api(`way?${new URLSearchParams({ ...q, ...more })}`).catch(() => null);
  const [walking, riding] = await Promise.all([km < 6 ? ask({}) : null, km >= 1.2 ? ask({ best: '1' }) : null]);
  if (!say.isConnected) return;
  const ways = [walking && { k: 'walking', name: 'À pied', ...walking, legs: [] }, riding?.legs?.some((l) => l.mode !== 'walk') && { k: 'transit', name: 'Transports', ...riding }].filter(Boolean);
  if (!ways.length) return stop('Trajet indisponible pour le moment. « Guider » ouvre Google Maps.');
  const pick_ = (w) => {
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.k === w.k));
    guide.href = goUrl({ p: x.p, name: x.name }, w.k);
    say.replaceChildren(...[w.k === 'transit' && chain(w.legs), w.k === 'transit' && h('ol', {}, w.legs.filter((l) => l.mode !== 'walk').map((l) => h('li', {}, `${hm(l.start)} · ${MODE[l.mode] || MODE.other} ${l.line || ''}${l.headsign ? ` vers ${l.headsign}` : ''}, jusqu’à ${l.to}`)))].filter(Boolean));
    draw(w.line, w.k === 'walking');
  };
  chips.replaceChildren(...ways.map((w) => h('button', { 'data-k': w.k, onclick: () => pick_(w) }, `${w.name} · ${w.min} min`)));
  pick_(ways.length > 1 && ways[0].min > 20 ? ways[1] : ways[0]);
}
// ---- la journée, dans l'ordre
const hotelOn = (d) => onDay(d).find((i) => i.type === 'hotel');
const stationOn = (d) => items().filter((i) => i.type === 'train' && i.path && (i.stop || i.start || '').slice(0, 10) === d).at(-1);
const minsOf = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
const dayTitle = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { const s = new Intl.DateTimeFormat('fr-CH', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)); return s[0].toUpperCase() + s.slice(1); };
function baseOn(d) {
  const bed = hotelOn(d), p = bed && target(bed)?.p;
  if (p) return { p, name: bed.title.split(/,| \(/)[0], city: String(me.geo?.[bed.id]?.city || '').split(',')[0], hotel: true };
  const t = stationOn(d);
  return t ? { p: ll(t.path.at(-1)), name: t.to.replace(/ \(.*/, '') } : pos && fresh() && d === today() ? { p: pos, name: 'Ma position' } : null;
}
// Sans ville connue pour l'hôtel : celle où le dernier train nous a déposés.
const townOf = (name) => String(name || '').replace(/ \(.*/, '').replace(/\s+(Queen Street|Central|King.s Cross|St Pancras.*|Euston|Waverley|Gare .*|HB|SBB)$/i, '');
const cityOn = (d) => cityName(baseOn(d)?.city || townOf(items().filter((i) => i.type === 'train' && (i.stop || i.start || '').slice(0, 10) <= d).sort((a, b) => new Date(a.stop || a.start) - new Date(b.stop || b.start)).at(-1)?.to));
// La journée de voyage : trains, trajets et hôtel, dans l'ordre où on les vit.
function timeline_(d, list) {
  const arr = stationOn(d), toBed = stationToHotel(d), entries = [];
  let last = 0;
  for (const i of list) {
    const night = i.type === 'hotel' && i.day < d, t = minsOf(hm(i.day < d ? i.stop : i.start));
    const m = i.type === 'hotel' ? (night ? -1 : 1e4) : t ?? last;
    if (i.type !== 'hotel') last = m;
    entries.push({ m, el: row(i, i.day > day ? i.day : day) });
  }
  if (toBed) entries.push({ m: (arr ? minsOf(shiftTime(hm(arr.stop), arrDelay(arr))) : 0) + 0.5, el: h('li', { class: 'mid_' }, toBed) });
  return entries.sort((a, b) => a.m - b.m).map((e) => e.el);
}
// Gare → hôtel : combien de minutes à pied à l'arrivée, sans passer par Plan. Demandé une fois, puis gardé.
function stationToHotel(d) {
  const bed = hotelOn(d), t = stationOn(d), to = bed && target(bed)?.p;
  // Déjà à l'hôtel : le chemin depuis la gare ne sert plus.
  if (!to || !t || (fresh() && vector(pos, to).km < 0.25)) return null;
  const from = ll(t.path.at(-1)), name = t.to.replace(/ \(.*/, ''), hotel = bed.title.split(/,| \(/)[0], key = `tp-gh-${bed.id}-${from.join()}`;
  let way = null; try { way = JSON.parse(store(key) || 'null'); } catch {}
  const say = h('span', {}, h('b', {}, 'Calcul du trajet…'), h('small', {}, `De ${name} à l’hôtel`));
  const write = () => { say.firstChild.textContent = way ? `${way.min} min à pied · ${way.dist < 1000 ? `${way.dist} m` : far(way.dist / 1000)}` : `${far(vector(from, to).km)} à vol d’oiseau`; };
  if (way) write();
  else api(`way?${new URLSearchParams({ from: from.map((n) => n.toFixed(5)).join(), to: to.map((n) => n.toFixed(5)).join() })}`).then((w) => { if (w) { way = w; store(key, JSON.stringify(w)); } write(); }).catch(write);
  return h('button', { class: 'gh_', onclick: () => howSheet({ name: hotel, p: to }, { p: from, say: 'de la gare' }) }, icon('walk'), say, icon('next'));
}
const mapsUrl = (x) => `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: [x.name, x.address, x.city].filter(Boolean).join(', ') })}`;
// ---- programme : tout le voyage à la suite.
const calendar = () => go('cal');
const firstName = (w) => NAMES[w] || w;
// Une lettre, ou deux quand les prénoms commencent pareil.
const initial = (w) => { const s = firstName(w), twin = PAIR.some((x) => x !== w && firstName(x)[0]?.toUpperCase() === s[0]?.toUpperCase()); return s.slice(0, twin ? 2 : 1).toUpperCase(); };
const face = (w) => h('i', { class: 'face_' }, initial(w));
function viewCal() {
  const wx = (d) => { const p = weatherPlaces(items(), me.geo, d).at(-1), w = p && forecast(p.p, d); return w && h('span', { class: 'wx' }, icon(sky(w.sky)[1]), `${w.max}°`); };
  const list = days().map((d) => {
    const all = onDay(d), bed = all.find((i) => i.type === 'hotel'), night = all.find((i) => i.type === 'train' && i.day === d && i.stop && i.stop.slice(0, 10) > d);
    const moves = all.filter((i) => i.type !== 'hotel' && i.type !== 'walk' && i.day === d);
    const lines = moves.map((i) => ({ m: minsOf(hm(i.start)) ?? 0, el: h('button', { class: 'cmove', onclick: () => details(i) }, badge(i), h('span', {}, split(i)[0], i.type === 'train' && i.stop && h('small', { class: 'sub' }, when(hm(i.start), depDelay(i)), ' → ', when(hm(i.stop), arrDelay(i))))) })).sort((a, b) => a.m - b.m);
    return h('li', { class: d < today() ? 'done' : null, 'data-day': d },
      h('button', { class: 'chead_', 'aria-label': `Ouvrir ${dayTitle(d)}`, onclick: () => { day = d; go('day'); } }, h('b', {}, d === today() ? 'Aujourd’hui' : dayTitle(d, { weekday: 'long', day: 'numeric' })), h('small', {}, cityOn(d)), wx(d), icon('next')),
      lines.map((l) => l.el),
      stationToHotel(d),
      bed ? h('a', { class: 'chotel', href: goUrl(target(bed) || { address: addressOf(bed) || bed.title }), target: '_blank', rel: 'noopener noreferrer' }, icon('hotel'), h('span', {}, h('b', {}, bed.title.split(/,| \(/)[0]), h('small', {}, bed.day === d && hm(bed.start) ? `Chambre dès ${hm(bed.start)}` : 'Nuit')), icon('out'))
        : night && h('p', { class: 'said' }, `Nuit à bord · ${split(night)[1] || ''}`));
  });
  const past = days().filter((d) => d < today()).length;
  return h('div', { class: 'panel' },
    // Les jours passés restent à portée, repliés : on ouvre le programme sur aujourd'hui.
    past > 0 && h('details', { class: 'earlier', open: opened_.has('past-cal'), ontoggle: (e) => (e.target.open ? opened_.add('past-cal') : opened_.delete('past-cal')) }, h('summary', {}, h('span', {}, 'Jours passés'), h('small', {}, past), icon('next')), h('ul', { class: 'cal' }, list.slice(0, past))),
    h('ul', { class: 'cal' }, list.slice(past)));
}

// ---- trajets
const search = { from: null, via: null, stay: 0, to: null, when: '', coach: false, list: null, error: '', more: null, sel: null };
const MODE = { train: 'Train', metro: 'Métro', tram: 'Tram', bus: 'Bus', coach: 'Autocar', walk: 'À pied', other: 'Trajet' };
const modeIcon = (m) => icon({ train: 'train', metro: 'metro', tram: 'train', bus: 'coach', coach: 'coach', walk: 'walk' }[m] || 'route');
const mins = (l) => Math.round((new Date(l.stop) - new Date(l.start)) / MIN);
function known() {
  const out = new Map(), stations = new Set();
  for (const i of items()) {
    if (i.path && i.from) for (const [n, p] of [[i.from, i.path[0]], [i.to.replace(/ \(.*/, ''), i.path.at(-1)]]) { out.set(n, p); stations.add(n); }
    const g = me.geo?.[i.id];
    if (g?.lat) out.set(i.title.split(/,| \(/)[0], [g.lat, g.lon]);
  }
  return [...out].map(([name, p]) => ({ name, lat: p[0], lon: p[1], mine: true, stop: stations.has(name) }));
}
// Choix d'un lieu : ma position, les lieux du voyage, ou n'importe quelle ville, gare ou adresse.
function pick(which) {
  const box = h('div', { class: 'menu' }), input = h('input', { type: 'search', placeholder: 'Ville, gare, adresse', 'aria-label': 'Lieu', autocomplete: 'off', enterkeyhint: 'search' });
  const choose = (p) => { search[which] = p; if (which === 'via') { if (!p) search.stay = 0; else if (p.road) search.coach = true; } back(); search.list = null; render(); if (search.to) find(); };
  const show = (list) => box.replaceChildren(...[which === 'from' && !input.value && act('me', 'Ma position', { onclick: () => choose(null) }), which === 'via' && search.via && !input.value && act('close', `Ne plus passer par ${search.via.name}`, { onclick: () => choose(null) }), ...list.map((p) => h('button', { onclick: () => choose(p) }, icon(p.road ? 'coach' : p.mine || p.stop ? 'train' : 'plan'), h('span', {}, p.name, p.area && h('small', { class: 'sub' }, p.area))))].filter(Boolean));
  let timer = 0, turn = 0;
  input.oninput = () => {
    clearTimeout(timer);
    const q = input.value.trim().toLowerCase(), mine = known().filter((p) => p.name.toLowerCase().includes(q));
    show(q ? mine.slice(0, 3) : mine);
    if (q.length < 2) return void turn++;
    const busy = h('p', { class: 'said', role: 'status' }, 'Recherche…'), n = ++turn; box.append(busy);
    timer = setTimeout(async () => {
      try { const list = await api(`places?${new URLSearchParams({ q, ...(pos ? { near: pos.map((x) => x.toFixed(2)).join() } : {}) })}`); if (n !== turn) return; const all = [...mine.slice(0, 3), ...list.filter((p) => !mine.slice(0, 3).some((m) => m.name === p.name))]; show(all); if (!all.length) box.append(h('p', { class: 'said' }, 'Aucun lieu trouvé.')); }
      catch (e) { if (n === turn) { busy.remove(); box.append(h('p', { class: 'said warn' }, navigator.onLine ? e.message : 'Il faut du réseau pour chercher un nouveau lieu.')); } }
    }, 350);
  };
  show(known());
  sheet({ from: 'Départ', via: 'Passer par', to: 'Arrivée' }[which], input, box);
  $('#sheet').classList.add('full'); input.focus();
}
search.turn = 0;
const ask = (from, time, arrive) => {
  const at = (p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
  return api(`routes?${new URLSearchParams({ from: at(from), to: at(search.to), time: new Date(time).toISOString(), coach: search.coach ? '1' : '0', ...(search.via ? { via: search.via.id || at(search.via), stay: String(search.stay) } : {}), ...(arrive ? { arrive: '1' } : {}) })}`);
};
// D'une gare à une gare, on annonce l'heure des trains, sans la marche jusqu'au quai. Si le train part d'une autre gare, la marche compte.
function timesOf(r) {
  const legs = [...r.legs], foot = (l) => l.mode === 'walk' && mins(l) <= 12 && vector(l.a, l.b).km < 0.35;
  let { start, stop } = r;
  if (search.from?.stop && legs.length > 1 && foot(legs[0])) { legs.shift(); start = legs[0].start; }
  if (search.to?.stop && legs.length > 1 && foot(legs.at(-1))) { legs.pop(); stop = legs.at(-1).stop; }
  return { legs, start, stop };
}
const sameRoute = (r) => r.legs.filter((l) => l.mode !== 'walk').map((l) => `${l.line}${l.start}`).join() || r.start;
// Trains suivants ou précédents, ajoutés à la liste sans la remplacer.
async function more(later) {
  const from = search.from || (pos && { lat: pos[0], lon: pos[1] }), list = search.list, turn = search.turn;
  if (!from || search.more || !Array.isArray(list) || !list.length) return;
  search.more = later ? 'after' : 'before'; render();
  try {
    const all = later ? await ask(from, Math.max(...list.map((r) => +new Date(r.start))) + MIN) : await ask(from, Math.min(...list.map((r) => +new Date(r.stop))) - MIN, true);
    if (turn === search.turn) { const have = new Set(list.map(sameRoute)); search.list = [...list, ...all.filter((r) => !have.has(sameRoute(r)))].sort((a, b) => new Date(a.start) - new Date(b.start) || new Date(a.stop) - new Date(b.stop)); }
  } catch (e) { alert(e.message); }
  search.more = null;
  if (tab === 'go' && !stack.length) { const y = scrollY, h0 = document.body.scrollHeight; render(); scrollTo(0, later ? y : y + document.body.scrollHeight - h0); }
}
async function find() {
  if (!search.to) return;
  clearTimeout(whenTimer); search.asked = search.when; search.error = ''; search.list = 'wait'; render();
  // Position demandée au dernier moment : on lui laisse quelques secondes avant de renoncer.
  if (!search.from && !pos && !posError) { if (!waiting) askPosition(); await new Promise((ok) => { document.addEventListener('position', ok, { once: true }); setTimeout(ok, 8000); }); }
  // Position demandée au dernier moment : on lui laisse quelques secondes avant de renoncer.
  if (!search.from && !pos && !posError) { askPosition(); await new Promise((ok) => { document.addEventListener('position', ok, { once: true }); setTimeout(ok, 8000); }); }
  const from = search.from || (pos && { lat: pos[0], lon: pos[1] });
  if (!from) { search.list = null; search.error = posError ? 'Position bloquée dans les réglages. Choisis un départ.' : 'Position pas encore trouvée. Choisis un départ ou réessaie.'; return render(); }
  const turn = ++search.turn;
  try {
    const list = await ask(from, search.when ? instant(search.when, zoneOf(countryAt([from.lat, from.lon]))) : new Date());
    if (turn !== search.turn) return;
    search.list = list;
    // Un lieu sans train : les cars sont venus d'office, le bouton le dit.
    if (search.via && list.some((r) => r.legs.some((l) => l.mode === 'coach'))) search.coach = true;
    search.saved = null;
    store('tp-trajet', JSON.stringify({ from: search.from, to: search.to, list: search.list, at: Date.now() }));
  } catch (e) {
    if (turn !== search.turn) return;
    // Sans réseau : le dernier résultat reste lisible.
    const old = JSON.parse(store('tp-trajet') || 'null');
    search.list = old && old.to.name === search.to.name && old.from?.name === search.from?.name ? old.list : []; search.saved = search.list.length ? old.at : null; search.error = e.message;
  }
  if (tab === 'go' && !stack.length) render();
}
function shareRoute(r) {
  const s = timesOf(r), text = `${dayShort(s.start.slice(0, 10))}, ${hm(s.start)} → ${hm(s.stop)}\n${r.legs.filter((l) => l.mode !== 'walk').map((l) => `${hm(l.start)} ${l.from} → ${hm(l.stop)} ${l.to}, ${l.line || l.operator}`).join('\n')}`;
  (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text).then(() => toast('Copié'))).catch(() => {});
}
// Circule vraiment ? Confirmé par la source officielle, absent chez elle, ou pas vérifiable.
function trust(r) {
  const t = r.legs.filter((l) => l.mode === 'train');
  if (t.some((l) => l.checked === false)) return h('small', { class: 'warn' }, 'Introuvable dans l’horaire officiel');
  return null;
}
// Une couleur par train ou par bus, la même sur la carte et dans la liste.
const TINT = [1, 2, 3, 4, 5, 6].map((n) => hue(`leg-${n}`));
const shapeQuery = (legs) => `shape?${new URLSearchParams({ legs: legs.map((l) => [l.mode, ...l.a, ...l.b].map((x) => (typeof x === 'number' ? x.toFixed(5) : x)).join() + `,${new Date(l.start).toISOString()}`).join(';') })}`;
// Voitures d'un train trouvé : le nombre arrive avec l'horaire, le détail se demande à l'ouverture. Sans source, on se tait.
const carsText = (n) => `${n} voiture${n > 1 ? 's' : ''}`;
function wagonBlock(l, rides) {
  const box = h('div', { class: 'wag' }), out = { target: '_blank', rel: 'noopener noreferrer' }, [, id, date] = String(l.uid || '').match(/^gb-nr:(\w+):(\d{4}-\d\d-\d\d)$/) || [], wait = new Date(l.start) - Date.now();
  const url = id ? `https://www.realtimetrains.co.uk/service/gb-nr:${id}/${date}/detailed` : wagonPage(l), open = l.crs || ((l.ch || l.se || /sncb|nmbs|^vr\b/i.test(l.operator || '')) && wait < 24 * 3600e3);
  let got = l.cars ? { count: l.cars } : null, second = false, ended = !open || !!(l.cars && wait > 115 * MIN);
  const draw = () => {
    const text = got?.count ? `${carsText(got.count)}${got.day ? ` ${got.day === today() ? 'aujourd’hui' : got.day === plus(today(), -1) ? 'hier' : `le ${dayShort(got.day)}`} à la même heure` : ''}` : ended ? (url ? 'Fiche du train' : open ? 'Voitures pas encore publiées' : '') : 'Voitures : recherche…';
    const drawn_ = got?.cars && (rames.vu = { list: [{ leg: 0, cars: got.cars, loose: got.loose }] }, rame({ id: 'vu', title: `${l.operator} · ${l.from} → ${l.to}` }));
    const full = [text, second && got?.count && !got.cars && '2e classe seulement'].filter(Boolean).join(' · ');
    box.replaceChildren(...[full && (url ? h('a', { href: url, ...out }, icon('coach'), h('span', {}, full, h('small', { class: 'sub' }, id ? 'Type de train, classe, réservation, service à bord' : '1re, 2e, bar et places · vagonWEB')), icon('out')) : h('p', {}, icon('coach'), h('span', {}, full))), drawn_].filter(Boolean));
  };
  draw();
  if (!ended) api(`wagons?${new URLSearchParams({ line: l.line || '', operator: l.operator || '', headsign: l.headsign || '', from: l.from, to: l.to, start: l.start, crs: l.crs || '', crsTo: l.crsTo || '', ch: l.ch ? '1' : '', se: l.se ? '1' : '' })}`).then((d) => { got = d || got; }).catch(() => {}).finally(() => { ended = true; draw(); });
  // Aucun billet de 1re vendu sur ce trajet : le train n'en a pas.
  const b = l.crs && rides.length === 1 && toBuy(rides)[0];
  if (b) priceOf(b).then((x) => { const p = x?.price; if (p?.src === 'BR Fares' && p.second && !p.first) { second = true; draw(); } }).catch(() => {});
  return box;
}
// Carte et étapes liées : toucher une étape la montre seule, avec ses arrêts ; la retoucher rend tout le trajet.
function journey(legs, real = legs, wagons = false) {
  const near_ = legs.every((l) => l.a && l.b), rides = legs.filter((l) => l.mode !== 'walk'), tint = (l) => (l.mode === 'walk' ? hue('soft') : TINT[rides.indexOf(l) % TINT.length]);
  let lines = null, on = null;
  const host = near_ && h('div', { class: 'mini big' }), all = h('button', { class: 'whole', hidden: true, onclick: () => pick_(null) }, 'Tout le trajet');
  const rows = real.map((r, n) => {
    const l = legs[n], quay = (x) => x && h('span', { class: 'quay' }, h('small', {}, 'Quai'), x), stops_ = h('ul', { class: 'lstops', hidden: true }), count = h('small', { class: 'lcount' });
    const li = h('li', { class: l.mode }, when(hm(r.start), r.depDelay), h('div', { class: 'ico' }, modeIcon(l.mode)),
      l.mode === 'walk' ? h('div', {}, h('p', {}, `${mins(r)} min à pied`)) : h('div', {},
        h('b', {}, r.from, quay(r.platform)), h('button', { class: 'lmid', 'aria-expanded': 'false', onclick: () => pick_(on === n ? null : n) }, h('span', {}, [l.line || l.operator || MODE[l.mode], l.headsign && `vers ${l.headsign}`].filter(Boolean).join(' '), count), host && icon('map')),
        l.cancelled && h('p', { class: 'warn' }, 'Supprimé'), l.checked === false && h('p', { class: 'warn' }, 'Introuvable dans l’horaire officiel'), wagons && l.mode === 'train' && wagonBlock(l, rides), stops_,
        h('b', {}, `${hm(r.stop)} ${r.to}`, quay(r.arrPlatform))));
    li.style.setProperty('--leg', tint(l)); li.stops_ = stops_; li.count = count;
    return li;
  });
  // Où l'on monte, où l'on change, où l'on descend.
  const pins = () => { const out = []; for (const l of rides) { const last = out.at(-1); if (!last || vector(last, l.a).km > 1) out.push([...l.a, short(l.from)]); out.push([...l.b, short(l.to)]); } return out; };
  const show_ = (move) => {
    if (!host?.isConnected || !lines) return;
    const sel = on == null ? null : lines[on], view = lines.map((l, n) => Object.assign([...l], { walk: legs[n].mode === 'walk', color: tint(legs[n]), dim: on != null && on !== n }));
    // L'étape choisie se dessine par-dessus les autres.
    if (on != null) view.push(...view.splice(on, 1));
    return carte.show({ lines: view, calls: sel?.calls || [], stops: on == null ? pins() : [[...legs[on].a, short(legs[on].from)], [...legs[on].b, short(legs[on].to)]], me: pos, focus: sel || lines.flat(), tight: true }, move);
  };
  function pick_(n) {
    on = n; all.hidden = n == null;
    rows.forEach((li, k) => { li.classList.toggle('sel', k === n); li.classList.toggle('dim', n != null && k !== n); li.stops_.hidden = k !== n || !li.stops_.children.length; li.querySelector('.lmid')?.setAttribute('aria-expanded', String(k === n)); });
    show_(true)?.catch(() => {});
    if (n != null) $('#sheet').scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  if (host) setTimeout(async () => {
    try {
      const got = await api(shapeQuery(legs));
      if (!host.isConnected) return;
      lines = got.map((x) => Object.assign(x.g ? decode(x.g, x.p) : x.line, { calls: x.calls || [] }));
      got.forEach((x, n) => { if (!x.calls) return; rows[n].count.textContent = x.calls.length ? `${x.calls.length} arrêt${x.calls.length > 1 ? 's' : ''} entre les deux` : 'Direct'; rows[n].stops_.replaceChildren(...x.calls.map((c) => h('li', {}, h('time', {}, c[4] || c[3]), c[0]))); });
      carte.mount(host, true); await show_(true); host.append(all);
    } catch { host.remove(); }
  }, 0);
  return [host, h('ul', { class: 'legs' }, rows)];
}
// Où acheter : une ligne par vendeur. Sans clé ni commission, on ne connaît pas les prix : la compagnie évite au moins les frais des revendeurs.
const advance = (op) => op && ([[/lner|north eastern/i, 'LNER', 'https://www.lner.co.uk/'], [/scotrail/i, 'ScotRail', 'https://www.scotrail.co.uk/'], [/avanti/i, 'Avanti', 'https://www.avantiwestcoast.co.uk/'], [/lumo/i, 'Lumo', 'https://www.lumo.co.uk/']].find(([re]) => re.test(op))?.slice(1) || ['National Rail', 'https://www.nationalrail.co.uk/']);
function buyRows(legs) {
  const list = toBuy(legs), seat = seatRow(legs);
  if (!list.length) return null;
  const rows = list.map((b) => {
    const sub = [b.shop?.name || 'Vendeur inconnu', b.shop?.note].filter(Boolean).join(' · '), small = h('small', { class: 'sub' }, sub), text = h('span', {}, `${short(b.from)} → ${short(b.to)}`, small);
    priceOf(b).then((d) => { const t = priceText(d); if (t) small.textContent = `${t}${d.price.early ? ', plein tarif' : ''} · ${b.shop?.name || d.price.src}`; }).catch(() => {});
    return b.shop ? h('a', { href: b.shop.url, target: '_blank', rel: 'noopener noreferrer' }, icon('ticket'), text, icon('out')) : h('div', {}, icon('ticket'), text);
  });
  // Grande-Bretagne : le plein tarif se prend n'importe quand ; sur les longs trajets, la compagnie vend moins cher à l'avance.
  const early = h('div', { class: 'menu' }), gb = list.filter((b) => b.shop?.name === 'BR Fares');
  Promise.all(gb.map(async (b) => ((p) => p?.early && p.second?.[0] >= 30 && b.legs[0].operator)((await priceOf(b))?.price))).then((ops) => { const [name, url] = advance(ops.find(Boolean)) || []; if (url) early.append(h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, icon('ticket'), h('span', {}, 'Billets à l’avance', h('small', { class: 'sub' }, `Souvent moins chers, pour un train précis · ${name}`)), icon('out'))); }).catch(() => {});
  return [h('h3', { class: 'buyh' }, 'Acheter le billet'), h('div', { class: 'menu buy' }, rows, seat), early];
}
// ---- repères : les lieux à ne pas manquer, chacun choisit ceux qui l'avertissent
const spotKm = (i, p) => { const l = me.tracks?.[i.id]?.line; return l ? project(l, kms(l), p).off : 0; };
// « change » part toujours de la liste actuelle : une cloche cochée entre-temps n'est pas perdue.
async function saveSpots(old, change) {
  const i = items().find((x) => x.id === old.id) || old, spots = change(i);
  const trip = { ...me.trip, items: me.trip.items.map((x) => (x.id === i.id ? { ...x, spots } : x)) };
  try { await post('trip', trip, 'PUT'); me.trip = trip; back(); await load(); spotSheet(i.id); } catch (e) { alert(e.message); }
}
const newSpots = (i, list) => [...(i.spots || []), ...list.filter((x) => !(i.spots || []).some((y) => y.n === x.n)).map((x, n) => ({ id: `s${Date.now().toString(36)}${n}`, ...x, who: [] }))].slice(0, 60);
// Un lieu : ce que c'est, quand et de quel côté. Wikipédia n'est interrogée que sur un geste (ouvrir le lieu, cocher sa cloche), une fois par lieu, 12 fois par jour au plus ; la réponse reste sur le téléphone.
const infos = () => { try { return JSON.parse(store('tp-lieux') || '{}'); } catch { return {}; } };
const WIKI = document.documentElement.lang === 'en' ? ['en'] : ['fr', 'en'];
async function infoOf(s) {
  const k = `${s.n}|${s.p.map((x) => x.toFixed(2)).join()}`, old = infos()[k];
  if (old && (old.x || Date.now() - old.at < 90 * 864e5)) return old.x;
  const [d, n] = (store('tp-wiki') || '').split('|'), used = d === today() ? Number(n) : 0;
  if (!navigator.onLine || used >= 12) return undefined;
  store('tp-wiki', `${today()}|${used + 1}`);
  try {
    let x = null;
    for (const lang of WIKI) {
      const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: `nearcoord:30km,${s.p[0].toFixed(3)},${s.p[1].toFixed(3)} ${s.n}`, gsrlimit: '5', prop: 'extracts|info', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', exlimit: '5' })}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`wiki ${res.status}`);
      const page_ = sameName(s.n, Object.values((await res.json()).query?.pages || {}).sort((a, b) => a.index - b.index));
      if (page_?.extract) { x = { t: page_.extract.slice(0, 700), u: page_.canonicalurl, lang }; break; }
    }
    store('tp-lieux', JSON.stringify(Object.fromEntries([...Object.entries(infos()).filter(([y]) => y !== k).slice(-79), [k, { at: Date.now(), x }]])));
    return x;
  } catch { return old?.x; }
}
function placeSheet(id, sid) {
  const i = items().find((x) => x.id === id), track = me.tracks?.[id], s = i && spotsAlong(i, track, depDelay(i), arrDelay(i)).find((x) => x.id === sid) || i?.spots?.find((x) => x.id === sid);
  if (!s) return spotSheet(id);
  const text = h('div', { class: 'about' }, h('p', { class: 'said' }, 'Chargement…')), host = h('div', { class: 'mini big' }), left = s.at && s.at - Date.now();
  const when = s.at ? [left > 0 && left < 3600e3 ? `Dans ${span(left)}` : timeThere(i, track.line, s.p, s.at), s.side ? lookSide(i, s.side) : 'autour de toi', s.side && s.off >= 1 && `à ${Math.round(s.off)} km de la ligne`].filter(Boolean).join(' · ') : '';
  sheet(s.n, when && h('p', { class: 'said' }, h('b', {}, when), s.side && !seen(i, s.side).mine && ', dans le sens de la marche'), text, host, h('div', { class: 'menu' }, act('eye', 'Tous les repères', { onclick: () => spotSheet(id) })));
  infoOf(s).then((x) => text.replaceChildren(...(x ? [h('p', {}, x.t), h('p', { class: 'note small' }, h('a', { href: x.u, target: '_blank', rel: 'noopener noreferrer' }, 'Wikipédia'), `${x.lang === 'en' && WIKI.length > 1 ? ', en anglais' : ''}, CC BY-SA`)] : [h('p', { class: 'note' }, x === null ? 'Wikipédia n’a pas de page à ce nom.' : navigator.onLine ? 'Pas d’info pour l’instant.' : 'Il faut du réseau pour en savoir plus.')])));
  setTimeout(() => { if (!host.isConnected) return; carte.mount(host, true); const line = track?.line, by = line?.filter((p) => vector(p, s.p).km < Math.max(6, (s.off || 0) * 1.6)) || []; carte.show({ lines: line ? [line] : [], calls: [], stops: [[...s.p, s.n]], me: pos, focus: by.length > 1 ? [...by, s.p] : [s.p, [s.p[0] + 0.03, s.p[1]], [s.p[0] - 0.03, s.p[1]]], tight: true }, true).catch(() => host.remove()); }, 0);
}
function spotSheet(id) {
  const i = items().find((x) => x.id === id); if (!i) return;
  const list = spotsAlong(i, me.tracks?.[i.id], depDelay(i), arrDelay(i)), mine = (s) => (s.who || []).includes(me.who);
  const flip = async (s, b) => {
    b.disabled = true; const on = !mine(s), spots = (items().find((x) => x.id === id).spots || []).map((x) => (x.id === s.id ? { ...x, who: on ? [...new Set([...(x.who || []), me.who])] : (x.who || []).filter((w) => w !== me.who) } : x)), trip = { ...me.trip, items: me.trip.items.map((x) => (x.id === id ? { ...x, spots } : x)) };
    try { await post('trip', trip, 'PUT'); me.trip = trip; s.who = spots.find((x) => x.id === s.id).who; b.setAttribute('aria-pressed', String(on)); b.replaceChildren(icon(on ? 'bell' : 'belloff')); if (on) infoOf(s); } catch (e) { alert(e.message); }
    b.disabled = false;
  };
  sheet('Repères', list.length > 0 && h('ul', { class: 'spots' }, list.map((s) => h('li', { class: s.at && s.at < Date.now() ? 'done' : null }, h('time', {}, s.at ? timeThere(i, me.tracks[i.id].line, s.p, s.at) : ''), h('button', { class: 'spotname', onclick: () => placeSheet(id, s.id) }, h('b', {}, s.n), h('small', {}, [s.side ? `à ${s.side}` : s.at ? 'autour de toi' : '', s.off > 25 && 'loin de la ligne'].filter(Boolean).join(' · '))),
    !me.viewer && h('button', { class: 'spotbell', 'aria-pressed': String(mine(s)), 'aria-label': `Me prévenir : ${s.n}`, onclick: (e) => flip(s, e.currentTarget) }, icon(mine(s) ? 'bell' : 'belloff')),
    !me.viewer && h('button', { class: 'spotdel', 'aria-label': `Retirer ${s.n}`, onclick: () => confirm(`Retirer « ${s.n} » ?`) && saveSpots(i, (j) => j.spots.filter((x) => x.id !== s.id)) }, icon('close'))))),
    list.length > 0 && h('p', { class: 'note' }, 'La cloche te prévient 5 min avant. Côtés dans le sens de la marche.'),
    !me.viewer && h('div', { class: 'acts' }, h('button', { class: 'line', onclick: () => addSpot(i) }, icon('plus'), 'Un lieu'), h('button', { class: 'line', onclick: () => importSpots(i) }, 'Importer')));
}
function addSpot(i) {
  const box = h('div', { class: 'menu' }), input = h('input', { type: 'search', placeholder: 'Château, pont, sommet…', 'aria-label': 'Lieu', autocomplete: 'off', enterkeyhint: 'search' }); let timer = 0, turn = 0;
  input.oninput = () => { clearTimeout(timer); const q = input.value.trim(); if (q.length < 3) return box.replaceChildren(); timer = setTimeout(async () => { const n = ++turn, l = me.tracks?.[i.id]?.line, mid = l?.[l.length >> 1];
    try { const found = await api(`places?${new URLSearchParams({ q, ...(mid ? { near: mid.slice(0, 2).map((x) => x.toFixed(2)).join() } : {}) })}`); if (n === turn) box.replaceChildren(...found.map((p) => h('button', { onclick: () => { back(); saveSpots(i, (j) => newSpots(j, [{ n: p.name.slice(0, 60), p: [p.lat, p.lon] }])); } }, icon('plan'), h('span', {}, p.name, h('small', { class: 'sub' }, [p.area, `${far(spotKm(i, [p.lat, p.lon]))} de la ligne`].filter(Boolean).join(' · ')))))); } catch (e) { if (n === turn) box.replaceChildren(h('p', { class: 'said warn' }, e.message)); } }, 500); };
  sheet('Ajouter un lieu', input, box); input.focus();
}
function importSpots(i) {
  const area = h('textarea', { rows: 6, placeholder: 'Ben Nevis, 56.797, -5.004', 'aria-label': 'Liste de lieux' }), say = h('p', { class: 'said' }, ''), file = h('input', { type: 'file', accept: '.kml,.gpx,.geojson,.json,.csv,.txt', 'aria-label': 'Fichier' });
  const look = () => { const all = readSpots(area.value), ok = all.filter((x) => spotKm(i, x.p) < 25); say.textContent = !area.value.trim() ? '' : all.length ? `${ok.length} sur ${all.length} près de la ligne` : 'Aucun lieu reconnu'; go_.disabled = !ok.length; return ok; };
  const go_ = h('button', { class: 'primary', disabled: true, onclick: () => { const ok = look(); back(); saveSpots(i, (j) => newSpots(j, ok)); } }, 'Importer');
  area.oninput = look; file.onchange = async () => { const f = file.files[0]; if (!f) return; if (f.size > 2e6) return alert('2 Mo au maximum'); area.value = await f.text(); look(); };
  sheet('Importer des lieux', h('p', { class: 'note' }, 'Un fichier de carte (Google My Maps en KML, GPX, GeoJSON) ou une ligne par lieu : nom, latitude, longitude.'), file, area, say, h('div', { class: 'acts' }, go_));
}
// Le trajet cherché, tel qu'il se range dans un voyage.
function itemOf(r) {
  const ride = r.legs.filter((l) => l.mode !== 'walk'), a = ride[0], b = ride.at(-1), name = (p, x) => (p?.name || x).replace(/ \(.*/, ''); if (!a) return null;
  const single = ride.length === 1;
  return [{
    id: `x${Date.now().toString(36)}`, by: me.who, custom: true, type: 'train', day: a.start.slice(0, 10), title: `${single ? /^[A-Z]{2,}\s?\d/.test(a.line || '') && !a.crs ? a.line : a.line && a.operator && !a.operator.includes(a.line) && !a.line.includes(a.operator) ? `${a.operator} ${a.line}` : a.operator || a.line : 'Trajet'} · ${name(search.from, a.from)} → ${name(search.to, b.to)}`,
    from: a.from, to: b.to, start: a.start, stop: b.stop, path: [a.a, ...(single ? [] : ride.slice(1).map((l) => l.a)), b.b], info: single ? [] : [`${ride.length - 1} changement${ride.length > 2 ? 's' : ''}`], legs: r.legs.map(({ cars, uid, geo, ...l }) => l), live: a.ch && b.chTo ? { type: 'ch', from: a.from, to: b.to } : single && a.crs && b.crsTo ? { type: 'uk', from: a.crs, to: b.crsTo } : { type: 'ti' },
  }, name(search.to, b.to)];
}
const already = (r) => { const a = r.legs.find((l) => l.mode !== 'walk'); return !!a && items().some((i) => i.type === 'train' && i.start === a.start && i.from === a.from); };
function openRoute(r) {
  const s = timesOf(r), it = !me.guest && itemOf(r);
  sheet(`${hm(s.start)} → ${hm(s.stop)}`, journey(s.legs, s.legs, true), passWarn(r.legs), bikeRows(r.legs), buyRows(r.legs), it && h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => addTo(...it) }, icon('plus'), 'Ajouter au voyage')));
}
// ---- glisser une ligne : à droite l'action directe, à gauche les autres. Toucher la ligne ouvre toujours sa fiche.
let swiping = false, opened = null;
const rest = (face) => setTimeout(() => { if (opened !== face && !swiping) face.parentNode?.classList.remove('moving'); }, 260);
const shut = () => { if (!opened) return; const o = opened; opened = null; o.classList.add('snap'); o.style.transform = ''; rest(o); };
document.addEventListener('touchstart', (e) => { if (opened && !opened.parentNode.contains(e.target)) shut(); }, { passive: true });
// go : { icon, label, run }, more : [{ icon, label, run, danger }]
function swipe(li, go_, more_ = []) {
  if (!go_ && !more_.length) return li;
  const face = h('div', { class: 'sface' }, ...li.childNodes), W = more_.length * SET.tab;
  const left = go_ && h('div', { class: 'sgo', 'aria-hidden': 'true' }, icon(go_.icon), h('span', {}, go_.label)), right = more_.length > 0 && h('div', { class: 'smore' }, more_.map((m) => h('button', { class: m.danger ? 'danger' : null, tabindex: '-1', onclick: (e) => { e.stopPropagation(); shut(); m.run(); } }, icon(m.icon), h('span', {}, m.label))));
  li.classList.add('swipe'); li.replaceChildren(...[left, right, face].filter(Boolean));
  let x0 = 0, y0 = 0, dx = 0, base = 0, state = null;
  const put = (x) => { face.style.transform = x ? `translateX(${x}px)` : ''; };
  face.addEventListener('touchstart', (e) => { if (e.touches.length !== 1) { state = 'no'; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; base = opened === face ? -W : 0; state = null; face.classList.remove('snap'); }, { passive: true });
  face.addEventListener('touchmove', (e) => {
    if (state === 'no') return;
    dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (!state) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      // Le défilement vertical garde la main, et un sens sans action laisse passer le geste.
      if (Math.abs(dx) < 1.4 * Math.abs(dy) || (dx > 0 && !go_ && !base) || (dx < 0 && !W)) { state = 'no'; return; }
      state = 'on'; swiping = true; from = null; li.classList.add('moving'); if (opened && opened !== face) shut();
    }
    if (e.cancelable) e.preventDefault();
    let x = base + dx; if (x > 0 && !go_) x = 0;
    if (x < -W) x = -W + (x + W) * 0.25; if (x > 120) x = 120 + (x - 120) * 0.3;
    li.classList.toggle('armed', !!go_ && x > SET.go); put(x);
  }, { passive: false });
  const end = (e) => {
    if (state !== 'on') { state = null; return; }
    state = null; swiping = false; face.classList.add('snap'); const x = base + dx, run = go_ && x > SET.go && e.type === 'touchend'; li.classList.remove('armed');
    if (!run && x < -W / 2 && W) { opened = face; put(-W); } else { if (opened === face) opened = null; put(0); rest(face); }
    // Le doigt levé après un glissement n'est pas un appui.
    face.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => face.removeEventListener('click', stop, { capture: true }), 350);
    if (run) { store('tp-glisse', '1'); go_.run(); }
  };
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  face.addEventListener('touchend', end); face.addEventListener('touchcancel', end);
  // Ligne ouverte : l'appui la referme.
  face.addEventListener('click', (e) => { if (opened === face) { stop(e); shut(); } }, true);
  return li;
}
// Message bref, avec de quoi revenir en arrière.
let toastTimer = 0;
function toast(text, label, run) {
  clearTimeout(toastTimer); $('#toast')?.remove();
  const el = h('div', { id: 'toast', role: 'status' }, h('span', {}, text), label && h('button', { onclick: () => { el.remove(); run(); } }, label));
  document.body.append(el); toastTimer = setTimeout(() => el.remove(), SET.toast);
}
const dayShort = (d) => `${Number(d.slice(8)) === 1 ? '1er' : Number(d.slice(8))} ${new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-CH', { month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`))}`;
async function quietSave(trip) { await post('trip', trip, 'PUT'); await load(); if (!stack.length) render(); }
const dropStep = (i) => {
  if (docsFor(i).length && !confirm(`Retirer « ${i.title} » ? Son billet reste dans le portefeuille.`)) return;
  quietSave({ ...me.trip, gone: [i.id], items: me.trip.items.filter((x) => x.id !== i.id) }).then(() => toast('Étape retirée', 'Annuler', () => quietSave({ ...me.trip, items: [...me.trip.items.filter((x) => x.id !== i.id), i] }).catch((e) => alert(e.message)))).catch((e) => alert(e.message));
};
// ---- vélo : les horaires publics disent mal qui l'accepte, alors on applique les règles des compagnies.
const bike = () => store('tp-velo') || '';
const bikeWord = { no: 'refusé', book: 'à réserver', ok: 'accepté', ask: 'à vérifier' };
const bikeLegs = (legs) => legs.filter((l) => /train|coach/.test(l.mode));
// Un trajet vaut son maillon le plus strict.
const strictest = (legs, how) => { const all = legs.map((l) => bikeRule(l, how).s); return ['no', 'ask', 'book', 'ok'].find((k) => all.includes(k)); };
function bikeNote(r) {
  const legs = bike() ? bikeLegs(r.legs) : []; if (!legs.length) return null;
  const up = strictest(legs, 'up'), bag = strictest(legs, 'bag');
  return h('small', {}, up === bag ? `Vélo ${bikeWord[up]}` : `Vélo monté ${bikeWord[up]}, en housse ${bikeWord[bag]}`);
}
const bikeRows = (legs) => { const all = bike() ? bikeLegs(legs) : []; return all.length > 0 && [h('h3', { class: 'buyh' }, 'Vélo'), h('ul', { class: 'bikes' }, all.map((l) => h('li', {}, h('b', {}, l.line || l.operator), [['up', 'Monté'], ['bag', 'En housse']].map(([how, label]) => { const b = bikeRule(l, how); return h('p', {}, h('span', {}, label), h('strong', { class: `v-${b.s}` }, bikeWord[b.s]), h('small', {}, b.t)); }))))]; };
// Date et heure : iOS n'affiche rien dans un champ vide et le fait déborder. Le texte est donc à nous, le champ est posé dessus, invisible.
// L'iPhone garde parfois le champ actif une fois le sélecteur fermé : on cherche dès que l'heure ne bouge plus, en ne redessinant que la liste.
const dayName = (d) => (d === today() ? 'Aujourd’hui' : d === plus(today(), 1) ? 'Demain' : new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-CH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)));
const whenText = () => (search.when ? `${dayName(search.when.slice(0, 10))}, ${search.when.slice(11, 16)}` : 'Partir maintenant');
let whenTimer = 0;
function whenField() {
  const text = h('span', {}, whenText()), again = () => { if (search.to && search.when !== (search.asked || '')) find(); };
  const input = h('input', { type: 'datetime-local', id: 'when', 'aria-label': 'Date et heure de départ', value: search.when, oninput: (e) => { search.when = e.target.value; text.textContent = whenText(); clearTimeout(whenTimer); whenTimer = setTimeout(again, 900); }, onclick: (e) => { try { if (matchMedia('(pointer: fine)').matches) e.target.showPicker(); } catch {} }, onblur: () => { if (search.to && search.when !== (search.asked || '')) find(); else if (held || !search.to) render(); } });
  return h('label', { class: search.when ? 'when set' : 'when' }, icon('day'), text, input);
}

// ---- résultats sur la carte
// Les départs qui passent par les mêmes gares forment un seul chemin ; le métro et le bus en ville n'en font pas un autre.
function ways(list) {
  const out = new Map();
  for (const r of list) {
    const ride = r.legs.filter((l) => l.mode !== 'walk'), main_ = ride.filter((l) => l.mode === 'train' || l.mode === 'coach'), legs = main_.length ? main_ : ride, via = legs.slice(1).map((l) => short(l.from)), key = via.join(' · ') || 'Direct';
    if (!out.has(key)) out.set(key, { key, via, legs, list: [] });
    out.get(key).list.push(r);
  }
  return [...out.values()];
}
// La carte ne se recadre que si les chemins ou le choix changent : un déplacement à la main reste.
let framed = '';
function waysView(list) {
  const all = ways(list), host = h('div', { class: 'mini big ways' }), ul = h('ul', { class: 'ways' });
  const length = (r) => new Date(timesOf(r).stop) - new Date(timesOf(r).start);
  const paint = () => {
    const sel = all.find((w) => w.key === search.sel);
    const lines = all.flatMap((w, n) => w.list[0].legs.filter((l) => l.geo || (l.a && l.b)).map((l) => Object.assign([...(l.geo || [l.a, l.b])], { walk: l.mode === 'walk', color: TINT[n % TINT.length], dim: !!sel && sel !== w, id: w.key })));
    // Le chemin choisi se dessine par-dessus les autres.
    lines.sort((a, b) => Number(b.dim) - Number(a.dim));
    const ride = (sel || all[0]).legs, ends = [[...ride[0].a, short(ride[0].from)], [...ride.at(-1).b, short(ride.at(-1).to)]];
    const stops = sel ? [ends[0], ...sel.legs.slice(1).map((l) => [...l.a, short(l.from)]), ends[1]] : ends;
    const want = `${search.sel}|${all.map((w) => w.key).join()}`, move = want !== framed;
    carte.mount(host, true); carte.tapLine(choose);
    // Un nom en deux mots passe à la ligne : au bord du cadre, il reste lisible.
    for (const p of stops) p[2] = p[2].replace(' ', '\n');
    carte.show({ lines, calls: [], stops, me: pos, focus: lines.filter((l) => !l.dim).flat(), tight: true, side: 90 }, move).then(() => { framed = want; }).catch(() => host.remove());
    ul.replaceChildren(...all.map((w, n) => {
      const on = w === sel, best = Math.min(...w.list.map(length));
      // Une fois par heure de départ : seule la fin en ville change, on garde l'arrivée la plus tôt.
      const deps = [...w.list.reduce((m, r) => { const k = timesOf(r).start, o = m.get(k); return !o || new Date(timesOf(r).stop) < new Date(timesOf(o).stop) ? m.set(k, r) : m; }, new Map()).values()];
      const li = h('li', { class: on ? 'on' : null }, h('button', { class: 'choix', 'aria-expanded': String(on), onclick: () => choose(w.key) },
        h('span', { class: 'rt' }, h('b', {}, w.via.length ? `par ${w.via.join(', ')}` : 'Direct'), h('span', {}, span(best))),
        h('small', {}, deps.map((r) => hm(timesOf(r).start)).join('  '))),
        on && h('div', { class: 'deps' }, deps.map((r) => h('button', { class: r.legs.some((l) => l.cancelled) ? 'off' : null, onclick: () => openRoute(r) }, `${hm(timesOf(r).start)} → ${hm(timesOf(r).stop)}`))));
      li.style.setProperty('--leg', TINT[n % TINT.length]);
      return li;
    }));
  };
  function choose(key) { search.sel = search.sel === key ? null : key; paint(); }
  setTimeout(() => { if (host.isConnected) paint(); }, 0);
  return [host, ul];
}
const viewSwitch = () => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Affichage' }, [['', 'Liste'], ['carte', 'Carte']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'vue', checked: (store('tp-vue') || '') === v, onchange: () => { store('tp-vue', v); framed = ''; render(); } }), h('span', {}, t))));
// Séparation par jour, dès qu'un départ change de date.
const byDay = (list, row) => { let last = null; return list.flatMap((r) => { const d = timesOf(r).start.slice(0, 10), head = d !== last && h('li', { class: 'dayhead' }, h('h3', {}, dayName(d))); last = d; return head ? [head, row(r)] : [row(r)]; }); };
function viewGo() {
  const list = search.list;
  const field = (which, label, value, area) => h('button', { class: 'field', onclick: () => pick(which) }, h('small', {}, label), h('span', {}, value, area && h('em', {}, area)));
  const asMap = store('tp-vue') === 'carte';
  return [h('section', { class: 'hero ask-go' },
    h('div', { class: 'fields' }, field('from', 'De', search.from?.name || 'Ma position', search.from?.area), search.via && field('via', 'Via', search.via.name, search.via.area), field('to', 'À', search.to?.name || 'Où vas-tu ?', search.to?.area),
      h('button', { class: 'swap', 'aria-label': 'Inverser', onclick: () => { if (!search.to) return; const a = search.from || (pos && { name: 'Ma position', lat: pos[0], lon: pos[1] }); search.from = search.to; search.to = a; if (a) find(); else { search.list = null; render(); } } }, icon('swap'))),
    h('div', { class: 'opts' },
      whenField(),
      search.via ? h('select', { 'aria-label': `Temps à ${search.via.name}`, onchange: (e) => { search.stay = Number(e.target.value); if (search.to) find(); } }, [[0, 'Juste passer'], [30, '30 min'], [60, '1 h'], [120, '2 h'], [180, '3 h'], [300, '5 h']].map(([v, t]) => h('option', { value: String(v), selected: v === search.stay }, v ? `${t} sur place` : t))) : h('button', { onclick: () => pick('via') }, '+ Via'),
      search.when && h('button', { onclick: () => { search.when = ''; if (search.to) find(); else render(); } }, 'Maintenant'),
      h('button', { class: bike() ? 'on' : '', 'aria-pressed': String(!!bike()), onclick: () => { store('tp-velo', bike() ? '' : '1'); render(); } }, icon('bike'), 'Vélo'),
      h('button', { class: search.coach ? 'on' : '', 'aria-pressed': String(search.coach), onclick: () => { search.coach = !search.coach; if (search.to) find(); else render(); } }, '+ Autocars'))),
  h('section', { class: 'panel' },
    search.error && h('p', { class: 'warn' }, search.error, search.saved && ` Résultat de ${new Date(search.saved).toTimeString().slice(0, 5)} :`),
    list === 'wait' ? h('p', { class: 'empty', role: 'status' }, 'Recherche…')
      : list ? list.length ? [viewSwitch(), !search.saved && h('button', { class: 'line more', disabled: !!search.more, onclick: () => more(false) }, search.more === 'before' ? 'Recherche…' : 'Plus tôt'), !me.guest && !asMap && !store('tp-glisse') && h('p', { class: 'note hint' }, 'Glisse un trajet vers la droite pour l’ajouter.'), asMap ? waysView(list) : h('ul', { class: 'routes' }, byDay(list, (r) => {
        const s = timesOf(r), ride = r.legs.filter((l) => l.mode !== 'walk'), first = ride[0], off = r.legs.some((l) => l.cancelled);
        const it = !me.guest && !off && itemOf(r), has = already(r);
        return swipe(h('li', { class: off ? 'done' : null }, h('button', { onclick: () => openRoute(r) },
          h('span', { class: 'rt' }, h('b', {}, `${hm(s.start)} → ${hm(s.stop)}`), h('span', {}, span(new Date(s.stop) - new Date(s.start)))),
          h('span', { class: 'chain' }, s.legs.filter((l) => l.mode !== 'walk' || mins(l) > 4).map((l) => h('span', { class: l.mode }, modeIcon(l.mode), l.mode === 'walk' ? `${mins(l)}` : (l.line || l.operator.split(' ')[0]).slice(0, 16)))),
          first && h('small', {}, `${hm(first.start)} ${first.from}${first.platform ? `, quai ${first.platform}` : ''}${first.cars ? ` · ${carsText(first.cars)}` : ''}`, late(first.depDelay)), off ? h('small', { class: 'warn' }, 'Un train est supprimé') : [has && h('small', { class: 'has' }, icon('ok'), 'Dans ton voyage'), trust(r), bikeNote(r)])), it && !has && { icon: 'plus', label: 'Ajouter', run: () => addTo(...it, true) }, [{ icon: 'ticket', label: 'Billet', run: () => sheet('Billet', buyRows(r.legs) || h('p', { class: 'said' }, 'Aucun billet à acheter sur ce trajet.')) }, { icon: 'out', label: 'Partager', run: () => shareRoute(r) }]);
      })), !search.saved && h('button', { class: 'line more', disabled: !!search.more, onclick: () => more(true) }, search.more === 'after' ? 'Recherche…' : 'Plus tard')] : !search.error && h('p', { class: 'empty' }, search.via ? `Aucun trajet par ${search.via.name}.` : search.coach ? 'Aucun trajet trouvé.' : 'Aucun train. Essaie avec les autocars.')
        : [nearbyView(), h('div', { class: 'menu' }, known().slice(-9).map((p) => h('button', { onclick: () => { search.to = p; find(); } }, icon(p.stop ? 'train' : 'hotel'), h('span', {}, p.name), icon('next'))))],
    list && list !== 'wait' && h('p', { class: 'credit' }, h('a', { href: 'https://transitous.org/sources/', target: '_blank', rel: 'noopener noreferrer' }, 'Horaires : Transitous')))];
}

// ---- dépenses
const other = (w) => (w === 'owner' ? 'partner' : 'owner');
const queue = () => JSON.parse(store('tp-attente') || '[]');
const costs = () => { const q = queue(); return [...q.filter((c) => !c.gone).map((c) => ({ ...me.costs?.find((x) => x.id === c.id), ...c, wait: true, chf: keptChf(c, me.costs?.find((x) => x.id === c.id)) ?? cents(c.amount * (me.fx?.[c.currency] || 1)) / 100 })), ...(me.costs || []).filter((c) => !q.some((x) => x.id === c.id))].sort((a, b) => b.day.localeCompare(a.day)); };
// Solde positif : l'autre me doit.
const balance = () => settle(costs(), me.who);
let flushing = false;
async function flush() {
  if (flushing || !queue().length) return;
  flushing = true;
  try {
    for (const c of queue()) {
      let refused = null;
      // Refusée pour de bon : elle sort de la file, sinon les suivantes ne partiraient plus jamais.
      try { if (c.gone) await api(`costs/${c.id}`, { method: 'DELETE' }); else await post('costs', c); } catch (e) { if (e.status !== 400) throw e; refused = e; }
      store('tp-attente', JSON.stringify(queue().filter((x) => x.id !== c.id || x.v !== c.v)));
      if (refused) alert(`« ${c.title} » n’a pas été enregistrée : ${refused.message}. Saisis-la à nouveau.`);
    }
  } finally { flushing = false; }
}
async function keep(c) {
  store('tp-attente', JSON.stringify([...queue().filter((x) => x.id !== c.id), { ...c, v: Date.now() }]));
  back(); render();
  try { await flush(); await load(); } catch (e) { if (e.message !== 'Pas de réseau') alert(e.message); }
}
const choice = (name, list, value) => h('div', { class: 'seg', role: 'radiogroup' }, list.map(([v, t]) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value }), h('span', {}, t))));
const CAT = { transport: ['Transport', 'train', hue('red')], logement: ['Logement', 'hotel', hue('brown')], repas: ['Repas', 'repas', hue('green')], courses: ['Courses', 'courses', hue('violet')], sorties: ['Sorties', 'sorties', hue('blue')], divers: ['Divers', 'divers', hue('soft')], versement: ['Règlement', 'swap', hue('ink')] };
const catOf = (c) => (isTransfer(c) ? 'versement' : CAT[c.cat] ? c.cat : guess(c.title));
const catBadge = (k) => { const b = h('span', { class: 'badge' }, icon(CAT[k][1])); b.style.background = CAT[k][2]; return b; };
const newId = () => `c${crypto.randomUUID().slice(0, 13)}`;
const money = (n, cur) => (cur === 'GBP' ? `£${chf(n)}` : cur === 'EUR' ? `€${chf(n)}` : `${chf(n)} CHF`);
// « pour » qui, dit pareil sur les deux téléphones.
const forWho = (c) => (c.split === 'both' ? 'pour les deux' : c.split === c.payer ? 'pour lui-même' : `pour ${NAMES[c.split]}`);
const stamp = (iso) => new Intl.DateTimeFormat('fr-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const longDay = (d) => new Intl.DateTimeFormat('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`));
const erase = (c) => c.id && h('div', { class: 'menu' }, h('button', { class: 'danger', onclick: () => drop(c) }, 'Supprimer'));
// Supprimer un achat emporte ses remboursements : seuls, ils fausseraient les comptes.
function drop(c) {
  const back = isRefund(c) ? [] : refundsOf(c, costs());
  if (!confirm(back.length ? `Supprimer « ${c.title} » et son remboursement ?` : `Supprimer « ${c.title} » ?`)) return;
  const v = Date.now(), out = [c, ...back];
  store('tp-attente', JSON.stringify([...queue().filter((x) => !out.some((o) => o.id === x.id)), ...out.slice(1).map((o) => ({ id: o.id, gone: true, day: o.day, v }))]));
  keep({ id: c.id, gone: true, day: c.day });
}
// Un achat corrigé entraîne ses remboursements : même intitulé, même partage, même cours.
function follow(c, v, value) {
  const list = c.currency === v.currency ? refundsOf(c, costs()) : [], at = Date.now();
  if (!list.length) return;
  store('tp-attente', JSON.stringify([...queue().filter((x) => !list.some((o) => o.id === x.id)), ...list.map((x) => ({ id: x.id, title: v.title, cat: v.cat, split: v.split, amount: x.amount, currency: x.currency, chf: value ? cents((x.amount * value) / v.amount) / 100 : x.chf, fixed: x.currency !== 'CHF', payer: x.payer, day: x.day, v: at }))]));
}
const signed = (c) => (isRefund(c) ? `+${money(-c.amount, c.currency)}` : money(c.amount, c.currency));
const canBack = (c, list) => !isTransfer(c) && !isRefund(c) && refundable(c, list).amount > 0;
const allBack = (c, list) => !isTransfer(c) && !isRefund(c) && refundable(c, list).amount === 0;
const backText = (c, list) => { if (isTransfer(c) || isRefund(c)) return null; const { amount } = refundable(c, list); return amount === 0 ? 'remboursé' : amount < c.amount && `remboursé ${money(c.amount - amount, c.currency)}`; };
// L'argent rendu par un commerçant : le montant entier est proposé, il ne reste qu'à confirmer.
function refundForm(c, r = null) {
  const left = refundable(c, costs(), r?.id), said = h('p', { class: 'said warn', role: 'status' });
  sheet(`Remboursé · ${c.title}`, h('form', { onsubmit: (e) => {
    e.preventDefault();
    const amount = cents(parseAmount(e.target.amount.value)) / 100;
    if (!(amount > 0)) return e.target.amount.focus();
    if (amount > left.amount) { said.textContent = `${money(left.amount, c.currency)} au maximum.`; return; }
    const back = amount === left.amount ? left.chf : cents((amount * c.chf) / c.amount) / 100, nums = refundsOf(c, costs()).map((x) => Number(x.id.split('-r').pop()) || 0);
    keep({ id: r?.id || `${c.id}-r${Math.max(0, ...nums) + 1}`, title: c.title, cat: catOf(c), amount: -amount, currency: c.currency, chf: -back, fixed: c.currency !== 'CHF', payer: e.target.payer.value, split: c.split, day: e.target.day.value });
  } }, amountField((r ? -r.amount : left.amount).toFixed(2)), h('p', { class: 'unit' }, c.currency),
  h('p', { class: 'lbl' }, 'Reçu par'), choice('payer', PAIR.map((x) => [x, NAMES[x]]), r?.payer || c.payer), dayField(r || {}), said, h('button', { class: 'primary' }, 'Enregistrer')), r && erase(r));
}
const buyOf = (r) => costs().find((x) => !isRefund(x) && !isTransfer(x) && r.id.startsWith(`${x.id}-r`));
const dayField = (c) => [h('label', { for: 'c2' }, 'Date'), h('input', { id: 'c2', name: 'day', type: 'date', required: true, value: c.day || today() })];
const amountField = (v) => h('input', { class: 'amount', name: 'amount', inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'Montant', autocomplete: 'off', required: true, value: v });

function costView(c) {
  if (isTransfer(c)) return transferForm(c);
  const { mine, other: rest } = shares([c], 'owner'), abroad = c.currency !== 'CHF', sym = c.currency === 'GBP' ? '£' : '€';
  const row = (k, v) => v && h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, v));
  const by = (who, at) => at && `${NAMES[who] ? `par ${NAMES[who]}, ` : ''}le ${stamp(at)}`;
  const back = isRefund(c), buy = back && buyOf(c), left = !back && refundable(c, costs());
  sheet(back ? `Remboursé · ${c.title}` : c.title,
    h('p', { class: back ? 'paid back_' : 'paid' }, h('b', {}, signed(c)), abroad && h('span', {}, `${chf(Math.abs(c.chf))} CHF`), abroad && h('small', {}, buy ? 'Au cours de l’achat' : c.fixed ? 'Montant débité, saisi à la main' : `1 ${sym} = ${(c.chf / c.amount).toFixed(4)} CHF`)),
    h('table', { class: 'sums' }, h('tbody', {},
      left && left.amount < c.amount && row('Remboursé', money(c.amount - left.amount, c.currency)), row(back ? 'Reçu par' : 'Payé par', NAMES[c.payer]), ...(shared() ? PAIR.map((w, n) => row(`Part de ${NAMES[w]}`, `${chf(n ? rest : mine)} CHF`)) : []),
      row('Date', longDay(c.day)), row('Catégorie', CAT[catOf(c)][0]),
      row('Ajoutée', c.wait && !c.created_at ? 'à envoyer' : by(c.author, c.created_at)), row('Modifiée', by(c.edit_by, c.edit_at)))),
    h('div', { class: 'acts' }, left?.amount > 0 && h('button', { class: 'line', onclick: () => refundForm(c) }, 'Remboursé'), h('button', { class: 'primary', onclick: () => (buy ? refundForm(buy, c) : costForm(c)) }, 'Modifier')), erase(c));
}
function costForm(c = {}) {
  if (c.id && isTransfer(c)) return transferForm(c);
  const old = c.id && (me.costs || []).find((x) => x.id === c.id);
  let fx = me.fx, asked = null, picked = !!c.id;
  const conv = h('button', { type: 'button', class: 'conv', 'aria-live': 'polite' }), owed = h('p', { class: 'owed', 'aria-live': 'polite' });
  const exact = h('div', { class: 'exact', hidden: !c.fixed }, h('label', { for: 'c3' }, 'Montant débité, en CHF'), h('input', { id: 'c3', name: 'chf', inputmode: 'decimal', autocomplete: 'off', value: c.fixed ? Math.abs(c.chf).toFixed(2) : '' }));
  const read = () => {
    const f = Object.fromEntries(new FormData(form)), hand = f.currency !== 'CHF' && !exact.hidden && parseAmount(f.chf) > 0;
    const sign = f.sens === 'recu' ? -1 : 1;
    return { amount: sign * parseAmount(f.amount), currency: f.currency, title: f.title.trim(), cat: f.cat, payer: f.payer, split: f.split, day: f.day, fixed: hand, ...(hand ? { chf: sign * parseAmount(f.chf) } : {}) };
  };
  const paint = () => {
    const v = read(), abroad = v.currency !== 'CHF', n = v.amount || 0, kept = keptChf(v, old), value = kept ?? n * (fx?.[v.currency] || 0);
    if (!abroad) exact.hidden = true; conv.hidden = !abroad || v.fixed;
    const r = kept != null && n ? kept / n : fx?.[v.currency];
    const when = kept != null ? 'cours appliqué' : fx?.at ? `cours de ${new Intl.DateTimeFormat('fr-CH', { hour: '2-digit', minute: '2-digit', ...(Date.now() - fx.at > 12 * 3600e3 ? { day: '2-digit', month: '2-digit' } : {}) }).format(fx.at)}` : fx?.day ? `cours du ${fx.day.slice(8)}.${fx.day.slice(5, 7)}` : 'cours estimé';
    conv.replaceChildren(h('b', {}, n ? `${chf(Math.abs(value))} CHF` : `1 ${v.currency === 'GBP' ? '£' : '€'} = ${r ? r.toFixed(4) : '…'} CHF`), h('small', {}, n && r ? `1 ${v.currency === 'GBP' ? '£' : '€'} = ${r.toFixed(4)} · ${when}` : when));
    const part = shares([{ ...v, chf: value || 0 }], 'owner');
    who_.textContent = n < 0 || form.sens.value === 'recu' ? 'Reçu par' : 'Payé par';
    owed.textContent = n && value && shared() ? `${n < 0 ? 'Rendu à' : 'Part de'} ${NAMES.owner} ${chf(Math.abs(part.mine))} · ${NAMES.partner} ${chf(Math.abs(part.other))} CHF` : '\u00a0';
    // Cours du jour choisi, demandé une fois par date.
    if (abroad && kept == null && asked !== v.day && v.day) {
      asked = v.day;
      api(`fx?day=${v.day}`).then((x) => { if (asked !== v.day) return; fx = x; if (x.at) me.fx = x; if (form.isConnected) paint(); }).catch(() => {});
    }
  };
  conv.onclick = () => { exact.hidden = false; paint(); $('#c3').focus(); };
  const who_ = h('p', { class: 'lbl' }, 'Payé par');
  const cats = h('div', { class: 'cats', role: 'radiogroup', 'aria-label': 'Catégorie' }, CATS.map((k) => { const l = h('label', {}, h('input', { type: 'radio', name: 'cat', value: k, checked: k === (c.id ? catOf(c) : 'divers') }), h('span', {}, icon(CAT[k][1]), CAT[k][0])); l.style.setProperty('--k', CAT[k][2]); return l; }));
  const form = h('form', { oninput: (e) => {
    if (e.target.name === 'cat') picked = true;
    if (e.target.name === 'title' && !picked) form.cat.value = guess(e.target.value);
    paint();
  }, onsubmit: (e) => {
    e.preventDefault();
    const v = read();
    if (!v.amount || parseAmount(form.amount.value) <= 0) return form.amount.focus();
    if (!v.title) return $('#c1').focus();
    store('tp-devise', v.currency);
    if (c.id && v.amount > 0) follow(c, v, keptChf(v, old));
    keep({ id: c.id || newId(), ...v });
  } },
  choice('sens', [['paye', 'Dépense'], ['recu', 'Remboursement']], c.amount < 0 ? 'recu' : 'paye'),
  amountField(c.amount ? Math.abs(c.amount).toFixed(2) : ''),
  choice('currency', [['GBP', '£ GBP'], ['EUR', '€ EUR'], ['CHF', 'CHF']], c.currency || store('tp-devise') || 'GBP'),
  conv, exact,
  h('label', { for: 'c1' }, 'Intitulé'), h('input', { id: 'c1', name: 'title', required: true, maxlength: 120, autocomplete: 'off', value: c.title || '' }),
  cats,
  who_, choice('payer', PAIR.map((x) => [x, NAMES[x]]), c.payer || me.who),
  h('p', { class: 'lbl' }, 'Pour'), choice('split', [['both', 'Les deux'], ...PAIR.map((x) => [x, NAMES[x]])], c.split || 'both'),
  owed, dayField(c),
  h('button', { class: 'primary' }, 'Enregistrer'));
  sheet(c.id ? c.title : 'Nouvelle dépense', form, erase(c));
  paint();
  if (!c.id) form.amount.focus();
}
// Un versement solde les comptes entre les deux ; il ne compte pas dans le coût du voyage.
function transferForm(c) {
  sheet(c.id ? 'Règlement' : 'Régler', h('form', { onsubmit: (e) => {
    e.preventDefault();
    const amount = parseAmount(e.target.amount.value);
    if (amount > 0) keep({ id: c.id || newId(), title: 'Remboursement', cat: 'versement', amount, currency: 'CHF', payer: c.payer, split: c.split, day: e.target.day.value }); else e.target.amount.focus();
  } }, h('p', { class: 'flow' }, NAMES[c.payer], icon('next'), NAMES[c.split]), amountField(c.amount.toFixed(2)), h('p', { class: 'unit' }, 'CHF'), dayField(c), h('button', { class: 'primary' }, 'Enregistrer')), erase(c));
}
// Détail : d'où sort la part de chacun, puis le coût par catégorie.
function costSheet() {
  const list = costs(), real = list.filter((c) => !isTransfer(c)), { total } = shares(list, 'owner'), duo = PAIR, of = Object.fromEntries(duo.map((w) => [w, sharesOf(list, w)]));
  const by = CATS.map((k) => [k, real.filter((c) => catOf(c) === k).reduce((n, c) => n + cents(c.chf), 0) / 100]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const line = (label, get, cls) => h('tr', { class: cls }, h('th', { scope: 'row' }, label), duo.map((w) => h('td', {}, chf(get(of[w])))));
  const sent = list.some(isTransfer), fx = me.fx;
  sheet(`Total ${chf(total)} CHF`,
    h('table', { class: 'sums' }, h('thead', {}, h('tr', {}, h('td', {}, 'CHF'), duo.map((w) => h('th', { scope: 'col' }, NAMES[w])))), h('tbody', {},
      line('Moitié du commun', (x) => x.half), line('Pour soi', (x) => x.alone), line('Part', (x) => x.mine, 'eq'),
      line('A payé', (x) => x.paid), sent && line('A versé', (x) => x.sent - x.got))),
    h('h3', { class: 'group' }, 'Par catégorie'),
    h('ul', { class: 'split' }, by.map(([k, n]) => { const bar = h('i', {}); bar.style.width = `${Math.max(1.5, (100 * n) / Math.max(1, total))}%`; bar.style.background = CAT[k][2]; return h('li', {}, catBadge(k), h('div', {}, h('p', {}, h('b', {}, CAT[k][0]), h('span', {}, chf(n), h('small', {}, `${Math.round((100 * n) / Math.max(1, total))} %`))), h('div', { class: 'jauge' }, bar))); })),
    fx?.at && h('p', { class: 'note' }, `Aujourd’hui : 1 £ = ${fx.GBP.toFixed(4)} CHF · 1 € = ${fx.EUR.toFixed(4)} CHF`));
}
// ---- portefeuille : billets et dépenses au même endroit
const shared = () => tid === 'main' && !me.viewer && PAIR.length > 1;
const pocketSeg = () => shared() && h('div', { class: 'seg' }, [['docs', 'Billets'], ['costs', 'Dépenses']].map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'poche', checked: k === tab, onchange: () => go(k) }), h('span', {}, label))));
// Qui est qui : l'un en plein, l'autre en contour, partout pareil.
const chip = (w) => h('i', { class: `who ${w}`, 'aria-hidden': 'true' }, initial(w));
// Ce que l'on regarde dans la liste : une catégorie ou un jour, touché dans le graphique.
let loupe = null;
const toggle = (type, key) => { loupe = loupe?.type === type && loupe.key === key ? null : { type, key }; render(); };
const sumOf = (l) => l.reduce((n, c) => n + cents(c.chf), 0) / 100;
// Pour chacun : la barre est ce qu'il a payé, le trait ce qui lui revient. L'écart est le solde.
function duel(list, s) {
  const duo = ['owner', 'partner'], of = duo.map((w) => sharesOf(list, w)), done = of.map((x) => x.paid + x.sent - x.got), max = Math.max(1, ...done, ...of.map((x) => x.mine));
  return h('div', { class: 'duel' }, duo.map((w, n) => {
    const bar = h('i', {}), mark = h('u', {});
    bar.style.width = `${Math.max(0, (100 * done[n]) / max)}%`; mark.style.left = `${(100 * of[n].mine) / max}%`;
    return h('div', {}, chip(w), h('div', {}, h('p', {}, h('b', {}, NAMES[w]), h('span', {}, `a payé ${round(of[n].paid)}${of[n].sent > 0 ? ` · versé ${round(of[n].sent)}` : ''} · `, h('em', {}, `sa part ${round(of[n].mine)}`))), h('div', { class: 'track', role: 'img', 'aria-label': `${NAMES[w]} a payé ${chf(of[n].paid)} francs, sa part est de ${chf(of[n].mine)}` }, bar, mark)));
  }));
}
function spending(list) {
  const real = list.filter((c) => !isTransfer(c));
  if (!real.length) return false;
  const total = sumOf(real), cats = CATS.map((k) => [k, sumOf(real.filter((c) => catOf(c) === k))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const start = days()[0], before = real.filter((c) => c.day < start), trip = [...new Set([...days(), ...real.filter((c) => !(c.day < start)).map((c) => c.day)])].sort(), per = trip.map((d) => [d, real.filter((c) => c.day === d)]), max = Math.max(1, ...per.map(([, l]) => sumOf(l)));
  const on = (type, key) => (loupe?.type === type && loupe.key === key ? 'sel' : loupe?.type === type ? 'dim' : null);
  const paint = (el, k, size, prop) => { el.style.background = CAT[k][2]; el.style[prop] = size; return el; };
  const weekday = (d) => new Intl.DateTimeFormat('fr-CH', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)).replace('.', '');
  return h('div', { class: 'spend' },
    h('button', { class: 'spent', onclick: costSheet }, h('span', {}, 'Dépensé'), h('b', {}, `${chf(total)} CHF`), icon('next')),
    h('div', { class: 'stack', 'aria-hidden': 'true' }, cats.filter(([, n]) => n > 0).map(([k, n]) => paint(h('i', { onclick: () => toggle('cat', k) }), k, String(n), 'flexGrow'))),
    h('div', { class: 'keys' }, cats.map(([k, n]) => h('button', { class: on('cat', k), 'aria-pressed': String(on('cat', k) === 'sel'), onclick: () => toggle('cat', k) }, paint(h('i', {}), k, '10px', 'width'), h('span', {}, CAT[k][0]), h('b', {}, round(n))))),
    trip.length > 1 && h('div', { class: 'bars' }, per.map(([d, l]) => h('button', { class: [on('day', d), d === today() && 'now'].filter(Boolean).join(' ') || null, disabled: !l.length, 'aria-label': `${longDay(d)} : ${chf(sumOf(l))} francs`, onclick: () => toggle('day', d) },
      h('em', {}, l.length ? round(sumOf(l)) : ''),
      h('span', {}, CATS.map((k) => { const n = sumOf(l.filter((c) => catOf(c) === k)); return n > 0 && paint(h('i', { class: loupe?.type === 'cat' && loupe.key !== k ? 'dim' : null }), k, `${Math.max(3, (88 * n) / max)}px`, 'height'); })),
      h('small', {}, weekday(d), h('b', {}, String(Number(d.slice(8)))))))),
    before.length > 0 && h('button', { class: `before ${on('day', 'avant') || ''}`, onclick: () => toggle('day', 'avant') }, h('span', {}, 'Payé avant le départ'), h('b', {}, `${round(sumOf(before))} CHF`)));
}
function viewCosts() {
  const list = costs(), s = balance(), o = other(me.who), even = Math.abs(s) < 0.05;
  const debtor = s > 0 ? o : me.who, start = days()[0];
  const shown = !loupe ? list : list.filter((c) => !isTransfer(c) && (loupe.type === 'cat' ? catOf(c) === loupe.key : loupe.key === 'avant' ? c.day < start : c.day === loupe.key));
  const word = { 'plus-tard': 'À venir', avant: 'Avant le départ', [today()]: 'Aujourd’hui', [plus(today(), -1)]: 'Hier' };
  const name = (k) => word[k] || longDay(k);
  const who = (c) => (isRefund(c) ? `Remboursé à ${NAMES[c.payer]} ${forWho(c)}` : isTransfer(c) ? `${NAMES[c.payer]} → ${NAMES[c.split]}` : `Payé par ${NAMES[c.payer]} ${forWho(c)}`);
  return h('section', { class: 'panel' }, pocketSeg(), h('div', { class: 'hero card solde' },
    h('p', { class: 'count' }, h('span', {}, even ? (list.length ? 'Comptes à jour' : 'Solde') : `${NAMES[debtor]} doit à ${NAMES[other(debtor)]}`), h('b', { class: 'sum' }, chf(even ? 0 : Math.abs(s)), h('small', {}, 'CHF'))),
    list.length > 0 && duel(list, s),
    h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => costForm() }, icon('plus'), 'Ajouter'), !even && h('button', { class: 'line', onclick: () => transferForm({ amount: Math.abs(s), payer: debtor, split: other(debtor) }) }, 'Régler'))),
  spending(list),
  loupe && h('button', { class: 'clear', onclick: () => { loupe = null; render(); } }, h('span', {}, `${loupe.type === 'cat' ? CAT[loupe.key][0] : loupe.key === 'avant' ? 'Avant le départ' : longDay(loupe.key)} · ${chf(sumOf(shown))} CHF`), icon('close')),
  shown.length ? costGroups(shown, today(), start).map((g) => h('section', { class: 'cday-list' },
    h('h3', {}, h('span', {}, name(g.key)), g.list.length > 1 && g.sum > 0 && h('span', {}, `${chf(g.sum)} CHF`)),
    h('ul', { class: 'rows costs' }, g.list.map((c) => swipe(h('li', {}, h('button', { class: 'row', onclick: () => costView(c) }, h('span', { class: 'mark' }, catBadge(catOf(c)), chip(c.payer)),
      h('span', { class: 'txt' }, h('b', {}, isTransfer(c) ? 'Règlement' : c.title), h('small', {}, [who(c), backText(c, list), g.key.length !== 10 && `${c.day.slice(8)}.${c.day.slice(5, 7)}`, c.wait && 'à envoyer'].filter(Boolean).join(' · '))),
      h('span', { class: isRefund(c) ? 'money back_' : allBack(c, list) ? 'money gone_' : 'money' }, h('b', {}, signed(c)), c.currency !== 'CHF' && h('small', {}, `${isRefund(c) ? '+' : ''}${chf(Math.abs(c.chf))} CHF`)))), null, [canBack(c, list) && { icon: 'swap', label: 'Remboursé', run: () => refundForm(c) }, { icon: 'close', label: 'Supprimer', danger: true, run: () => drop(c) }].filter(Boolean)))))) : h('p', { class: 'empty' }, 'Aucune dépense.'));
}

// ---- accueil : ses voyages, et ceux que l'on partage avec lui
async function openTrip(id, t = 'day') {
  if (id !== tid) {
    tid = id; store('tp-voyage', id); day = null; focus = null;
    const saved = await caches?.match(`/api/${withTrip('me')}`).catch(() => null);
    home = false; tab = t;
    if (saved) use(await saved.json()); else main.replaceChildren(h('p', { class: 'empty', role: 'status' }, 'Chargement…'));
    try { await load(); } catch (e) { if (!saved) { home = true; alert(e.message); } }
    refreshLive();
  } else { home = false; tab = t; }
  render();
}
const span_ = (a, b) => { const f = (d, o) => new Intl.DateTimeFormat('fr-CH', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)); return !a ? 'Sans date' : a === b ? f(a, { weekday: 'long', day: 'numeric', month: 'long' }) : `${f(a, a.slice(0, 7) === b.slice(0, 7) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} au ${f(b, { day: 'numeric', month: 'long' })}`; };
const tripName = (x) => x?.title || (x?.id === 'main' ? `Voyage de ${both()}` : 'Voyage');
// Qui en est : une pastille par personne.
const faces = (x) => { const all = [...(x.owners || []), ...Object.keys(x.members || {})]; return all.length > 1 && h('span', { class: 'faces', 'aria-label': all.map((w) => NAMES[w] || x.by).join(', ') }, all.slice(0, 4).map((w) => h('i', { 'aria-hidden': 'true' }, (NAMES[w] || x.by || '?').slice(0, 1).toUpperCase()))); };
const opened_ = new Set();
function viewHome() {
  $('#days').hidden = true; $('#mapview').hidden = true; main.hidden = false; bar({ person: true });
  $('#hello').replaceChildren('Mes voyages');
  document.documentElement.style.setProperty('--c', hue('ink')); $('meta[name=theme-color]').content = hue('ink');
  drawn = '';
  const list = me.trips || [], t = today(), when = (x) => (!x.stop || x.start > t ? 'next' : x.stop < t ? 'past' : 'now');
  const sorted_ = (w, dir_) => list.filter((x) => when(x) === w).sort((a, b) => dir_ * (a.start || '9').localeCompare(b.start || '9'));
  const about = (x) => [span_(x.start, x.stop), x.role !== 'edit' && `par ${x.by}`].filter(Boolean).join(' · ');
  const more_ = (x) => !me.guest && h('button', { class: 'dots', 'aria-label': `Gérer : ${tripName(x)}`, onclick: () => manage(x.id) }, icon('more'));
  const card = (x) => h('li', {}, h('button', { class: 'row', onclick: () => openTrip(x.id) }, h('span', { class: 'txt' }, h('b', {}, tripName(x)), h('small', {}, about(x))), me.guest && icon('next')), more_(x));
  // Le voyage en cours tient sur deux lignes ; on le déplie pour le reste.
  const live_ = (x) => {
    const total = Math.round((Date.parse(x.stop) - Date.parse(x.start)) / 864e5) + 1, n = Math.round((Date.parse(t) - Date.parse(x.start)) / 864e5) + 1;
    const next = x.id === tid && nextItem();
    const box = h('details', { class: 'trip', open: opened_.has(x.id), ontoggle: () => (box.open ? opened_.add(x.id) : opened_.delete(x.id)) },
      h('summary', {}, h('span', { class: 'txt' }, h('small', {}, total > 1 ? `En cours, jour ${n} sur ${total}` : 'Aujourd’hui'), h('b', {}, tripName(x))), icon('next')),
      h('div', { class: 'inside' }, h('p', {}, about(x)), faces(x),
        next && h('p', { class: 'upnext' }, icon(kind(next)), h('span', {}, h('small', {}, next.day === t ? (new Date(next.start) <= Date.now() ? `En route depuis ${hm(next.start)}` : `À ${hm(next.start)}`) : `${dayName(next.day)}, ${hm(next.start)}`), split(next)[0])),
        h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => openTrip(x.id) }, 'Ouvrir'), !me.guest && h('button', { class: 'line', onclick: () => manage(x.id) }, 'Gérer'))));
    return box;
  };
  const now = sorted_('now', 1), soon = sorted_('next', 1), past = sorted_('past', -1), rows = (l) => h('ul', { class: 'rows trips' }, l.map(card));
  main.replaceChildren(
    h('section', { class: 'hero ask-go' }, h('div', { class: 'fields' }, h('button', { class: 'field', onclick: () => { go('go'); pick('to'); } }, icon('find'), h('span', {}, 'Où vas-tu ?')))),
    h('section', { class: 'panel home' }, ...[...now.map(live_),
      soon.length > 0 && h('section', {}, h('h3', {}, 'À venir'), rows(soon)),
      past.length > 0 && h('details', { class: 'earlier', open: opened_.has('past'), ontoggle: (e) => (e.target.open ? opened_.add('past') : opened_.delete('past')) }, h('summary', {}, h('span', {}, 'Voyages passés'), h('small', {}, past.length), icon('next')), rows(past)),
      !list.length && h('p', { class: 'empty' }, 'Aucun voyage pour l’instant.'),
      me.guest ? h('button', { class: 'ask add', onclick: unlockForm }, icon('plus'), h('span', {}, 'Entrer mon code pour créer mes voyages'), icon('next')) : h('button', { class: 'ask add', onclick: () => newTrip() }, icon('plus'), h('span', {}, 'Nouveau voyage'))].filter(Boolean)));
}
// Barre du haut : retour à gauche ; à droite, ajouter et calendrier. Ce qui concerne tout le voyage est dans Bilan.
function bar({ add, person, more }) {
  $('#add').hidden = !add; $('#menu').hidden = !person && !more;
  $('#menu').replaceChildren(icon(person ? 'person' : 'more')); $('#menu').setAttribute('aria-label', person ? 'Mon compte' : 'Gérer le voyage');
}
// ---- gérer un voyage : son nom, qui en est, et ce que chacun peut y faire
const LEVELS = [['', 'Aucun accès'], ['read', 'Peut voir'], ['add', 'Peut ajouter']];
async function manage(id) {
  const x = (me.trips || []).find((y) => y.id === id); if (!x) return;
  if (x.role !== 'edit') return sheet(tripName(x), h('ul', { class: 'people' }, x.owners.map((w) => h('li', {}, h('span', {}, NAMES[w] || x.by), h('small', {}, 'Organise'))), h('li', {}, h('span', {}, 'Toi'), h('small', {}, x.role === 'add' ? 'Peut ajouter' : 'Peut voir'))),
    h('div', { class: 'menu' }, h('button', { class: 'danger', onclick: async () => { if (!confirm(`Quitter « ${tripName(x)} » ? Il faudra une nouvelle invitation pour y revenir.`)) return; try { await api(`trips/${id}/leave`, { method: 'POST' }, 'main'); await leaveTrip(id); } catch (e) { alert(e.message); } } }, 'Quitter ce voyage')));
  const others = Object.keys(NAMES).filter((w) => !x.owners.includes(w)), boss = PAIR.includes(me.who);
  const save = h('button', { class: 'primary', hidden: true }, 'Renommer');
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault(); save.disabled = true;
    try { await post(`trips/${id}`, { title: form.title.value }, 'PATCH', 'main'); await load(); save.hidden = true; toast('Enregistré'); } catch (err) { alert(err.message); }
    save.disabled = false;
  } }, h('label', { for: 't2' }, 'Nom du voyage'), h('input', { id: 't2', name: 'title', required: true, maxlength: 80, autocomplete: 'off', value: tripName(x), oninput: (e) => { save.hidden = e.target.value.trim() === tripName(x); } }), save);
  const rights = (w) => h('div', { class: 'rights' }, h('p', {}, NAMES[w]), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': NAMES[w] }, [['', 'Rien'], ['read', 'Voit'], ['add', 'Ajoute']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: `m-${w}`, value: v, checked: v === (x.members?.[w] || ''), onchange: async () => { try { await setLevel(id, w, v); toast('Enregistré'); } catch (e) { alert(e.message); manage(id); } } }), h('span', {}, t)))));
  sheet('Gérer le voyage', form,
    h('h3', { class: 'group' }, 'Organisent'), h('ul', { class: 'people' }, x.owners.map((w) => h('li', {}, h('span', {}, NAMES[w], w === me.who && ' (toi)')))),
    others.length > 0 && [h('h3', { class: 'group' }, 'Invités'), others.map(rights), h('p', { class: 'note' }, 'Ni billets, ni codes, ni dépenses pour les invités.')],
    h('div', { class: 'menu' },
      boss && act('person', 'Inviter, codes et appareils', { onclick: people }),
      id === 'main' ? h('button', { class: 'danger', onclick: wipe }, 'Supprimer le voyage') : h('button', { class: 'danger', onclick: async () => { if (!confirm(`Supprimer « ${tripName(x)} » et ses billets ?`)) return; try { await api(`trips/${id}`, { method: 'DELETE' }, 'main'); await leaveTrip(id); } catch (e) { alert(e.message); } } }, 'Supprimer le voyage')));
}
async function leaveTrip(id) {
  await (await caches.open(DATA)).delete(`/api/me${id === 'main' ? '' : `?t=${id}`}`);
  back(); tid = 'main'; store('tp-voyage', 'main'); home = true; await load();
}
const seenText = (t) => { if (!t) return 'Pas encore venu'; const d = Math.floor((Date.now() - t) / 864e5); return d < 1 ? 'Vu aujourd’hui' : d < 2 ? 'Vu hier' : `Vu il y a ${d} jours`; };
// Ses propres appareils connectés.
async function devicesSheet() {
  const show = wait('Mes appareils');
  try {
    const list = await api('sessions', {}, 'main'), cut_ = async (path) => { try { await api(path, { method: 'DELETE' }, 'main'); devicesSheet(); } catch (e) { alert(e.message); } };
    show(h('div', { class: 'menu' }, list.map((d) => h(d.here ? 'div' : 'button', { ...(d.here ? {} : { onclick: () => confirm(`Déconnecter « ${d.name || 'Appareil'} » ?`) && cut_(`sessions/${d.id}`) }) }, icon('phone'), h('span', {}, d.name || 'Appareil', h('small', { class: 'sub' }, d.here ? 'Cet appareil' : d.seen ? seenText(d.seen) : 'Connecté avant le suivi')), !d.here && h('small', {}, 'Déconnecter')))),
      list.length > 1 && h('div', { class: 'acts' }, h('button', { class: 'line', onclick: () => confirm('Déconnecter tous les autres appareils ?') && cut_('sessions') }, 'Déconnecter les autres')));
  } catch (e) { show(h('p', { class: 'said warn' }, e.message)); }
}
function newTrip(then, title = '') {
  sheet('Nouveau voyage', h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('.primary'); b.disabled = true;
    try { const { id } = await post('trips', { title: e.target.title.value }); if (then) await then(id); else { back(); await openTrip(id); } } catch (err) { alert(err.message); b.disabled = false; }
  } }, h('label', { for: 't1' }, 'Nom'), h('input', { id: 't1', name: 'title', required: true, maxlength: 80, autocomplete: 'off', value: title, placeholder: 'Berlin' }), h('button', { class: 'primary' }, 'Créer')));
}
function unlockForm() {
  sheet('Entrer mon code', h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { await post('unlock', { code: e.target.code.value }); back(); home = true; await load(); } catch (err) { alert(err.message); }
  } }, h('label', { for: 'u1' }, 'Code reçu'), h('input', { id: 'u1', name: 'code', class: 'codein', autocapitalize: 'characters', autocomplete: 'one-time-code', autocorrect: 'off', spellcheck: 'false', maxlength: 40, required: true, placeholder: 'XXXX-XXXX-XXXX' }), h('button', { class: 'primary' }, 'Valider')));
}
// Ajoute un trajet au bon voyage : celui qui est ouvert, un autre, ou un nouveau.
// « quiet » : on reste dans la liste, un message confirme.
function addTo(item, title, quiet) {
  const mine = (me.trips || []).filter((x) => x.role !== 'read' && (!x.stop || x.stop >= today()));
  const put = async (id) => {
    const cur = id === tid ? me.trip : (await api('me', {}, id)).trip;
    await post('trip', { checklist: [], ...cur, items: unique([...(cur?.items || []), item]) }, 'PUT', id);
    const seen = async () => { await openTrip(id); day = item.day; await load().catch(() => {}); render(); };
    if (!quiet) { back(); return seen(); }
    if (stack.length) back(); await load().catch(() => {}); if (!stack.length) render();
    toast(`Ajouté au ${dayShort(item.day)}`, 'Voir', seen);
  };
  const run = (id) => put(id).catch((e) => alert(e.message));
  if (!mine.length) return newTrip(put, title);
  if (mine.length === 1 && mine[0].id === tid) return run(tid);
  sheet('Ajouter à', h('div', { class: 'menu' }, mine.map((x) => h('button', { onclick: () => run(x.id) }, icon('train'), h('span', {}, tripName(x)), h('small', {}, x.start ? span_(x.start, x.stop) : ''))), h('button', { onclick: () => newTrip(put, title) }, icon('plus'), h('span', {}, 'Nouveau voyage'))));
}

// ---- billet rangé dans une autre app. CFF, DB, SNCF et BVG publient un lien qui ouvre leur app, ou leur site si elle n'est pas installée.
const APPS = { sbb: ['CFF', 'https://app.sbbmobile.ch/ticketlist'], db: ['DB Navigator', 'https://www.bahn.de/app/ticket'], bvg: ['BVG', 'https://www.bvg.de/de/Tickets/Mobil'], sncf: ['SNCF Connect', 'https://www.sncf-connect.com/app/trips'], autre: ['Autre app', 'shortcuts://run-shortcut?name=Billet'] };
const appLink = (k) => h('a', { class: 'btn primary', href: APPS[k][1], ...(APPS[k][1].startsWith('https') ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, icon('ticket'), k === 'autre' ? 'Billet' : `Billet ${APPS[k][0]}`);
const patchItem = (i, change) => saveTrip({ ...me.trip, items: me.trip.items.map((x) => (x.id === i.id ? { ...x, ...change } : x)) });
// Les trains d'une étape, même quand elle n'est qu'une option notée à la main.
const legsOf = (i) => (i.legs?.some((l) => l.mode === 'train') ? i.legs : i.ride ? [i.ride] : i.type === 'train' ? [{ mode: 'train', from: i.from, to: i.to, start: i.start, operator: split(i)[1] || '', line: '', a: i.path?.[0], b: i.path?.at(-1), ...(i.live?.type === 'uk' ? { crs: i.live.from, crsTo: i.live.to } : {}) }] : []);
// L'app de la compagnie de ce train, et elle seule.
function appsFor(legs) {
  const text = legs.map((l) => `${l.operator || ''} ${l.line || ''}`).join(' '), ch = legs.some((l) => l.ch || l.uic) || /sbb|cff/i.test(text);
  return [ch && 'sbb', legs.some(isGerman) || /db regio|deutsche bahn/i.test(text) ? 'db' : null, /bvg|s-bahn berlin/i.test(text) && 'bvg', /sncf|tgv|ouigo|\bter\b/i.test(text) && !/lyria/i.test(text) && 'sncf'].filter(Boolean);
}
function ticketWhere(i) {
  const legs = legsOf(i), mine = appsFor(legs);
  sheet('Billet', buyRows(legs) || h('div', { class: 'menu' }, act('find', 'Chercher un train', { onclick: () => { back(); search.when = i.start ? i.start.slice(0, 16) : ''; search.to = null; search.list = null; search.error = ''; go('go'); } })),
    h('h3', { class: 'buyh' }, 'J’ai déjà mon billet'), h('div', { class: 'menu' },
      !me.viewer && h('button', { onclick: () => ticketForm(i.id) }, icon('ticket'), h('span', {}, 'Ajouter un PDF ou une image'), icon('next')),
      mine.map((k) => h('button', { onclick: () => patchItem(i, { app: k }) }, icon('out'), h('span', {}, `Il est dans l’app ${APPS[k][0]}`), i.app === k && icon('ok'))),
      h('button', { onclick: () => sheet('Ouvrir une autre app', h('ol', { class: 'steps' }, h('li', {}, 'Touche « Créer le raccourci ».'), h('li', {}, 'Cherche l’action « Ouvrir l’app » et choisis celle de ton billet.'), h('li', {}, 'Renomme le raccourci : Billet.')), h('div', { class: 'acts' }, h('a', { class: 'btn line', href: 'shortcuts://create-shortcut' }, 'Créer le raccourci'), h('button', { class: 'primary', onclick: () => patchItem(i, { app: 'autre' }) }, 'C’est fait'))) }, icon('out'), h('span', {}, 'Il est dans une autre app'), icon('next')),
      i.app && h('button', { class: 'danger', onclick: () => patchItem(i, { app: null }) }, 'Retirer le lien')));
}
// Sa place, et celle de l'autre quand on voyage à deux : un seul réserve souvent pour les deux.
function seatForm(i) {
  const eurostar = /eurostar/i.test(i.title);
  const all = tid === 'main' && PAIR.length > 1 && PAIR.includes(me.who) ? [me.who, other(me.who)] : [me.who];
  sheet('Voiture et place', h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const seats = { ...i.seats };
    for (const w of all) { const c = e.target[`coach-${w}`].value.trim(), n = e.target[`seat-${w}`].value.trim(); seats[w] = c || n ? { coach: c, seat: n } : undefined; }
    if (!(await patchItem(i, { seats, ...(eurostar && { rame: e.target.rame.value || undefined }) }))) return;
    const now = items().find((x) => x.id === i.id);
    if (now) details(now);
  } }, h('label', { for: 'p0' }, 'Colle la confirmation, ou remplis dessous'), h('textarea', { id: 'p0', rows: 2, placeholder: 'Coach C, Seat 24', autocomplete: 'off', oninput: (e) => { const f = e.target.form; readSeats(e.target.value).slice(0, all.length).forEach((s, n) => { f[`coach-${all[n]}`].value = s.coach; f[`seat-${all[n]}`].value = s.seat; }); } }), all.map((w) => { const s = i.seats?.[w] || {}, who = all.length > 1 ? `, ${NAMES[w]}` : ''; return h('div', { class: 'two' }, h('div', {}, h('label', { for: `p1-${w}` }, `Voiture${who}`), h('input', { id: `p1-${w}`, name: `coach-${w}`, maxlength: 6, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', value: s.coach || '' })), h('div', {}, h('label', { for: `p2-${w}` }, `Place${who}`), h('input', { id: `p2-${w}`, name: `seat-${w}`, maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', value: s.seat || '' }))); }), eurostar && [h('label', { for: 'p-rame' }, 'Rame'), h('select', { id: 'p-rame', name: 'rame' }, h('option', { value: '' }, 'e320 · 16 voitures, 1re aux deux bouts'), h('option', { value: 'e300', selected: i.rame === 'e300' }, 'e300 · 18 voitures, 1re au milieu'))], h('button', { class: 'primary' }, 'Enregistrer')));
}
// ---- réserver une place : la même porte pour toutes les compagnies, dès que le train est à venir et sans place.
const seatCls = () => (store('tp-cl') === 'first' ? 'first' : 'second');
const hasSeat = (i, n) => (ridesOf(i).length === 1 && seatOf(i)) || (i.res || []).some((r) => r.role === 'seat' && !r.off && (r.leg || 0) === n);
const bookable = (i) => (i.type !== 'train' || me.viewer || i.pass === false || !(me.trip?.pass?.days || needsPass(i)) || docsFor(i).length ? [] : ridesOf(i).map((l, n) => ({ l: l.operator ? l : { ...l, operator: split(i)[1] || '' }, n }))
  .map((x) => ({ ...x, rule: seatRule(x.l) })).filter((x) => x.rule?.by && Date.parse(x.l.start) > Date.now() && !hasSeat(i, x.n)));
const seatSay = (rule) => { const p = seatPrice(rule, seatCls()); return [{ must: 'Obligatoire', opt: 'Facultatif', ask: 'Selon le train' }[rule.need], p && `${p === 'Gratuit' ? 'gratuit' : p} avec un pass`].filter(Boolean).join(', '); };
const seatDoor = (i, cls) => { const all = bookable(i); return all.map((x) => h('button', { class: cls, onclick: () => bookSeat(i, x.n) }, icon('coach'), h('span', {}, h('b', {}, all.length > 1 || ridesOf(i).length > 1 ? `Place ${short(x.l.from)} → ${short(x.l.to)}` : 'Réserver une place'), h('small', { class: 'sub' }, seatSay(x.rule))), icon('next'))); };
function bookSeat(i, n) {
  const l = ridesOf(i)[n], rule = seatRule(l.operator ? l : { ...l, operator: split(i)[1] || '' }), { by } = rule, cls = seatCls();
  const mine = () => (ridesOf(i).length === 1 ? seatForm(i) : resForm(i, 'seat', n));
  sheet('Réserver une place',
    h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Classe' }, [['second', '2e classe'], ['first', '1re classe']].map(([k, label]) => h('label', {}, h('input', { type: 'radio', name: 'cls', checked: k === cls, onchange: () => { store('tp-cl', k); bookSeat(i, n); } }), h('span', {}, label)))),
    h('p', { class: 'eco' }, h('b', { class: 'best' }, seatPrice(rule, cls) || 'Prix selon le train'), h('span', {}, { must: 'Obligatoire, même avec un pass.', opt: 'Facultative. Sans place, tu t’assieds où c’est libre.', ask: 'Obligatoire dans certains trains seulement.' }[rule.need], by.key === 'pass' && rule.price ? ' Par personne.' : '')),
    h('div', { class: 'menu' }, copyRow('De', short(l.from)), copyRow('À', short(l.to)), h('div', {}, h('small', { class: 'lab' }, 'Train'), h('span', { class: 'val' }, `${dayName(l.start.slice(0, 10))}, ${hm(l.start)}`))),
    h('ol', { class: 'steps' }, by.steps.map((s) => h('li', {}, s.replace('{cls}', cls === 'first' ? '1re classe' : '2e classe')))),
    by.note && h('p', { class: 'note' }, by.note),
    h('div', { class: 'acts' }, by.url && h('a', { class: 'btn primary', href: by.url, target: '_blank', rel: 'noopener noreferrer' }, icon('out'), `Ouvrir ${by.name}`), h('button', { class: by.url ? 'line' : 'primary', onclick: mine }, 'J’ai ma place')));
}

// ---- places réservées chez ČD (chemins de fer tchèques) pour les trains allemands, et place de secours dans le train suivant
const CD = { buy: 'https://www.cd.cz/en/', cancel: 'https://www.cd.cz/en/eshop/vraceni-a-vymena/' };
const hhmm = (ms) => new Intl.DateTimeFormat('fr-CH', { hour: '2-digit', minute: '2-digit' }).format(ms);
const ridesOf = (i) => { const r = (i.legs || []).filter((l) => l.mode === 'train'); return r.length ? r : [{ from: i.from, to: i.to, start: i.start, stop: i.stop, line: split(i)[1] || '', a: i.path?.[0], b: i.path?.at(-1) }]; };
function resRows(i) {
  const list = i.res || [];
  return [list.map((r) => {
    const s = resState(i, r, good(i), Date.now()), state = r.off ? 'annulée' : r.free === false ? '' : !s.open ? 'délai passé' : r.role === 'backup' ? (s.off || s.missed ? 'à garder' : s.gone ? `à annuler avant ${hhmm(s.limit)}` : `annulable jusqu’à ${hhmm(s.limit)}`) : `annulable jusqu’à ${hhmm(s.limit)}`;
    return h('button', { class: r.off ? 'off-res' : null, onclick: () => resSheet(i, r) }, icon(r.role === 'backup' ? 'swap' : 'coach'), h('span', {}, `${r.role === 'backup' ? 'Secours' : 'Place'} · ${r.train} ${hm(r.start)}`, h('small', { class: 'sub' }, [r.coach && `Voiture ${r.coach}, place ${r.seat}`, state].filter(Boolean).join(' · '))), icon('next'));
  }), (i.custom || list.length > 0) && act('plus', 'Réservation de place', { onclick: () => resForm(i) })];
}
const setRes = (i, r, gone) => patchItem(i, { res: [...(i.res || []).filter((x) => x.id !== r.id), ...(gone ? [] : [r])].sort((a, b) => a.start.localeCompare(b.start)) });
function resSheet(i, r) {
  const s = resState(i, r, good(i), Date.now());
  sheet(`${r.train} de ${hm(r.start)}`, r.free !== false && h('p', { class: 'said' }, h('b', {}, r.off ? 'Annulée.' : s.open ? `Remboursée en entier jusqu’à ${hhmm(s.limit)}.` : 'Le délai d’annulation est passé.'), r.role === 'backup' && !r.off && s.open && (s.off || s.missed ? ' Garde-la : ton train principal est compromis.' : s.gone ? ' Ton train est parti : si tu es à bord, tu peux l’annuler.' : ' Attends que ton train soit parti pour l’annuler.')),
    h('div', { class: 'menu' }, r.coach && copyRow('Voiture', r.coach), r.seat && copyRow('Place', r.seat), r.code && copyRow('Code', r.code)),
    r.free !== false && !r.off && s.open && h('div', { class: 'acts' }, h('a', { class: 'btn primary', href: CD.cancel, target: '_blank', rel: 'noopener noreferrer' }, icon('out'), 'Annuler chez ČD'), h('button', { class: 'line', onclick: () => setRes(i, { ...r, off: true }) }, 'C’est annulé')),
    r.free !== false && !r.off && s.open && h('p', { class: 'note gap' }, 'ČD demande le code de transaction et ton e-mail.'),
    h('div', { class: 'menu' }, r.off && h('button', { onclick: () => setRes(i, { ...r, off: false }) }, 'Elle est encore valable'), h('button', { class: 'danger', onclick: () => setRes(i, r, true) }, 'Retirer de la liste')));
}
// Sans choix, le plus long des trains : c'est lui qu'on réserve, pas le S-Bahn.
function resForm(i, role = 'seat', leg = null, pre = {}) {
  const rides = ridesOf(i), long = (x) => new Date(x.stop) - new Date(x.start);
  leg ??= rides.reduce((b, x, n) => (long(x) > long(rides[b]) ? n : b), 0);
  const l = rides[leg], next = h('div', { class: 'menu' });
  const again = (r, n) => resForm(i, r, n);
  // Secours : les trains directs suivants, pour ne pas taper l'heure à la main.
  if (role === 'backup' && l.a && l.b && !pre.start) {
    next.append(h('p', { class: 'note' }, 'Trains suivants…'));
    const at = (p) => p.slice(0, 2).map((x) => x.toFixed(5)).join();
    api(`routes?${new URLSearchParams({ from: at(l.a), to: at(l.b), time: new Date(+new Date(l.start) + 2 * MIN).toISOString(), coach: '0' })}`).then((rs) => {
      const list = rs.map((r) => r.legs.filter((x) => x.mode !== 'walk')).filter((x) => x.length === 1 && x[0].mode === 'train' && new Date(x[0].start) > new Date(l.start)).map((x) => x[0]).slice(0, 4);
      next.replaceChildren(...(list.length ? list.map((x) => h('button', { type: 'button', onclick: () => resForm(i, 'backup', leg, { train: x.line, start: x.start }) }, icon('train'), h('span', {}, `${hm(x.start)} ${x.line}`), h('small', {}, `arrivée ${hm(x.stop)}`))) : [h('p', { class: 'note' }, 'Aucun train direct trouvé. Saisis-le ci-dessous.')]));
    }).catch(() => next.replaceChildren());
  }
  const start = pre.start || (role === 'seat' ? l.start : '');
  sheet('Réservation de place', h('form', { onsubmit: (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setRes(i, { id: `r${Date.now().toString(36)}`, role, leg, ...(role === 'seat' && !isGerman(l) && { free: false }), train: f.train.trim(), start: `${f.start}${(pre.start || l.start).slice(16)}`, coach: f.coach.trim(), seat: f.seat.trim(), code: f.code.trim() });
  }, onchange: (e) => { if (e.target.name === 'role') again(e.target.value, leg); if (e.target.name === 'leg') again(role, Number(e.target.value)); } },
  choice('role', [['seat', 'Ma place'], ['backup', 'Secours']], role),
  rides.length > 1 && [h('label', { for: 'g1' }, role === 'seat' ? 'Train' : 'Si je rate'), h('select', { id: 'g1', name: 'leg' }, rides.map((x, n) => h('option', { value: n, selected: n === leg }, `${hm(x.start)} ${x.line} ${x.from} → ${x.to}`)))],
  role === 'backup' && !pre.start && next,
  h('div', { class: 'two' }, h('div', {}, h('label', { for: 'g2' }, 'Train réservé'), h('input', { id: 'g2', name: 'train', required: true, maxlength: 30, value: pre.train || (role === 'seat' ? l.line : '') })), h('div', {}, h('label', { for: 'g3' }, 'Départ prévu'), h('input', { id: 'g3', name: 'start', type: 'datetime-local', required: true, value: start.slice(0, 16) }))),
  h('div', { class: 'two' }, h('div', {}, h('label', { for: 'g4' }, 'Voiture'), h('input', { id: 'g4', name: 'coach', maxlength: 6, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off' })), h('div', {}, h('label', { for: 'g5' }, 'Place'), h('input', { id: 'g5', name: 'seat', maxlength: 8, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off' }))),
  h('label', { for: 'g6' }, 'Code de transaction'), h('input', { id: 'g6', name: 'code', maxlength: 40, autocomplete: 'off', autocapitalize: 'characters' }),
  h('button', { class: 'primary' }, 'Enregistrer')),
  isGerman(l) && h('div', { class: 'menu' }, h('button', { onclick: cdSheet }, icon('out'), h('span', {}, 'Pas encore réservé ?'), icon('next'))));
}

// ---- prix : un trajet à la fois, gardés sur l'appareil. « early » : le plein tarif, moins cher en s'y prenant tôt.
const prefs = () => ({ age: store('tp-age') || 'adult', half: store('tp-half') === '1' });
const priceKey = (b) => { const a = b.legs[0], z = b.legs.at(-1); return [a.crs || a.uic || a.a?.slice(0, 2).map((x) => x.toFixed(2)), z.crsTo || z.uicTo || z.b?.slice(0, 2).map((x) => x.toFixed(2)), a.operator, a.line, a.start.slice(0, 10)].join('|'); };
const priceBook = () => { try { return JSON.parse(store('tp-prix') || '{}'); } catch { return {}; } };
async function priceOf(b) {
  const a = b.legs[0], z = b.legs.at(-1), k = priceKey(b), old = priceBook()[k];
  if (!a.a || !z.b || (old && Date.now() - old.at < 864e5) || !navigator.onLine) return old || null;
  const at = (p) => p.slice(0, 2).map((x) => x.toFixed(4)).join();
  try {
    const d = { ...(await api(`fare?${new URLSearchParams({ a: at(a.a), b: at(z.b), day: a.start.slice(0, 10), time: a.start.slice(11, 16), op: a.operator || '', line: a.line || '', crs: a.crs || '', crsTo: z.crsTo || '', uic: a.uic || '', uicTo: z.uicTo || '' })}`)), at: Date.now() }, all = { ...priceBook(), [k]: d };
    store('tp-prix', JSON.stringify(Object.fromEntries(Object.entries(all).sort((x, y) => y[1].at - x[1].at).slice(0, 80))));
    return d;
  } catch { return old || null; }
}
const inChf = (x, cur, fx) => { const r = cur === 'CHF' ? 1 : fx?.[cur]; return x && r ? x.map((n) => n * r) : null; };
const round = (n) => chf(Math.round(n)).slice(0, -3);
const range = (x) => (!x ? '?' : Math.round(x[0]) === Math.round(x[1]) ? round(x[0]) : `${round(x[0])}–${round(x[1])}`);
const paid = (d) => { const p = d?.price; return p ? { ...p, ...(p.half && prefs().half ? p.half : {}) } : null; };
function priceText(d) {
  const p = paid(d); if (!p) return null;
  const say = (c) => { const x = inChf(p[c], p.cur, d.fx); return x && `${range(x)} CHF en ${c === 'first' ? '1re' : '2e'}`; };
  const both = p.back && inChf([p.back, p.back], p.cur, d.fx);
  return [say('second'), say('first'), both && `aller-retour dès ${range(both)} CHF`].filter(Boolean).join(', ');
}
const cdSheet = () => sheet('Réserver chez ČD', h('ol', { class: 'steps' }, h('li', {}, 'Cherche ton train sur le site tchèque ČD.'), h('li', {}, 'À côté du prix, choisis « Purchase reservations only ».'), h('li', {}, 'Indique voiture et place si tu veux les choisir.')), h('p', { class: 'note' }, 'Environ 3 € par train. Annulation gratuite jusqu’à 15 min avant le départ prévu.'), h('div', { class: 'acts' }, h('a', { class: 'btn primary', href: CD.buy, target: '_blank', rel: 'noopener noreferrer' }, icon('out'), 'Ouvrir cd.cz')));
const euro = (n) => `${n.toFixed(2).replace('.', ',')} €`;
function seatRow(legs) {
  const s = seatsGermany(legs); if (!s) return null;
  return h('button', { onclick: cdSheet }, icon('coach'), h('span', {}, s.n > 1 ? `Places dans ${s.n} trains allemands` : 'Place dans le train allemand', h('small', { class: 'sub' }, `Facultative. Environ ${Math.round(s.cd)} € chez ČD, ${euro(s.db)} à la DB`)), icon('next'));
}

// ---- pass ou billets : tout le voyage, dans les deux classes
const priced = () => items().filter((i) => i.type === 'train' && i.start).flatMap((i) => {
  const legs = legsOf(i);
  return toBuy(legs).map((b, n) => ({ i, n, b, day: b.start.slice(0, 10) }));
});
function rowOf(x, d) {
  const mine = x.i.fare?.[x.n], fx = { ...me.fx, ...d?.fx }, p = paid(d), legs = x.b.legs, one = (n) => (n == null ? null : inChf([n, n], mine.cur, fx)), ticket = { second: inChf(p?.second, p?.cur, fx), first: inChf(p?.first, p?.cur, fx) };
  // Pas de première dans ce train : on y voyage en seconde, au même prix.
  if (p && !ticket.first) { ticket.first = ticket.second; ticket.same = true; }
  if (mine?.second != null) { ticket.second = one(mine.second); if (mine.first == null && ticket.same) ticket.first = ticket.second; }
  if (mine?.first != null) ticket.first = one(mine.first);
  const fees = legs.filter((l) => l.mode === 'train').map(passFee), fee = Object.fromEntries(['second', 'first'].map((c) => [c, mine?.pass != null ? one(mine.pass) : fees.length && fees.every(Boolean) ? inChf(fees.reduce((s, f) => [s[0] + f[c][0], s[1] + f[c][1]], [0, 0]), 'EUR', fx) : null]));
  return { ...x, d, ticket, fee, early: !!p?.early && mine?.second == null, mine };
}
const passName = (p) => (p.days ? `${p.days} jours` : { c15: '15 jours de suite', c22: '22 jours de suite', c1: '1 mois', c2: '2 mois', c3: '3 mois' }[p.id]);
async function priceSheet() {
  const list = priced(), body = h('div', {}, h('p', { class: 'said' }, 'Recherche des prix…'));
  sheet('Pass', passSeg('price'), body);
  const found = [];
  // Deux à la fois : on ne bouscule pas des services gratuits.
  for (let k = 0; k < list.length; k += 2) found.push(...(await Promise.all(list.slice(k, k + 2).map((x) => priceOf(x.b)))));
  if (!body.isConnected) return;
  const paint = () => {
    const { age, half } = prefs(), rows = list.map((x, n) => rowOf({ ...x, i: items().find((y) => y.id === x.i.id) || x.i }, found[n])), r = { second: compare(rows, age, 'second'), first: compare(rows, age, 'first') };
    const v = verdict(r.second), p = r.second.pass;
    const [head, sub] = v.best === 'pass' ? ['Prends le pass', v.by ? `Environ ${round(v.by)} CHF de moins que les billets, en 2e.` : 'Même sans compter les prix inconnus.']
      : v.best === 'tickets' ? ['Prends les billets', v.by ? `Environ ${round(v.by)} CHF de moins que le pass, en 2e.` : 'Le pass ne fait rien gagner ici.']
        : v.over != null && !v.close ? [`Pass dès ${round(v.over)} CHF`, `Il gagne si ${v.missing > 1 ? `les ${v.missing} billets sans prix coûtent` : 'le billet sans prix coûte'} plus que ça.`]
          : v.close ? ['À peu près égal', `Le pass gagne si les billets dépassent ${round(v.over)} CHF.`] : ['Il manque des prix', 'Touche un train ci-dessous pour saisir son prix.'];
    const total = (o) => (!o || (o.missing && String(range(o.sum)) === '0') ? '–' : `${range(o.sum)}${o.missing ? ' + ?' : ''}`);
    const line = (label, pic, k) => h('tr', { class: v.best === k ? 'win' : null }, h('th', { scope: 'row' }, icon(pic), label), ['second', 'first'].map((c) => h('td', {}, total(r[c][k]))));
    const mix = p?.rest.length > 0 && p.rest.map((d) => `${d.slice(8)}.${d.slice(5, 7)}`).join(', ');
    body.replaceChildren(
      h('p', { class: 'eco' }, h('b', { class: 'best' }, head), h('span', {}, sub)),
      h('table', { class: 'versus' }, h('thead', {}, h('tr', {}, h('td', {}, 'CHF par personne'), h('th', { scope: 'col' }, '2e classe'), h('th', { scope: 'col' }, '1re classe'))), h('tbody', {}, line('Billets', 'ticket', 'tickets'), line('Pass', 'pass', 'pass'))),
      p ? h('p', { class: 'note' }, `Interrail ${passName(p.pass)}, ${round(p.price)} CHF en 2e, plus les réservations.${mix ? ` Billets à part le ${mix}.` : ''}`) : '',
      h('form', { class: 'prefs', onchange: (e) => { if (e.target.name === 'age') store('tp-age', e.target.value); else store('tp-half', e.target.checked ? '1' : '0'); paint(); } }, choice('age', [['youth', '12–27'], ['adult', '28–59'], ['senior', '60+']], age), h('label', { class: 'check' }, (() => { const c = h('input', { type: 'checkbox', name: 'half' }); c.checked = half; return c; })(), 'Demi-tarif suisse')),
      h('div', { class: 'menu fares' }, rows.map((x) => h('button', { onclick: () => fareForm(x) }, h('span', {}, `${short(x.b.from)} → ${short(x.b.to)}`, h('small', { class: 'sub' }, [x.mine?.second != null || x.mine?.first != null ? 'saisi' : x.d?.price ? `${x.d.price.src}${x.early ? ', plein tarif' : ''}` : 'prix à saisir', x.fee.second ? x.fee.second[1] > 0 && `pass + ${range(x.fee.second)}` : 'réservation avec pass inconnue'].filter(Boolean).join(' · '))), h('b', {}, range(x.ticket.second), h('small', {}, x.ticket.same && x.mine?.first == null ? '2e seule' : range(x.ticket.first))), icon('next')))),
      h('div', { class: 'menu' }, seatRow(list.flatMap((x) => x.b.legs))),
      h('p', { class: 'note small' }, `${rows.some((x) => x.early) ? 'Plein tarif : un billet pris tôt, pour un train précis, coûte souvent moins. ' : ''}Prix du pass : CFF. Dans ton pays, il vaut pour un trajet aller et un retour.`));
  };
  paint();
}
const short = (x) => String(x || '').replace(/ \(.*/, '');
function fareForm(x) {
  const m = x.mine || {}, p = x.d?.price, num = (f, k) => { const v = String(f[k]).trim(); return v ? parseAmount(v) : undefined; };
  const field = (id, name, label) => h('div', {}, h('label', { for: id }, label), h('input', { id, name, inputmode: 'decimal', maxlength: 9, autocomplete: 'off', value: m[name] ?? '' }));
  const url = p?.url || x.b.shop?.url;
  sheet(`${short(x.b.from)} → ${short(x.b.to)}`, p && h('p', { class: 'said' }, `${p.src} : ${priceText(x.d)}.`),
    url && h('div', { class: 'menu' }, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, icon('ticket'), h('span', {}, p?.url ? 'Tous les tarifs' : 'Voir le prix', h('small', { class: 'sub' }, p?.url ? 'BR Fares' : x.b.shop.name)), icon('out'))),
    !me.viewer && h('form', { onsubmit: async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target)), v = { second: num(f, 'second'), first: num(f, 'first'), pass: num(f, 'pass'), cur: f.cur };
      if ([v.second, v.first, v.pass].some((n) => n !== undefined && !(n >= 0 && n < 1e5))) return alert('Montant invalide');
      const i = items().find((y) => y.id === x.i.id) || x.i, fare = { ...i.fare, [x.n]: [v.second, v.first, v.pass].every((n) => n === undefined) ? undefined : v }, trip = { ...me.trip, items: me.trip.items.map((y) => (y.id === i.id ? { ...y, fare } : y)) };
      try { await post('trip', trip, 'PUT'); me.trip = trip; await load(); priceSheet(); } catch (err) { alert(err.message); }
    } }, h('div', { class: 'two' }, field('f1', 'second', 'Billet en 2e'), field('f2', 'first', 'Billet en 1re')), h('div', { class: 'two' }, field('f3', 'pass', 'Réservation avec pass'), h('div', {}, h('label', { for: 'f4' }, 'Monnaie'), h('select', { id: 'f4', name: 'cur' }, ['CHF', 'EUR', 'GBP'].map((c) => h('option', { value: c, selected: c === (m.cur || p?.cur || 'CHF') }, c))))), h('button', { class: 'primary' }, 'Enregistrer')));
}

// ---- départs autour de moi
let around = null;
async function loadAround() {
  if (!pos || !navigator.onLine || (around && Date.now() - around.at < MIN && vector(around.p, pos).km < 0.15)) return;
  const p = [...pos]; around = { ...(around || { list: null }), at: Date.now(), p };
  try { around.list = await api(`near?at=${p.map((x) => x.toFixed(5)).join()}`); } catch { around.list ||= []; }
  if (tab === 'go' && !home && !search.list && !stack.length) render();
}
function nearbyView() {
  loadAround();
  return around?.list?.length ? h('section', { class: 'cday-list near' }, h('h3', {}, h('span', {}, 'Autour de toi')), nearList(around.list, 10)) : null;
}
// Prochains départs, tous transports : la même liste près de soi et dans une gare.
function nearList(all, max = 24) {
  const wait_ = (x) => Math.max(0, Math.round((new Date(x.at) - Date.now()) / MIN)), soon_ = (x) => (wait_(x) > 59 ? span(wait_(x) * MIN) : `${wait_(x)} min`);
  const list = all.map((g) => ({ ...g, times: g.times.filter((x) => new Date(x.at) > Date.now() - 30000) })).filter((g) => g.times.length).slice(0, max);
  return list.length ? h('ul', { class: 'nlist' }, list.map((g) => h('li', {}, h('span', { class: 'chain' }, h('span', { class: g.mode }, modeIcon(g.mode), (g.line || MODE[g.mode] || '').slice(0, 9))), h('span', { class: 'txt' }, h('b', {}, g.to), h('small', {}, [g.stop, g.track && `quai ${g.track.replace(/^Pos\. /, '')}`].filter(Boolean).join(' · '))), h('span', { class: 'mins' }, h('b', { class: g.times[0].off ? 'warn' : null }, g.times[0].off ? 'supprimé' : soon_(g.times[0])), g.times[1] && h('small', {}, `puis ${wait_(g.times[1]) > 59 ? soon_(g.times[1]) : wait_(g.times[1])}`))))) : h('p', { class: 'said' }, 'Aucun départ annoncé.');
}

// ---- billets
function viewDocs() {
  const order = items(), at = (d) => { const i = order.find((q) => q.id === d.item); return i ? `${i.day} ${i.start ? hm(i.start) : '00:00'}` : '9'; };
  const list = [...me.docs].sort((a, b) => at(a).localeCompare(at(b)));
  return h('section', { class: 'panel' }, pocketSeg(),
    list.length ? h('ul', { class: 'rows' }, list.map((d) => {
      const i = order.find((x) => x.id === d.item), date = i && `${i.day.slice(8)}.${i.day.slice(5, 7)}`;
      return h('li', { class: i && endOf(i) < Date.now() ? 'done' : null },
        h('button', { class: 'row', onclick: () => openDoc(d) }, badge(i || { type: 'ticket', title: '' }), h('span', { class: 'txt' }, h('b', {}, date && d.title.startsWith(date) ? d.title.slice(6) : d.title), i?.start && h('small', {}, `${date} · ${hm(i.start)}`))),
        h('button', { class: 'dots', 'aria-label': `Options : ${d.title}`, onclick: () => docMenu(d) }, icon('more')));
    })) : h('p', { class: 'empty' }, 'Aucun billet.'),
    !me.viewer && h('button', { class: 'ask add', onclick: () => ticketForm() }, icon('plus'), h('span', {}, 'Ajouter un billet'), icon('next')));
}
const docMenu = (d) => sheet(d.title, h('div', { class: 'menu' }, h('button', { class: 'danger', onclick: async () => {
  if (!confirm(`Supprimer « ${d.title} » ?`)) return;
  try { await api(`docs/${d.id}`, { method: 'DELETE' }); back(); await load(); } catch (e) { alert(e.message); }
} }, 'Supprimer')));
function ticketForm(item = '') {
  const other = me.who === 'owner' ? 'partner' : 'owner';
  const opt = (v, t, on) => h('option', { value: v, selected: on }, t);
  sheet('Ajouter un billet', h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const b = e.target.querySelector('button'); b.disabled = true;
    try { await api('docs', { method: 'POST', body: new FormData(e.target) }); back(); await load(); } catch (err) { alert(err.message); b.disabled = false; }
  } },
  h('label', { class: 'drop' }, icon('ticket'), h('b', {}, 'Choisir un PDF ou une image'), h('input', { type: 'file', name: 'files', accept: 'application/pdf,image/png,image/jpeg,image/webp', required: true, multiple: true, onchange: (e) => { const f = e.target.files, n = e.target.form.title; if (!f.length) return; e.target.previousSibling.textContent = f.length > 1 ? `${f.length} fichiers` : f[0].name; if (!n.value) n.value = f[0].name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 120); } })),
  h('label', { for: 'f2' }, 'Nom'), h('input', { id: 'f2', name: 'title', required: true, maxlength: 120 }),
  h('label', { for: 'f3' }, 'Étape'), h('select', { id: 'f3', name: 'item' }, opt('', 'Aucune'), items().map((i) => opt(i.id, `${i.day.slice(8)}.${i.day.slice(5, 7)} ${i.title}`, i.id === item))),
  tid === 'main' && PAIR.length > 1 && [h('p', { class: 'lbl' }, 'Pour'), choice('owner', [[me.who, NAMES[me.who]], ['both', 'Les deux'], [other, NAMES[other]]], me.who)],
  h('button', { class: 'primary' }, 'Ajouter')));
}

// ---- étapes
async function saveTrip(trip) {
  try { await post('trip', trip, 'PUT'); back(); await load(); return true; } catch (e) { alert(e.message); }
}
function stepForm() {
  sheet('Ajouter une étape', h('form', { onsubmit: (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), at = (t) => `${f.day}T${t}`;
    // Fuseau : celui de l'endroit où l'on se trouve à ce moment du voyage.
    const zone = (t) => items().filter((i) => i.stop && i.type !== 'hotel' && i.stop.slice(0, 16) <= at(t)).sort((a, b) => new Date(a.stop) - new Date(b.stop)).at(-1)?.stop.slice(16) || items()[0]?.start?.slice(16) || '+01:00';
    const item = { id: `x${Date.now().toString(36)}`, by: me.who, custom: true, type: 'plan', day: f.day, title: f.title.trim(), info: f.info.trim() ? f.info.trim().split('\n') : [] };
    if (f.address.trim()) { item.address = f.address.trim(); item.info.unshift(item.address); }
    if (f.time) item.start = at(f.time) + zone(f.time);
    if (f.time && f.end > f.time) item.stop = at(f.end) + zone(f.time);
    saveTrip({ checklist: [], ...me.trip, items: [...(me.trip?.items || []), item] });
    day = f.day;
  } },
  h('label', { for: 's1' }, 'Titre'), h('input', { id: 's1', name: 'title', required: true, maxlength: 120 }),
  days().length > 1 ? [h('p', { class: 'lbl' }, 'Jour'), h('div', { class: 'daypick', role: 'radiogroup', 'aria-label': 'Jour' }, days().map((d) => h('label', {}, h('input', { type: 'radio', name: 'day', value: d, required: true, checked: d === (days().includes(day) ? day : current()) }), h('span', {}, new Intl.DateTimeFormat('fr-CH', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)).replace('.', ''), h('b', {}, String(Number(d.slice(8))))))))]
    : [h('label', { for: 's2' }, 'Date'), h('input', { id: 's2', name: 'day', type: 'date', required: true, value: day || today() })],
  h('div', { class: 'two' }, h('div', {}, h('label', { for: 's3' }, 'Début'), h('input', { id: 's3', name: 'time', type: 'time' })), h('div', {}, h('label', { for: 's4' }, 'Fin'), h('input', { id: 's4', name: 'end', type: 'time' }))),
  h('details', { class: 'extra' }, h('summary', {}, icon('plus'), 'Adresse et notes'), h('label', { for: 's5' }, 'Adresse'), h('input', { id: 's5', name: 'address', maxlength: 200 }), h('label', { for: 's6' }, 'Notes'), h('textarea', { id: 's6', name: 'info', rows: 2 })),
  h('button', { class: 'primary' }, 'Ajouter')));
}
const zipInput = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, onchange: async () => {
  const file = zipInput.files[0]; zipInput.value = '';
  if (!file) return;
  const said = h('p', { class: 'said', role: 'status' }, 'Lecture…');
  sheet('Import', said);
  try {
    const files = await unzip(file), read = async (n) => JSON.parse(await files.get(n).text());
    if (!files.has('_import/trip.json')) throw new Error('Ce zip ne vient pas du carnet.');
    await post('trip', await read('_import/trip.json'), 'PUT');
    const docs = await read('_import/docs.json');
    for (const [n, d] of docs.entries()) {
      said.textContent = `${n + 1}/${docs.length}`;
      const form = new FormData();
      for (const k of ['id', 'owner', 'item', 'title']) form.append(k, d[k] || '');
      for (const f of d.files) form.append('files', new File([files.get(f.path)], f.path.split('/').pop(), { type: f.type }));
      await api('docs', { method: 'POST', body: form });
    }
    back(); day = null; await load();
  } catch (e) { said.textContent = e.message; said.className = 'said warn'; }
} });
document.body.append(zipInput);
const pickZip = () => zipInput.click();

// ---- notifications
let subscribed = false;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function pushState() {
  if (me.guest) return 'none';
  if (!('PushManager' in window) || !('Notification' in window)) return /iPhone|iPad/.test(navigator.userAgent) && !installed() ? 'install' : 'none';
  return Notification.permission === 'denied' ? 'denied' : subscribed ? 'on' : 'ask';
}
async function register(test) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && !test) return;
  if (!sub) {
    const { key } = await api('push');
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
  }
  subscribed = true;
  await post('push', { ...sub.toJSON(), test });
}
async function enablePush() {
  if (pushState() === 'install') return alert('Sur iPhone : Partager, puis « Sur l’écran d’accueil ». Ouvre ensuite le carnet depuis son icône.');
  if (pushState() === 'denied') return alert('Notifications bloquées pour ce site dans les réglages du téléphone.');
  if ((await Notification.requestPermission()) !== 'granted') return render();
  try { await register(true); } catch (e) { alert(e.message); }
  render();
}

// ---- menu
const mapPoints = () => {
  const legs = items().filter((i) => i.path);
  const first = legs[0]?.path[0], last = legs.at(-1)?.path.at(-1);
  return [...legs.flatMap((i) => i.path).filter((p) => p !== first && p !== last), ...Object.values(me.geo || {}).filter((g) => g.lat).map((g) => [g.lat, g.lon])];
};
function passSetting() {
  if (store('tp-pass') === 'raccourci') { store('tp-pass', 'store'); return account(); }
  const done = (v) => () => { store('tp-pass', v); back(); render(); };
  sheet('Ouvrir Interrail directement', h('ol', { class: 'steps' }, h('li', {}, 'Touche « Créer le raccourci ».'), h('li', {}, 'Cherche l’action « Ouvrir l’app » et choisis Rail Planner.'), h('li', {}, 'Renomme le raccourci : Interrail.'), h('li', {}, 'Reviens ici et touche « C’est fait ».')),
    h('div', { class: 'acts' }, h('a', { class: 'btn line', href: 'shortcuts://create-shortcut' }, 'Créer le raccourci'), h('button', { class: 'primary', onclick: done('raccourci') }, 'C’est fait')),
    h('div', { class: 'menu' }, h('a', { href: 'https://apps.apple.com/app/id579547877', target: '_blank', rel: 'noopener noreferrer', onclick: done('store') }, h('span', {}, 'Passer par l’App Store'), icon('out'))));
}
// AGPL : chaque personne qui utilise l'app doit pouvoir en lire le code. Version modifiée : mettre ici l'adresse de la tienne.
const SOURCE = 'https://github.com/LeVraiGrandCedre/open-european-train-planner';
const sourceLink = () => h('p', { class: 'said note' }, `Version ${VERSION} · `, h('a', { href: SOURCE, target: '_blank', rel: 'noopener noreferrer' }, 'Code source'), ' (AGPL-3.0)');
async function account() {
  const boss = PAIR.includes(me.who), note = h('small', {}, { on: 'Activées', ask: 'Activer', install: 'Activer', denied: 'Bloquées', none: 'Indisponibles' }[pushState()]), out = h('button', { class: 'danger', onclick: logout }, 'Se déconnecter');
  if (me.guest) return sheet(me.name, h('p', { class: 'said' }, `Pour ajouter tes trajets, demande un code à ${NAMES[PAIR[0]]}.`), h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: unlockForm }, 'Entrer mon code')), h('div', { class: 'menu' }, out), sourceLink());
  sheet(me.name, h('div', { class: 'menu' },
    h('button', { onclick: () => { if (pushState() === 'on') register(true).catch((e) => alert(e.message)); else enablePush().then(() => { note.textContent = pushState() === 'on' ? 'Activées' : 'Activer'; }); } }, h('span', {}, 'Notifications'), note),
    h('button', { onclick: (e) => { store('tp-plans', apple() ? 'google' : 'apple'); e.currentTarget.querySelector('small').textContent = apple() ? 'Plans' : 'Google Maps'; } }, h('span', {}, 'Ouvrir les adresses avec'), h('small', {}, apple() ? 'Plans' : 'Google Maps')),
    /iPhone|iPad|Mac/.test(navigator.userAgent) && h('button', { onclick: passSetting }, h('span', {}, 'Ouvrir Interrail par'), h('small', {}, store('tp-pass') === 'raccourci' ? 'Raccourci' : 'App Store')),
    act('phone', 'Mes appareils', { onclick: devicesSheet }),
    act('key', 'Changer mon code', { onclick: () => newLink(me.who) })),
  boss && h('h3', { class: 'group' }, 'Administration'), boss && h('div', { class: 'menu' },
    act('person', 'Personnes et invitations', { onclick: people }),
    act('speed', 'Services de données', { onclick: servicesSheet }),
    act('plus', 'Importer un zip', { onclick: async () => { if (tid !== 'main') { back(); await openTrip('main'); } pickZip(); } })),
  h('div', { class: 'menu' }, out), sourceLink());
}
// Clés des sources de trains et limites d'appels : rarement utiles, donc à part.
function servicesSheet() {
  const rows = [['rtt', 'Realtime Trains'], ['nre', 'National Rail'], ['de', 'Deutsche Bahn'], ['se', 'Trafikverket']].map(([k, label]) => { const el = h('small', {}, '…'); api(k, {}, 'main').then(({ ok, set }) => { el.textContent = !set ? 'Sans clé' : ok ? '✓' : ok === false ? 'Clé refusée' : 'Sans réponse'; }).catch((e) => { el.textContent = e.message; }); return h('button', { onclick: () => keyForm(k) }, icon('key'), h('span', {}, label), el); });
  sheet('Services de données', h('div', { class: 'menu' }, rows, h('button', { onclick: quotaSheet }, icon('speed'), h('span', {}, 'Limites des services'), h('small', {}, full().length ? 'Presque atteintes' : '✓'))));
}
// Clés gratuites. National Rail donne la rame avec ses classes, Trafikverket le direct des trains suédois.
const KEYS = { rtt: ['Realtime Trains'], nre: ['National Rail', 'https://raildata.org.uk/', ['Crée un compte gratuit sur Rail Data Marketplace.', 'Abonne-toi au produit « Live Departure Board ».', 'Copie la « Consumer key » de l’onglet Specification.'], 'Rail Data Marketplace'], se: ['Trafikverket', 'https://data.trafikverket.se/', ['Crée un compte gratuit sur le portail de Trafikverket.', 'Crée une clé pour l’API ouverte.', 'Colle-la ici.'], 'Portail de Trafikverket'], de: ['Deutsche Bahn', 'https://developers.deutschebahn.com/', ['Crée un compte gratuit sur DB API Marketplace.', 'Crée une application, puis abonne-la à « Timetables ».', 'Copie son Client ID et sa clé API.'], 'DB API Marketplace', 'Client ID'] };
function keyForm(k) {
  const [name, url, how, site, pair] = KEYS[k];
  sheet(name, how && h('ol', { class: 'steps' }, how.map((t) => h('li', {}, t))), url && h('div', { class: 'menu' }, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, h('span', {}, site), icon('out'))), h('form', { onsubmit: async (e) => {
    e.preventDefault();
    try { const r = await post(k, { token: e.target.token.value, ...(pair ? { id: e.target.ident.value } : {}) }, 'POST', 'main'); if (r.ok === false) alert(`Clé refusée par ${name}.`); servicesSheet(); } catch (err) { alert(err.message); }
  } }, pair && [h('label', { for: 'r0' }, pair), h('input', { id: 'r0', name: 'ident', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', required: true })], h('label', { for: 'r1' }, 'Nouvelle clé'), h('input', { id: 'r1', name: 'token', type: 'password', autocomplete: 'off', required: true }), h('button', { class: 'primary' }, 'Enregistrer')));
}
// ---- personnes : ajouter, donner un code, retirer
const setLevel = async (id, who, level) => { await post(`trips/${id}`, { members: { [who]: level } }, 'PATCH', 'main'); await load(); };
async function people() {
  let list; try { list = await api('people'); } catch (e) { return alert(e.message); }
  const refresh = async () => { back(); await load(); people(); };
  sheet('Personnes', h('div', { class: 'menu' }, list.map((p) => h('button', { onclick: () => person(p, refresh) }, h('span', {}, p.name), h('small', {}, p.role === 'guest' ? 'Invité' : p.id === me.who ? 'Toi' : 'Voyage commun'), icon('next')))),
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try { const r = await post('people', f); await load(); if (r.code) showCode(r.id, f.name, r.code, `${location.origin}/k/${r.code}`, false); else people(); } catch (err) { alert(err.message); }
    } }, h('label', { for: 'g1' }, 'Prénom'), h('input', { id: 'g1', name: 'name', required: true, maxlength: 40, autocomplete: 'off' }), h('label', { for: 'g2' }, 'E-mail'), h('input', { id: 'g2', name: 'mail', type: 'email', required: true, maxlength: 200, autocomplete: 'off' }),
    PAIR.length < 2 && [h('label', { for: 'g3' }, 'Accès'), h('select', { id: 'g3', name: 'role' }, h('option', { value: 'guest' }, 'Invité : lit le voyage commun'), h('option', { value: 'partner' }, 'Voyage avec moi : mêmes droits'))],
    h('button', { class: 'primary' }, 'Ajouter'), h('p', { class: 'note' }, 'Un invité entre avec son adresse. Avec un code, il crée aussi ses propres voyages.')));
}
function person(p, done) {
  sheet(p.name, h('div', { class: 'menu' }, h('button', { onclick: () => newLink(p.id) }, 'Créer un code'), p.id !== 'owner' && p.id !== me.who && h('button', { class: 'danger', onclick: async () => {
    if (!confirm(`Retirer ${p.name}, ses billets et ses voyages ?`)) return;
    try { await api('people', { method: 'DELETE', body: JSON.stringify({ id: p.id }) }); await done(); } catch (e) { alert(e.message); }
  } }, 'Retirer')));
}
async function newLink(who) {
  if (!confirm(who === me.who || PAIR.includes(who) ? `L’ancien code et les autres appareils de ${NAMES[who]} seront coupés. Continuer ?` : `Créer un code pour ${NAMES[who]} ? Un ancien code ne marchera plus.`)) return;
  try {
    const { code, link } = await post('access', { who }), guest = !PAIR.includes(who);
    showCode(who, NAMES[who], code, link, guest);
    if (who === me.who && subscribed) register().catch(() => {});
  } catch (e) { alert(e.message); }
}
function showCode(who, name, code, link, guest) {
  // Un invité est déjà connecté avec son adresse : il lui faut le code, pas le lien de connexion.
  const what = guest ? { text: `Ton code : ${code}\nÀ saisir dans ⋯ › Entrer mon code\n${location.origin}/` } : { url: link };
  sheet(`Code pour ${name}`, h('p', { class: 'code' }, code), h('p', { class: 'note' }, guest ? `Affiché une seule fois. ${name} le saisit dans ⋯ › Entrer mon code.` : 'Affiché une seule fois.'),
    h('div', { class: 'acts' }, h('button', { class: 'primary', onclick: () => (navigator.share ? navigator.share(what) : navigator.clipboard.writeText(what.text || link)).catch(() => {}) }, navigator.share ? `Envoyer à ${name}` : 'Copier')));
}
async function logout() {
  if (!confirm('Se déconnecter et effacer les billets de cet appareil ?')) return;
  try {
    const sub = await (await navigator.serviceWorker?.ready)?.pushManager?.getSubscription();
    if (sub) { await post('push', { endpoint: sub.endpoint }, 'DELETE'); await sub.unsubscribe(); }
    await api('logout', { method: 'POST' });
  } catch (e) { return alert(e.message); }
  for (const k of [DATA, SHELL]) await caches.delete(k);
  await carte.forget();
  location.replace('/');
}
async function wipe() {
  if (prompt('Billets, programme et dépenses seront effacés pour vous deux. Écris EFFACER pour confirmer.') !== 'EFFACER') return;
  try { await post('wipe', { confirm: 'EFFACER' }); await carte.forget(); back(); day = null; await load(); } catch (e) { alert(e.message); }
}
$('#menu').onclick = () => me && (home ? account() : go('bilan'));
$('#hello').onclick = () => me?.trip && (tab === 'day' || tab === 'map') && calendar();

// ---- carte
function mapData() {
  const list = onDay(day), lines = [], calls = [], stops = new Map();
  for (const i of list) {
    const track = me.tracks?.[i.id];
    if (track?.calls) calls.push(...track.calls);
    if (i.path) { lines.push(track?.line || i.path); [i.path[0], i.path.at(-1)].forEach((p, n) => stops.set(p.slice(0, 2).join(), [p[0], p[1], (n ? i.to : i.from) || p[2]])); }
    const g = me.geo?.[i.id];
    if (g?.lat) stops.set(`${g.lat},${g.lon}`, [g.lat, g.lon, i.title.split(/,| \(/)[0]]);
  }
  const all = [...stops.values()];
  const on = items().find((i) => trainAt(i));
  return { lines, calls, stops: all, me: pos, train: on && trainAt(on), focus: all };
}
async function viewMap(move) {
  chips();
  $('#mapview').style.setProperty('--head', `${$('header').offsetHeight}px`);
  $('#mapview').style.setProperty('--card', `${$('#mapcard').offsetHeight}px`);
  carte.mount($('#map'), true);
  const view = mapData(), v = top && gateView(top);
  if (v && v.s !== 'here') view.lines = [...view.lines, ...gateLines(v)];
  if (focus) { view.focus = focus; focus = null; }
  const aboard = items().find((x) => x.type === 'train' && Date.now() >= startOf(x) && Date.now() < endOf(x));
  const next_ = !aboard && items().filter((x) => awaited(x)).sort((a, b) => startOf(a) - startOf(b))[0];
  const dots = () => { const s = next_ && trainNow(comingOf(next_)); return [...(store('tp-autour') === '0' ? [] : trainDots(aboard || undefined)), ...(s ? [[...s.p, `Ton train de ${hm(next_.start)}`, 'sel', `coming:${next_.id}`]] : [])]; };
  const layer = $('#maptrains'), shown_ = () => layer.setAttribute('aria-pressed', String(store('tp-autour') !== '0'));
  shown_(); layer.onclick = () => { store('tp-autour', store('tp-autour') === '0' ? '1' : '0'); shown_(); carte.others(dots()); };
  carte.tapTrain((id) => (id.startsWith('coming:') ? comingSheet(id.slice(7)) : trainSheet(id))); carte.tapStop(stationSheet);
  try { await carte.show(view, move); carte.others(dots()); Promise.all([loadTrains(aboard || undefined), next_ && loadComing(next_)]).then(() => tab === 'map' && !stack.length && carte.others(dots())); } catch (e) { $('#map').replaceChildren(h('p', { class: 'empty' }, e.message)); }
}
$('#mapme').onclick = () => { if (pos) { carte.fit([pos]); if (Date.now() - posAt > 10000) askPosition(); } else { askPosition(); if (posError) alert('Position bloquée pour ce site dans les réglages du téléphone.'); } };
$('#mapfit').onclick = () => carte.fit(mapData().focus);

// ---- affichage
let drawn = '', shown;
// Derrière une fenêtre, on retient l'ancien état : le mouvement se joue quand elle se ferme.
let before_ = null, wideWas = false, shownAt = null;
const ORDER = ['day', 'cal', 'map', 'docs', 'costs', 'bilan', 'go'];
function render() {
  if (!me || swiping) return;
  const was = drawn, still_ = home || !was || wideWas !== wideOn() || !!$('.moving') || !!$('#splash') || tab === 'map';
  wideWas = wideOn();
  if (still_) before_ = null; else if (!before_) before_ = { was, shot: shot(main) };
  paint_();
  if (still_ || held) { before_ = null; return; }
  if (drawn !== before_.was) before_ = null;
  else if (!stack.length) { const b = before_; before_ = null; glide(main, b.shot); }
}
// Écran déjà redessiné derrière la fenêtre : elle se ferme, on joue le mouvement retenu.
function played() {
  if (stack.length || !before_) return;
  const b = before_; before_ = null;
  if (drawn === b.was) glide(main, b.shot);
}
function paint_() {
  if (!me || swiping) return;
  // Sélecteur de date ouvert : on n'y touche pas, le dessin attend sa fermeture.
  if (wheel()) { held = true; return; }
  if (tab === 'go' && document.activeElement?.id === 'when') { held = true; const old = document.querySelector('.ask-go + .panel'); if (old) old.replaceWith(viewGo()[1]); return; }
  held = false;
  $('#home').hidden = home; $('nav').hidden = home; document.body.classList.toggle('athome', home);
  if (home) return viewHome();
  const list = days();
  if (!list.includes(day)) day = list.length ? current() : null;
  const plain = /^(docs|go|costs|bilan|cal)$/.test(tab);
  $('#days').hidden = !list.length || plain;
  // En plein voyage, changer de voyage n'est pas un geste courant : c'est dans « ⋯ ». Avant ou après, la flèche y mène.
  const under = list.length > 0 && list[0] <= today() && today() <= list.at(-1); $('#home').hidden = under && !/^(go|bilan)$/.test(tab);
  bar({ add: tab === 'day' ? !me.viewer || me.adds : /^(cal|docs|costs)$/.test(tab) && !me.viewer, more: !plain });
  $('#home').replaceChildren(icon('prev')); $('#home').setAttribute('aria-label', /^(go|bilan)$/.test(tab) ? 'Retour' : 'Mes voyages');
  const t0 = today(), long = (d) => new Intl.DateTimeFormat('fr-CH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`));
  $('#hello').replaceChildren(...[plain ? ({ go: 'Trajets', bilan: 'Gérer', cal: 'Programme' }[tab] || 'Portefeuille') : day ? (day === t0 ? 'Aujourd’hui' : new Intl.DateTimeFormat('fr-CH', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00Z`))) : me.title || 'Voyage'].flat());
  const next = nextItem(), today_ = day ? onDay(day) : [];
  // L'étape du moment : la prochaine si elle est pour aujourd'hui ou dans moins de 8 h, sinon l'hôtel de ce soir.
  const t_ = today(), bed = onDay(t_).find((i) => i.type === 'hotel');
  top = next && (next.day === t_ || startOf(next) - Date.now() < 8 * 3600e3 || !bed) ? next : bed || null;
  // Nouveau moment, autre écran ou autre voyage : la case reprend son état naturel.
  if (momentOf(top) !== moment || `${tab}${day}` !== drawn) { byHand = null; moment = momentOf(top); }
  const color = tab === 'costs' || tab === 'bilan' ? hue('green') : tab === 'go' ? hue('blue') : tone(tab === 'docs' ? next : day === t_ && top ? top : today_.includes(top) ? top : today_.find((i) => i.type === 'train') || today_[0]);
  document.documentElement.style.setProperty('--c', color);
  $('meta[name=theme-color]').content = color;
  $('#days').replaceChildren(...list.map((d) => h('button', { class: [d === day && 'on', d === today() && 'today', d < today() && 'past'].filter(Boolean).join(' '), 'aria-pressed': String(d === day), 'aria-label': long(d), onclick: () => { day = d; render(); } },
    new Intl.DateTimeFormat('fr-CH', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00Z`)).replace('.', ''), h('b', {}, String(Number(d.slice(8)))))));
  for (const b of document.querySelectorAll('nav button')) { const on = b.dataset.tab === ({ go: 'map', costs: 'docs' }[tab] || tab); b.classList.toggle('on', on); b.toggleAttribute('aria-current', on); }
  const onMap = tab === 'map', where = `${tab}${day}`, moved = where !== drawn, came_ = shownAt;
  drawn = where; shownAt = { tab, day };
  const side = !moved || !came_ ? 0 : came_.tab === tab ? Math.sign(String(shownAt.day || '').localeCompare(String(came_.day || ''))) : Math.sign(ORDER.indexOf(tab) - ORDER.indexOf(came_.tab));
  $('#mapview').hidden = !onMap; main.hidden = onMap;
  document.body.classList.toggle('fixed_', onMap);
  if (moved && onMap) settle_();
  const fade = (el) => came_ && came_.tab !== tab && !still.matches && el.animate([{ opacity: 0 }, {}], { duration: 220 });
  if (onMap) { fade($('#mapview')); return viewMap(moved || !!focus); }
  main.replaceChildren(...[{ docs: viewDocs, go: viewGo, costs: viewCosts, bilan: viewBilan, day: viewDay, cal: viewCal }[tab]()].flat(3).filter(Boolean));
  // Nouvelle étape en cours : retour en haut.
  const key = top?.id;
  if (moved || (tab === 'day' && day === t_ && key !== shown)) scrollTo(0, 0);
  if (moved) { arrive(main, side); if (!still.matches && came_ && tab === 'day') $('#days .on b')?.animate([{ transform: 'scale(.7)' }, {}], { duration: 260, easing: 'cubic-bezier(.3,1.5,.5,1)' }); }
  shown = key;
}
// « came » : l'écran d'où l'on a ouvert la recherche, pour y revenir.
let came = 'map', pocket = 'docs';
const go = (t) => { if (document.activeElement?.id === 'when') document.activeElement.blur(); if (t === 'go' && tab !== 'go') came = home ? 'day' : tab; if (/^(docs|costs)$/.test(t)) pocket = t; tab = t; home = false; render(); };
$('#mapfind').prepend(icon('find')); $('#mapfind').onclick = () => go('go');
const riding = () => items().find((i) => aboardOf(i) && rideOf(i));
// Raccourcis de la carte : ce qu'on cherche le plus souvent d'ici.
function chips() {
  const ride = riding(), to = (p) => { search.from = null; search.to = p; search.when = ''; go('go'); find(); }, chip = (pic, label, onclick) => h('button', { onclick }, icon(pic), label);
  const bed = [...onDay(today())].find((i) => i.type === 'hotel'), b = bed && target(bed), n = nextItem(), g = n?.type === 'train' && Date.now() < startOf(n) && n.path && { name: n.from, lat: n.path[0][0], lon: n.path[0][1] };
  $('#mapchips').replaceChildren(...[ride && chip('train', 'Trains autour', () => cockpit(ride, 'trains')), chip('board', 'Départs ici', () => { search.to = null; search.list = null; search.error = ''; go('go'); }), g && chip('train', short(g.name), () => to(g)), b?.p && chip('hotel', 'Hôtel', () => to({ name: b.name, lat: b.p[0], lon: b.p[1] }))].filter(Boolean));
}
$('#home').onclick = () => { if (tab === 'go' && !home) return go(came); if (tab === 'bilan' && !home) return go('day'); goHome(); };
const goHome = () => { home = true; drawn = ''; shownAt = null; render(); scrollTo(0, 0); arrive(main); };
$('#add').append(icon('plus')); $('#add').onclick = addSheet; $('#mapme').append(icon('me')); $('#mapfit').append(icon('route')); $('#maptrains').append(icon('train'));
// Glisser à gauche ou à droite change de jour.
let from = null;
main.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
main.addEventListener('touchend', (e) => {
  if (!from || tab !== 'day') return;
  const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1], list = days();
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const to = list[list.indexOf(day) - Math.sign(dx)];
  if (to) { day = to; render(); }
}, { passive: true });
setInterval(() => { if (!document.hidden && !stack.length && !home && tab === 'day' && top && momentOf(top) !== moment) return render(); const el = $('#tick'); if (!el || !top || document.hidden) return; const t = (gateView(top)?.count || countdown(top))[0]; if (el.dataset.count != null) setCount(el, t); else el.textContent = t; }, 5000);
for (const b of document.querySelectorAll('nav button')) b.prepend(icon({ day: 'today', cal: 'day', map: 'map', docs: 'wallet', bilan: 'gear' }[b.dataset.tab]));
for (const b of document.querySelectorAll('nav button')) b.onclick = () => { if (b.dataset.tab === 'day' && tab === 'day') day = current(); go(b.dataset.tab === 'docs' && shared() ? pocket : b.dataset.tab); };

// ---- données
async function syncFiles() {
  const status = $('#offline');
  if (!('caches' in window) || !navigator.serviceWorker) return;
  const cache = await caches.open(DATA);
  // Les billets de tous ses voyages, pas seulement ceux du voyage affiché.
  const urls = me.files || me.docs.flatMap((d) => d.files.map((f) => f.url));
  let ok = 0;
  for (const url of urls) {
    try {
      if (!(await cache.match(new URL(url, location.origin).href))) {
        const res = await fetch(url);
        if (!res.ok || !res.headers.get('X-App')) throw 0;
        await cache.put(url, res);
      }
      ok++;
    } catch {}
    status.textContent = `Billets ${ok}/${urls.length}`;
  }
  const wanted = new Set(urls.map((u) => new URL(u, location.origin).href));
  for (const k of await cache.keys()) if (k.url.includes('/api/file/') && !wanted.has(k.url)) await cache.delete(k);
  navigator.storage?.persist?.();
  await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(ok, 15000))]);
  // Première ouverture : le service worker ne contrôle pas encore la page, on la range nous-mêmes.
  const shell = await caches.open(SHELL);
  for (const [c, url, header] of [[shell, '/', 'X-App-App'], [cache, '/api/me', 'X-App'], ...(me.trips || []).filter((x) => x.id !== 'main' && x.stop >= today()).map((x) => [cache, `/api/me?t=${x.id}`, 'X-App'])]) {
    if (await c.match(url)) continue;
    try { const res = await fetch(url, { cache: 'no-store' }); if (res.ok && res.headers.get(header)) await c.put(url, res); } catch {}
  }
  let whole = !!(await cache.match('/api/me'));
  for (const f of ['', 'app.js', 'map.js', 'calc.js', 'zip.js', 'app.css', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs', 'vendor/maplibre.js']) if (!(await shell.match(`/${f}`))) whole = false;
  const all = whole && ok === urls.length;
  status.textContent = !urls.length ? '' : all ? 'Hors ligne ✓' : `${ok}/${urls.length} hors ligne`;
  status.className = all ? 'ok' : 'bad';
}
function use(data) {
  me = data; NAMES = me.names; PAIR = me.pair;
  document.body.dataset.who = me.who;
  // En visite : pas de billets ni de dépenses.
  for (const b of document.querySelectorAll('nav button')) b.hidden = !!me.viewer && b.dataset.tab === 'docs';
  if (tab === 'costs' && !shared()) tab = pocket = 'docs';
  if (me.viewer && /docs|costs/.test(tab)) tab = 'day';
  if (tid === 'main' && me.viewer && /^(day|map)$/.test(tab) && !me.trips?.some((x) => x.id === 'main')) home = true;
  render();
}
let arrived;
const fresh_ = new Promise((ok) => { arrived = ok; });
async function load() {
  const asked = tid, res = await fetch(`/api/${withTrip('me')}`, { headers: { 'X-App': '1' } });
  // Voyage effacé ou plus partagé : retour à l'accueil.
  if (res.status === 404 && tid !== 'main') { tid = 'main'; store('tp-voyage', 'main'); home = true; return load(); }
  if (res.status === 401) { location.reload(); return; }
  if (!res.ok || !res.headers.get('X-App')) throw new Error('Pas de réseau');
  const data = await res.json();
  if (asked !== tid) return;
  use(data);
  arrived();
  if (queue().length) flush().then(load).catch(() => {});
  // Les billets se rangent derrière : la position et le direct n'attendent pas leur téléchargement.
  syncFiles().catch(() => {});
}
// ---- limites des services. Au-delà de 70 %, on prévient ; le serveur ralentit les invités, puis « partner », et garde la fin pour « owner ».
let quota = [], quotaAt = 0;
async function loadQuota() {
  if (!navigator.onLine || Date.now() - quotaAt < 5 * MIN) return;
  quotaAt = Date.now();
  try { quota = await api('quota'); } catch {}
}
const full = () => quota.filter((q) => q.until > Date.now() && q.used >= q.max * 0.7);
function quotaBar() {
  const list = full();
  if (!list.length) return null;
  const q = list[0], slow = q.used >= q.cap;
  return h('button', { class: 'ask quota', onclick: quotaSheet }, icon('bell'), h('span', {}, `${q.name} : ${slow ? 'limite atteinte' : 'limite bientôt atteinte'}`, h('small', { class: 'sub' }, slow ? `Dernières infos connues jusqu’à ${hhmm(q.until)}` : me.who === 'owner' ? 'Tu restes prioritaire' : `Mises à jour ralenties jusqu’à ${hhmm(q.until)}`)), icon('next'));
}
async function quotaSheet() {
  quotaAt = 0; await loadQuota();
  sheet('Limites', h('ul', { class: 'legs-eco' }, quota.map((q) => { const n = q.until > Date.now() ? Math.min(100, Math.round((100 * q.used) / q.max)) : 0, bar = h('i', {}); bar.style.width = `${Math.max(1, n)}%`; bar.style.background = n >= 70 ? hue('red') : hue('green'); return h('li', {}, h('span', {}, q.name), h('b', {}, `${n} %`), bar); })), h('p', { class: 'note' }, `Par heure, et par jour pour le serveur. ${NAMES.owner} est prioritaire.`));
}
let slowAt = 0;
async function refreshLive() {
  if (!me?.trip || document.hidden) return;
  const now = Date.now();
  loadHere(); loadLeave();
  // Le direct n'attend pas l'état des limites, sauf sur les téléphones qu'il peut ralentir.
  const limits = loadQuota();
  if (me.who !== 'owner') await limits;
  // Serveur chargé : les autres téléphones ne demandent plus que toutes les 10 min.
  if (me.who !== 'owner' && full().some((q) => q.id === 'cf')) { if (now - slowAt < 10 * MIN) return; slowAt = now; }
  if (navigator.onLine) for (const i of items().filter((i) => i.live && new Date(i.start) - now < 24 * 60 * MIN && endOf(i) > now)) {
    if (new Date(i.start) - now > 180 * MIN && live[i.id]?.at > now - 30 * MIN) continue;
    try { live[i.id] = { ...(await api(`live/${i.id}`)), at: now }; } catch {}
  }
  if (top && startOf(top) - now < 180 * MIN) await loadRame(top);
  if (top?.type === 'train' && top.path && startOf(top) - now < 24 * 60 * MIN) await loadRun(top);
  // Gardé sur le téléphone : la prochaine ouverture dessine tout d'un coup.
  store('tp-direct', JSON.stringify({ tid, live, rames }));
  if (tab === 'day' && !stack.length) render();
}

// Écran d'ouverture : il couvre le premier dessin, puis s'efface. Jamais plus long que nécessaire.
const born = performance.now(), unveil = () => { const s = $('#splash'); if (!s) return; setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 260); }, Math.max(0, 550 - (performance.now() - born))); };
(async () => {
  // Affichage immédiat depuis le téléphone, puis mise à jour.
  tid = store('tp-voyage') || 'main';
  if (!/^(main|[a-z0-9]{8,20})$/.test(tid)) tid = 'main';
  // Le direct vu il y a moins de 30 min revient avec le carnet : rien ne surgit après coup.
  try { const x = JSON.parse(store('tp-direct') || 'null'); if (x?.tid === tid) for (const [to, from] of [[live, x.live], [rames, x.rames]]) for (const [k, v] of Object.entries(from || {})) if (Date.now() - v.at < 30 * MIN) to[k] = v; } catch {}
  const saved = await caches?.match(`/api/${withTrip('me')}`).catch(() => null);
  if (saved) use(await saved.json());
  // Sous l'écran d'ouverture : les données fraîches, le direct, les polices et les cartes dessinées. Au plus 2,5 s, puis on montre ce qu'on a.
  let told; const first_ = new Promise((ok) => { told = ok; });
  const soon = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]).catch(() => {});
  soon(Promise.all([fresh_, document.fonts?.ready, carte.warm(), first_]).then(() => new Promise((ok) => setTimeout(ok, 80))).then(carte.settled), 2500).then(() => requestAnimationFrame(() => requestAnimationFrame(unveil)));
  // Avec un carnet déjà là, le direct part en même temps que la mise à jour, pas après.
  const early = saved && me ? refreshLive().finally(told) : null;
  if (navigator.serviceWorker) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }
  try { await load(); } catch (e) { if (!me) { $('#offline').textContent = e.message; $('#offline').className = 'bad'; } else await syncFiles(); }
  arrived();
  if (!me) return told();
  keepPlans().catch(() => {});
  if ('Notification' in window && Notification.permission === 'granted') await register().catch(() => {});
  askPosition();
  render();
  if (!early) refreshLive().finally(told);
  setInterval(refreshLive, MIN);
  setInterval(freshWay, MIN);
  // Une notification d'un repère ouvre sa fiche ; les autres, l'étape en cours.
  const opened = (d) => { if (d?.spot && items().some((x) => x.id === d.item)) return placeSheet(d.item, d.spot); if (stack.length) return; day = current(); go('day'); };
  navigator.serviceWorker?.addEventListener('message', (e) => e.data?.open && opened(e.data));
  if (location.hash.startsWith('#n')) { const [, item, spot_] = location.hash.split('/'); history.replaceState(null, '', '/'); opened({ item, spot: spot_ }); }
  let seen = today();
  addEventListener('online', () => load().catch(() => {}));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (seen !== today()) { seen = today(); day = current(); }
    if (!stack.length) { render(); load().catch(() => {}); }
    resumePosition();
    refreshLive();
    // Une web app reprise n'est pas rechargée : sans ça, l'iPhone peut garder l'ancienne version des jours.
    navigator.serviceWorker?.getRegistration('/').then((r) => r?.update()).catch(() => {});
  });
})();
