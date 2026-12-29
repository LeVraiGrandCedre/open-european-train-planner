// Sources nationales, interrogées directement et sans clé, là où l'agrégateur européen n'a ni direct ni quai.
// Finlande : Digitraffic (Fintraffic). Norvège : Entur, registre national. Belgique : iRail, données SNCB.
// Chaque fonction rend { dep, arr, platform, arrPlatform, cancelled } pour un train, ou null si elle ne le reconnaît pas.
import { agent } from './config.js';
const get = async (url, init = {}) => {
  const r = await fetch(url, { ...init, headers: { 'User-Agent': agent(), ...init.headers }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
};
const near = (a, b, ms = 60e3) => a && b && Math.abs(new Date(a) - new Date(b)) <= ms;
const min = (real, plan) => (real && plan ? Math.round((new Date(real) - new Date(plan)) / 60e3) : null);
const numberOf = (l) => String(l.line || '').match(/(\d{1,5})\s*$/)?.[1];

export function readFinnish(list, l) {
  const t = (Array.isArray(list) ? list : [list])[0], rows = t?.timeTableRows || [];
  const a = rows.find((r) => r.type === 'DEPARTURE' && near(r.scheduledTime, l.start)), b = rows.findLast((r) => r.type === 'ARRIVAL' && near(r.scheduledTime, l.stop));
  if (!a) return null;
  const late = (r) => (r && (r.actualTime || r.liveEstimateTime) ? min(r.actualTime || r.liveEstimateTime, r.scheduledTime) : null);
  return { dep: late(a), arr: late(b), platform: a.commercialTrack || null, arrPlatform: b?.commercialTrack || null, cancelled: !!(t.cancelled || a.cancelled || b?.cancelled) };
}
export function readNorwegian(d, l) {
  const g = (d?.data?.trip?.tripPatterns || []).flatMap((p) => p.legs).find((x) => x.mode === 'rail' && near(x.aimedStartTime, l.start) && near(x.aimedEndTime, l.stop, 5 * 60e3));
  if (!g) return null;
  const a = g.fromEstimatedCall, b = g.toEstimatedCall;
  return { dep: g.realtime ? min(g.expectedStartTime, g.aimedStartTime) : null, arr: g.realtime ? min(g.expectedEndTime, g.aimedEndTime) : null, platform: a?.quay?.publicCode || null, arrPlatform: b?.quay?.publicCode || null, cancelled: !!(a?.cancellation || b?.cancellation) };
}
export function readBelgian(d, l) {
  const all = [].concat(d?.stops?.stop || []), at = (s) => Number(s) * 1000;
  const a = all.find((s) => near(at(s.scheduledDepartureTime), l.start)), b = all.findLast((s) => near(at(s.scheduledArrivalTime), l.stop));
  if (!a) return null;
  const quay = (s) => (s?.platform && s.platform !== '?' ? String(s.platform) : null);
  return { dep: Math.round(Number(a.departureDelay) / 60) || 0, arr: b ? Math.round(Number(b.arrivalDelay) / 60) || 0 : null, platform: quay(a), arrPlatform: quay(b), cancelled: a.departureCanceled === '1' || b?.arrivalCanceled === '1' };
}
const TRIP = 'query($a:Float!,$b:Float!,$c:Float!,$d:Float!,$t:DateTime!){trip(from:{coordinates:{latitude:$a,longitude:$b}},to:{coordinates:{latitude:$c,longitude:$d}},dateTime:$t,numTripPatterns:6,modes:{accessMode:foot,egressMode:foot,transportModes:[{transportMode:rail}]}){tripPatterns{legs{mode realtime aimedStartTime expectedStartTime aimedEndTime expectedEndTime fromEstimatedCall{cancellation quay{publicCode}} toEstimatedCall{cancellation quay{publicCode}}}}}}';
const SOURCES = [
  [(l) => /^vr\b/i.test(l.operator || '') && numberOf(l), async (l) => readFinnish(await get(`https://rata.digitraffic.fi/api/v1/trains/${l.start.slice(0, 10)}/${numberOf(l)}`, { headers: { 'Digitraffic-User': 'open-european-train-planner' } }), l)],
  [(l) => /^(vy|sj nord|sj norge|go-ahead n|flytoget|bane nor)/i.test(l.operator || '') && l.a && l.b, async (l) => readNorwegian(await get('https://api.entur.io/journey-planner/v3/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ET-Client-Name': 'open-european-train-planner' }, body: JSON.stringify({ query: TRIP, variables: { a: l.a[0], b: l.a[1], c: l.b[0], d: l.b[1], t: new Date(+new Date(l.start) - 120e3).toISOString() } }) }), l)],
  [(l) => /sncb|nmbs/i.test(l.operator || '') && /^(IC|EC|L|P|S\d*)\s?\d+/.test(l.line || ''), async (l) => { const [y, m, d] = l.start.slice(0, 10).split('-'); return readBelgian(await get(`https://api.irail.be/vehicle/?${new URLSearchParams({ id: `BE.NMBS.${l.line.replace(/\s/g, '')}`, date: `${d}${m}${y.slice(2)}`, format: 'json', lang: 'fr' })}`), l); }],
];
export const hasDirect = (l) => l.mode === 'train' && SOURCES.some(([test]) => test(l));
export async function direct(l) {
  const s = l.mode === 'train' && SOURCES.find(([test]) => test(l));
  if (!s) return null;
  try { return await s[1](l); } catch (e) { console.error('direct', e.message); return null; }
}
