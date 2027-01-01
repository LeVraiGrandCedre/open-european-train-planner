// Temps réel. Aucune donnée personnelle n'est envoyée : seulement des gares et des heures.
// - Suisse : transport.opendata.ch (ouvert).
// - TGV : flux GTFS-RT ouvert de la SNCF, en plus de l'horaire suisse, qui ne voit pas toujours les retards pris en France.
// - Eurostar : flux GTFS-RT ouvert. Le train est reconnu par son numéro et sa date.
// - Grande-Bretagne : Realtime Trains (api-portal.rtt.io), token saisi dans le carnet.
import { swedishCars } from './pays.js';

const ES_FEED = 'https://www.data.gouv.fr/api/1/datasets/r/9c3a3d5c-a52c-451e-89c8-32822af20bee';
const SNCF_FEED = 'https://proxy.transport.data.gouv.fr/resource/sncf-gtfs-rt-trip-updates';
const RTT = 'https://data.rtt.io';

// ---- mini lecteur protobuf
export function fields(buf) {
  const out = [];
  let i = 0;
  // Nombres simples pour la vitesse ; seuls les négatifs (10 octets) passent par BigInt.
  const varint = () => {
    const from = i;
    let v = 0, m = 1;
    while (i < buf.length) {
      const b = buf[i++];
      v += (b & 127) * m;
      m *= 128;
      if (b < 128) {
        if (i - from < 9) return v;
        let big = 0n;
        for (let k = i - 1; k >= from; k--) big = (big << 7n) | BigInt(buf[k] & 127);
        return Number(BigInt.asIntN(64, big));
      }
    }
    throw new Error('flux tronqué');
  };
  while (i < buf.length) {
    const key = varint();
    const n = key >> 3, t = key & 7;
    if (t === 0) out.push([n, varint()]);
    else if (t === 2) { const len = varint(); out.push([n, buf.subarray(i, i + len)]); i += len; }
    else if (t === 1) i += 8;
    else if (t === 5) i += 4;
    else throw new Error('type inconnu');
  }
  return out;
}
const get = (f, n) => f.find((x) => x[0] === n)?.[1];
const all = (f, n) => f.filter((x) => x[0] === n).map((x) => x[1]);

// FeedMessage.entity(2).trip_update(3) : trip(1){trip_id(1) « 9014-1208 », schedule_relationship(4)},
// stop_time_update(2){arrival(2), departure(3) : delay(1) en secondes ; propriétés(6){quai attribué(1)}}
const text = new TextDecoder();
export function matchTrip(buf, id) {
  for (const entity of all(fields(buf), 2)) {
    const tu = get(fields(entity), 3);
    if (!tu) continue;
    const f = fields(tu), trip = fields(get(f, 1) || new Uint8Array());
    if (text.decode(get(trip, 1) || new Uint8Array()) !== id) continue;
    const stops = all(f, 2).map(fields);
    const delay = (stop, n) => { const e = stop && get(stop, n); const d = e && get(fields(e), 1); return d == null ? null : Math.round(d / 60); };
    const quay = (stop) => { const p = stop && get(stop, 6); const q = p && get(fields(p), 1); return (q && text.decode(q).match(/_(\d+[a-z]?)$/i)?.[1]) || null; };
    const a = stops[0], b = stops.length > 1 ? stops.at(-1) : null;
    return { cancelled: get(trip, 4) === 3, platform: quay(a), arrPlatform: quay(b), depDelay: delay(a, 3), arrDelay: delay(b, 2) };
  }
  return null;
}

// Flux SNCF (1,3 Mo, toute la France) : on saute de train en train sans rien décoder, sauf celui qu'on cherche.
// Identifiant : « OCESN9218F1187_… ». Il ne porte pas de date : l'heure prévue au premier arrêt tranche.
export function sncfTrip(buf, number, start) {
  const want = [...`N${number}F`].map((c) => c.charCodeAt(0));
  let i = 0;
  const varint = () => { let v = 0, m = 1; for (;;) { const b = buf[i++]; v += (b & 127) * m; if (!(b >= 128)) return v; m *= 128; } };
  while (i < buf.length) {
    const tag = buf[i++], len = varint(), from = i;
    if ((tag & 7) !== 2) throw new Error('flux inattendu');
    i += len;
    if (tag !== 18) continue; // entity = 2
    let hit = false;
    for (let k = from; k < from + 14 && !hit; k++) hit = want.every((c, n) => buf[k + n] === c);
    if (!hit) continue;
    const tu = get(fields(buf.subarray(from, i)), 3);
    if (!tu) continue;
    const f = fields(tu), stops = all(f, 2).map(fields), at = (s, n) => { const e = get(s, n), x = e && fields(e); return x ? { late: Math.round((get(x, 1) || 0) / 60), time: get(x, 2) * 1000 - (get(x, 1) || 0) * 1000 } : null; };
    const first = stops.map((s) => at(s, 3) || at(s, 2)).find(Boolean);
    if (!first || first.time < start - 120e3 || first.time > start + 12 * 3600e3) continue;
    const out = new Map();
    for (const s of stops) { const id = text.decode(get(s, 4) || new Uint8Array()).match(/(\d{7})\d$/)?.[1]; if (id) out.set(id, { arr: at(s, 2)?.late ?? null, dep: at(s, 3)?.late ?? null, skip: get(s, 5) === 1 }); }
    return { cancelled: get(fields(get(f, 1)), 4) === 3, stops: out };
  }
  return null;
}
// Seulement pour un TGV ; en cas de panne, l'horaire suisse reste seul.
async function sncf(item) {
  const number = /tgv|lyria|ouigo/i.test(item.title) && item.title.match(/\b\d{4}\b/)?.[0];
  if (!number) return null;
  try { return sncfTrip(new Uint8Array(await (await cached(SNCF_FEED, {}, 110)).arrayBuffer()), number, Date.parse(item.start)); }
  catch (e) { console.error('sncf', e.message); return null; }
}
// Deux sources : une source en retard sur l'autre dit « à l'heure ». On garde le plus grand retard connu.
const worst = (...n) => { const k = n.filter((x) => x != null); return k.length ? Math.max(...k) : null; };
const lag = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 60e3) : null);

// L'horaire suisse met parfois 12 s à répondre la première fois, puis 1 s : un second essai suffit.
async function cached(url, init = {}, ttl = 45) {
  const go = () => fetch(url, { ...init, signal: AbortSignal.timeout(6000), cf: { cacheTtl: ttl, cacheEverything: true } });
  const res = await go().catch(go);
  if (!res.ok) throw new Error(`source ${res.status}`);
  return res;
}

// RTT donne un token de rafraîchissement : on l'échange contre un token d'accès, gardé jusqu'à son expiration.
// Limites du service (10/min, 100/h) : les réponses sont aussi mises en cache par l'appelant.
async function rtt(path, token, store) {
  const call = async (p, t) => {
    if (store.take && !(await store.take('rtt'))) throw new Error('budget');
    return fetch(RTT + p, { headers: { Authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(6000) });
  };
  const saved = JSON.parse((await store.get('rtt_access')) || 'null');
  let access = saved && saved.until > Date.now() + 30000 ? saved.token : null;
  if (!access) {
    const fresh = await call('/api/get_access_token', token);
    if (fresh.ok) {
      const data = await fresh.json();
      access = data.token;
      await store.set('rtt_access', JSON.stringify({ token: access, until: Date.parse(data.validUntil) || Date.now() + 600000 }));
    } else if (fresh.status === 429) throw new Error('source 429');
    else access = token; // compte avec token d'accès direct
  }
  const res = await call(path, access);
  if (res.status === 401) await store.set('rtt_access', 'null');
  if (!res.ok) throw new Error(`source ${res.status}`);
  return res;
}

function ukTime(s, kind) {
  const t = s.temporalData?.[kind] || {}, p = s.locationMetadata?.platform || {};
  const seen = t.realtimeActual || t.realtimeForecast;
  return {
    time: t.scheduleAdvertised?.slice(11, 16) || null, platform: p.actual || p.forecast || p.planned || null, cancelled: !!t.isCancelled,
    delay: t.realtimeAdvertisedLateness ?? (seen && t.scheduleAdvertised ? Math.round((new Date(seen) - new Date(t.scheduleAdvertised)) / 60e3) : null),
    cars: Number(s.locationMetadata?.numberOfVehicles) || undefined, uid: s.scheduleMetadata?.uniqueIdentity || undefined, num: s.scheduleMetadata?.trainReportingIdentity || undefined,
  };
}
const place = (list) => (list || []).map((x) => x.location?.description).filter(Boolean).join(' / ');

// Horaire officiel d'une gare à une heure donnée, pour vérifier un trajet : liste de { time, to, platform, delay, cancelled }.
export async function officialAt(leg, ukKey, store) {
  const at = leg.start.slice(0, 16), early = new Date(Date.parse(`${at}Z`) - 6 * 60e3).toISOString();
  if (leg.crs) {
    const res = await rtt(`/rtt/location?${new URLSearchParams({ code: `gb-nr:${leg.crs}`, timeFrom: early.slice(0, 19), timeWindow: '240' })}`, ukKey, store);
    const list = res.status === 204 ? [] : (await res.json()).services || [];
    return list.map((s) => ({ ...ukTime(s, 'departure'), to: place(s.destination), future: new Date(leg.start) - Date.now() > 180 * 60e3 })).filter((r) => r.time);
  }
  if (store.take && !(await store.take('ch'))) throw new Error('budget');
  const data = await (await cached(`https://transport.opendata.ch/v1/stationboard?${new URLSearchParams({ station: leg.from, datetime: early.slice(0, 16).replace('T', ' '), limit: '60' })}`)).json();
  return (data.stationboard || []).map((s) => ({ time: s.stop.departure?.slice(11, 16), to: s.to, platform: s.stop.prognosis?.platform || s.stop.platform || null, delay: s.stop.delay ?? null, cancelled: false })).filter((r) => r.time);
}

// Tableau des départs d'une gare : { station, rows: [{ time, to, line, platform, delay, cancelled }] }
export async function boardFor(item, ukKey, store) {
  const l = item.live;
  if (l?.type === 'uk' && ukKey) {
    const res = await rtt(`/rtt/location?${new URLSearchParams({ code: `gb-nr:${l.from}`, timeWindow: '180' })}`, ukKey, store);
    const list = res.status === 204 ? [] : (await res.json()).services || [];
    return { station: item.from, rows: list.map((s) => ({ ...ukTime(s, 'departure'), to: place(s.destination), line: s.scheduleMetadata?.operator?.name || '' })).filter((r) => r.time && r.to).slice(0, 60) };
  }
  if (l?.type === 'ch') {
    if (store.take && !(await store.take('ch'))) throw new Error('budget');
    const data = await (await cached(`https://transport.opendata.ch/v1/stationboard?${new URLSearchParams({ station: l.from, limit: '25' })}`)).json();
    return { station: item.from, rows: (data.stationboard || []).map((s) => ({ time: s.stop.departure?.slice(11, 16), to: s.to, line: `${s.category || ''}${s.number || ''}`.slice(0, 12), platform: s.stop.prognosis?.platform || s.stop.platform || null, delay: s.stop.delay ?? null, cancelled: false })).filter((r) => r.time) };
  }
  return { station: item.from, rows: [] };
}

// Arrêts d'un train britannique, avec les motifs de retard ou de suppression (« why ») et les rames qui
// s'accrochent ou se détachent (« join », « divide ») quand Realtime Trains les publie.
export function ukStops(service) {
  const why = (list) => (list || []).map((r) => String(r.longText || r.shortText || '').slice(0, 200)).filter(Boolean);
  const all = why(service?.reasons);
  return (service?.locations || []).map((s) => {
    const d = ukTime(s, 'departure'), own = why(s.reasons), types = (s.associatedServices || []).filter((a) => a.associationData?.isPublic !== false).map((a) => String(a.associationData?.associationType || '').toUpperCase());
    const join = types.some((t) => /JOIN/.test(t)), divide = types.some((t) => /DIVIDE|SPLIT/.test(t));
    return { name: s.location?.description, ...(d.time ? d : ukTime(s, 'arrival')), ...(own.length || all.length ? { why: [...new Set([...own, ...all])] } : {}), ...(join ? { join } : {}), ...(divide ? { divide } : {}) };
  }).filter((s) => s.time && s.name);
}

// Arrêts du train : [{ name, time, platform, delay, cancelled }]
export async function stopsFor(item, uid, ukKey, store) {
  const l = item.live;
  if (l?.type === 'uk' && ukKey && uid) {
    const data = await (await rtt(`/rtt/service?${new URLSearchParams({ uniqueIdentity: uid })}`, ukKey, store)).json();
    return ukStops(data.service);
  }
  if (l?.type === 'ch') {
    if (store.take && !(await store.take('ch'))) throw new Error('budget');
    const [c, fr] = await Promise.all([chTrip(item), sncf(item)]);
    return (c?.sections || []).flatMap((x) => x.journey?.passList || []).map((s) => {
      const f = fr?.stops.get(String(s.station?.id || '').replace(/^0+/, ''));
      return { name: s.station?.name, time: (s.arrival || s.departure)?.slice(11, 16), platform: s.platform || null, delay: worst(s.arrival ? lag(s.arrival, s.prognosis?.arrival) ?? s.delay : s.delay, s.arrival ? f?.arr : f?.dep), cancelled: !!f?.skip };
    }).filter((s) => s.name && s.time);
  }
  return [];
}
async function chTrip(item) {
  const [date, time] = item.start.split('T');
  const q = new URLSearchParams({ from: item.live.from, to: item.live.to, date, time: time.slice(0, 5), limit: '4' });
  const data = await (await cached(`https://transport.opendata.ch/v1/connections?${q}`)).json();
  return (data.connections || []).find((x) => Math.abs(new Date(x.from.departure) - new Date(item.start)) < 120e3);
}

export async function liveFor(item, ukKey, store) {
  const l = item.live;
  if (!l) return { none: true };
  const dep = new Date(item.start), now = Date.now();
  if (dep - now > 24 * 3600e3 || now - new Date(item.stop) > 3 * 3600e3) return { early: true };

  if (l.type === 'ch') {
    if (store?.take && !(await store.take('ch'))) throw new Error('budget');
    const [c, fr] = await Promise.all([chTrip(item), sncf(item)]);
    if (!c) return { unknown: true };
    const f = [...(fr?.stops.values() || [])];
    return { platform: c.from.prognosis?.platform || c.from.platform || null, arrPlatform: c.to.prognosis?.platform || c.to.platform || null, depDelay: worst(c.from.delay, f[0]?.dep), arrDelay: worst(c.to.delay, f.at(-1)?.arr), ...(fr?.cancelled ? { cancelled: true } : {}) };
  }
  if (l.type === 'es') {
    const buf = new Uint8Array(await (await cached(ES_FEED)).arrayBuffer());
    const number = item.title.match(/\b\d{4}\b/)?.[0];
    return matchTrip(buf, `${number}-${item.day.slice(5, 7)}${item.day.slice(8)}`) || { unknown: true };
  }
  if (l.type === 'uk') {
    if (!ukKey) return { nokey: true };
    // Avant le départ on lit la gare de départ, ensuite la gare d'arrivée.
    const enroute = now - dep > 10 * 60e3;
    const [local, here, filter, there, kind] = enroute
      ? [item.stop.slice(0, 16), l.to, 'filterFrom', l.from, 'arrival'] : [item.start.slice(0, 16), l.from, 'filterTo', l.to, 'departure'];
    const q = new URLSearchParams({ code: `gb-nr:${here}`, [filter]: `gb-nr:${there}`, timeFrom: `${local.slice(0, 11)}00:00:00`, timeWindow: '1439' });
    const res = await rtt(`/rtt/location?${q}`, ukKey, store);
    if (res.status === 204) return { unknown: true };
    const s = ((await res.json()).services || []).find((x) => x.temporalData?.[kind]?.scheduleAdvertised?.slice(11, 16) === local.slice(11));
    if (!s) return { unknown: true };
    const { platform, delay, cancelled } = ukTime(s, kind);
    // Le nombre de voitures est ouvert ; le détail de la rame (Know Your Train) demande un accès payant et l'accord de la compagnie.
    const uid = s.scheduleMetadata?.uniqueIdentity || null, cars = Number(s.locationMetadata?.numberOfVehicles) || undefined;
    const num = s.scheduleMetadata?.trainReportingIdentity || undefined;
    return { ...(num ? { num } : {}), ...(enroute ? { enroute, uid, arrPlatform: platform, arrDelay: delay, cancelled } : { uid, platform, depDelay: delay, cancelled }), ...(cars ? { cars } : {}) };
  }
  return { none: true };
}

// Le token est-il accepté ? null si le service ne répond pas.
export async function rttOk(token, store) {
  try { const r = await rtt('/rtt/location?code=gb-nr:EUS', token, store); return r.ok; }
  catch (e) { return /source 40[13]/.test(e.message) ? false : null; }
}

// ---- National Rail (Live Departure Board, Rail Data Marketplace, clé gratuite) : la source officielle des écrans de gare.
// Donne le quai, l'heure attendue et, quand la compagnie la publie, la rame avec ses classes. Fenêtre de deux heures autour de maintenant.
const NRE = 'https://api1.raildata.org.uk/1010-live-departure-board-dep1_2/LDBWS/api/20220120/GetDepartureBoard';
const nreAsk = (path, key) => fetch(NRE + path, { headers: { 'x-apikey': key, Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
const minutes = (t) => { const m = /^(\d\d):(\d\d)/.exec(t || ''); return m ? m[1] * 60 + Number(m[2]) : null; };
export function britishRow(d, time) {
  const s = (d?.trainServices || []).find((x) => x.std === time);
  if (!s) return null;
  const a = minutes(s.std), b = minutes(s.etd), off = !!s.isCancelled || s.etd === 'Cancelled';
  const cars = (s.formation?.coaches || []).map((c) => ({ n: c.number || null, s: null, t: 'coach', c: { First: [1], Standard: [2], Mixed: [1, 2] }[c.coachClass] || [], x: false }));
  // Un départ juste après minuit : l'écart se compte sur le cadran, pas sur la journée.
  return { platform: s.platform || null, depDelay: b == null ? (s.etd === 'On time' ? 0 : null) : ((((b - a + 720) % 1440) + 1440) % 1440) - 720, cancelled: off, cars, count: Number(s.length) || cars.length || null };
}
export const britishLeg = (item) => (item.live?.type === 'uk' ? { from: item.live.from, to: item.live.to, start: item.start } : null);
export async function british(leg, key, store) {
  const wait = Math.round((new Date(leg.start) - Date.now()) / 60e3);
  if (!key || wait > 115 || wait < -60 || !/^[A-Z]{3}$/.test(leg.from) || !/^[A-Z]{3}$/.test(leg.to)) return null;
  if (store?.take && !(await store.take('nre'))) return null;
  const res = await nreAsk(`/${leg.from}?${new URLSearchParams({ numRows: '20', filterCrs: leg.to, filterType: 'to', timeOffset: String(wait - 4), timeWindow: '15' })}`, key);
  if (!res.ok) throw new Error(`National Rail ${res.status}`);
  return britishRow(await res.json(), leg.start.slice(11, 16));
}
export async function nreOk(key) {
  try { const r = await nreAsk('/EUS?numRows=1', key); return r.ok ? true : [401, 403].includes(r.status) ? false : null; } catch { return null; }
}

// ---- composition réelle du jour (Train Formation Service d'opentransportdata.swiss, servi sans clé par transport.opendata.ch).
// Chemins de fer suisses et trains qu'ils exploitent avec la France, l'Allemagne ou l'Italie. Connue environ 3 h avant le départ, tête du train en premier.
const OPEN = 'https://transport.opendata.ch/v1';
// Belgique (iRail) et Finlande (Digitraffic) publient aussi la rame du jour, sans clé. Ailleurs, rien d'ouvert : l'app renvoie vers la fiche du train.
export function belgian(d, from) {
  const seg = [].concat(d?.composition?.segments?.segment || []), plain = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''), at = seg.find((s) => plain(from) && plain(`${s.origin?.standardname}${s.origin?.name}`).includes(plain(from))) || seg[0];
  return [].concat(at?.composition?.units?.unit || []).map((u) => {
    const c = [Number(u.seatsFirstClass) + Number(u.seatsCoupeFirstClass) > 0 && 1, Number(u.seatsSecondClass) + Number(u.seatsCoupeSecondClass) > 0 && 2].filter(Boolean);
    return { n: null, s: null, t: c.length ? 'coach' : 'locomotive', c, x: false };
  });
}
export function finnish(d) {
  return (d?.journeySections?.[0]?.wagons || []).map((w) => ({ n: w.salesNumber ? String(w.salesNumber) : null, s: null, t: w.catering ? 'restaurant' : 'coach', c: [], x: false }));
}
function openTrain(l) {
  const num = String(l.line || '').match(/(\d{2,5})\s*$/)?.[1], op = l.operator || '';
  if (l.mode !== 'train' || !num) return null;
  const se = swedishCars(l); if (se) return se;
  if (/sncb|nmbs/i.test(op)) return async () => { const kind = String(l.line).match(/^[A-Z]{1,3}/)?.[0]; return kind && belgian(await (await cached(`https://api.irail.be/composition/?${new URLSearchParams({ id: kind + num, format: 'json', lang: 'fr' })}`)).json(), l.from); };
  if (/^vr\b/i.test(op)) return async () => finnish(await (await cached(`https://rata.digitraffic.fi/api/v1/compositions/${l.start.slice(0, 10)}/${num}`)).json());
  return null;
}
export async function formations(item, key, store) {
  const rides = (item.legs || []).filter((l) => l.mode !== 'walk'), out = [];
  const legs = rides.length ? rides.map((l) => ({ from: l.from, to: l.to, start: l.start, ok: l.mode === 'train' && l.ch, l, gb: l.crs && l.crsTo && { from: l.crs, to: l.crsTo, start: l.start } })) : [{ from: item.live?.from, to: item.live?.to, start: item.start, ok: item.live?.type === 'ch', gb: britishLeg(item) }];
  for (const [n, l] of legs.entries()) {
    if (n > 3 || new Date(l.start) - Date.now() > 24 * 3600e3) continue;
    if (l.gb) { try { const r = await british(l.gb, key, store); if (r?.count) out.push({ leg: n, from: l.from, count: r.count, ...(r.cars.length ? { cars: r.cars, loose: true } : {}) }); } catch (e) { console.error('rame', e.message); } continue; }
    const open = l.l && openTrain(l.l);
    if (open) { try { const cars = await open(l.l); if (cars?.length) out.push({ leg: n, from: l.from, cars, loose: true }); } catch (e) { console.error('rame', e.message); } continue; }
    if (!l.ok || new Date(l.start) - Date.now() > 10 * 3600e3) continue;
    const [date, time] = l.start.split('T');
    const c = (await (await cached(`${OPEN}/connections?${new URLSearchParams({ from: l.from, to: l.to, date, time: time.slice(0, 5), limit: '3' })}`)).json()).connections || [];
    const s = c.flatMap((x) => x.sections).find((x) => x.journey?.trip?.id && Math.abs(new Date(x.departure.departure) - new Date(l.start)) < 90e3);
    if (!s) continue;
    const { id, date: day } = s.journey.trip, f = await (await cached(`${OPEN}/formation?${new URLSearchParams({ id, date: day || date })}`)).json();
    const here = f.stops?.find((x) => x.station?.id === s.departure.station.id) || f.stops?.find((x) => x.departure && Math.abs(new Date(x.departure) - new Date(l.start)) < 90e3);
    if (f.status === 'available' && here?.coaches?.length) out.push({ leg: n, from: l.from, platform: here.platform, cars: here.coaches.map((x) => ({ n: x.number || null, s: x.sector || null, t: x.type, c: x.classes || [], x: !!x.closed })) });
    else out.push({ leg: n, status: f.status || 'unknown' });
  }
  return out;
}
