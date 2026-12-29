// Budget partagé : chaque service extérieur a un plafond, volontairement sous sa vraie limite, compté pour tout le monde.
// Quand il se remplit, les invités s'arrêtent les premiers, puis « partner » ; « owner » (et l'horloge des notifications) garde la fin.
const HOUR = 3600;
export const LIMITS = {
  rtt: { name: 'Trains britanniques', max: 80, per: HOUR }, // vraie limite : 100 par heure et 10 par minute
  nre: { name: 'Écrans des gares britanniques', max: 60, per: HOUR }, // pas de chiffre publié
  ch: { name: 'Horaires suisses', max: 400, per: HOUR }, // pas de chiffre publié, usage raisonnable demandé
  eu: { name: 'Horaires européens', max: 500, per: HOUR }, // idem
  gb: { name: 'Prix britanniques', max: 8, per: HOUR }, // quelques dizaines d'appels puis quelques-uns par heure, d'après leur mode d'emploi
  prix: { name: 'Prix des billets', max: 60, per: HOUR },
  cf: { name: 'Serveur', max: 60000, per: 24 * HOUR }, // vraie limite : 100 000 requêtes par jour pour tout le site
};
export const SHARE = { owner: 1, partner: 0.85 };
export const cap = (id, who) => Math.floor(LIMITS[id].max * (SHARE[who] ?? 0.6));

// Réserve n appels. false : la part de cette personne est épuisée, rien n'est compté.
async function take(env, key, n, max, per) {
  const now = Math.floor(Date.now() / 1000);
  return !!(await env.DB.prepare(
    `INSERT INTO tp_rate (k, n, reset_at) SELECT ?1, ?2, ?3 WHERE ?2 <= ?5
     ON CONFLICT (k) DO UPDATE SET n = CASE WHEN reset_at < ?4 THEN ?2 ELSE n + ?2 END, reset_at = CASE WHEN reset_at < ?4 THEN ?3 ELSE reset_at END
     WHERE reset_at < ?4 OR n + ?2 <= ?5 RETURNING n`
  ).bind(key, n, now + per, now, max).first());
}
export async function spend(env, who, id, n = 1) {
  if (id === 'rtt' && !(await take(env, 'app:q:rtt:min', n, Math.floor(9 * (SHARE[who] ?? 0.6)), 60))) return false;
  return take(env, `app:q:${id}`, n, cap(id, who), LIMITS[id].per);
}
// Requêtes au serveur : une sur vingt est comptée, pour vingt. Le compteur ne doit pas coûter plus que ce qu'il mesure.
export const count = (env) => (Math.random() < 0.05 ? take(env, 'app:q:cf', 20, 1e12, LIMITS.cf.per) : null);
export async function usage(env, who) {
  const ids = Object.keys(LIMITS), now = Date.now(), { results } = await env.DB.prepare(`SELECT k, n, reset_at FROM tp_rate WHERE k IN (${ids.map(() => '?').join()})`).bind(...ids.map((i) => `app:q:${i}`)).all();
  return ids.map((id) => { const r = results.find((x) => x.k === `app:q:${id}` && x.reset_at * 1000 > now); return { id, name: LIMITS[id].name, used: r?.n || 0, max: LIMITS[id].max, cap: cap(id, who), until: r ? r.reset_at * 1000 : null }; });
}
