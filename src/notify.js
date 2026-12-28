// Passage chaque minute (cron) : décide quoi annoncer, et à qui.
import { rates } from './costs.js';
import { PEOPLE, schema, getKv, setKv, getJson, loadPeople, getTrip, kk } from './store.js';
import { liveFor, formations } from './live.js';
import { places, sameTrain, legsLive, trackOf, transfer, leaveBy } from './routes.js';
import { weather, skyAt } from './weather.js';
import { fastOf, eurostar } from './highspeed.js';
import { spot, resState, legLate, timeline, fastRuns, gates, hm, rideText, city, zoneGap, sunAlt, kmAt, timeAt, pointAt, carbon, chf } from '../public/calc.js';
import { send } from './push.js';
import { spend } from './budget.js';
import { vues } from './vues.js';
import { agent, setSite } from './config.js';

const MIN = 60000;
// Heure affichée dans le fuseau de la gare (celui écrit dans l'itinéraire).
export const clock = (iso, add = 0) => {
  const [h, m] = iso.slice(11, 16).split(':').map(Number);
  const t = (((h * 60 + m + add) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

// Une requête vers l'extérieur au plus par étape et par période, quel que soit le nombre de téléphones.
// « who » : à qui l'appel est compté. Budget épuisé : la dernière réponse connue reste affichée.
export async function getLive(env, item, maxAge = 90000, who = 'owner') {
  const old = await getJson(env, `live:${item.key || item.id}`);
  if (old && Date.now() - old.at < maxAge) return old.data;
  let data;
  try { data = await liveFor(item, await getKv(env, 'ukkey'), { get: (k) => getKv(env, k), set: (k, v) => setKv(env, k, v), take: (id) => spend(env, who, id) }); }
  catch (e) { if (e.message === 'budget' && old) return old.data; console.error('live', item.id, e.message); data = { error: true }; }
  // Deuxième source : si la première ne sait rien, ou ne connaît pas encore le quai.
  const lost = data.error || data.unknown || data.nokey || data.none;
  if (!data.early && (lost || (!data.enroute && !data.platform)) && Date.now() < +new Date(item.stop)) {
    const rides = item.legs?.filter((l) => l.mode !== 'walk' && Math.abs(new Date(l.start) - Date.now()) < 180 * MIN).length || 1;
    if (await spend(env, who, 'eu', Math.min(rides, 6))) try { const other = item.legs?.filter((l) => l.mode !== 'walk').length > 1 ? await legsLive(item) : await sameTrain(item); if (other) data = lost ? { ...other, backup: true } : { ...data, platform: data.platform || other.platform, arrPlatform: data.arrPlatform || other.arrPlatform }; }
    catch (e) { console.error('secours', item.id, e.message); }
  }
  if (data.enroute && old) data = { ...old.data, error: undefined, unknown: undefined, ...data };
  // RTT compare l'heure de circulation interne à l'heure annoncée : l'écart déjà présent des heures avant n'est pas un retard.
  if (item.live?.type === 'uk' && !data.enroute && data.depDelay != null && !data.backup) {
    const base = new Date(item.start) - Date.now() > 180 * MIN ? data.depDelay : old?.data?.base || 0;
    data = { ...data, base, depDelay: Math.max(0, data.depDelay - base) };
  }
  await setKv(env, `live:${item.key || item.id}`, JSON.stringify({ at: Date.now(), data }));
  return data;
}

// Rappels d'annulation des places ČD. Fonction pure. Jamais d'invitation à annuler le secours si le train principal est supprimé ou manqué.
export function resNotes(item, live, now) {
  const out = [];
  for (const r of item.res || []) {
    if (r.off || !r.start) continue;
    const s = resState(item, r, live, now), until = clock(r.start, -15), left = s.limit - now, name = r.train || 'train réservé';
    if (left < 2 * MIN || left > 6 * 3600e3) continue;
    const say = (k, title, body) => out.push({ key: `${item.id}:res:${r.id}:${k}`, title, body });
    if (r.role === 'backup') {
      if (s.off || s.missed) say('garde', 'Garde ta place de secours', `${s.off ? 'Train supprimé' : 'Correspondance menacée'}. ${name}, ${clock(r.start)}`);
      else if (s.gone) { say('annule', 'Annule ta place de secours', `Si tu es à bord : ${name} de ${clock(r.start)}, gratuit jusqu’à ${until}`); if (left < 12 * MIN) say('encore', 'Dernières minutes pour annuler', `${name}, gratuit jusqu’à ${until}`); }
      else if (left < 20 * MIN) say('choix', `Place de secours : à décider avant ${until}`, s.late > 4 ? `Ton train a ${s.late} min de retard` : s.sure ? 'Ton train est à l’heure' : 'Pas de direct pour ton train');
    } else if (s.off || s.missed) say('libre', 'Place réservée à annuler', `${name} de ${clock(r.start)}, gratuit jusqu’à ${until}`);
  }
  return out;
}

// Eurostar : quand partir vers les contrôles, d'après le dernier trajet calculé. Fonction pure.
export function leaveNotes(item, way, now) {
  const g = gates(item), go = +new Date(way?.go);
  if (!g || !go || way.k !== item.start || now >= g.due) return [];
  const left = Math.round((go - now) / MIN), ride = rideText(way.legs), body = [ride && `${ride}, ${way.min} min`, `contrôles à ${g.dueText}`, `fermeture ${g.closeText}`].filter(Boolean).join(' · ');
  if (way.legs.every((l) => l.mode === 'walk') && way.min < 6) return []; // déjà sur place
  if (left > 5 && left <= 20) return [{ key: `${item.id}:pars20`, title: `Pars dans ${left} min pour l’Eurostar`, body }];
  return left <= 0 && left > -30 ? [{ key: `${item.id}:pars`, title: 'Pars maintenant pour l’Eurostar', body }] : [];
}
// Sans téléphone ouvert : trajet depuis la dernière gare ou l'hôtel du programme.
async function leaveBase(env, trip, item, tid, now, who) {
  const key = kk(tid, `leave:${item.id}`), old = await getJson(env, key), start = +new Date(item.start), g = gates(item), age = now - (old?.at || 0);
  if (old?.k === item.start && (now > g.goal || age < (start - now < 4 * 3600e3 ? 60 : 720) * MIN || now > +new Date(old.go) - 10 * MIN)) return old.go ? old : null;
  const from = legsToTrace(trip, await getJson(env, kk(tid, 'geo'))).filter((x) => x.a && x.b === item.path?.[0]).at(-1)?.a;
  if (!from || now > g.goal || !(await spend(env, who, 'eu', 3))) return null;
  let w = null;
  try { w = await leaveBy(from, item.path[0], g.goal, item.start.slice(16), now); } catch (e) { console.error('départ', e.message); }
  await setKv(env, key, JSON.stringify({ at: now, ...w, k: item.start }));
  return w && { ...w, k: item.start };
}

// Composition du jour : gardée 15 min, ou 2 min si elle n'est pas encore publiée.
export async function rameOf(env, item, who = 'owner') {
  const k = `live:rame:${item.key || item.id}`, old = await getJson(env, k);
  if (old && Date.now() - old.at < (old.data.some((x) => x.cars) ? 15 : 2) * MIN) return old.data;
  if (!(await spend(env, who, 'ch'))) return old?.data || [];
  const data = await formations(item);
  await setKv(env, k, JSON.stringify({ at: Date.now(), data }));
  return data;
}

// Fonction pure : messages dus à l'instant « now », et état retenu pour repérer les changements.
// « around » : train précédent et suivant avec leur direct. Tant qu'on n'est pas arrivé du précédent, les rappels de départ se taisent.
const sure = (l) => l && !l.error && !l.unknown && !l.early && !l.nokey && !l.none;
const lateOf = (l) => (sure(l) ? { dep: l.depDelay || 0, arr: l.arrDelay ?? (l.depDelay || 0) } : { dep: 0, arr: 0 });
export function plan(item, next, live, state, now, around = {}) {
  const out = [];
  const known = sure(live);
  const s = { dep: 0, arr: 0, platform: null, seen: false, cancelled: false, ...state };
  const depDelay = (known && live.depDelay) || 0;
  const arrDelay = known ? live.arrDelay ?? (live.depDelay || 0) : 0;
  const start = +new Date(item.start), dep = start + depDelay * MIN;
  const train = item.type === 'train';
  const at = (key, when, make) => { if (now >= when && now < when + 8 * MIN) out.push({ key: `${item.id}:${key}`, ...make() }); };
  const left = (t) => Math.max(1, Math.round((t - now) / MIN));
  const quay = known && live.platform ? `Quai ${live.platform}` : null;
  const { prev, prevLive, nextLive } = around;
  const landing = prev && !(sure(prevLive) && prevLive.cancelled) ? +new Date(prev.stop) + lateOf(prevLive).arr * MIN : 0, busy = now < landing;
  const text = (...bits) => bits.filter(Boolean).join(' · ');

  if (!train) {
    if (item.custom) at('dep', start - 15 * MIN, () => ({ title: `Dans ${left(start)} min`, body: item.title }));
    return { out, state: s };
  }
  const night = Object.values(item.seats || {}).some((x) => x?.room);
  if (known && live.cancelled) {
    if (!s.cancelled) out.push({ key: `${item.id}:annule`, title: 'Train supprimé', body: `${clock(item.start)} ${item.title}` });
    return { out, state: { ...s, cancelled: true } };
  }
  if (now < dep) {
    if (busy) {
      // Correspondance directe qui se resserre à cause d'un retard : prévenir pendant le trajet.
      const room = Math.round((dep - landing) / MIN), planned = Math.round((start - new Date(prev.stop)) / MIN);
      if (around.direct && room < 5 && room < planned) out.push({ key: `${item.id}:corresp:${room < 0 ? 'manque' : 'court'}`, title: room < 0 ? 'Correspondance menacée' : `Correspondance en ${room} min`, body: text(`Arrivée ${clock(prev.stop, lateOf(prevLive).arr)}`, `départ ${clock(item.start, depDelay)}`, quay) });
    } else if (item.live?.type === 'es') at('board', start - 75 * MIN, () => ({ title: 'Passe les contrôles Eurostar', body: `Attendu à ${clock(item.start, -60)} · portiques fermés à ${clock(item.start, -30)}` }));
    else if (night) at('board', start - 45 * MIN, () => ({ title: 'Embarquement', body: text(item.title, quay), seat: true }));
    else at('60', dep - 60 * MIN, () => ({ title: `Départ dans ${left(dep)} min`, body: text(`${clock(item.start, depDelay)} ${item.from}`, quay) }));
    if (!busy) at('15', dep - 15 * MIN, () => ({ title: `Départ dans ${left(dep)} min`, body: text(`${clock(item.start, depDelay)} ${item.from}`, quay), seat: true }));
    if (known) {
      if (Math.abs(depDelay - s.dep) >= 5) out.push({ key: `${item.id}:retard:${depDelay}:${Math.floor(now / 6e5)}`, title: depDelay > 0 ? `Retard ${depDelay} min` : 'De nouveau à l’heure', body: text(`Départ ${clock(item.start, depDelay)}`, item.title, quay) });
      if (live.platform && s.seen && live.platform !== s.platform && !(busy && !s.platform)) out.push({ key: `${item.id}:quai:${live.platform}`, title: `${s.platform ? 'Changement : quai' : 'Quai'} ${live.platform}`, body: text(`${clock(item.start, depDelay)} ${item.from}`, item.title) });
    }
  } else {
    const stop = +new Date(item.stop) + arrDelay * MIN;
    // Trajet en plusieurs trains : le changement est annoncé 4 min avant d'arriver à la gare où l'on change.
    const rides = (item.legs || []).filter((l) => l.mode !== 'walk');
    rides.slice(1).forEach((l, n) => {
      const a = (known && live.legs?.[n]) || {}, b = (known && live.legs?.[n + 1]) || {}, wait = legLate(rides, n + 1, b.dep), off = +new Date(rides[n].stop) + (a.arr || 0) * MIN, on = +new Date(l.start) + wait * MIN, room = Math.round((on - off) / MIN), quay = b.platform || l.platform;
      const what = text(`${clock(l.start, wait)} ${l.line || l.operator || ''}`.trim(), quay && `Quai ${quay}`, `${room} min`);
      if (now >= on) return;
      if (b.cancelled) out.push({ key: `${item.id}:change${n}:off`, title: `${l.line || 'Train suivant'} supprimé`, body: `Correspondance de ${clock(l.start)} à ${l.from}` });
      else if (a.arr != null && room < 4 && room < (new Date(l.start) - new Date(rides[n].stop)) / MIN) out.push({ key: `${item.id}:change${n}:${room < 0 ? 'manque' : 'court'}`, title: room < 0 ? 'Correspondance menacée' : `Correspondance en ${room} min`, body: `${l.from} · ${what}` });
      at(`change${n}`, off - 4 * MIN, () => ({ title: `Changement à ${l.from}`, body: what }));
    });
    // Entrée sur une ligne à grande vitesse : heure estimée d'après l'horaire et le retard connu.
    for (const [n, f] of (around.track?.fast?.length ? fastRuns(timeline(item, around.track, depDelay, arrDelay), around.track.fast) : []).entries()) at(`vite${n}`, f.from, () => ({ title: `${f.v} km/h`, body: `Ligne à grande vitesse pendant ${Math.round((f.to - f.from) / MIN / 5) * 5} min` }));
    at('arr', stop - 10 * MIN, () => ({ title: `Arrivée dans ${left(stop)} min`, body: text(`${clock(item.stop, arrDelay)} ${item.to}`, next && (around.directNext ? `${+new Date(next.start) + lateOf(nextLive).dep * MIN < stop ? 'Correspondance menacée' : 'Correspondance'} ${clock(next.start, lateOf(nextLive).dep)}${sure(nextLive) && nextLive.platform ? `, quai ${nextLive.platform}` : ''}` : `Ensuite : ${next.title}`)) }));
    if (known && now < stop && Math.abs(arrDelay - s.arr) >= 5 && Math.abs(arrDelay - s.dep) >= 5) out.push({ key: `${item.id}:arrivee:${arrDelay}:${Math.floor(now / 6e5)}`, title: arrDelay > 0 ? `Arrivée retardée de ${arrDelay} min` : 'Arrivée à l’heure', body: `${clock(item.stop, arrDelay)} ${item.to}` });
  }
  if (known) {
    s.seen = true;
    if (live.platform) s.platform = live.platform;
    if (Math.abs(depDelay - s.dep) >= 5) s.dep = depDelay;
    if (now >= dep && Math.abs(arrDelay - s.arr) >= 5) s.arr = arrDelay;
  }
  return { out, state: s };
}

// Place les adresses (hôtels, étapes ajoutées) sur la carte : une par passage, une seule fois. Seule l'adresse est envoyée.
async function geocode(env, trip, now, t) {
  const geo = (await getJson(env, kk(t, 'geo'))) || {};
  const ask = (i) => i.address || (i.type === 'hotel' && i.links?.map(([, u]) => { try { return new URL(u).searchParams.get('query'); } catch { return null; } }).find(Boolean));
  const i = trip.items.find((x) => ask(x) && geo[x.id]?.q !== ask(x) && !(now - geo[x.id]?.failed < 30 * MIN));
  if (!i) return;
  const q = ask(i);
  geo[i.id] = { q };
  let down = false;
  // Certains hôtels ne sont pas trouvés avec leur nom : on retire alors les premiers mots.
  for (const text of [q, q.split(' ').slice(2).join(' '), q.split(' ').slice(3).join(' ')]) {
    if (text.length < 6) break;
    let at = null;
    try {
      const res = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q: text, limit: '1' })}`, { headers: { 'User-Agent': agent() }, signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`photon ${res.status}`);
      const c = (await res.json()).features?.[0]?.geometry?.coordinates;
      if (c) at = { lat: c[1], lon: c[0] };
    } catch (e) { console.error('geo', e.message); }
    // Deuxième source seulement si le nom correspond nettement : mieux vaut aucun point qu'un point faux.
    if (!at) {
      const words = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(Boolean), have = words(q);
      const found = await places(text).catch((e) => { console.error('geo', e.message); down = true; return []; });
      const p = found.find((x) => { const n = words(x.name); return !x.stop && n.every((w) => have.includes(w)) && n.length >= have.length / 2; });
      if (p) at = { lat: p.lat, lon: p.lon };
    }
    if (at) { geo[i.id] = { q, ...at }; break; }
  }
  if (down && !geo[i.id].lat) geo[i.id] = { failed: now }; // service en panne : nouvel essai dans 30 min
  await setKv(env, kk(t, 'geo'), JSON.stringify(geo));
}

// Tracé des trains et chemin des transferts : un par passage. Après un échec : nouvel essai 10 min, puis 20, 30… plus tard, six au plus.
export function legsToTrace(trip, geo) {
  const list = trip.items.filter((i) => i.start).sort((a, b) => new Date(a.start) - new Date(b.start)), out = [];
  let here = null; // dernier endroit connu : gare d'arrivée ou hôtel
  for (const i of list) {
    const g = geo?.[i.id];
    if (i.type === 'train' && i.path && i.stop) { out.push({ id: i.id, k: i.start, item: i }); here = i.path.at(-1); }
    else if (i.type === 'hotel' && g?.lat) here = [g.lat, g.lon];
    else if (i.type === 'walk') {
      const next = list.find((x) => x.type === 'train' && x.path && new Date(x.start) > new Date(i.start));
      if (here && next) out.push({ id: i.id, k: `${i.start}|${here}|${next.path[0]}`, a: here, b: next.path[0], start: i.start });
    }
  }
  return out;
}
async function trace(env, trip, now, tid) {
  const all = (await getJson(env, kk(tid, 'tracks'))) || {}, want = legsToTrace(trip, await getJson(env, kk(tid, 'geo')));
  // Les transferts en transport sont recalculés toutes les 12 h, à l'approche du départ.
  const old = (x) => x.a && all[x.id]?.legs?.some((l) => l.mode !== 'walk') && now - all[x.id].at > 12 * 3600e3 && new Date(x.start) - now < 36 * 3600e3 && new Date(x.start) > now;
  // Tracés déjà connus : seuls les passages à grande vitesse manquent, sans rien redemander.
  const plain = want.find((w) => w.item && all[w.id]?.line && all[w.id].k === w.k && !all[w.id].fast);
  if (plain) { Object.assign(all[plain.id], eurostar(plain.item)); all[plain.id].fast = fastOf(plain.item, all[plain.id]); return setKv(env, kk(tid, 'tracks'), JSON.stringify(all)); }
  // Tracés d'avant : sans les heures d'arrivée aux arrêts.
  const thinCalls = (w) => w.item && new Date(w.item.stop) > now && all[w.id]?.calls?.[0]?.length === 4 && !w.item.legs && now - (all[w.id].at || 0) > 10 * MIN;
  const x = want.find((w) => thinCalls(w) || (all[w.id]?.k !== w.k && !(all[w.id]?.t === w.k && (all[w.id].bad >= 6 || now - all[w.id].at < all[w.id].bad * 10 * MIN))) || old(w));
  if (!x) return;
  let t = null;
  try { t = x.item ? await trackOf(x.item) : await transfer(x.a, x.b, x.start); } catch (e) { console.error('tracé', x.id, e.message); }
  if (t) all[x.id] = { k: x.k, at: now, ...t, ...(x.item ? { fast: fastOf(x.item, t) } : {}) };
  else if (all[x.id]?.k === x.k) all[x.id].at = now;
  else all[x.id] = { t: x.k, at: now, bad: (all[x.id]?.t === x.k ? all[x.id].bad || 0 : 0) + 1 };
  for (const id of Object.keys(all)) if (!trip.items.some((i) => i.id === id)) delete all[id];
  await setKv(env, kk(tid, 'tracks'), JSON.stringify(all));
}

// À 20 h la veille, heure de l'endroit : le premier départ du lendemain. Fonction pure.
export function eve(items, now) {
  const first = items.filter((i) => i.start && i.type !== 'hotel' && i.type !== 'note').sort((a, b) => new Date(a.start) - new Date(b.start)).find((i) => new Date(i.start) > now);
  if (!first) return null;
  const zone = first.start.slice(16), at = Date.parse(`${first.start.slice(0, 10)}T20:00${zone}`) - 864e5;
  // Seulement le premier départ de sa journée.
  if (items.some((i) => i !== first && i.type === 'train' && i.day === first.day && i.start && new Date(i.start) < new Date(first.start))) return null;
  return now >= at && now < at + 8 * MIN ? { key: `${first.day}:veille`, title: `Demain ${clock(first.start)}`, body: first.title, pass: items.some((i) => i.day === first.day && (i.info || []).some((x) => /\bpass\b/i.test(x))) } : null;
}

// Arrivée dans une ville : l'heure d'ici, le temps qu'il fait, la monnaie, et la suite. Au bout du voyage : le bilan. Fonction pure.
const GLYPH = [[/thunder/, 'orage'], [/snow|sleet/, 'neige'], [/rain/, 'pluie'], [/fog/, 'brouillard'], [/clearsky|fair/, 'ciel clair'], [/partly/, 'éclaircies'], [/cloudy/, 'nuages']];
export const skyWord = (code) => GLYPH.find(([r]) => r.test(code || ''))?.[1] || '';
export function welcome(item, next, live, now, { sky, fx, trains = [] } = {}) {
  if (item.type !== 'train' || !item.stop || (sure(live) && live.cancelled)) return null;
  const late = lateOf(live).arr, stop = +new Date(item.stop) + late * MIN, end = trains.length && trains.at(-1).item === item;
  if (now < stop + 2 * MIN || now >= stop + 10 * MIN) return null;
  // Simple correspondance : on ne dérange pas.
  if (!end && next?.type === 'train' && new Date(next.start) - stop < 60 * MIN) return null;
  const to = city(item.to), gap = zoneGap(item.start, item.stop), pounds = item.stop.slice(16) !== item.start.slice(16) && gap < 0 && fx?.GBP;
  if (end && trains.length > 1) {
    const km = Math.round(trains.reduce((n, x) => n + x.km, 0)), kg = Math.round(trains.reduce((n, x) => n + x.train, 0)), plane = Math.round(trains.reduce((n, x) => n + (x.plane || 0), 0));
    return { key: `${item.id}:bienvenue`, title: `${to}, terminus`, body: `${chf(km).slice(0, -3)} km et ${trains.length} trains. ${kg} kg de CO₂${plane > kg ? `, contre ${plane} kg en avion` : ''}.` };
  }
  const bits = [gap && `Il est ${clock(item.stop, Math.round((now - new Date(item.stop)) / MIN))}, ${Math.abs(gap) === 60 ? (gap < 0 ? 'une heure de moins' : 'une heure de plus') : gap < 0 ? `${-gap / 60} h de moins` : `${gap / 60} h de plus`}`, sky && [`${sky.t}°`, skyWord(sky.sky)].filter(Boolean).join(', '), pounds && `£1 = ${pounds.toFixed(2)} CHF`, next && next.type !== 'note' && `Ensuite : ${next.title}${next.type === 'train' ? ` à ${clock(next.start)}` : ''}`];
  return { key: `${item.id}:bienvenue`, title: `Bienvenue à ${to}`, body: bits.filter(Boolean).join(' · ') };
}
// À bord : lever du jour après une nuit dans le train, et les deux plus beaux repères du trajet. Fonction pure.
export function aboard(item, live, track, list, now) {
  if (!track?.line || !item.stop) return [];
  const { dep, arr } = lateOf(live), ride = timeline(item, track, dep, arr), from = +new Date(item.start) + dep * MIN, to = +new Date(item.stop) + arr * MIN, out = [];
  if (now < from || now > to) return out;
  const spot_ = (t) => pointAt(track.line, ride.cum, kmAt(ride.marks, t));
  if (sunAlt(from, spot_(from)) < -6 && now - from > 60 * MIN && to - now > 20 * MIN && sunAlt(now, spot_(now)) >= -4 && sunAlt(now - 8 * MIN, spot_(now - 8 * MIN)) < -4) {
    const first = (list || []).find((v) => v.km > kmAt(ride.marks, now) && v.side);
    out.push({ key: `${item.id}:jour`, title: 'Le jour se lève', body: `${first ? `Bientôt ${first.name}. ` : ''}Arrivée à ${clock(item.stop, arr)}.`, view: 'window' });
  }
  const best = [...(list || [])].filter((v) => v.score >= 6 && v.side && v.km < ride.cum.at(-1) - 5).sort((a, b) => b.score - a.score), two = [];
  for (const v of best) { if (two.length < 2 && !two.some((x) => Math.abs(x.km - v.km) < 25)) two.push(v); }
  for (const v of two) {
    const at = timeAt(ride.marks, v.km), left = at - now;
    if (left > 0 && left <= 6 * MIN && sunAlt(at, spot_(at)) > -2) out.push({ key: `${item.id}:vue:${Math.round(v.km)}`, title: `${v.name}, à ${v.side}`, body: `Dans ${Math.max(1, Math.round(left / MIN))} min, côté ${v.side} dans le sens de la marche`, view: 'window' });
  }
  return out;
}
// Minuit du 31, à l'heure de l'endroit. Fonction pure.
export function newYear(items, now) {
  const last = items.filter((i) => i.start && +new Date(i.start) <= now).sort((a, b) => new Date(a.start) - new Date(b.start)).at(-1), next = items.some((i) => i.start && +new Date(i.start) > now);
  if (!last || !next) return null;
  const first = items.filter((i) => i.start).sort((a, b) => new Date(a.start) - new Date(b.start))[0], offset = (z) => (Number(z.slice(1, 3)) * 60 + Number(z.slice(4, 6))) * (z[0] === '-' ? -1 : 1);
  const zone = (last.stop && +new Date(last.stop) <= now ? last.stop : last.start).slice(16), here = new Date(now + offset(zone) * MIN).toISOString();
  if (here.slice(5, 10) !== '01-01' || here.slice(11, 13) !== '00' || Number(here.slice(14, 16)) > 7) return null;
  return { key: `${here.slice(0, 4)}:nouvelan`, title: 'Bonne année !', body: `Il est minuit, ${here.slice(0, 4)} commence ici.${offset(first.start.slice(16)) - offset(zone) === 60 ? ' À la maison, ça fait déjà une heure.' : ''}` };
}

// Une fois par heure : réponses périmées, sessions finies, vieux envois.
async function tidy(env, now) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM tp_kv WHERE k LIKE 'live:%' AND json_extract(v, '$.at') < ?").bind(now - 2 * 864e5),
    env.DB.prepare('DELETE FROM tp_sessions WHERE expires_at < ?').bind(Math.floor(now / 1000)),
    env.DB.prepare('DELETE FROM tp_sent WHERE at < ?').bind(now - 30 * 864e5),
  ]);
}

export async function cron(env, now = Date.now()) {
  if (!env.DB || !env.MEDIA) return;
  await schema(env);
  await loadPeople(env);
  setSite((await getKv(env, 'site')) || '');
  const { results: subs } = await env.DB.prepare('SELECT * FROM tp_push').all();
  // Un voyage défaillant ne bloque pas les autres ; le voyage commun passe en premier.
  await pass(env, 'main', await getTrip(env, 'main'), subs.filter((s) => PEOPLE[s.who]), now).catch((e) => console.error('voyage main', e.message));
  if (new Date(now).getUTCMinutes() === 0) await tidy(env, now);
  // Cours gardé à jour pour les estimations hors ligne.
  if (new Date(now).getUTCMinutes() % 30 === 5 && now - ((await getJson(env, 'fx:live'))?.at || 0) > 3 * 3600e3) await rates(env).catch((e) => console.error('cours', e.message));
  const { results: rows } = await env.DB.prepare('SELECT id, owner FROM tp_trips').all();
  for (const r of rows) {
    try {
      const trip = await getTrip(env, r.id);
      // Rien à surveiller pour un voyage fini ou encore lointain.
      if (trip?.items.some((i) => i.day && Date.parse(i.stop || `${i.day}T23:59Z`) > now - 864e5 && Date.parse(`${i.day}T00:00Z`) < now + 10 * 864e5)) await pass(env, r.id, trip, subs.filter((s) => s.who === r.owner), now, r.owner);
    } catch (e) { console.error('voyage', r.id, e.message); }
  }
}
async function pass(env, t, trip, subs, now, who = 'owner') {
  if (!trip) return;
  await trace(env, trip, now, t).catch((e) => console.error('tracé', e.message));
  await weather(env, trip, now, t).catch((e) => console.error('météo', e.message));
  await geocode(env, trip, now, t).catch((e) => console.error('geo', e.message));
  await vues(env, trip, now, t).catch((e) => console.error('fenêtre', e.message));
  const list = trip.items.filter((i) => i.start).sort((a, b) => new Date(a.start) - new Date(b.start));
  const tell = async (m, item, cars) => {
    const first = await env.DB.prepare('INSERT OR IGNORE INTO tp_sent (k, at) VALUES (?, ?)').bind(`${item?.start || ''}|${t === 'main' ? '' : `${t}.`}${m.key}${m.only ? `:${m.only}` : ''}`, now).run();
    if (!first.meta.changes) return;
    await Promise.allSettled(subs.filter((s) => !m.only || s.who === m.only).map((s) => {
      const p = m.seat && item.seats?.[s.who], sector = p && m.key.endsWith(':15') && cars?.find((c) => c.n === String(p.coach))?.s;
      const seat = p ? ` · ${sector ? `Secteur ${sector}, voiture` : 'Voiture'} ${p.coach}, ${p.room ? `cabine ${p.room}` : `place ${p.seat}`}` : '';
      return send(env, s, { title: m.title, body: m.body + seat, tag: m.key, item: item?.id, view: m.view });
    }));
  };
  const bases = {};
  for (const i of list) if (gates(i) && +new Date(i.start) > now && i.start && new Date(i.start) - now < 24 * 60 * MIN) bases[i.id] = await leaveBase(env, trip, i, t, now, who);
  const party = newYear(trip.items, now);
  if (party) await tell(party, null);
  const soon = eve(trip.items, now);
  if (soon) {
    const first = trip.items.find((i) => i.title === soon.body && i.path), sky = first && ((await getJson(env, kk(t, 'meteo'))) || {})[spot(first.path.at(-1))]?.days?.[first.day];
    await tell({ ...soon, body: sky ? `${soon.body} · ${sky.max}° à l’arrivée${sky.rain >= 1 ? ', pluie' : ''}` : soon.body }, null);
    const euro = list.find((i) => bases[i.id]?.go && i.day === soon.key.slice(0, 10));
    if (euro) await tell({ key: `${soon.key}:pars`, title: `Eurostar : pars à ${hm(bases[euro.id].go)} demain`, body: `Contrôles à ${gates(euro).dueText} · fermeture ${gates(euro).closeText}` }, euro);
    if (soon.pass) await tell({ key: `${soon.key}:pass`, title: 'Ticket Interrail de demain', body: 'À créer dans l’app avec du réseau.' }, null);
  }
  for (const [n, item] of list.entries()) {
    const start = +new Date(item.start), stop = +new Date(item.stop || item.start);
    if (start - now > 24 * 60 * MIN || now > stop + 180 * MIN) continue;
    // 3 h avant et pendant le trajet : toutes les 5 min, puis 2 min juste avant. Plus tôt : une fois par heure.
    const far = start - now;
    const every = far > 180 * MIN ? 60 : Math.abs(far) < 30 * MIN ? 2 : 5;
    const live = item.live ? await getLive(env, item, every * MIN - 5000, who) : null;
    if (gates(item)) for (const p of new Set(subs.map((s) => s.who))) {
      const own = await getJson(env, kk(t, `leave:${item.id}:${p}`));
      for (const m of leaveNotes(item, own?.k === item.start && own.at > now - 4 * 3600e3 ? own : bases[item.id], now)) await tell({ ...m, only: p }, item);
    }
    if (far > 180 * MIN) continue;
    const before = await getKv(env, `note:${item.key || item.id}`);
    const real = list.filter((i) => i.type === 'train' ? i.stop : i.type !== 'note'), at = real.indexOf(item), next = real[at + 1], prev = real.slice(0, Math.max(at, 0)).filter((i) => i.type === 'train').at(-1);
    const seen = async (i) => (i?.type === 'train' ? (await getJson(env, `live:${i.key || i.id}`))?.data : null);
    const direct = (a, b) => a?.type === 'train' && b?.type === 'train' && real.indexOf(b) === real.indexOf(a) + 1 && new Date(b.start) - new Date(a.stop) < 90 * MIN;
    const { out, state } = plan(item, next, live, JSON.parse(before || 'null'), now, { prev, prevLive: await seen(prev), nextLive: await seen(next), direct: direct(prev, item), directNext: direct(item, next), track: item.type === 'train' && now >= start ? (await getJson(env, kk(t, 'tracks')))?.[item.id] : null });
    if (item.type === 'train' && item.stop && now >= start) {
      const tracks = (await getJson(env, kk(t, 'tracks'))) || {};
      out.push(...aboard(item, live, tracks[item.id], (await getJson(env, kk(t, 'vues')))?.[item.id]?.list, now));
      if (now > stop && now < stop + 180 * MIN) {
        const trains = list.filter((i) => i.type === 'train' && i.stop).map((i) => ({ item: i, ...carbon(i, tracks[i.id]) })), hi = welcome(item, next, live, now, { trains: trains.every((x) => x.km) ? trains : [] });
        if (hi) out.push(welcome(item, next, live, now, { sky: item.path && (await skyAt(env, item.path.at(-1).slice(0, 2).join(), now).catch(() => null)), fx: await getJson(env, 'fx:live'), trains: trains.every((x) => x.km) ? trains : [] }));
      }
    }
    // Secteur du quai, seulement pour le rappel des 15 min.
    const cars = item.seats && out.some((m) => m.key.endsWith(':15')) ? (await rameOf(env, item, who).catch(() => []))[0]?.cars : null;
    for (const m of [...out, ...resNotes(item, live, now)]) await tell(m, item, cars);
    const after = JSON.stringify(state);
    if (after !== before) await setKv(env, `note:${item.key || item.id}`, after);
  }
}
