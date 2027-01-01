// Matrice des accès : chaque rôle × chaque adresse × chaque méthode, contre un serveur local vide.
// Une base vide, en français : node scripts/build.mjs fr && npx wrangler dev --port 8787 --persist-to /tmp/etat --var SETUP_CODE:secret
// puis : ETAT=/tmp/etat node test/access.mjs
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const B = 'http://localhost:8787', ROOT = fileURLToPath(new URL('../', import.meta.url));
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const sql = (q) => JSON.parse(execFileSync(process.env.WRANGLER || 'npx', [...(process.env.WRANGLER ? [] : ['wrangler']), 'd1', 'execute', 'train-planner', '--local', '--persist-to', process.env.ETAT, '--json', '--command', q], { cwd: ROOT, stdio: 'pipe' }).toString())[0].results;
// La base locale bloque Node plusieurs secondes : la connexion gardée ouverte est alors morte, on la rouvre.
const direct = globalThis.fetch; globalThis.fetch = (...a) => direct(...a).catch(() => direct(...a));
await fetch(`${B}/`);
// 0. installation : jamais sans le secret, et une page vide ne dit rien d'autre
const inst = (o) => fetch(`${B}/setup`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ name: 'Eve', mail: 'eve@example.ch', ...o }) });
const early = [(await fetch(`${B}/`, { redirect: 'manual' })).headers.get('location'), (await (await inst({ setup: 'faux' })).text()).includes('refusé'), (await inst({ setup: '' })).headers.get('set-cookie'), (await fetch(`${B}/api/me`)).status, sql('SELECT count(*) n FROM tp_members')[0].n];
const first = await inst({ setup: 'secret' }), code0 = (await first.text()).match(/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/)?.[0];
const CODE = { owner: 'ABCDEFGHJKLM', partner: 'MLKJHGFEDCBA' }, MAIL = { owner: 'a@example.ch', partner: 'b@example.ch', guest: 'c@example.ch' };
sql(`INSERT OR REPLACE INTO tp_people VALUES ${Object.entries(CODE).map(([w, c]) => `('${w}','${sha('tp:' + c)}')`)}`);
sql("INSERT OR REPLACE INTO tp_members VALUES ('owner','Ana','owner','1'),('partner','Ben','partner','2'),('guest','Chloé','guest','3')");
sql(`INSERT OR REPLACE INTO tp_mails VALUES ${Object.entries(MAIL).map(([w, m]) => `('${sha('tp-mail:' + m)}','${w}')`)}`);
const item = { id: 'x1', day: '2026-12-08', type: 'train', title: 'T', from: 'A', to: 'B', start: '2026-12-08T10:00+01:00', stop: '2026-12-08T11:00+01:00', info: ['SECRET-INFO'], book: { ref: 'SECRET-REF' }, seats: { owner: { seat: 'SECRET-SIEGE' } }, links: [['tel', 'tel:0'], ['site', 'https://example.ch']] };
sql(`INSERT OR REPLACE INTO tp_kv VALUES ('trip','${JSON.stringify({ items: [item] })}')`);
sql(`INSERT OR REPLACE INTO tp_docs (id, owner, item, title, files, created_at) VALUES ('dc','owner','x1','SECRET-DOC-C','[{"name":"a","type":"image/png","key":"files/none","v":"1"}]','1'),('dp','partner','x1','SECRET-DOC-P','[]','1'),('db','both','x1','SECRET-DOC-B','[]','1')`);
sql(`INSERT OR REPLACE INTO tp_costs (id,title,amount,currency,chf,payer,split,day,created_at) VALUES ('k','SECRET-COUT',1,'CHF',1,'owner','both','2026-12-08','1')`);

let bad = 0, n = 0; const t = (name, ok, got) => { n++; if (!ok) { bad++; console.log('ÉCHEC', name, got ?? ''); } };
const login = async (mail, code) => { const f = new URLSearchParams({ mail, code }); const r = await fetch(`${B}/login`, { method: 'POST', body: f, redirect: 'manual' }); return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], attrs: r.headers.get('set-cookie') || '', text: await r.text() }; };

t('installation protégée', early[0] === '/setup' && early[1] && early[2] === null && early[3] === 401 && early[4] === 0, early); t('installation réussie', !!code0 && !!first.headers.get('set-cookie'));
// 1. toutes les combinaisons adresse × code
const mails = { ...MAIL, vide: '', inconnu: 'z@example.ch', injection: "' OR 1=1 --" }, codes = { ...CODE, vide: '', faux: 'ZZZZZZZZZZZZ', injection: "' OR 1=1 --" }, refus = new Set(), S = {};
for (const [m, mail] of Object.entries(mails)) for (const [c, code] of Object.entries(codes)) {
  sql("DELETE FROM tp_rate") ; const r = await login(mail, code), should = m === 'guest' || (m === c && CODE[m]);
  t(`connexion ${m} + ${c}`, should ? r.status === 303 && r.cookie : r.status === 401 && !r.cookie, r.status);
  if (should) { S[m] = r.cookie; t('cookie protégé', /HttpOnly/i.test(r.attrs) && /SameSite/i.test(r.attrs) && /Secure/i.test(r.attrs) && /Path=\//i.test(r.attrs), r.attrs); } else refus.add(r.text.replace(/nonce="\w+"/g, ""));
}
t('un refus ne dit jamais ce qui est faux', refus.size === 1, refus.size);
sql("DELETE FROM tp_rate"); let last; for (let k = 0; k < 17; k++) last = await login('z@example.ch', 'x'); t('blocage après 15 essais', /Trop d’essais/.test(last.text)); t('bloqué même avec le bon code', (await login(MAIL.owner, CODE.owner)).status !== 303); sql("DELETE FROM tp_rate");

// 2. rôle × adresse × méthode
const READ = ['me', 'rame/x1', 'live/x1', 'board/x1', 'stops/x1', 'places', 'routes', 'wagons', 'way', 'shape', 'near', 'metro', 'trains', 'train', 'sky', 'quota', 'fare'], PRIVATE = ['fx', 'leave', 'trips', 'trips/abcdefgh', 'access', 'people', 'file/dc/0', 'push', 'sessions', 'sessions/0123456789abcdef', 'rtt', 'nre', 'se', 'de', 'docs/dc', 'docs', 'costs', 'costs/k', 'access', 'wipe', 'trip', 'trips/main', 'trips/main/leave', 'nimporte'];
const call = (path, method, cookie, headers = { 'X-App': '1' }) => fetch(`${B}/api/${path}`, { method, redirect: 'manual', headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers }, ...(method === 'GET' || method === 'HEAD' ? {} : { body: '{}' }) });
for (const path of [...READ, ...PRIVATE]) for (const method of ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
  for (const cookie of [null, 'tp_s=faux', `tp_s=${'a'.repeat(32)}`, `rv_s=${S.owner.split('=')[1]}`]) { const r = await call(path, method, cookie); t(`anonyme ${method} ${path}`, r.status === 401, r.status); }
  const v = await call(path, method, S.guest); const body = await v.text();
  if (/^sessions/.test(path)) t(`visite ${method} ${path} : ses appareils seulement`, v.status === 404 || v.status === 200, v.status); else if (method === 'GET' && READ.includes(path)) t(`visite GET ${path}`, v.status !== 401 && v.status !== 403, v.status); else t(`visite ${method} ${path}`, v.status === 403, v.status);
  t(`visite ${method} ${path} sans secret`, !/SECRET|tel:/.test(body), body.slice(0, 200));
  if (!['GET', 'HEAD'].includes(method)) {
    t(`sans en-tête ${method} ${path}`, (await call(path, method, S.owner, {})).status === 403);
    t(`autre site ${method} ${path}`, (await call(path, method, S.owner, { 'X-App': '1', Origin: 'https://mal.example' })).status === 403);
    t(`autre site (navigateur) ${method} ${path}`, (await call(path, method, S.owner, { 'X-App': '1', 'Sec-Fetch-Site': 'cross-site' })).status === 403);
  }
}
// 3. chacun ses billets
for (const [who, own, other] of [['owner', 'dc', 'dp'], ['partner', 'dp', 'dc']]) {
  const r = await call('me', 'GET', S[who]), me = await r.json(); t(`${who} : ses billets et les communs`, me.docs.map((d) => d.id).sort().join() === ['db', own].sort().join(), me.docs.map((d) => d.id));
  t(`${who} ne lit pas l’autre`, (await call(`file/${other}/0`, 'GET', S[who])).status === 404); const d = await call(`docs/${other}`, 'DELETE', S[who]); t(`${who} n’efface pas l’autre`, d.status === 403 || d.status === 404, d.status);
  t('jamais en cache', /no-store/.test(r.headers.get('cache-control')) && /noindex/.test(r.headers.get('x-robots-tag')), [...r.headers]);
}
t('rien n’a été effacé ni modifié', sql('SELECT (SELECT count(*) FROM tp_docs) d, (SELECT count(*) FROM tp_costs) c').every((x) => x.d === 3 && x.c === 1));
// 4. contenus piégés
const bad1 = await fetch(`${B}/api/docs`, { method: 'POST', headers: { Cookie: S.owner, 'X-App': '1' }, body: (() => { const f = new FormData(); f.set('title', 'x'); f.set('owner', 'both'); f.append('files', new File(['<script>1</script>'], 'a.html', { type: 'text/html' })); return f; })() }); t('fichier HTML refusé', bad1.status >= 400 && bad1.status < 500, bad1.status);
for (const p of ['../src/index.js', 'api/file/..%2f..%2fx/0', 'store.js', '.dev.vars', 'k/' + CODE.owner]) { const r = await fetch(`${B}/${p}`, { redirect: 'manual' }); t(`adresse ${p}`, r.status !== 200 || p.startsWith('k/'), r.status); }
for (const p of ['src/store.js', 'src/index.js', 'test/access.mjs', 'package.json', '.git/config', 'wrangler.jsonc', 'README.md']) t(`dépôt ${p}`, !/export|repositoryformat|d1_databases|train-planner/.test(await (await fetch(`${B}/${p}`)).text()));
// 5. un nouveau code coupe les anciennes sessions
sql(`UPDATE tp_people SET code_hash = '${sha('tp:NOUVEAUCODEX')}' WHERE id = 'partner'`); t('ancienne session coupée', (await call('me', 'GET', S.partner)).status === 401); t('l’autre reste connecté', (await call('me', 'GET', S.owner)).status === 200);
sql(`DELETE FROM tp_mails WHERE who = 'guest'`); t('spectateur retiré', (await call('me', 'GET', S.guest)).status === 401);
// 6. plusieurs voyages : cloison complète entre personnes
sql("DELETE FROM tp_rate"); sql(`INSERT OR REPLACE INTO tp_mails VALUES ('${sha('tp-mail:' + MAIL.guest)}','guest')`);
const j0 = (await login(MAIL.guest, '')).cookie, J = (cookie, path, method = 'GET', body, tt) => fetch(`${B}/api/${path}${tt ? `${path.includes('?') ? '&' : '?'}t=${tt}` : ''}`, { method, redirect: 'manual', headers: { Cookie: cookie, 'X-App': '1' }, ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }) });
t('sans code : pas de voyage à soi', (await J(j0, 'trips', 'POST', { title: 'x' })).status === 403); t('sans code : aucune notification', (await J(j0, 'push')).status === 403); t('sans code : ne peut pas s’en créer un', (await J(j0, 'access', 'POST', { who: 'guest' })).status === 403);
t('mauvais code', (await J(j0, 'unlock', 'POST', { code: 'ZZZZ' })).status === 403); t('code de Owner refusé à Guest', (await J(j0, 'unlock', 'POST', { code: CODE.owner })).status === 403); t('code pas encore créé', (await J(j0, 'unlock', 'POST', {})).status === 403);
const made = await (await J(S.owner, 'access', 'POST', { who: 'guest' })).json(); t('code donné par Owner', /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(made.code));
t('créer un code ne coupe pas sa lecture', (await J(j0, 'me')).status === 200); const up = await J(j0, 'unlock', 'POST', { code: made.code.toLowerCase() }), jf = up.headers.get('set-cookie')?.split(';')[0]; t('bon code', up.status === 200 && jf); t('ancienne session fermée', (await J(j0, 'me')).status === 401);
t('connexion directe avec adresse et code', (await login(MAIL.guest, made.code)).status === 303); t('code de Guest avec adresse de Owner', (await login(MAIL.owner, made.code)).status === 401);
for (const [p, m] of [['trip', 'PUT'], ['docs', 'POST'], ['costs', 'POST'], ['costs/k', 'DELETE'], ['wipe', 'POST'], ['rtt', 'GET'], ['rtt', 'POST'], ['nre', 'GET'], ['nre', 'POST'], ['se', 'GET'], ['se', 'POST'], ['de', 'GET'], ['de', 'POST'], ['fx', 'GET'], ['docs/dc', 'DELETE'], ['docs/db', 'DELETE']]) t(`Guest complet, voyage principal : ${m} ${p}`, (await J(jf, p, m, m === 'GET' ? undefined : { confirm: 'EFFACER', items: [] })).status === 403);
for (const w of ['owner', 'partner', 'x', null, '__proto__']) t(`Guest ne crée pas de code pour ${w}`, (await J(jf, 'access', 'POST', { who: w })).status === 400);
let mm = await (await J(jf, 'me')).text(); t('Guest complet : toujours sans secret du voyage principal', !/SECRET|tel:/.test(mm)); for (const d of ['dc', 'dp', 'db']) t(`Guest complet : billet ${d}`, (await J(jf, `file/${d}/0`)).status === 404);
const T1 = (await (await J(jf, 'trips', 'POST', { title: 'Berlin' })).json()).id; t('voyage créé', /^[a-z0-9]{12}$/.test(T1));
const mine = { items: [{ ...item, seats: { guest: { seat: 'SECRET-J' } }, res: [{ code: 'SECRET-J' }], info: ['SECRET-J'], book: {} }] }; t('écrit chez lui', (await J(jf, 'trip', 'PUT', mine, T1)).status === 200);
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]), F = (o = {}) => { const f = new FormData(); f.set('title', 'SECRET-J'); for (const [k, v] of Object.entries(o)) f.set(k, v); f.append('files', new File([png], 'b.png', { type: 'image/png' })); return f; };
const dj = await (await J(jf, 'docs', 'POST', F({ owner: 'both', id: 'jdoc' }), T1)).json(); t('billet ajouté', dj.id === 'jdoc'); t('billet relu à l’identique', Buffer.from(await (await J(jf, 'file/jdoc/0')).arrayBuffer()).equals(Buffer.from(png)));
t('un billet d’un autre voyage ne peut pas être écrasé', (await J(jf, 'docs', 'POST', F({ id: 'dc' }), T1)).status === 403); t('ni par Owner chez Guest', (await J(S.owner, 'docs', 'POST', F({ id: 'jdoc' }))).status === 403);
const others = [['anonyme', null], ['Owner', S.owner], ['Guest sans code', (await login(MAIL.guest, '')).cookie]];
// 7. droits par personne : rien, voir, ajouter. Le serveur décide, pas l'écran.
const main_ = async (ck) => (await J(ck, 'me')).json(), it = (id, o = {}) => ({ id, day: '2026-11-17', type: 'plan', title: id, ...o }), stored = () => JSON.parse(sql("SELECT v FROM tp_kv WHERE k='trip'")[0].v), visit = async () => (await login(MAIL.guest, '')).cookie;
for (const [n_, ck] of [['invité', jf], ['invité sans code', await visit()]]) for (const [p, m] of [['people', 'GET'], ['people', 'POST'], ['people/guest', 'DELETE'], ['trips/main', 'PATCH'], ['trips/main', 'DELETE']]) t(`${n_} n’administre pas : ${m} ${p}`, (await J(ck, p, m, m === 'GET' ? undefined : { title: 'pirate', members: { guest: 'add' }, name: 'x', mail: 'x@example.ch' })).status >= 400);
t('renommer le voyage commun', (await J(S.owner, 'trips/main', 'PATCH', { title: 'Écosse' })).status === 200 && (await main_(S.owner)).title === 'Écosse'); t('renommer ne change pas les droits', (await main_(jf)).viewer === true);
t('voir : pas d’écriture', (await J(jf, 'trip', 'PUT', { items: [it('j1', { by: 'guest' })] })).status === 403);
await J(S.owner, 'trips/main', 'PATCH', { members: { guest: 'add', owner: 'read', partner: null, pirate: 'add', __proto__: 'add' } }); t('droits enregistrés, organisateurs intouchables', JSON.stringify(JSON.parse(sql("SELECT v FROM tp_kv WHERE k='main:info'")[0].v).members) === '{"guest":"add"}' && (await main_(S.owner)).viewer !== true);
t('ajouter exige le code', (await J(await visit(), 'trip', 'PUT', { items: [it('j0', { by: 'guest' })] })).status === 403); const before = JSON.stringify(stored().items);
t('ajouter : son étape passe', (await J(jf, 'trip', 'PUT', { title: 'pirate', items: [it('x1', { title: 'écrasé' }), it('faux', { by: 'owner' }), it('nu'), it('j1', { by: 'guest', info: ['note'], links: [['x', 'javascript:alert(1)'], ['ok', 'https://a.ch']] })] })).status === 200);
t('ajouter : rien d’autre n’a bougé', JSON.stringify(stored().items.filter((i) => i.by !== 'guest')) === before && stored().title !== 'pirate' && stored().items.length === JSON.parse(before).length + 1); t('ajouter : lien piégé retiré', JSON.stringify(stored().items.at(-1).links) === '[["ok","https://a.ch"]]');
const ja = await (await J(jf, 'me')).text(); t('ajouter : toujours aucun secret', !/SECRET|tel:/.test(ja) && JSON.parse(ja).adds === true); for (const [p, m] of [['docs', 'POST'], ['costs', 'POST'], ['docs/dc', 'DELETE'], ['wipe', 'POST'], ['fx', 'GET']]) t(`ajouter ne donne pas ${m} ${p}`, (await J(jf, p, m, m === 'GET' ? undefined : { confirm: 'EFFACER' })).status === 403);
{
  const C = (o) => J(S.owner, 'costs', 'POST', { id: 'rx', title: 'Tour', amount: 20, currency: 'CHF', payer: 'partner', split: 'both', day: '2026-12-09', ...o }), row_ = (id) => sql(`SELECT * FROM tp_costs WHERE id = '${id}'`)[0];
  t('achat', (await C({})).status === 200); t('remboursement accepté, en négatif', (await C({ id: 'rx-r1', amount: -20 })).status === 200 && row_('rx-r1').chf === -20);
  t('remboursement en livres au cours de l’achat', (await C({ id: 'rx-r2', amount: -10, currency: 'GBP', chf: -11.05, fixed: true })).status === 200 && row_('rx-r2').chf === -11.05 && row_('rx-r2').fixed === 1);
  t('montant nul refusé', (await C({ id: 'ry', amount: 0 })).status === 400); t('règlement négatif refusé', (await C({ id: 'ry', amount: -5, cat: 'versement', split: 'owner' })).status === 400); t('montant énorme refusé', (await C({ id: 'ry', amount: -1e7 })).status === 400);
  for (const id of ['rx', 'rx-r1', 'rx-r2']) await J(S.owner, `costs/${id}`, 'DELETE');
}
const old_ = stored(); await J(S.owner, 'trip', 'PUT', { ...old_, items: old_.items.filter((i) => i.id !== 'j1') }); t('une vieille copie n’efface pas l’ajout d’un autre', stored().items.some((i) => i.id === 'j1')); await J(S.owner, 'trip', 'PUT', { ...old_, gone: ['j1'], items: old_.items.filter((i) => i.id !== 'j1') }); t('l’organisateur peut le retirer', !stored().items.some((i) => i.id === 'j1') && !('gone' in stored()));
await J(S.owner, 'trips/main', 'PATCH', { members: { guest: '' } }); for (const [n_, ck] of [['avec code', jf], ['sans code', await visit()]]) { const r = await J(ck, 'me'), b = await r.text(), d = JSON.parse(b); t(`retiré ${n_} : son accueil, sans le voyage`, r.status === 200 && d.trip === null && !d.trips.some((x) => x.id === 'main') && !d.geo && !d.tracks && !/SECRET|Écosse/.test(b)); for (const p of ['live/x1', 'stops/x1', 'board/x1', 'rame/x1']) t(`retiré ${n_} : ${p}`, (await J(ck, p)).status === 404); }
t('retiré : garde son voyage à lui', (await main_(jf)).trips.map((x) => x.id).join() === T1);
await J(S.owner, 'trips/main', 'PATCH', { members: { guest: 'read' } }); t('quitter de soi-même', (await J(jf, 'trips/main/leave', 'POST', {})).status === 200 && !(await main_(jf)).trips.some((x) => x.id === 'main')); t('un organisateur ne quitte pas', (await J(S.owner, 'trips/main/leave', 'POST', {})).status === 404);
// personnes
const add_ = (o) => J(S.owner, 'people', 'POST', o); t('invitation sans adresse refusée', (await add_({ name: 'Léa', mail: 'x' })).status === 400); const g1 = (await (await add_({ name: 'Léa', mail: 'Lea@Example.ch' })).json()).id; t('invitée', /^guest[0-9a-f]{8}$/.test(g1)); t('adresse déjà prise', (await add_({ name: 'X', mail: MAIL.owner })).status === 400); t('adresse jamais gardée en clair', !JSON.stringify(sql('SELECT * FROM tp_mails')).includes('ample.ch') && !JSON.stringify(sql('SELECT * FROM tp_kv')).toLowerCase().includes('lea@'));
const l0 = (await login('lea@example.ch', '')).cookie; t('entre, sans rien voir au départ', l0 && (await main_(l0)).trips.length === 0); await J(S.owner, 'trips/main', 'PATCH', { members: { [g1]: 'read' } }); const lv = await (await J(l0, 'me')).text(); t('voit le programme, pas les secrets', /"x1"/.test(lv) && !/SECRET|tel:/.test(lv)); t('ne voit pas les autres invités', !/Chloé/.test(lv));
// appareils et fiche d'une personne
const sess = async (ck) => (await J(ck, 'sessions')).json(), l2 = (await login('lea@example.ch', '')).cookie, mine_ = await sess(l0); t('ses appareils, et seulement les siens', mine_.length === 2 && mine_.filter((x) => x.here).length === 1 && mine_.every((x) => /^[a-f0-9]{16}$/.test(x.id)));
const alien = (await sess(S.owner)).find((x) => !mine_.some((y) => y.id === x.id)); t('ne coupe pas l’appareil d’un autre', !!alien && (await J(l0, `sessions/${alien.id}`, 'DELETE')).status === 404 && (await J(S.owner, 'me')).status === 200);
t('coupe un appareil à soi', (await J(l0, `sessions/${mine_.find((x) => !x.here).id}`, 'DELETE')).status === 200 && (await J(l2, 'me')).status === 401 && (await J(l0, 'me')).status === 200);
const l3 = (await login('lea@example.ch', '')).cookie; t('déconnecte les autres, pas soi', (await J(l0, 'sessions', 'DELETE')).status === 200 && (await J(l3, 'me')).status === 401 && (await J(l0, 'me')).status === 200 && (await J(S.owner, 'me')).status === 200);
t('retirée', (await J(S.owner, 'people', 'DELETE', { id: g1 })).status === 200 && (await J(l0, 'me')).status === 401 && !(await login('lea@example.ch', '')).cookie); t('plus aucune trace', !JSON.stringify([sql('SELECT * FROM tp_kv'), sql('SELECT * FROM tp_mails'), sql('SELECT ref FROM tp_sessions')]).includes(g1)); t('un organisateur ne se retire pas ainsi', (await J(S.owner, 'people', 'DELETE', { id: 'owner' })).status === 400);
for (const [name, ck] of others) for (const path of ['me', 'live/x1', 'board/x1', 'stops/x1', 'rame/x1', 'file/jdoc/0', 'trip', 'docs/jdoc', `trips/${T1}`, 'wipe', 'docs', 'costs']) for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) { const r = await J(ck || '', path, m, m === 'GET' ? undefined : { title: 'pirate', items: [], confirm: 'EFFACER' }, T1); const b = await r.text(); t(`${name} chez Guest : ${m} ${path}`, r.status >= 400 && !/SECRET/.test(b), r.status); }
t('identifiant inventé', (await J(jf, 'me', 'GET', undefined, 'abcdefgh2345')).status === 404); t('identifiant piégé', (await J(jf, 'me', 'GET', undefined, "x'%20OR%201=1")).status === 404);
// partage en lecture
await J(jf, `trips/${T1}`, 'PATCH', { readers: ['owner', 'pirate', 'guest', 5] }); const seen = await J(S.owner, 'me', 'GET', undefined, T1), txt = await seen.text(); t('partagé : Owner lit', seen.status === 200 && JSON.parse(txt).viewer === true); t('partagé : aucun billet, place, code ni note', !/SECRET/.test(txt)); t('partagé : fichier toujours fermé', (await J(S.owner, 'file/jdoc/0')).status === 404);
for (const [p, m] of [['trip', 'PUT'], ['docs', 'POST'], [`trips/${T1}`, 'DELETE'], [`trips/${T1}`, 'PATCH'], ['docs/jdoc', 'DELETE'], ['wipe', 'POST']]) t(`partagé : Owner ne modifie pas (${m} ${p})`, (await J(S.owner, p, m, { items: [], title: 'x', confirm: 'EFFACER' }, T1)).status >= 400);
t('liste de Owner', (await (await J(S.owner, 'me')).json()).trips.map((x) => `${x.id === T1 ? 'T1' : x.id}:${x.role}`).join() === 'main:edit,T1:read'); await J(jf, `trips/${T1}`, 'PATCH', { readers: [] }); t('partage retiré', (await J(S.owner, 'me', 'GET', undefined, T1)).status === 404);
for (const bad of [{ items: [null] }, { items: [{ id: '../x', day: '2026-12-08' }] }, { items: [{ id: 'a', day: 'x' }] }, { items: 'x' }, []]) t('programme invalide refusé', (await J(jf, 'trip', 'PUT', bad, T1)).status === 400);
// effacer l'un ne touche pas l'autre
t('Owner efface le voyage principal', (await J(S.owner, 'wipe', 'POST', { confirm: 'EFFACER' })).status === 200); t('le billet de Guest est intact et lisible', Buffer.from(await (await J(jf, 'file/jdoc/0')).arrayBuffer()).equals(Buffer.from(png))); t('voyage principal vidé', sql("SELECT count(*) n FROM tp_docs WHERE trip='main'")[0].n === 0);
t('Guest efface le sien', (await J(jf, `trips/${T1}`, 'DELETE')).status === 200); t('plus rien de Guest', sql(`SELECT (SELECT count(*) FROM tp_docs) d, (SELECT count(*) FROM tp_trips) t, (SELECT count(*) FROM tp_kv WHERE k LIKE '%${T1}%') k`).every((x) => x.d + x.t + x.k === 0)); t('fichier effacé', (await J(jf, 'file/jdoc/0')).status === 404);
console.log(`${n - bad}/${n} contrôles réussis`); process.exit(bad ? 1 : 0);
