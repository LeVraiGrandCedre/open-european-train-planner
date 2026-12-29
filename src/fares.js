// Prix d'un trajet, uniquement chez ceux qui les publient sans clé : Suisse, Grande-Bretagne, France, RegioJet.
// Un prix bouge peu : chaque réponse est gardée 7 à 30 jours, et on n'interroge que sur demande. Aucune donnée personnelle n'est envoyée, seulement deux gares et un jour.
import { SNCF, REGIOJET } from './gares-prix.js';
import { agent } from './config.js';
const DAY = 864e5;
const get = async (url, options = {}, ms = 9000) => { const r = await fetch(url, { ...options, headers: { 'User-Agent': agent(), Accept: 'application/json', ...options.headers }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`); return r.json(); };
const span = (list) => { const l = list.filter((x) => Number.isFinite(x) && x > 0); return l.length ? [Math.min(...l), Math.max(...l)] : null; };

const near = (text, [lat, lon]) => {
  let best = null, d = 1.5;
  for (const x of text.split(' ')) { const [id, a, b] = x.split(':'), km = Math.hypot((a - lat) * 111.2, (b - lon) * 111.2 * Math.cos((lat * Math.PI) / 180)); if (km < d) { d = km; best = id; } }
  return best;
};

// Texte de BR Fares : on ne garde que les allers simples valables dans le train choisi. « Lumo services only » ne vaut rien chez LNER.
export function readBritish(text, operator) {
  const out = { second: [], first: [], back: [] }, me = String(operator || '').toLowerCase(), last = me.split(' ')[0];
  let cls = null;
  for (const line of String(text).split('\n')) {
    const head = line.match(/^(STANDARD|FIRST)[A-Z ]* · (SINGLES|RETURNS)(.*)/);
    if (head) {
      const only = head[3].match(/(?:Valid only )?([A-Za-z ]+?) (?:services only|services\.)|only on ([A-Za-z ]+?) services/i), name = (only?.[1] || only?.[2] || '').replace(/^.*\bonly /i, '').trim().toLowerCase();
      cls = (!name || (last && name.includes(last)) || me.includes(name)) ? (head[2] === 'SINGLES' ? (head[1] === 'FIRST' ? 'first' : 'second') : head[1] === 'FIRST' ? null : 'back') : null;
    } else if (/^PlusBus/.test(line)) cls = null;
    else if (cls) { const p = line.match(/Public: adult £([\d,.]+)/); if (p) out[cls].push(Number(p[1].replace(/,/g, ''))); }
  }
  return { cur: 'GBP', second: span(out.second), first: span(out.first), back: span(out.back)?.[0] ?? null, src: 'BR Fares', early: /has Advance fares/.test(text) };
}

export function readSwiss(d) {
  const f = d?.fares, one = (c, k) => span([f?.[c]?.[k]]);
  return f && d.currency === 'CHF' ? { cur: 'CHF', second: one('2nd', 'full'), first: one('1st', 'full'), half: { second: one('2nd', 'halfFare'), first: one('1st', 'halfFare') }, src: 'CFF', early: true } : null;
}

export function readFrench(rows, kind) {
  const l = (rows || []).filter((r) => (kind === 'ouigo' ? /OUIGO/ : /INOUI|Intercités de jour/i).test(r.transporteur) && r.profil_tarifaire === 'Tarif Normal');
  const of = (c) => { const x = l.filter((r) => String(r.classe) === c); return x.length ? span(x.flatMap((r) => [r.prix_minimum ?? r.prix_min, r.prix_maximum ?? r.prix_max])) : null; };
  return { cur: 'EUR', second: of('2'), first: of('1'), src: 'SNCF' };
}

// Quelle source connaît ce trajet ? Les trains à prix de marché sans données ouvertes (Eurostar, Lyria, DB, trains de nuit) n'en ont pas.
export function sourceOf(q) {
  const op = `${q.op || ''} ${q.line || ''}`;
  if (/eurostar|lyria|caledonian|sleeper|nightjet|flix|blabla/i.test(op)) return null;
  if (/regiojet/i.test(op)) return 'rj';
  if (q.crs && q.crsTo) return 'gb';
  if (q.uic && q.uicTo) return 'ch';
  if (/sncf|tgv|ouigo|intercit[ée]s/i.test(op) && !/\bter\b/i.test(op)) return 'fr';
  return null;
}

async function ask(kind, q, day) {
  if (kind === 'ch') {
    const c = (await get(`https://transport.opendata.ch/v1/connections?${new URLSearchParams({ from: q.uic, to: q.uicTo, date: day, time: q.time || '10:00', limit: '1' })}`)).connections?.[0];
    if (!c) return null;
    return readSwiss(await get('https://transport.opendata.ch/v1/fare', { method: 'POST', body: JSON.stringify(c), headers: { 'Content-Type': 'application/json' } }));
  }
  if (kind === 'gb') {
    const d = await get('https://www.brfares.com/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'train_fares', arguments: { origin: q.crs, destination: q.crsTo, date: day, first_class: true } } }) }, 20000);
    const text = d.result?.content?.[0]?.text;
    if (!text || d.result.isError || d.error) throw new Error('BR Fares muet');
    return { ...readBritish(text, q.op), url: `https://www.brfares.com/!fares?orig=${q.crs}&dest=${q.crsTo}` };
  }
  if (kind === 'fr') {
    const a = near(SNCF, q.a), b = near(SNCF, q.b), ouigo = /ouigo/i.test(`${q.op} ${q.line}`);
    if (!a || !b || a === b) return null;
    const base = 'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets', city = /intercit/i.test(`${q.op} ${q.line}`);
    const where = city ? `origine_uic8="${a}" and destination_uic8="${b}"` : `gare_origine_code_uic="${a}" and gare_destination_code_uic="${b}"`;
    return readFrench((await get(`${base}/${city ? 'tarifs-intercites' : 'tarifs-tgv-inoui-ouigo'}/records?${new URLSearchParams({ where, limit: '40' })}`)).results, ouigo ? 'ouigo' : 'autre');
  }
  const a = near(REGIOJET, q.a), b = near(REGIOJET, q.b);
  if (!a || !b || a === b) return null;
  const list = (await get(`https://brn-ybus-pubapi.sa.cz/restapi/routes/search/simple?${new URLSearchParams({ tariffs: 'REGULAR', fromLocationType: 'CITY', fromLocationId: a, toLocationType: 'CITY', toLocationId: b, departureDate: day })}`, { headers: { 'X-Currency': 'EUR' } })).routes || [];
  const hit = list.find((r) => String(r.departureTime).slice(0, 16) === `${day}T${q.time}`);
  return hit ? { cur: 'EUR', second: span([hit.priceFrom, hit.priceTo]), first: null, src: 'RegioJet' } : null;
}

const KEEP = { ch: 7, gb: 30, fr: 30, rj: 0.5 };
export async function fare(q, store, now = Date.now()) {
  const kind = sourceOf(q);
  if (!kind) return null;
  const today = new Date(now).toISOString().slice(0, 10), day = q.day > today ? q.day : today, at = (p) => p.map((x) => x.toFixed(2)).join('_');
  const op = String(q.op || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 24);
  const id = `fare:${kind === 'gb' ? 'gb2' : kind}:${{ ch: `${q.uic}:${q.uicTo}`, gb: `${q.crs}:${q.crsTo}:${op}` }[kind] || `${at(q.a)}:${at(q.b)}:${/ouigo/i.test(`${q.op} ${q.line}`) ? 'ouigo' : op}${kind === 'rj' ? `:${day}:${q.time}` : ''}`}`;
  const old = JSON.parse((await store.get(id)) || 'null');
  if (old && now - old.at < (old.v ? KEEP[kind] : 1) * DAY) return old.v;
  if (!(await store.take(kind))) return old?.v || null;
  let v;
  try { v = await ask(kind, q, day); } catch (e) { console.error('prix', kind, e.message); return old?.v || null; }
  if (v && !v.second && !v.first) v = null;
  await store.set(id, JSON.stringify({ at: now, v }));
  return v;
}
