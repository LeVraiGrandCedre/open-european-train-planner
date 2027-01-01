// Allemagne : API officielle « Timetables » de Deutsche Bahn (CC BY 4.0), avec la clé gratuite de chacun, 60 requêtes par minute.
// Deux listes par gare : l'horaire prévu, heure par heure, et tous les changements connus. Un passage garde le même identifiant dans les deux.
import { agent } from './config.js';
import { STATIONS } from './stations-de.js';
const API = 'https://apis.deutschebahn.com/db-api-marketplace/apis/timetables/v1', PER_MINUTE = 50, REACH = 0.9; // km
let id = '', secret = '', list = null, since = 0, used = 0;
export const setGerman = (v) => { [id, secret] = String(v || ':').split(':'); };
export const germanKey = (who, key) => (/^[\w-]{16,100}$/.test(who) && /^[\w-]{16,100}$/.test(key) ? `${who}:${key}` : null);

// La gare allemande la plus proche du point, avec ses quais souterrains, ou null hors d'Allemagne.
export function germanStation(at) {
  if (!Array.isArray(at)) return null;
  list ||= STATIONS.split(';').map((r) => { const [eva, lat, lon, ...more] = r.split(' '); return { all: [eva, ...more], lat: +lat, lon: +lon }; });
  let best = null, far = REACH;
  for (const s of list) {
    if (Math.abs(s.lat - at[0]) > 0.02 || Math.abs(s.lon - at[1]) > 0.03) continue;
    const d = Math.hypot((s.lat - at[0]) * 111.2, (s.lon - at[1]) * 111.2 * Math.cos((at[0] * Math.PI) / 180));
    if (d < far) { far = d; best = s; }
  }
  return best && best.all;
}
// Heure allemande au format de l'API : AAMMJJHHMM.
const BERLIN = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function germanTime(t) { const p = Object.fromEntries(BERLIN.formatToParts(new Date(t)).map((x) => [x.type, x.value])); return p.year + p.month + p.day + p.hour + p.minute; }
const minutes = (s) => Date.UTC(2000 + +s.slice(0, 2), s.slice(2, 4) - 1, +s.slice(4, 6), +s.slice(6, 8), +s.slice(8, 10)) / 60e3;

const plain = (s) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]);
const attrs = (tag) => Object.fromEntries([...(tag || '').matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, plain(v)]));
export function readStops(xml) {
  // Les correspondances et les trains de référence contiennent d'autres trains : on les retire avant de lire.
  const text = String(xml || '').replace(/<(conn|ref|rtr|hd|hpc)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1>)/g, '');
  return [...text.matchAll(/<s\s([^>]*[^/])>([\s\S]*?)<\/s>/g)].map(([, head, body]) => {
    const one = (t) => { const m = body.match(new RegExp(`<${t}\\b([^>]*)>`)); return m ? attrs(m[1]) : null; };
    return { id: attrs(head).id, tl: one('tl'), ar: one('ar'), dp: one('dp') };
  });
}
const trip = (s) => s.id.replace(/-\d+$/, '');
// Un passage à cette heure, reconnu au même trajet s'il est donné, sinon à son numéro ou à sa ligne.
export function findStop(stops, kind, when, l, same) {
  const near = stops.filter((s) => s[kind]?.pt && Math.abs(minutes(s[kind].pt) - minutes(when)) <= 1);
  if (same) { const s = near.find((x) => trip(x) === same); if (s) return s; }
  const line = String(l.line || '').toUpperCase().replace(/\s+/g, ''), num = line.match(/\d+/)?.[0], kindOf = line.match(/^[A-ZÄÖÜ]+/)?.[0];
  if (!num) return null;
  return near.find((s) => s.tl?.n === num && (!kindOf || s.tl.c === kindOf)) || near.find((s) => { const n = (s[kind].l || '').toUpperCase().replace(/\s+/g, ''); return n && (n === line || `${s.tl?.c || ''}${n}` === line); }) || null;
}
// Ce que les changements disent d'un passage. Sans changement publié, le retard reste inconnu : on ne l'invente pas.
export function readEvent(stop, kind, changes) {
  const plan = stop[kind], now = changes.find((s) => s.id === stop.id)?.[kind];
  return { late: now?.ct ? minutes(now.ct) - minutes(plan.pt) : null, platform: now?.cp || plan.pp || null, cancelled: now?.cs === 'c' };
}
async function load(path, ttl) {
  const now = Date.now(); if (now - since > 60e3) { since = now; used = 0; }
  if (++used > PER_MINUTE) throw new Error('quota Deutsche Bahn');
  const r = await fetch(`${API}${path}`, { headers: { 'DB-Client-Id': id, 'DB-Api-Key': secret, Accept: 'application/xml', 'User-Agent': agent() }, cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '300-599': 0 } }, signal: AbortSignal.timeout(6000) });
  if (r.status === 404) return ''; // rien à cette heure dans cette gare
  if (!r.ok) throw new Error(`Deutsche Bahn ${r.status}`);
  return r.text();
}
async function side(evas, kind, t, l, same) {
  const when = germanTime(t);
  for (const eva of evas) {
    const stop = findStop(readStops(await load(`/plan/${eva}/${when.slice(0, 6)}/${when.slice(6, 8)}`, 3600)), kind, when, l, same);
    if (stop) return { trip: trip(stop), ...readEvent(stop, kind, readStops(await load(`/fchg/${eva}`, 30))) };
  }
  return null;
}
export const inGermany = (l) => !!(id && secret && (germanStation(l.a) || germanStation(l.b)));
// db : la source est à nommer à l'écran. part : un seul bout du trajet est en Allemagne, l'autre reste à demander ailleurs.
export async function german(l) {
  const from = germanStation(l.a), to = germanStation(l.b);
  const a = from && (await side(from, 'dp', l.start, l)), b = to && (await side(to, 'ar', l.stop, l, a?.trip));
  if (!a && !b) return null;
  return { dep: a?.late ?? null, arr: b?.late ?? null, platform: a?.platform || null, arrPlatform: b?.platform || null, cancelled: !!(a?.cancelled || b?.cancelled), db: true, ...(a && b ? {} : { part: true }) };
}
// Ce que la source nationale ne sait pas est complété par l'agrégateur.
export const fill = (own, other) => { if (!own || !other) return own || other; const { part, ...o } = own; return { ...other, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => v != null && k !== 'cancelled')), cancelled: !!(o.cancelled || other.cancelled) }; };
// Essai de la clé sur les changements de Francfort. ok : null si le service ne répond pas.
export async function germanOk(v) {
  setGerman(v);
  try { await load('/fchg/8000105', 0); return true; } catch (e) { return /40[013]$/.test(e.message) ? false : null; }
}
