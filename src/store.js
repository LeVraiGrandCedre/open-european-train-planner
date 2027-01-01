// Données : tables tp_* (D1) et fichiers chiffrés (R2).
import { setSwedish } from './pays.js';
import { setGerman } from './allemagne.js';
import { unique } from '../public/calc.js';
import { sha256, safeEqual, randomToken, randomHex, b64url } from './auth.js';

// Les personnes sont créées dans l'interface. « owner » installe et garde la priorité ; « partner » partage le voyage
// commun et les dépenses, au même niveau. Les invités lisent ce voyage avec leur adresse seule (sans billets, codes ni
// dépenses) ; avec un code en plus, ils ont leurs propres voyages, que personne ne voit sans y être invité.
export const PEOPLE = {}, VIEWERS = {};
export async function loadPeople(env) {
  const { results } = await env.DB.prepare('SELECT id, name, role FROM tp_members ORDER BY created_at').all();
  for (const o of [PEOPLE, VIEWERS]) for (const k of Object.keys(o)) delete o[k];
  for (const r of results) (r.role === 'guest' ? VIEWERS : PEOPLE)[r.id] = r.name;
}
export async function addMember(env, name, mail, role) {
  const id = role === 'guest' ? `guest${randomHex(4)}` : role;
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO tp_members (id, name, role, created_at) VALUES (?, ?, ?, ?)').bind(id, name, role, new Date().toISOString()),
    env.DB.prepare('DELETE FROM tp_mails WHERE who = ?').bind(id),
    env.DB.prepare('INSERT INTO tp_mails (hash, who) VALUES (?, ?)').bind(await hashMail(mail), id),
  ]);
  await loadPeople(env);
  return id;
}
export const mailTaken = async (env, mail) => !!(await env.DB.prepare('SELECT 1 FROM tp_mails WHERE hash = ?').bind(await hashMail(mail)).first());
// Retire une personne, ses accès et ses voyages. Ses billets du voyage commun partent avec elle.
export async function removeMember(env, id) {
  const { results: trips } = await env.DB.prepare('SELECT id FROM tp_trips WHERE owner = ?').bind(id).all();
  for (const t of trips) await wipe(env, t.id);
  const { results: docs } = await env.DB.prepare('SELECT id, files FROM tp_docs WHERE owner = ?').bind(id).all();
  if (docs.length) await env.MEDIA.delete(docs.flatMap((d) => JSON.parse(d.files).map((f) => f.key)));
  const run = (q) => env.DB.prepare(q).bind(id);
  await env.DB.batch([run('DELETE FROM tp_docs WHERE owner = ?'), run('DELETE FROM tp_people WHERE id = ?'), run('DELETE FROM tp_mails WHERE who = ?'), run('DELETE FROM tp_push WHERE who = ?'), run('DELETE FROM tp_members WHERE id = ?'), env.DB.prepare('DELETE FROM tp_sessions WHERE ref LIKE ?').bind(`${id}:%`)]);
  for (const { id: x } of [{ id: 'main' }, ...(await env.DB.prepare('SELECT id FROM tp_trips').all()).results]) { const list = await membersOf(env, x); if (Object.hasOwn(list, id)) { delete list[id]; await saveMembers(env, x, { list }); } }
  await loadPeople(env);
}

let ready = false;
export async function schema(env) {
  if (ready) return;
  const run = (q) => env.DB.prepare(q);
  await env.DB.batch([
    run('CREATE TABLE IF NOT EXISTS tp_people (id TEXT PRIMARY KEY, code_hash TEXT NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_docs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, item TEXT, title TEXT NOT NULL, files TEXT NOT NULL, created_at TEXT NOT NULL, trip TEXT NOT NULL DEFAULT \'main\')'),
    run('CREATE TABLE IF NOT EXISTS tp_sessions (id TEXT PRIMARY KEY, ref TEXT NOT NULL, expires_at INTEGER NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_push (endpoint TEXT PRIMARY KEY, who TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_mails (hash TEXT PRIMARY KEY, who TEXT NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_sent (k TEXT PRIMARY KEY, at INTEGER NOT NULL)'),
    run('CREATE TABLE IF NOT EXISTS tp_costs (id TEXT PRIMARY KEY, title TEXT NOT NULL, amount REAL NOT NULL, currency TEXT NOT NULL, chf REAL NOT NULL, payer TEXT NOT NULL, split TEXT NOT NULL, day TEXT NOT NULL, by TEXT, created_at TEXT NOT NULL, cat TEXT, fixed INTEGER)'),
    run('CREATE TABLE IF NOT EXISTS tp_trips (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, readers TEXT NOT NULL, created_at TEXT NOT NULL)'),
    run("CREATE TABLE IF NOT EXISTS tp_members (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL)"),
    run('CREATE TABLE IF NOT EXISTS tp_rate (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset_at INTEGER NOT NULL)'),
  ]);
  // Colonnes ajoutées après coup.
  for (const [table, cols] of [['tp_costs', [['cat', 'TEXT'], ['fixed', 'INTEGER'], ['edit_by', 'TEXT'], ['edit_at', 'TEXT']]], ['tp_docs', [['trip', "TEXT NOT NULL DEFAULT 'main'"]]], ['tp_sessions', [['agent', 'TEXT'], ['seen', 'INTEGER']]]]) {
    const { results } = await run(`SELECT name FROM pragma_table_info('${table}')`).all();
    for (const [name, type] of cols) if (!results.some((c) => c.name === name)) await run(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`).run().catch((e) => { if (!/duplicate column/i.test(e.message)) throw e; });
  }
  ready = true;
}

export const getKv = async (env, k) => (await env.DB.prepare('SELECT v FROM tp_kv WHERE k = ?').bind(k).first())?.v ?? null;
export const setKv = (env, k, v) => env.DB.prepare('INSERT OR REPLACE INTO tp_kv (k, v) VALUES (?, ?)').bind(k, v).run();
// Clés suédoise et allemande prêtes pour cette minute, sans relire la base à chaque train.
let seAt = 0;
export const swedishReady = async (env, now = Date.now()) => { if (now - seAt < 60e3) return; seAt = now; const [se, de] = await Promise.all([getKv(env, 'sekey'), getKv(env, 'dekey')]); setSwedish(se); setGerman(de); };
export const forgetSwedish = () => { seAt = 0; };
export const getJson = async (env, k) => JSON.parse((await getKv(env, k)) || 'null');

// ---- voyages. « main » est le voyage commun ; les autres ont un propriétaire, et des lecteurs qu'il choisit.
export const TRIP = /^(main|[a-z0-9]{8,20})$/;
export const kk = (t, k) => (t === 'main' ? k : `${k}:${t}`);
export const known = (who) => Object.hasOwn(PEOPLE, who) || Object.hasOwn(VIEWERS, who);
export const nameOf = (who) => PEOPLE[who] || VIEWERS[who];
// L'identifiant de cache d'une étape porte celui du voyage : deux voyages ne partagent jamais leur direct.
export async function getTrip(env, t) {
  const trip = await getJson(env, kk(t, 'trip'));
  if (trip) trip.items = unique(trip.items);
  if (trip && t !== 'main') for (const i of trip.items) i.key = `${t}.${i.id}`;
  return trip;
}
// ---- droits. 'edit' : organise. 'add' : lit, et ajoute ses propres étapes. 'read' : lit. null : ne sait même pas que le voyage existe.
// Les anciens partages étaient une simple liste de lecteurs.
export const LEVELS = ['read', 'add'];
export const members = (x) => {
  const v = typeof x === 'string' ? JSON.parse(x || '[]') : x || {};
  return Object.fromEntries((Array.isArray(v) ? v.map((w) => [w, 'read']) : Object.entries(v)).filter(([w, l]) => known(w) && LEVELS.includes(l)));
};
export async function mainInfo(env) {
  const x = await getJson(env, 'main:info');
  return { title: x?.title || '', members: members(x ? x.members : Object.keys(VIEWERS)) };
}
const level = (list, who) => (Object.hasOwn(list, who) ? list[who] : null);
export async function ownerOf(env, t, who) {
  if (t === 'main') return Object.hasOwn(PEOPLE, who);
  return (await env.DB.prepare('SELECT owner FROM tp_trips WHERE id = ?').bind(t).first())?.owner === who;
}
// full : la personne est entrée avec son code, pas seulement son adresse. Sans code, on ne fait que lire.
export async function roleOf(env, t, who, full) {
  if (t === 'main') { if (Object.hasOwn(PEOPLE, who)) return 'edit'; const l = level((await mainInfo(env)).members, who); return l && !full ? 'read' : l; }
  if (!full) return null;
  const row = await env.DB.prepare('SELECT owner, readers FROM tp_trips WHERE id = ?').bind(t).first();
  return !row ? null : row.owner === who ? 'edit' : level(members(row.readers), who);
}
export async function saveMembers(env, t, { title, list }) {
  if (t === 'main') { const old = await mainInfo(env); return setKv(env, 'main:info', JSON.stringify({ title: title ?? old.title, members: list ?? old.members })); }
  if (title) await env.DB.prepare('UPDATE tp_trips SET title = ? WHERE id = ?').bind(title, t).run();
  if (list) await env.DB.prepare('UPDATE tp_trips SET readers = ? WHERE id = ?').bind(JSON.stringify(list), t).run();
}
export async function membersOf(env, t) {
  if (t === 'main') return (await mainInfo(env)).members;
  return members((await env.DB.prepare('SELECT readers FROM tp_trips WHERE id = ?').bind(t).first())?.readers);
}
export async function listTrips(env, who, full) {
  const { results } = full ? await env.DB.prepare('SELECT id, owner, title, readers FROM tp_trips ORDER BY created_at').all() : { results: [] }, main = await mainInfo(env), pair = Object.hasOwn(PEOPLE, who);
  const rows = [{ id: 'main', title: main.title, list: main.members }, ...results.map((r) => ({ ...r, list: members(r.readers) }))].filter((r) => (r.id === 'main' ? pair : r.owner === who) || level(r.list, who)), out = [];
  for (const r of rows) {
    const trip = await getJson(env, kk(r.id, 'trip')), items = (trip?.items || []).filter((i) => i.day), days = items.flatMap((i) => [i.day, i.stop?.slice(0, 10) || i.day]).sort();
    if (r.id === 'main' && !items.length && !pair) continue;
    const mine = r.id === 'main' ? pair : r.owner === who;
    out.push({ id: r.id, title: r.title || (r.id === 'main' ? trip?.title || '' : ''), role: mine ? 'edit' : full ? r.list[who] : 'read', by: r.id === 'main' ? Object.values(PEOPLE).join(' & ') : nameOf(r.owner), owners: r.id === 'main' ? Object.keys(PEOPLE) : [r.owner], members: mine ? r.list : undefined, start: days[0] || null, stop: days.at(-1) || null, n: items.length });
  }
  return out;
}

// ---- accès. Alphabet sans 0/O ni 1/I : le code se tape à la main sur un téléphone.
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const normal = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40);
export const hashCode = (c) => sha256(`tp:${normal(c)}`);
export async function newAccess(env, who) {
  const code = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ALPHA[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO tp_people (id, code_hash) VALUES (?, ?)').bind(who, await hashCode(code)),
    env.DB.prepare('DELETE FROM tp_push WHERE who = ?').bind(who),
  ]);
  return code;
}
// Connexion : adresse e-mail et code ensemble. Un invité peut entrer avec l'adresse seule, en lecture. Seules les empreintes sont enregistrées.
const hashMail = (m) => sha256(`tp-mail:${String(m || '').trim().toLowerCase().slice(0, 200)}`);
export async function findPerson(env, mail, code) {
  const [byMail, byCode] = [await hashMail(mail), await hashCode(code)];
  const m = await env.DB.prepare('SELECT who FROM tp_mails WHERE hash = ?').bind(byMail).first();
  const c = await env.DB.prepare('SELECT id AS who FROM tp_people WHERE code_hash = ?').bind(byCode).first();
  if (m && Object.hasOwn(VIEWERS, m.who)) return { who: m.who, hash: c?.who === m.who ? byCode : byMail };
  return m && c && m.who === c.who && Object.hasOwn(PEOPLE, m.who) ? { who: c.who, hash: byCode } : null;
}
// Un nom d'appareil lisible, rien de plus : ni version, ni adresse.
export const deviceName = (ua) => { const s = String(ua || ''), os = /iPhone/.test(s) ? 'iPhone' : /iPad/.test(s) ? 'iPad' : /Android/.test(s) ? 'Android' : /Mac OS/.test(s) ? 'Mac' : /Windows/.test(s) ? 'Windows' : /Linux/.test(s) ? 'Linux' : '', app = /Edg/.test(s) ? 'Edge' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /CriOS|Chrome/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : ''; return [os, app].filter(Boolean).join(' · ') || null; };
export async function openSession(env, who, hash, seconds, ua) {
  const token = randomToken(24);
  await env.DB.prepare('INSERT INTO tp_sessions (id, ref, expires_at, agent, seen) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), `${who}:${hash.slice(0, 12)}`, Math.floor(Date.now() / 1000) + seconds, deviceName(ua), Date.now()).run();
  return token;
}
// Appareils encore valables d'une personne : une session dont l'empreinte ne correspond plus à rien est morte.
export async function sessionsOf(env, who) {
  const [{ results: s }, { results: c }, { results: m }] = await env.DB.batch([
    env.DB.prepare('SELECT id, ref, agent, seen FROM tp_sessions WHERE substr(ref, 1, ?) = ? AND expires_at > ? ORDER BY seen DESC').bind(who.length + 1, `${who}:`, Math.floor(Date.now() / 1000)),
    env.DB.prepare('SELECT code_hash h FROM tp_people WHERE id = ?').bind(who), env.DB.prepare('SELECT hash h FROM tp_mails WHERE who = ?').bind(who),
  ]);
  const good = new Set([...c, ...(Object.hasOwn(VIEWERS, who) ? m : [])].map((x) => x.h.slice(0, 12)));
  return s.filter((x) => good.has(x.ref.split(':')[1]));
}
export const dropSessions = (env, who, keep = '') => env.DB.prepare('DELETE FROM tp_sessions WHERE substr(ref, 1, ?) = ? AND id <> ?').bind(who.length + 1, `${who}:`, keep).run();
export const tokenId = (token) => sha256(token);
export async function readWho(env, token, ua) {
  if (!token || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const sid = await sha256(token), row = await env.DB.prepare('SELECT ref, expires_at, seen, agent FROM tp_sessions WHERE id = ?').bind(sid).first();
  // Dernier passage : noté deux fois par jour au plus.
  if (row && row.expires_at > Date.now() / 1000 && !(row.seen > Date.now() - 12 * 3600e3)) await env.DB.prepare('UPDATE tp_sessions SET seen = ?, agent = coalesce(agent, ?) WHERE id = ?').bind(Date.now(), deviceName(ua), sid).run();
  if (!row || row.expires_at < Date.now() / 1000) return null;
  // ref garde « personne:empreinte » : un accès recréé ou effacé coupe les anciennes sessions.
  const [who, mark] = row.ref.split(':');
  const p = await env.DB.prepare('SELECT code_hash FROM tp_people WHERE id = ?').bind(who).first();
  if (p && safeEqual(p.code_hash.slice(0, 12), mark || '')) return known(who) ? { who, full: true } : null;
  if (!Object.hasOwn(VIEWERS, who)) return null;
  const { results } = await env.DB.prepare('SELECT hash FROM tp_mails WHERE who = ?').bind(who).all();
  return results.some((m) => safeEqual(m.hash.slice(0, 12), mark || '')) ? { who, full: false } : null;
}
export const closeSession = async (env, token) => token && env.DB.prepare('DELETE FROM tp_sessions WHERE id = ?').bind(await sha256(token)).run();

// ---- fichiers, chiffrés (AES-GCM) avant d'arriver dans R2 : le stockage seul ne permet pas de les lire.
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function fileKey(env) {
  await env.DB.prepare("INSERT OR IGNORE INTO tp_kv (k, v) VALUES ('filekey', ?)").bind(b64url(crypto.getRandomValues(new Uint8Array(32)))).run();
  return crypto.subtle.importKey('raw', unb64(await getKv(env, 'filekey')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function putFile(env, key, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await fileKey(env), data));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  await env.MEDIA.put(key, out);
}
export async function getFile(env, f) {
  const obj = await env.MEDIA.get(f.key);
  if (!obj) return null;
  const buf = await obj.arrayBuffer();
  return f.enc ? crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(buf, 0, 12) }, await fileKey(env), new Uint8Array(buf, 12)) : buf;
}
// Efface un voyage et lui seul : ses billets, son programme, ses lieux. « main » emporte aussi les dépenses et les fichiers sans propriétaire.
export async function wipe(env, t = 'main') {
  const trip = await getJson(env, kk(t, 'trip')), ids = (trip?.items || []).map((i) => String(i.id));
  const { results } = await env.DB.prepare('SELECT trip, files FROM tp_docs').all(), files = (l) => l.flatMap((d) => JSON.parse(d.files).map((f) => f.key));
  const gone = files(results.filter((d) => d.trip === t)), kept = results.filter((d) => d.trip !== t), keep = new Set(files(kept));
  if (t === 'main') {
    let cursor;
    do {
      const list = await env.MEDIA.list({ prefix: 'files/', cursor });
      gone.push(...list.objects.map((o) => o.key).filter((k) => !keep.has(k)));
      cursor = list.truncated ? list.cursor : undefined;
    } while (cursor);
  }
  for (let n = 0; n < gone.length; n += 500) await env.MEDIA.delete(gone.slice(n, n + 500));
  const run = (q, ...a) => env.DB.prepare(q).bind(...a), key = (id) => (t === 'main' ? id : `${t}.${id}`);
  await env.DB.batch([
    run('DELETE FROM tp_docs WHERE trip = ?', t),
    run("DELETE FROM tp_kv WHERE k LIKE ?", `${kk(t, 'leave')}:%`),
    ...['trip', 'geo', 'tracks', 'meteo'].map((k) => run('DELETE FROM tp_kv WHERE k = ?', kk(t, k))),
    ...(t === 'main' ? [run('DELETE FROM tp_costs WHERE 1 = ?', 1)] : [run('DELETE FROM tp_trips WHERE id = ?', t)]),
    ...(kept.length ? [] : [run("DELETE FROM tp_kv WHERE k = 'filekey' AND 1 = ?", 1)]),
  ]);
  for (let n = 0; n < ids.length; n += 20) await env.DB.batch(ids.slice(n, n + 20).flatMap((id) => [...['live:', 'live:rame:', 'live:stops:', 'note:'].map((p) => run('DELETE FROM tp_kv WHERE k = ?', p + key(id))), run("DELETE FROM tp_sent WHERE instr(k, ?) > 0", `|${key(id)}:`)]));
}
