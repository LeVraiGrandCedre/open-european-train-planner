// Sources nationales, interrogées directement, là où l'agrégateur européen n'a ni direct ni quai.
// Finlande : Digitraffic (Fintraffic). Norvège : Entur, registre national. Belgique : iRail, données SNCB. Suède : Trafikverket, avec une clé gratuite. Allemagne : Deutsche Bahn, avec une clé gratuite (allemagne.js).
// Chaque fonction rend { dep, arr, platform, arrPlatform, cancelled } pour un train, ou null si elle ne le reconnaît pas.
import { agent } from './config.js';
import { inGermany, german } from './allemagne.js';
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
  // Messages publiés par les exploitants norvégiens (Entur), en anglais quand ils le donnent.
  const notes = [...new Set((g.situations || []).map((s) => (s.summary || []).find((x) => x.language === 'en')?.value || s.summary?.[0]?.value).filter(Boolean))].slice(0, 2);
  return { ...(notes.length ? { notes } : {}), dep: g.realtime ? min(g.expectedStartTime, g.aimedStartTime) : null, arr: g.realtime ? min(g.expectedEndTime, g.aimedEndTime) : null, platform: a?.quay?.publicCode || null, arrPlatform: b?.quay?.publicCode || null, cancelled: !!(a?.cancellation || b?.cancellation) };
}
export function readBelgian(d, l) {
  const all = [].concat(d?.stops?.stop || []), at = (s) => Number(s) * 1000;
  const a = all.find((s) => near(at(s.scheduledDepartureTime), l.start)), b = all.findLast((s) => near(at(s.scheduledArrivalTime), l.stop));
  if (!a) return null;
  const quay = (s) => (s?.platform && s.platform !== '?' ? String(s.platform) : null);
  return { dep: Math.round(Number(a.departureDelay) / 60) || 0, arr: b ? Math.round(Number(b.arrivalDelay) / 60) || 0 : null, platform: quay(a), arrPlatform: quay(b), cancelled: a.departureCanceled === '1' || b?.arrivalCanceled === '1' };
}
// Suède : Trafikverket, avec la clé gratuite de chacun. Le train se reconnaît à son numéro et à ses heures.
const SE = 'https://api.trafikinfo.trafikverket.se/v2/data.json';
let seKey = '';
export const setSwedish = (key) => { seKey = key || ''; };
const swedishAsk = (key, filter, limit = 200) => get(SE, { method: 'POST', headers: { 'Content-Type': 'text/xml' }, body: `<REQUEST><LOGIN authenticationkey="${key}"/><QUERY objecttype="TrainAnnouncement" schemaversion="1.9" orderby="AdvertisedTimeAtLocation" limit="${limit}"><FILTER><AND><EQ name="Advertised" value="true"/>${filter}</AND></FILTER>${['ActivityType', 'AdvertisedTimeAtLocation', 'AdvertisedTrainIdent', 'Canceled', 'EstimatedTimeAtLocation', 'LocationSignature', 'TimeAtLocation', 'ToLocation', 'TrackAtLocation', 'TrainComposition'].map((x) => `<INCLUDE>${x}</INCLUDE>`).join('')}</QUERY></REQUEST>` });
export function readSwedish(d, l) {
  const rows = d?.RESPONSE?.RESULT?.[0]?.TrainAnnouncement || [], at = (kind, t) => rows.find((r) => r.ActivityType === kind && near(r.AdvertisedTimeAtLocation, t));
  const a = at('Avgang', l.start), b = at('Ankomst', l.stop), late = (r) => (r ? min(r.TimeAtLocation || r.EstimatedTimeAtLocation, r.AdvertisedTimeAtLocation) : null), quay = (r) => (r?.TrackAtLocation && !/^[x-]$/i.test(r.TrackAtLocation) ? String(r.TrackAtLocation) : null);
  if (!a && !b) return null;
  return { dep: late(a), arr: late(b), platform: quay(a), arrPlatform: quay(b), cancelled: !!(a?.Canceled || b?.Canceled) };
}
const swedish = (l) => { const t = (x, n) => new Date(+new Date(x) + n * 60e3).toISOString(); return swedishAsk(seKey, `<EQ name="AdvertisedTrainIdent" value="${numberOf(l)}"/><GT name="AdvertisedTimeAtLocation" value="${t(l.start, -2)}"/><LT name="AdvertisedTimeAtLocation" value="${t(l.stop, 2)}"/>`); };
// « Vagnsordning Lok-15-16-17 » : l'ordre des voitures annoncé en gare. Les classes n'y sont pas.
export function swedishOrder(d, l) {
  const rows = d?.RESPONSE?.RESULT?.[0]?.TrainAnnouncement || [], a = rows.find((r) => r.ActivityType === 'Avgang' && near(r.AdvertisedTimeAtLocation, l.start));
  const text = (a?.TrainComposition || []).map((x) => String(x.Description || '').match(/^Vagnsordning\s+([\w-]+)/i)?.[1]).find(Boolean);
  return text ? text.split('-').filter(Boolean).map((n) => (/^lok$/i.test(n) ? { n: null, s: null, t: 'locomotive', c: [], x: false } : { n, s: null, t: 'coach', c: [], x: false })) : [];
}
export const swedishCars = (l) => (l.se && seKey && numberOf(l) ? async () => swedishOrder(await swedish(l), l) : null);
// Essai de la clé sur les prochains départs de Stockholm. ok : null si le service ne répond pas.
export async function swedishOk(key) {
  try { const d = await swedishAsk(key, `<EQ name="LocationSignature" value="Cst"/><EQ name="ActivityType" value="Avgang"/><GT name="AdvertisedTimeAtLocation" value="${new Date().toISOString()}"/>`, 12); return { ok: true, rows: d?.RESPONSE?.RESULT?.[0]?.TrainAnnouncement || [] }; } catch (e) { return { ok: /40[013]$/.test(e.message) ? false : null, rows: [], why: e.message }; }
}
const TRIP = 'query($a:Float!,$b:Float!,$c:Float!,$d:Float!,$t:DateTime!){trip(from:{coordinates:{latitude:$a,longitude:$b}},to:{coordinates:{latitude:$c,longitude:$d}},dateTime:$t,numTripPatterns:6,modes:{accessMode:foot,egressMode:foot,transportModes:[{transportMode:rail}]}){tripPatterns{legs{mode realtime aimedStartTime expectedStartTime aimedEndTime expectedEndTime fromEstimatedCall{cancellation quay{publicCode}} toEstimatedCall{cancellation quay{publicCode}}situations{summary{value language}}}}}}';
const SOURCES = [
  [(l) => l.se && seKey && numberOf(l), async (l) => readSwedish(await swedish(l), l)],
  [(l) => !l.se && /^vr\b/i.test(l.operator || '') && numberOf(l), async (l) => readFinnish(await get(`https://rata.digitraffic.fi/api/v1/trains/${l.start.slice(0, 10)}/${numberOf(l)}`, { headers: { 'Digitraffic-User': 'open-european-train-planner' } }), l)],
  [(l) => !l.se && /^(vy|sj nord|sj norge|go-ahead n|flytoget|bane nor)/i.test(l.operator || '') && l.a && l.b, async (l) => readNorwegian(await get('https://api.entur.io/journey-planner/v3/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ET-Client-Name': 'open-european-train-planner' }, body: JSON.stringify({ query: TRIP, variables: { a: l.a[0], b: l.a[1], c: l.b[0], d: l.b[1], t: new Date(+new Date(l.start) - 120e3).toISOString() } }) }), l)],
  [(l) => /sncb|nmbs/i.test(l.operator || '') && /^(IC|EC|L|P|S\d*)\s?\d+/.test(l.line || ''), async (l) => { const [y, m, d] = l.start.slice(0, 10).split('-'); return readBelgian(await get(`https://api.irail.be/vehicle/?${new URLSearchParams({ id: `BE.NMBS.${l.line.replace(/\s/g, '')}`, date: `${d}${m}${y.slice(2)}`, format: 'json', lang: 'fr' })}`), l); }],
  [(l) => !l.se && !l.crs && inGermany(l), german],
];
export const hasDirect = (l) => l.mode === 'train' && SOURCES.some(([test]) => test(l));
export async function direct(l) {
  const s = l.mode === 'train' && SOURCES.find(([test]) => test(l));
  if (!s) return null;
  try { return await s[1](l); } catch (e) { console.error('direct', e.message); return null; }
}
