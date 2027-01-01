// Carnet de voyage privé (/). Aucune donnée dans le dépôt : l'itinéraire et les billets
// sont importés par un utilisateur connecté, rangés dans D1 et R2 (préfixe files/), et effaçables d'un bouton.
// « owner » et « partner » ont le même niveau sur le voyage commun : chacun ne voit que ses billets et les billets communs.
// Chacun, invités compris, peut avoir d'autres voyages : ?t=identifiant, droits vérifiés à chaque requête (roleOf).

import { cookie, setCookie, ipKey, hit, sha256, safeEqual } from './auth.js';
import { baseHeaders, page, esc } from './pages.js';
import { gates, unique } from '../public/calc.js';
import { PEOPLE, VIEWERS, schema, loadPeople, addMember, removeMember, mailTaken, getKv, setKv, getJson, hashCode, findPerson, newAccess, openSession, readWho, closeSession, putFile, getFile, wipe, TRIP, kk, known, nameOf, getTrip, roleOf, listTrips, ownerOf, membersOf, saveMembers, LEVELS, sessionsOf, dropSessions, tokenId, swedishReady, forgetSwedish } from './store.js';
import { formations, rttOk, nreOk, boardFor, stopsFor, officialAt } from './live.js';
import { direct, hasDirect, swedishOk } from './pays.js';
import { germanKey, germanOk } from './allemagne.js';
import { getLive, rameOf } from './notify.js';
import { wind, around } from './clock.js';
import { metro, inLondon } from './metro.js';
import { fare } from './fares.js';
import { places, stopNear, STATION, routes, walk, transfer, shape, nearby, leaveBy, trainInfo, comingTrain, runTrain, COORD, retrace } from './routes.js';
import { listCosts, saveCost, rates, lastRates } from './costs.js';
import { skyAt } from './weather.js';
import { setSite } from './config.js';
import { spend, usage, count } from './budget.js';
import { vapid, goodEndpoint, send } from './push.js';

const COOKIE = 'tp_s';
const DAYS = 45;
const MAX_UPLOAD = 25 * 1024 * 1024;
const TYPES = /^(application\/pdf|image\/(png|jpeg|webp))$/;
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://nominatim.openstreetmap.org https://tiles.openfreemap.org https://fr.wikipedia.org https://en.wikipedia.org; worker-src 'self' blob:; manifest-src 'self'; frame-src 'self' blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

const H = (extra = {}) => baseHeaders({ 'X-App': '1', 'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()', ...extra });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: H({ 'Content-Type': 'application/json; charset=utf-8' }) });
const fail = (msg, status = 400) => json({ error: msg }, status);
const go = (location, extra = {}) => new Response(null, { status: 303, headers: H({ Location: location, ...extra }) });
const enter = async (env, who, hash, request) => setCookie(COOKIE, await openSession(env, who, hash, DAYS * 86400, request.headers.get('User-Agent')), { maxAge: DAYS * 86400, path: '/' });

function gate(msg, code = '') {
  // Le code est un champ « mot de passe » : le téléphone propose de le retenir avec l'adresse.
  const inner = `<form method="post" action="/login"><h1>${code ? 'Bienvenue à bord.' : 'Accès refusé.'}</h1>${code ? '' : '<p>Billet non valable. Merci de descendre au prochain arrêt.</p>'}
<label for="mail">E-mail</label><input id="mail" name="mail" type="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="200" required>
<label for="code">Code</label><input id="code" name="code" type="password" autocomplete="current-password" maxlength="40" value="${esc(code)}">
<button type="submit">Composter</button>${msg ? `<div class="err">${esc(msg)}</div>` : ''}</form>`;
  return page('Accès refusé', inner, { status: code ? 200 : 401, extraHeaders: { 'X-App': '1' } });
}

function setup(env, msg) {
  const inner = env.SETUP_CODE ? `<form method="post" action="/setup"><h1>${PEOPLE.owner ? 'Retrouver l’accès.' : 'Installation.'}</h1><p>${PEOPLE.owner ? 'Un nouveau code est créé. L’ancien et les autres appareils sont coupés, les données restent.' : 'Tu deviens la première personne de ce carnet.'}</p>
<label for="name">Prénom</label><input id="name" name="name" maxlength="40" autocomplete="given-name" value="${esc(PEOPLE.owner || '')}" required>
<label for="mail">E-mail</label><input id="mail" name="mail" type="email" autocomplete="username" autocapitalize="none" maxlength="200" required>
<label for="setup">Code d’installation (SETUP_CODE)</label><input id="setup" name="setup" type="password" autocomplete="off" maxlength="200" required>
<button type="submit">Continuer</button>${msg ? `<div class="err">${esc(msg)}</div>` : ''}</form>` : '<div class="box"><h1>Installation.</h1><p>Définis d’abord un code d’installation : npx wrangler secret put SETUP_CODE</p></div>';
  return page('Installation', inner, { extraHeaders: { 'X-App': '1' } });
}

// Départs officiels d'une gare autour d'un train, gardés un moment pour ménager la source.
async function official(env, k, leg, key, store, ttl = 90000) {
  const id = `live:off:${k}:${leg.start.slice(0, 15)}`, old = await getJson(env, id);
  if (old && Date.now() - old.at < ttl) return old.data;
  const rows = await officialAt(leg, key, store);
  await setKv(env, id, JSON.stringify({ at: Date.now(), data: rows }));
  return rows;
}
// Le même train dans cette liste : même heure, et même direction si deux trains partent ensemble.
function rowOf(rows, l) {
  const same = rows.filter((r) => r.time === l.start.slice(11, 16)), word = (x) => String(x || '').toLowerCase().split(/[ ,(/-]/)[0];
  return same.length > 1 ? same.find((x) => word(x.to) === word(l.headsign)) || same.find((x) => x.platform === l.platform) || same[0] : same[0];
}

async function shell(env, request) {
  const res = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
  return new Response(res.body, { status: res.status, headers: H({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'X-App-App': '1' }) });
}

async function publicFile(env, request) {
  const res = await env.ASSETS.fetch(request);
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(H({ 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP }))) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

const FULL = 'Limite d’utilisation atteinte pour cette heure.';
const open_ = ({ id, day, type, title, from, to, start, stop, path, legs, live, plan, links, by }) => ({ id, day, type, title, from, to, start, stop, path, legs, live, plan, by, links: (links || []).filter(([, u]) => !/^tel:/.test(u)) });
export async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (!env.DB || !env.MEDIA) return new Response('Bindings DB and MEDIA are missing. See the README.', { status: 404, headers: H() });

  // Code de l'interface : public, il ne contient aucune donnée.
  if (method === 'GET' && /^\/(app\.js|map\.js|calc\.js|gare\.js|carbone\.js|gares\/[a-z-]{3,30}\.svg|zip\.js|app\.css|sw\.js|manifest\.webmanifest|icon-\d+\.png|vendor\/[\w.-]+\.(mjs|js|css|woff2))$/.test(path)) return publicFile(env, request);

  await schema(env);
  await loadPeople(env);
  setSite(url.origin);
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  const same = site ? site === 'same-origin' || site === 'none' : !origin || origin === 'null' || origin === url.origin;
  if (method !== 'GET' && method !== 'HEAD' && !same) return fail('Requête refusée', 403);

  const link = path.match(/^\/k\/([A-Za-z0-9-]{8,24})$/);
  if (link) return gate('', link[1]);

  // ---- installation, et secours si plus aucun appareil n'est connecté : protégée par le secret SETUP_CODE.
  if (path === '/setup') {
    if (method === 'GET') return setup(env);
    if (!(await hit(env, `app:setup:${await ipKey(request)}`, 8, 900))) return setup(env, 'Trop d’essais. Réessaie dans 15 minutes.');
    const form = await request.formData(), name = String(form.get('name') || '').trim().slice(0, 40), mail = String(form.get('mail') || '').trim();
    if (!env.SETUP_CODE || !safeEqual(await sha256(String(form.get('setup') || '').trim()), await sha256(env.SETUP_CODE))) return setup(env, 'Code d’installation refusé.');
    if (!name || !/^\S+@\S+$/.test(mail)) return setup(env, 'Il manque le nom ou l’e-mail.');
    if ((await mailTaken(env, mail)) && !PEOPLE.owner) return setup(env, 'Cette adresse est déjà utilisée.');
    await addMember(env, name, mail, 'owner');
    await setKv(env, 'site', url.origin);
    const code = await newAccess(env, 'owner');
    return page('Prêt', `<div class="box"><h1>C’est prêt.</h1><p>Voici ton code. Il ne sera plus affiché : garde-le avec ton adresse e-mail.</p><div class="secret">${esc(code)}</div><a class="btn" href="/">Ouvrir</a></div>`, { extraHeaders: { 'X-App': '1', 'Set-Cookie': await enter(env, 'owner', await hashCode(code), request) } });
  }
  if (!PEOPLE.owner && path === '/') return go('/setup');

  if (path === '/login' && method === 'POST') {
    const form = await request.formData();
    if (!(await hit(env, `app:${await ipKey(request)}`, 15, 900))) return gate('Trop d’essais. Réessaie dans 15 minutes.');
    const p = await findPerson(env, form.get('mail'), form.get('code'));
    if (!p) return gate('Ça ne passe pas au contrôle.');
    return go('/', { 'Set-Cookie': await enter(env, p.who, p.hash, request) });
  }

  const person = await readWho(env, cookie(request, COOKIE), request.headers.get('User-Agent')), who = person?.who, full = !!person?.full;
  if (path === '/' && method === 'GET') return who ? shell(env, request) : gate();
  if (!who) return fail('Accès refusé', 401);
  ctx.waitUntil(Promise.resolve(count(env)).catch(() => {}));
  if (method !== 'GET' && method !== 'HEAD' && !request.headers.get('X-App')) return fail('Requête refusée', 403);

  if (path === '/api/logout' && method === 'POST') {
    await closeSession(env, cookie(request, COOKIE));
    return new Response('{}', { headers: H({ 'Content-Type': 'application/json', 'Set-Cookie': setCookie(COOKIE, '', { maxAge: 0, path: '/' }) }) });
  }

  const viewer = Object.hasOwn(VIEWERS, who), api = path.slice('/api/'.length);
  // Le code donné à un invité lui ouvre ses propres voyages à un invité entré avec son adresse seule.
  if (path === '/api/unlock' && method === 'POST') {
    if (!viewer) return fail('Déjà complet', 400);
    if (!(await hit(env, `app:code:${who}`, 10, 900))) return fail('Trop d’essais. Réessaie dans 15 minutes.', 429);
    const hash = await hashCode((await request.json().catch(() => ({}))).code), p = await env.DB.prepare('SELECT code_hash FROM tp_people WHERE id = ?').bind(who).first();
    if (!p || p.code_hash !== hash) return fail('Ça ne passe pas au contrôle.', 403);
    await closeSession(env, cookie(request, COOKIE));
    const res = json({ ok: true });
    res.headers.set('Set-Cookie', await enter(env, who, hash, request));
    return res;
  }

  // ---- droits. Outils : toute personne connectée. Lecture : rôle sur ce voyage. Le reste : propriétaire.
  const TOOLS = /^(places|routes|wagons|way|shape|near|metro|trains|train|sky|quota|fare)$/, READ = /^(me|(live|board|stops|rame|coming|run)\/[\w-]{1,60})$/, SELF = /^(push|sessions|sessions\/[a-f0-9]{16}|trips|trips\/[a-z0-9]+(\/leave)?|access|people|file\/.+)$/, MAIN = /^(costs|costs\/.*|fx|rtt|nre|se|de|wipe)$/;
  const t = url.searchParams.get('t') || 'main';
  if (!TRIP.test(t)) return fail('Introuvable', 404);
  const role = await roleOf(env, t, who, full);
  // Quelqu'un qu'on a retiré du voyage commun garde son accueil : « me » lui répond, sans rien de ce voyage.
  const lost = !role && t === 'main' && api === 'me';
  if (!role && !lost && !TOOLS.test(api) && !SELF.test(api)) return fail('Introuvable', 404);
  if (!full && !/^sessions/.test(api) && !(method === 'GET' && (TOOLS.test(api) || READ.test(api)))) return fail('Tu es en visite', 403);
  const adding = role === 'add' && api === 'trip' && method === 'PUT';
  if (role !== 'edit' && !adding && !TOOLS.test(api) && !SELF.test(api) && !(method === 'GET' && READ.test(api))) return fail('Tu es en visite', 403);
  if (MAIN.test(api) && (t !== 'main' || viewer)) return fail('Non autorisé', 403);
  // Billet visible : communs ou à soi dans « main », à soi seul ailleurs.
  const visible = (d) => (d.trip === 'main' ? !viewer && (d.owner === 'both' || d.owner === who) : d.owner === who);
  const docUrl = (d, f, n) => `/api/file/${d.id}/${n}?v=${f.v}`;

  if (path === '/api/me' && method === 'GET') {
    ctx.waitUntil(Promise.resolve(wind(env)).catch((e) => console.error('horloge', e.message)));
    const trips = await listTrips(env, who, full), common = { who, name: nameOf(who), names: { ...PEOPLE, ...(viewer ? { [who]: VIEWERS[who] } : VIEWERS) }, pair: Object.keys(PEOPLE), guest: !full, trips, t, title: trips.find((x) => x.id === t)?.title || '', ...(lost ? {} : { geo: await getJson(env, kk(t, 'geo')), tracks: await getJson(env, kk(t, 'tracks')), meteo: await getJson(env, kk(t, 'meteo')) }) };
    // Tous ses billets, tous voyages confondus : le téléphone les garde hors ligne.
    const { results } = full ? await env.DB.prepare('SELECT * FROM tp_docs ORDER BY created_at').all() : { results: [] }, own = results.filter(visible);
    const files = own.flatMap((d) => JSON.parse(d.files).map((f, n) => docUrl(d, f, n)));
    if (lost) return json({ ...common, viewer: true, trip: null, docs: [], files, costs: [], fx: {} });
    const trip = await getJson(env, kk(t, 'trip'));
    if (trip) trip.items = unique(trip.items);
    if (role !== 'edit') {
      // Ses propres étapes en entier ; des autres, ce qui se partage : ni codes, ni places, ni notes.
      const items = (trip?.items || []).map((i) => (role === 'add' && i.by === who ? i : open_(i)));
      return json({ ...common, viewer: true, adds: role === 'add', trip: trip && { items }, docs: [], files, costs: [], fx: {} });
    }
    // Départs conseillés pour l'Eurostar : les miens, sinon ceux du programme.
    const leave = {};
    for (const i of (trip?.items || []).filter((x) => gates(x) && new Date(x.start) > Date.now() && new Date(x.start) - Date.now() < 864e5)) {
      const [own_, base] = [await getJson(env, kk(t, `leave:${i.id}:${who}`)), await getJson(env, kk(t, `leave:${i.id}`))];
      leave[i.id] = own_?.k === i.start && own_.at > Date.now() - 4 * 3600e3 ? own_ : base;
    }
    const docs = own.filter((d) => d.trip === t).map((d) => ({
      id: d.id, owner: d.owner, item: d.item, title: d.title,
      files: JSON.parse(d.files).map((f, n) => ({ name: f.name, type: f.type, url: docUrl(d, f, n) })),
    }));
    return json({ ...common, leave, trip, docs, files, costs: t === 'main' ? await listCosts(env) : [], fx: t === 'main' ? await lastRates(env) : {} });
  }

  const fm = path.match(/^\/api\/file\/([\w-]{1,60})\/(\d{1,2})$/);
  if (fm && method === 'GET') {
    const d = await env.DB.prepare('SELECT trip, owner, files FROM tp_docs WHERE id = ?').bind(fm[1]).first();
    const f = d && visible(d) ? JSON.parse(d.files)[Number(fm[2])] : null;
    const data = f ? await getFile(env, f) : null;
    if (!data) return fail('Introuvable', 404);
    return new Response(data, { headers: H({ 'Content-Type': f.type, 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name)}` }) });
  }

  const lm = path.match(/^\/api\/live\/([\w-]{1,60})$/);
  if (lm && method === 'GET') {
    const item = (await getTrip(env, t))?.items.find((i) => i.id === lm[1]);
    // Loin du départ, une réponse d'un quart d'heure suffit.
    return item ? json(await getLive(env, item, new Date(item.start) - Date.now() > 180 * 60000 ? 900000 : item.live?.type === 'uk' ? 120000 : 90000, who)) : fail('Introuvable', 404);
  }

  const cm_ = path.match(/^\/api\/rame\/([\w-]{1,60})$/);
  if (cm_ && method === 'GET') {
    const item = (await getTrip(env, t))?.items.find((i) => i.id === cm_[1]);
    if (!item) return fail('Introuvable', 404);
    try { return json(await rameOf(env, item, who)); } catch (e) { console.error('rame', e.message); return fail('Composition indisponible', 502); }
  }

  const co = path.match(/^\/api\/coming\/([\w-]{1,60})$/);
  if (co && method === 'GET') {
    const item = (await getTrip(env, t))?.items.find((i) => i.id === co[1]);
    if (!item || item.type !== 'train') return fail('Introuvable', 404);
    const wait = Date.parse(item.start) - Date.now();
    if (wait > 12 * 3600e3 || wait < -30 * 60e3) return json({ train: null });
    if (!(await hit(env, `app:vient:${who}`, 90, 3600))) return fail('Réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 1))) return fail(FULL, 429);
    try { return json({ train: await comingTrain(item) }); } catch (e) { console.error('vient', e.message); return fail('Position du train indisponible', 502); }
  }

  const ru = path.match(/^\/api\/run\/([\w-]{1,60})$/);
  if (ru && method === 'GET') {
    const item = (await getTrip(env, t))?.items.find((i) => i.id === ru[1]);
    if (!item || item.type !== 'train') return fail('Introuvable', 404);
    if (!(await hit(env, `app:parcours:${who}`, 60, 3600))) return fail('Réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 1))) return fail(FULL, 429);
    try { return json({ run: await runTrain(item) }); } catch (e) { console.error('parcours', e.message); return fail('Parcours indisponible', 502); }
  }

  const bm = path.match(/^\/api\/(board|stops)\/([\w-]{1,60})$/);
  if (bm && method === 'GET') {
    const item = (await getTrip(env, t))?.items.find((i) => i.id === bm[2]);
    if (!item?.live) return fail('Introuvable', 404);
    const board = bm[1] === 'board', k = `live:${bm[1]}:${board ? item.live.from : item.key || item.id}`;
    const old = await getJson(env, k);
    if (old && Date.now() - old.at < (board ? 90000 : 300000)) return json(old.data);
    const key = await getKv(env, 'ukkey'), store = { get: (x) => getKv(env, x), set: (x, v) => setKv(env, x, v), take: (id) => spend(env, who, id) };
    try {
      const data = board ? await boardFor(item, key, store) : { rows: await stopsFor(item, (await getLive(env, item, 600000, who)).uid, key, store) };
      await setKv(env, k, JSON.stringify({ at: Date.now(), data }));
      return json(data);
    } catch (e) { console.error(bm[1], e.message); return old ? json(old.data) : fail('Service indisponible', 502); }
  }

  // ---- itinéraires
  if (path === '/api/places' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 80), near = url.searchParams.get('near');
    if (q.length < 2) return json([]);
    if (!(await hit(env, `app:lieux:${who}`, 300, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu'))) return fail(FULL, 429);
    try { return json(await places(q, COORD.test(near || '') ? near : null)); } catch (e) { console.error('lieux', e.message); return fail('Recherche indisponible', 502); }
  }
  if (path === '/api/quota' && method === 'GET') return json(await usage(env, who));
  if (path === '/api/fare' && method === 'GET') {
    const g = (k, re) => { const x = url.searchParams.get(k) || ''; return re.test(x) ? x : ''; }, pair = (k) => { const x = g(k, COORD); return x ? x.split(',').map(Number) : null; };
    const q = { a: pair('a'), b: pair('b'), day: g('day', /^20\d\d-\d\d-\d\d$/), time: g('time', /^\d\d:\d\d$/), op: (url.searchParams.get('op') || '').slice(0, 60), line: (url.searchParams.get('line') || '').slice(0, 40), crs: g('crs', /^[A-Z]{3}$/), crsTo: g('crsTo', /^[A-Z]{3}$/), uic: g('uic', /^85\d{5}$/), uicTo: g('uicTo', /^85\d{5}$/) };
    if (!q.a || !q.b || !q.day || !q.time) return fail('Trajet invalide');
    if (!(await hit(env, `prix:${who}`, 120, 3600))) return fail('Réessaie plus tard', 429);
    const [price, fx] = await Promise.all([fare(q, { get: (k) => getKv(env, k), set: (k, v) => setKv(env, k, v), take: (k) => spend(env, who, k === 'gb' ? 'gb' : 'prix') }), lastRates(env)]);
    return json({ price, fx: { EUR: fx.EUR, GBP: fx.GBP } });
  }
  if (path === '/api/sky' && method === 'GET') {
    const at = url.searchParams.get('at') || '';
    if (!COORD.test(at)) return fail('Lieu invalide');
    if (!(await hit(env, `app:ciel:${who}`, 60, 3600))) return fail('Réessaie plus tard', 429);
    try { return json(await skyAt(env, at)); } catch (e) { console.error('ciel', e.message); return fail('Météo indisponible', 502); }
  }
  if (path === '/api/near' && method === 'GET') {
    const at = url.searchParams.get('at') || '';
    if (!COORD.test(at)) return fail('Lieu invalide');
    if (!(await hit(env, `app:autour:${who}`, 120, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu'))) return fail(FULL, 429);
    try { return json(await nearby(at)); } catch (e) { console.error('autour', e.message); return fail('Départs indisponibles', 502); }
  }
  if (path === '/api/routes' && method === 'GET') {
    const g = (k) => url.searchParams.get(k) || '', time = new Date(g('time') || Date.now());
    if (!COORD.test(g('from')) || !COORD.test(g('to')) || Number.isNaN(+time) || (g('via') && !STATION.test(g('via')) && !COORD.test(g('via')))) return fail('Trajet invalide');
    const stay = Math.min(720, Math.max(0, Math.round(Number(g('stay')) || 0)));
    if (!(await hit(env, `app:trajets:${who}`, 90, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu'))) return fail(FULL, 429);
    let list;
    try {
      let via = g('via'), coach = g('coach') === '1';
      if (COORD.test(via)) { const near = await stopNear(via); if (!near) return json([]); via = near.id; coach ||= near.road; }
      list = await routes(g('from'), g('to'), time.toISOString(), g('arrive') === '1', coach, via, stay);
    } catch (e) { console.error('trajets', e.message); return fail('Calculateur indisponible', 502); }
    // Contrôle auprès de la source officielle du pays (Realtime Trains, horaire suisse) : le train circule-t-il vraiment ce jour-là ?
    // Au plus trois gares par recherche ; un train absent est signalé, jamais présenté comme sûr.
    const key = await getKv(env, 'ukkey'), store = { get: (x) => getKv(env, x), set: (x, v) => setKv(env, x, v), take: (id) => spend(env, who, id) };
    const groups = new Map();
    for (const l of list.flatMap((i) => i.legs)) {
      if (l.mode !== 'train' || !(l.ch || (l.crs && key))) continue;
      const k = l.crs || l.from;
      groups.set(k, [...(groups.get(k) || []), l]);
    }
    await Promise.all([...groups].slice(0, 3).map(async ([k, legs]) => {
      legs.sort((a, b) => a.start.localeCompare(b.start));
      try {
        const rows = await official(env, k, legs[0], key, store);
        const last = legs[0].start.slice(0, 11) + (rows.at(-1)?.time || '00:00');
        for (const l of legs) {
          const r = rowOf(rows, l);
          if (r) Object.assign(l, { checked: true, platform: r.platform || l.platform, depDelay: r.future ? null : r.delay ?? l.depDelay, cancelled: r.cancelled, cars: r.cars, uid: r.uid });
          else if (l.start.slice(0, 16) <= last) l.checked = false;
        }
      } catch (e) { console.error('contrôle', k, e.message); }
    }));
    // Finlande, Norvège, Belgique, Suède, Allemagne : quai et retard à la source nationale, pour les six premiers trains des trois prochaines heures.
    await swedishReady(env);
    const soon = [...new Map(list.flatMap((i) => i.legs).filter((l) => hasDirect(l) && new Date(l.start) - Date.now() < 3 * 3600e3).map((l) => [`${l.operator}${l.line}${l.start}${l.to}`, l])).values()].slice(0, 6);
    if (soon.length && (await spend(env, who, 'eu', soon.length))) await Promise.all(soon.map(async (l) => { const d = await direct(l); if (d) for (const x of list.flatMap((i) => i.legs)) if (x.start === l.start && x.line === l.line && x.operator === l.operator && x.to === l.to) Object.assign(x, { platform: d.platform || x.platform, arrPlatform: d.arrPlatform || x.arrPlatform, depDelay: d.dep ?? x.depDelay, arrDelay: d.arr ?? x.arrDelay, cancelled: d.cancelled, checked: true, ...(d.db ? { db: true } : {}) }); }));
    return json(list);
  }

  // Voitures d'un train cherché, à l'ouverture de sa fiche : la rame du jour si elle est publiée, sinon celle du même train la dernière fois qu'il a roulé.
  if (path === '/api/wagons' && method === 'GET') {
    const g = (k) => (url.searchParams.get(k) || '').slice(0, 80), l = { mode: 'train', line: g('line'), operator: g('operator'), headsign: g('headsign'), from: g('from'), to: g('to'), start: g('start').slice(0, 25), crs: /^[A-Z]{3}$/.test(g('crs')) ? g('crs') : null, crsTo: /^[A-Z]{3}$/.test(g('crsTo')) ? g('crsTo') : null, ch: g('ch') === '1', ...(g('se') === '1' ? { se: true } : {}) };
    const wait = Date.parse(l.start) - Date.now();
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d[+-]\d\d:\d\d$/.test(l.start) || !(Math.abs(wait) < 60 * 864e5) || !l.from || !l.to) return fail('Trajet invalide');
    if (!(await hit(env, `app:rames:${who}`, 60, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    const id = `live:wag:${(await sha256(JSON.stringify(l))).slice(0, 24)}`, old = await getJson(env, id);
    if (old && Date.now() - old.at < (old.data ? 20 : 5) * 60000) return json(old.data);
    const store = { get: (x) => getKv(env, x), set: (x, v) => setKv(env, x, v), take: (x) => spend(env, who, x) };
    let data = null;
    try {
      await swedishReady(env);
      // National Rail se compte tout seul ; les autres sources, ici.
      const gb = !!l.crs, nre = gb && l.crsTo ? await getKv(env, 'nrekey') : null;
      if (wait < 24 * 3600e3 && wait > -3600e3 && (gb ? nre : await spend(env, who, l.ch ? 'ch' : 'eu'))) { const x = (await formations({ legs: [l] }, nre, store)).find((y) => y.cars || y.count); if (x) data = { cars: x.cars || null, count: x.count || x.cars.filter((c) => c.t !== 'locomotive').length, loose: !!x.loose }; }
      const key = !data && gb && (await getKv(env, 'ukkey'));
      if (key) {
        const at = (n) => new Date(Date.parse(`${l.start.slice(0, 16)}Z`) - n * 864e5).toISOString().slice(0, 16) + l.start.slice(16), back = Math.max(0, Math.ceil(wait / 864e5));
        for (const n of [...new Set([0, back])]) {
          if (n > 7 || (!n && wait > 36 * 3600e3)) continue;
          const leg = { ...l, start: at(n) }, r = rowOf(await official(env, l.crs, leg, key, store, 20 * 60000), leg);
          if (r?.cars) { data = { count: r.cars, uid: n ? undefined : r.uid, ...(n ? { day: leg.start.slice(0, 10) } : {}) }; break; }
        }
      }
    } catch (e) { console.error('voitures', e.message); return fail('Composition indisponible', 502); }
    await setKv(env, id, JSON.stringify({ at: Date.now(), data }));
    return json(data);
  }

  // Chemin à pied depuis ma position, et tracé d'un trajet cherché.
  if (path === '/api/shape' && method === 'GET') {
    // legs=mode,lat,lon,lat,lon,départ;…
    const legs = (url.searchParams.get('legs') || '').split(';').map((x) => { const [mode, a, b, c, d, start] = x.split(','); return { mode, a: [+a, +b], b: [+c, +d], start }; });
    if (!legs.length || legs.length > 24 || legs.some((l) => !/^(walk|train|metro|tram|bus|coach|other)$/.test(l.mode) || !COORD.test(l.a.join()) || !COORD.test(l.b.join()) || Number.isNaN(Date.parse(l.start)))) return fail('Trajet invalide');
    if (!(await hit(env, `app:chemins:${who}`, 90, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 2))) return fail(FULL, 429);
    try { return json(await shape(legs)); } catch (e) { console.error('tracé', e.message); return fail('Tracé indisponible', 502); }
  }
  if (path === '/api/retrace' && method === 'POST') {
    const { id, at } = await request.json().catch(() => ({}));
    if (!COORD.test(String(at))) return fail('Position invalide');
    const item = (await getTrip(env, t))?.items.find((i) => i.id === id && i.type === 'train'), all = await getJson(env, kk(t, 'tracks'));
    if (!item || !all?.[id]?.line) return fail('Introuvable', 404);
    if (!(await hit(env, `app:voie:${who}`, 12, 3600))) return fail('Réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 5))) return fail(FULL, 429);
    let next = null;
    try { next = await retrace(item, all[id], String(at).split(',').map(Number)); } catch (e) { console.error('voie', e.message); return fail('Tracé indisponible', 502); }
    if (next) await setKv(env, kk(t, 'tracks'), JSON.stringify({ ...all, [id]: next }));
    return json({ track: next });
  }
  if (path === '/api/way' && method === 'GET') {
    const from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
    if (!COORD.test(from) || !COORD.test(to)) return fail('Trajet invalide');
    if (!(await hit(env, `app:chemins:${who}`, 90, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu'))) return fail(FULL, 429);
    // « best » : le meilleur trajet du moment, métro et bus compris.
    const p = (v) => v.split(',').map(Number);
    try { return json(url.searchParams.get('best') ? await transfer(p(from), p(to), new Date().toISOString()) : await walk(from, to)); } catch (e) { console.error('chemin', e.message); return fail('Tracé indisponible', 502); }
  }

  if (path === '/api/train' && method === 'GET') {
    const id = url.searchParams.get('id') || '';
    if (!/^\d{8}_\d\d:\d\d_.{3,180}$/.test(id)) return fail('Train inconnu');
    if (!(await hit(env, `voyage:trains:${who}`, 90, 3600))) return fail('Trop de demandes, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 1))) return fail(FULL, 429);
    try { return json(await trainInfo(id)); } catch (e) { console.error('train', e.message); return fail('Détails indisponibles', 502); }
  }
  if (path === '/api/trains' && method === 'GET') {
    const at = url.searchParams.get('at') || '';
    if (!COORD.test(at)) return fail('Position invalide');
    if (!(await hit(env, `voyage:trains:${who}`, 90, 3600))) return fail('Trop de demandes, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 1))) return fail(FULL, 429);
    const res = await around(env, at, url.searchParams.get('wide') === '1');
    return res.ok ? json(await res.json()) : fail('Trains indisponibles', 502);
  }
  if (path === '/api/metro' && method === 'GET') {
    const at = url.searchParams.get('at') || '';
    if (!COORD.test(at)) return fail('Position invalide');
    if (!(await hit(env, `voyage:metro:${who}`, 150, 3600))) return fail('Trop de demandes, réessaie plus tard', 429);
    const p = at.split(',').map(Number);
    if (!inLondon(p) && !(await spend(env, who, 'eu', 1))) return fail(FULL, 429);
    try { return json(await metro(p)); } catch (e) { console.error('métro', e.message); return fail('Métros indisponibles', 502); }
  }

  // Quand partir pour les contrôles de l'Eurostar. Seule l'heure calculée est gardée, pour le rappel ; jamais la position.
  if (path === '/api/leave' && method === 'GET') {
    const from = url.searchParams.get('from') || '', item = (await getTrip(env, t))?.items.find((i) => i.id === url.searchParams.get('id')), g = gates(item);
    if (!COORD.test(from) || !g || !item.path) return fail('Trajet invalide');
    if (!(await hit(env, `app:chemins:${who}`, 90, 3600))) return fail('Trop de recherches, réessaie plus tard', 429);
    if (!(await spend(env, who, 'eu', 3))) return fail(FULL, 429);
    try {
      const w = await leaveBy(from.split(',').map(Number), item.path[0], g.goal, item.start.slice(16));
      if (w) await setKv(env, kk(t, `leave:${item.id}:${who}`), JSON.stringify({ ...w, k: item.start }));
      return json(w);
    } catch (e) { console.error('départ', e.message); return fail('Trajet indisponible', 502); }
  }

  // ---- dépenses
  if (path === '/api/fx' && method === 'GET') {
    const d = url.searchParams.get('day') || '';
    if (d && (!/^20\d\d-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d)))) return fail('Date invalide');
    if (!(await hit(env, `app:cours:${who}`, 200, 3600))) return fail('Trop de demandes, réessaie plus tard', 429);
    try { return json(await rates(env, d)); } catch (e) { console.error('cours', e.message); return fail('Cours indisponible', 502); }
  }
  if (path === '/api/costs' && method === 'POST') {
    // 400 : refusée pour de bon, le téléphone la retire de sa file. 503 : il la renverra.
    let error;
    try { error = await saveCost(env, await request.json().catch(() => ({})), who); } catch (e) { console.error('cours', e.message); return fail('Cours de change indisponible, réessaie', 503); }
    return error ? fail(error) : json({ ok: true });
  }
  const cm = path.match(/^\/api\/costs\/([\w-]{1,60})$/);
  if (cm && method === 'DELETE') { await env.DB.prepare('DELETE FROM tp_costs WHERE id = ?').bind(cm[1]).run(); return json({ ok: true }); }

  // ---- notifications
  if (path === '/api/push' && method === 'GET') return json({ key: (await vapid(env)).pub });
  if (path === '/api/push' && (method === 'POST' || method === 'DELETE')) {
    const b = await request.json().catch(() => ({}));
    const endpoint = String(b.endpoint || '');
    if (!goodEndpoint(endpoint) || endpoint.length > 1000) return fail('Abonnement invalide');
    if (method === 'DELETE') { await env.DB.prepare('DELETE FROM tp_push WHERE endpoint = ? AND who = ?').bind(endpoint, who).run(); return json({ ok: true }); }
    const sub = { endpoint, p256dh: String(b.keys?.p256dh || ''), auth: String(b.keys?.auth || '') };
    if (!/^[\w-]{80,100}$/.test(sub.p256dh) || !/^[\w-]{16,40}$/.test(sub.auth)) return fail('Abonnement invalide');
    const old = await env.DB.prepare('SELECT who FROM tp_push WHERE endpoint = ?').bind(endpoint).first();
    await env.DB.prepare('INSERT OR REPLACE INTO tp_push (endpoint, who, p256dh, auth) VALUES (?, ?, ?, ?)').bind(endpoint, who, sub.p256dh, sub.auth).run();
    const sent = old?.who === who && !b.test ? true : await send(env, sub, { title: 'Notifications activées', body: 'Départs, arrivées, quais et retards.', tag: 'ok' }).catch(() => false);
    return sent ? json({ ok: true }) : fail('Le service de notification a refusé l’envoi', 502);
  }

  // ---- réglages
  if (path === '/api/rtt') {
    if (method === 'POST') {
      const key = String((await request.json().catch(() => ({}))).token || '').trim().slice(0, 2000);
      if (!key) return fail('Clé vide');
      await setKv(env, 'ukkey', key);
      await env.DB.prepare("DELETE FROM tp_kv WHERE k = 'rtt_access' OR k LIKE 'live:%'").run();
    } else if (!(await hit(env, 'app:rtt', 20, 3600))) return fail('Réessaie plus tard', 429);
    const key = await getKv(env, 'ukkey');
    return json(key ? { set: true, ok: await rttOk(key, { get: (k) => getKv(env, k), set: (k, v) => setKv(env, k, v) }) } : { set: false });
  }
  // ---- personnes
  if (path === '/api/people') {
    if (viewer) return fail('Non autorisé', 403);
    if (method === 'GET') return json([...Object.entries(PEOPLE).map(([id, name]) => ({ id, name, role: id })), ...Object.entries(VIEWERS).map(([id, name]) => ({ id, name, role: 'guest' }))]);
    const b = await request.json().catch(() => ({}));
    if (method === 'POST') {
      const name = String(b.name || '').trim().slice(0, 40), mail = String(b.mail || '').trim(), role = b.role === 'partner' ? 'partner' : 'guest';
      if (!name || !/^\S+@\S+$/.test(mail)) return fail('Il manque le nom ou l’e-mail.');
      if (role === 'partner' && PEOPLE.partner) return fail('Le voyage commun a déjà deux voyageurs.');
      if (Object.keys(VIEWERS).length >= 20) return fail('20 invités au maximum');
      if (await mailTaken(env, mail)) return fail('Cette adresse est déjà utilisée.');
      const id = await addMember(env, name, mail, role);
      return json({ id, code: role === 'partner' ? await newAccess(env, id) : null });
    }
    if (method === 'DELETE') {
      if (b.id === 'owner' || b.id === who || !known(b.id)) return fail('Requête invalide');
      await removeMember(env, b.id);
      return json({ ok: true });
    }
  }
  if (path === '/api/nre') {
    if (method === 'POST') {
      const key = String((await request.json().catch(() => ({}))).token || '').trim();
      if (!/^[\w-]{16,200}$/.test(key)) return fail('Clé invalide');
      await setKv(env, 'nrekey', key);
      await env.DB.prepare("DELETE FROM tp_kv WHERE k LIKE 'live:%'").run();
    } else if (!(await hit(env, 'app:nre', 20, 3600))) return fail('Réessaie plus tard', 429);
    const key = await getKv(env, 'nrekey');
    return json(key ? { set: true, ok: await nreOk(key) } : { set: false });
  }
  if (path === '/api/se') {
    if (method === 'POST') {
      const key = String((await request.json().catch(() => ({}))).token || '').trim();
      if (!/^[\w-]{16,200}$/.test(key)) return fail('Clé invalide');
      await setKv(env, 'sekey', key); forgetSwedish();
      await env.DB.prepare("DELETE FROM tp_kv WHERE k LIKE 'live:%'").run();
    } else if (!(await hit(env, 'app:se', 20, 3600))) return fail('Réessaie plus tard', 429);
    const key = await getKv(env, 'sekey');
    if (!key) return json({ set: false });
    const test = await swedishOk(key);
    // Dernier essai gardé deux jours : départs publics de Stockholm, pour vérifier la lecture.
    await setKv(env, 'live:se:essai', JSON.stringify({ at: Date.now(), why: test.why, data: test.rows }));
    return json({ set: true, ok: test.ok });
  }
  if (path === '/api/de') {
    if (method === 'POST') {
      const b = await request.json().catch(() => ({})), key = germanKey(String(b.id || '').trim(), String(b.token || '').trim());
      if (!key) return fail('Clé invalide');
      await setKv(env, 'dekey', key); forgetSwedish();
      await env.DB.prepare("DELETE FROM tp_kv WHERE k LIKE 'live:%'").run();
    } else if (!(await hit(env, 'app:de', 20, 3600))) return fail('Réessaie plus tard', 429);
    const key = await getKv(env, 'dekey');
    return json(key ? { set: true, ok: await germanOk(key) } : { set: false });
  }
  if (path === '/api/access' && method === 'POST') {
    const b = await request.json().catch(() => ({}));
    // Les deux voyageurs donnent les codes ; un invité ne peut renouveler que le sien.
    if (typeof b.who !== 'string' || !known(b.who) || (viewer && b.who !== who)) return fail('Requête invalide');
    const code = await newAccess(env, b.who);
    const res = json({ code, link: `${url.origin}/k/${code}` });
    // Nouveau lien pour soi : cet appareil reste connecté.
    if (b.who === who) res.headers.set('Set-Cookie', await enter(env, who, await hashCode(code), request));
    return res;
  }
  if (path === '/api/wipe' && method === 'POST') {
    if ((await request.json().catch(() => ({}))).confirm !== 'EFFACER') return fail('Requête invalide');
    await wipe(env);
    return json({ ok: true });
  }

  // ---- ses propres appareils
  const sm = path.match(/^\/api\/sessions(?:\/([a-f0-9]{16}))?$/);
  if (sm) {
    const here = await tokenId(cookie(request, COOKIE)), list = await sessionsOf(env, who);
    if (method === 'GET' && !sm[1]) return json(list.map((x) => ({ id: x.id.slice(0, 16), name: x.agent, seen: x.seen, here: x.id === here })));
    if (method !== 'DELETE') return fail('Introuvable', 404);
    if (!sm[1]) { await dropSessions(env, who, here); return json({ ok: true }); }
    const one = list.find((x) => x.id.startsWith(sm[1])); if (!one) return fail('Introuvable', 404);
    await env.DB.prepare('DELETE FROM tp_sessions WHERE id = ?').bind(one.id).run();
    return json({ ok: true });
  }

  // ---- mes voyages
  if (path === '/api/trips' && method === 'POST') {
    const title = String((await request.json().catch(() => ({}))).title || '').trim().slice(0, 80);
    if (!title) return fail('Donne un nom au voyage');
    if ((await env.DB.prepare('SELECT count(*) n FROM tp_trips WHERE owner = ?').bind(who).first()).n >= 30) return fail('30 voyages au maximum');
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
    await env.DB.prepare('INSERT INTO tp_trips (id, owner, title, readers, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, who, title, '[]', new Date().toISOString()).run();
    await setKv(env, kk(id, 'trip'), JSON.stringify({ items: [] }));
    return json({ ok: true, id });
  }
  const tm = path.match(/^\/api\/trips\/(main|[a-z0-9]{8,20})(\/leave)?$/);
  // Quitter un voyage partagé : chacun peut se retirer lui-même.
  if (tm?.[2] && method === 'POST') {
    if (await ownerOf(env, tm[1], who) || !(await roleOf(env, tm[1], who, full))) return fail('Introuvable', 404);
    const list = await membersOf(env, tm[1]); delete list[who];
    await saveMembers(env, tm[1], { list });
    return json({ ok: true });
  }
  if (tm && !tm[2] && (method === 'PATCH' || method === 'DELETE')) {
    if (!(await ownerOf(env, tm[1], who)) || (tm[1] === 'main' && method === 'DELETE')) return fail('Introuvable', 404);
    if (method === 'DELETE') { await wipe(env, tm[1]); return json({ ok: true }); }
    const b = await request.json().catch(() => ({})), title = typeof b.title === 'string' ? b.title.trim().slice(0, 80) : '';
    const asked = b.members && typeof b.members === 'object' && !Array.isArray(b.members) ? Object.entries(b.members) : Array.isArray(b.readers) ? b.readers.map((w) => [w, 'read']) : null, common_ = tm[1] === 'main';
    // On ne touche qu'aux personnes qu'on voit ; les autres partages restent.
    let list = null;
    if (asked) { list = await membersOf(env, tm[1]); if (Array.isArray(b.readers)) list = {}; for (const [w, l] of asked) { if (typeof w !== 'string' || !known(w) || w === who || (common_ && Object.hasOwn(PEOPLE, w)) || (viewer && !Object.hasOwn(PEOPLE, w))) continue; if (LEVELS.includes(l)) list[w] = l; else delete list[w]; } }
    await saveMembers(env, tm[1], { title: title || undefined, list: list || undefined });
    return json({ ok: true });
  }

  if (path === '/api/trip' && method === 'PUT') {
    const text = await request.text();
    if (text.length > 600000) return fail('Trop gros', 413);
    let next; try { next = JSON.parse(text); } catch { return fail('JSON invalide'); }
    if (!Array.isArray(next?.items) || next.items.length > 300 || next.items.some((i) => !i || typeof i !== 'object' || !/^[\w-]{1,60}$/.test(i.id) || !/^\d{4}-\d\d-\d\d$/.test(i.day))) return fail('Itinéraire invalide');
    for (const i of next.items) delete i.key;
    const cur = (await getJson(env, kk(t, 'trip'))) || { items: [] }, gone = new Set(Array.isArray(next.gone) ? next.gone : []); delete next.gone;
    if (adding) {
      // Celui qui ajoute ne touche qu'à ses étapes : tout le reste vient de la version enregistrée.
      const kept = cur.items.filter((i) => i.by !== who), taken = new Set(kept.map((i) => i.id)), mine = next.items.filter((i) => i.by === who && !taken.has(i.id));
      if (mine.length > 60) return fail('60 étapes au maximum');
      next = { ...cur, items: [...kept, ...mine.map((i) => ({ ...i, links: (Array.isArray(i.links) ? i.links : []).filter((l) => Array.isArray(l) && /^https?:\/\//.test(l[1])) }))] };
    } else {
      // Un téléphone resté sur une version d'avant ne connaît pas ces réglages : son enregistrement ne les efface pas.
      for (const k of ['pass', 'checklist']) if (!(k in next) && k in cur) next[k] = cur[k];
      // Une copie un peu ancienne ne doit pas effacer ce qu'un autre vient d'ajouter.
      const have = new Set(next.items.map((i) => i.id));
      next.items.push(...cur.items.filter((i) => i.by && i.by !== who && !have.has(i.id) && !gone.has(i.id)));
    }
    next.items = unique(next.items);
    await setKv(env, kk(t, 'trip'), JSON.stringify(next));
    return json({ ok: true });
  }

  if (path === '/api/docs' && method === 'POST') {
    if (Number(request.headers.get('Content-Length') || 0) > MAX_UPLOAD) return fail('25 Mo au maximum', 413);
    const form = await request.formData();
    const files = form.getAll('files').filter((f) => typeof f === 'object');
    let owner = String(form.get('owner') || who);
    if (t !== 'main' || !['owner', 'partner', 'both'].includes(owner)) owner = who;
    // L'import du zip choisit l'identifiant : réimporter remplace, sans doublon.
    const asked = String(form.get('id') || '');
    const id = /^[\w-]{1,60}$/.test(asked) ? asked : crypto.randomUUID();
    const title = String(form.get('title') || '').trim().slice(0, 120) || files[0]?.name?.slice(0, 120);
    if (files.reduce((n, f) => n + f.size, 0) > MAX_UPLOAD) return fail('25 Mo au maximum', 413);
    if (!files.length || files.length > 12 || files.some((f) => !TYPES.test(f.type))) return fail('PDF ou image uniquement');
    const old = await env.DB.prepare('SELECT trip, files FROM tp_docs WHERE id = ?').bind(id).first();
    if (old && old.trip !== t) return fail('Non autorisé', 403);
    const stored = [];
    for (const [n, f] of files.entries()) {
      const v = Date.now().toString(36);
      const key = `files/${id}/${v}-${n}`;
      await putFile(env, key, await f.arrayBuffer());
      stored.push({ key, v, name: String(f.name).slice(0, 120), type: f.type, enc: 1 });
    }
    await env.DB.prepare('INSERT OR REPLACE INTO tp_docs (id, owner, item, title, files, created_at, trip) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, owner, String(form.get('item') || '').slice(0, 60) || null, title, JSON.stringify(stored), new Date().toISOString(), t).run();
    if (old) await env.MEDIA.delete(JSON.parse(old.files).map((f) => f.key));
    return json({ ok: true, id });
  }

  const dm = path.match(/^\/api\/docs\/([\w-]{1,60})$/);
  if (dm && method === 'DELETE') {
    const d = await env.DB.prepare('SELECT trip, owner, files FROM tp_docs WHERE id = ?').bind(dm[1]).first();
    if (!d || d.trip !== t || !visible(d)) return fail('Non autorisé', 403);
    await env.MEDIA.delete(JSON.parse(d.files).map((f) => f.key));
    await env.DB.prepare('DELETE FROM tp_docs WHERE id = ?').bind(dm[1]).run();
    return json({ ok: true });
  }
  return fail('Introuvable', 404);
}

export default {
  async fetch(request, env, ctx) {
    try { return await handle(request, env, ctx); } catch (e) { console.error(e.stack || e.message); return fail('Erreur serveur', 500); }
  },
  // Toutes les 10 min : vérifie que l'horloge tourne.
  async scheduled(event, env) { if (env.DB) { await schema(env); await wind(env); } },
};
export { PlannerClock } from './clock.js';
