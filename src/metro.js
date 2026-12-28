// Métros d'une gare : prochains passages par direction et perturbations. Londres par TfL (sans clé), ailleurs par Transitous.
import { agent } from './config.js';
const kept = new Map();
async function get(url, ttl) {
  const old = kept.get(url);
  if (old && Date.now() - old.at < ttl * 1000) return old.d;
  const res = await fetch(url, { headers: { 'User-Agent': agent(), Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
  if (!res.ok) { if (old && Date.now() - old.at < 180000) return old.d; throw new Error(`${new URL(url).host} ${res.status}`); }
  const d = await res.json();
  if (kept.size > 60) kept.clear();
  kept.set(url, { at: Date.now(), d });
  return d;
}
export const inLondon = ([a, b]) => a > 51.28 && a < 51.7 && b > -0.55 && b < 0.3;
const TFL = 'https://api.tfl.gov.uk', TUBE = 'tube,elizabeth-line,dlr,overground';
const COLOR = { bakerloo: '#B26300', central: '#DC241F', circle: '#FFC80A', district: '#007D32', 'hammersmith-city': '#F589A6', jubilee: '#838D93', metropolitan: '#9B0058', northern: '#000000', piccadilly: '#0019A8', victoria: '#039BE5', 'waterloo-city': '#76D0BD', elizabeth: '#60399E', dlr: '#00AFAD', lioness: '#FAA61A', mildmay: '#0077AD', windrush: '#ED1B00', weaver: '#823A62', suffragette: '#5BB972', liberty: '#61686B' };
const STATE = { 'Minor Delays': 'Légers retards', 'Severe Delays': 'Gros retards', 'Part Closure': 'Fermée en partie', 'Planned Closure': 'Fermée', 'Part Suspended': 'Interrompue en partie', Suspended: 'Interrompue', 'Reduced Service': 'Service réduit', 'Special Service': 'Service spécial', 'Service Closed': 'Fermée', 'Bus Service': 'Remplacée par des bus', 'No Service': 'Interrompue' };
const WAY = { Northbound: 'vers le nord', Southbound: 'vers le sud', Eastbound: 'vers l’est', Westbound: 'vers l’ouest' };
const bare = (s) => String(s || '').replace(/ (Underground|DLR|Rail) Station$| \(London\)|\s*\(H&C Line\)|\s*\(Circle Line\)/g, '').trim();
// Couleur de texte lisible sur la couleur de la ligne.
export const ink = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 160 ? '#141414' : '#ffffff'; };
export function londonLines(arrivals, status, now = Date.now()) {
  const out = new Map(status.map((l) => { const bad = l.lineStatuses.filter((s) => s.statusSeverity !== 10 && s.statusSeverity !== 18), c = COLOR[l.id] || '#141414';
    return [l.id, { line: l.name, color: c, ink: ink(c), state: bad.length ? { label: STATE[bad[0].statusSeverityDescription] || bad[0].statusSeverityDescription, text: [...new Set(bad.map((s) => String(s.reason || '').replace(/^[^:]{3,40}:\s*/, '').trim()))].filter(Boolean) } : null, dirs: [] }]; }));
  for (const a of [...arrivals].sort((x, y) => (x.expectedArrival < y.expectedArrival ? -1 : 1))) {
    const l = out.get(a.lineId); if (!l || Date.parse(a.expectedArrival) < now - 20000) continue;
    const [, way, quay] = String(a.platformName || '').match(/^(\w+bound)?(?:.*?Platform (\w+))?/) || [], k = `${a.naptanId}|${way || a.destinationName}|${quay || ''}`;
    let d = l.dirs.find((x) => x.k === k);
    if (!d) l.dirs.push((d = { k, way: WAY[way] || null, to: bare(a.destinationName || a.towards), quay: quay || null, stop: bare(a.stationName), times: [] }));
    if (d.times.length < 3) d.times.push({ at: a.expectedArrival, to: bare(a.destinationName || a.towards), live: true });
  }
  return [...out.values()].map((l) => ({ ...l, dirs: l.dirs.map(({ k, ...d }) => d) }));
}
async function london([lat, lon]) {
  const { stopPoints } = await get(`${TFL}/StopPoint?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&stopTypes=NaptanMetroStation,NaptanRailStation&radius=450&modes=${TUBE}`, 86400);
  const near = (stopPoints || []).map((s) => ({ id: s.id, lines: s.lines.map((l) => l.id).filter((id) => COLOR[id]) })).filter((s) => s.lines.length).slice(0, 3), ids = [...new Set(near.flatMap((s) => s.lines))];
  if (!ids.length) return [];
  const [status, ...arr] = await Promise.all([get(`${TFL}/Line/${ids.join()}/Status`, 120).catch(() => ids.map((id) => ({ id, name: id, lineStatuses: [] }))), ...near.map((s) => get(`${TFL}/StopPoint/${s.id}/Arrivals`, 25).catch(() => []))]);
  return londonLines(arr.flat(), status);
}
export function otherLines(stopTimes, now = Date.now()) {
  const out = new Map();
  for (const s of stopTimes) {
    const p = s.place, at = p.departure || p.scheduledDeparture, name = s.routeShortName || s.displayName || '';
    if (!at || !name || Date.parse(at) < now - 20000 || s.cancelled || p.cancelled || (s.mode === 'REGIONAL_RAIL' && !/^[A-E]$/.test(name))) continue;
    const c = /^[0-9a-f]{6}$/i.test(s.routeColor || '') ? `#${s.routeColor}` : '#3A3A38', k = s.mode + name;
    if (!out.has(k)) out.set(k, { line: s.mode === 'REGIONAL_RAIL' ? `RER ${name}` : name, color: c, ink: ink(c), state: null, dirs: [] });
    const l = out.get(k), to = String((/^[A-Z]{4}\d*$/.test(s.headsign || '') && s.tripTo?.name) || s.headsign || '').replace(/^S\+U |^[SU] (?=[A-ZÄÖÜ])| \(Berlin\)$/g, '').trim();
    for (const a of p.alerts || []) if (a.headerText && !/ascenseur|escalator|escalier|élévateur|Aufzug|Fahrtreppe/i.test(a.headerText)) { l.state ||= { label: 'Info trafic', text: [] }; if (!l.state.text.includes(a.headerText) && l.state.text.length < 3) l.state.text.push(a.headerText.slice(0, 220)); }
    let d = l.dirs.find((x) => x.to === to);
    if (!d) l.dirs.push((d = { way: null, to, quay: null, stop: p.name, times: [] }));
    if (d.times.length < 3 && !d.times.some((x) => x.at === at)) d.times.push({ at, to, live: !!s.realTime });
  }
  return [...out.values()].map((l) => ({ ...l, dirs: l.dirs.slice(0, 4) })).sort((a, b) => a.line.localeCompare(b.line, 'fr', { numeric: true }));
}
export async function metro(at) {
  if (inLondon(at)) return london(at);
  const d = await get(`https://api.transitous.org/api/v5/stoptimes?center=${at.map((x) => x.toFixed(4)).join()}&radius=350&n=90&withAlerts=true&language=fr&mode=SUBWAY,SUBURBAN,REGIONAL_RAIL`, 25);
  return otherLines(d.stopTimes || []);
}
