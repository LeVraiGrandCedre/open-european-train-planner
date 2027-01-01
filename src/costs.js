// Dépenses à deux, soldées en francs suisses.
// Le jour même : cours du marché en direct (Coinbase, puis Kraken, sans clé), contrôlé par le cours de référence.
// Jour passé : cours de référence de la Banque centrale européenne (frankfurter.dev). Une fois appliqué, un cours ne bouge plus.
import { PEOPLE, getKv, setKv, getJson } from './store.js';
import { agent } from './config.js';
import { CATS, cents, guess, keptChf } from '../public/calc.js';

const CURRENCIES = ['CHF', 'GBP', 'EUR'];
const FRESH = 5 * 60e3;
const ask = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': agent() }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
};
const SOURCES = [
  async () => {
    const one = async (c) => Number((await ask(`https://api.coinbase.com/v2/exchange-rates?currency=${c}`)).data.rates.CHF);
    const [GBP, EUR] = await Promise.all([one('GBP'), one('EUR')]);
    return { GBP, EUR };
  },
  async () => {
    const r = (await ask('https://api.kraken.com/0/public/Ticker?pair=EURCHF,GBPUSD,USDCHF')).result;
    const mid = (k) => { const t = Object.entries(r).find(([n]) => n.replace(/^Z(?=.{7}$)|Z(?=...$)/g, '') === k)[1]; return (Number(t.a[0]) + Number(t.b[0])) / 2; };
    return { GBP: mid('GBPUSD') * mid('USDCHF'), EUR: mid('EURCHF') };
  },
];

// Cours de référence d'un jour (le dernier publié si c'est un week-end ou un jour férié).
async function reference(env, cur, d) {
  const k = `fx:${cur}:${d}`, saved = await getKv(env, k);
  if (saved) return Number(saved);
  const v = (await ask(`https://api.frankfurter.dev/v1/${d}?base=${cur}&symbols=CHF`)).rates?.CHF;
  if (!(v > 0)) throw new Error('cours absent');
  // Aujourd'hui, la BCE n'a peut-être pas encore publié : ce serait le cours d'hier, qu'on ne fige pas.
  if (d < new Date().toISOString().slice(0, 10)) await setKv(env, k, String(v));
  return v;
}
// Un cours en direct qui s'écarte de plus de 4 % de la référence est écarté.
export const sane = (live, ref) => ['GBP', 'EUR'].every((c) => live[c] > 0 && (ref?.[c] ? Math.abs(live[c] / ref[c] - 1) < 0.04 : live[c] > 0.5 && live[c] < 2));

// { GBP, EUR, at } en direct, ou { GBP, EUR, day } pour un jour passé.
export async function rates(env, day) {
  const now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
  const daily = async (d) => { const [GBP, EUR] = await Promise.all([reference(env, 'GBP', d), reference(env, 'EUR', d)]); return { GBP, EUR }; };
  if (day && day < today) return { ...(await daily(day)), day };
  const old = await getJson(env, 'fx:live');
  if (old && now - old.at < FRESH) return old;
  const ref = await daily(today).catch(() => null);
  for (const source of SOURCES) {
    try {
      const live = await source();
      if (!sane(live, ref)) throw new Error('cours incohérent');
      const out = { ...live, at: now };
      await setKv(env, 'fx:live', JSON.stringify(out));
      return out;
    } catch (e) { console.error('cours', e.message); }
  }
  if (ref) return { ...ref, day: today };
  if (old) return old;
  throw new Error('aucun cours');
}
// Dernier cours connu, sans appel extérieur : sert d'estimation hors ligne.
export const lastRates = async (env) => (await getJson(env, 'fx:live')) || { GBP: Number(await getKv(env, 'fx:GBP')) || 1.1, EUR: Number(await getKv(env, 'fx:EUR')) || 0.93 };

export async function listCosts(env) {
  const { results } = await env.DB.prepare('SELECT id, title, amount, currency, chf, payer, split, day, cat, fixed, "by" AS author, created_at, edit_by, edit_at FROM tp_costs ORDER BY day DESC, created_at DESC').all();
  return results;
}
export async function saveCost(env, b, who) {
  const amount = cents(Number(b.amount)) / 100, title = String(b.title || '').trim().slice(0, 120);
  if (!/^[\w-]{1,60}$/.test(b.id || '') || !title || !(amount && Math.abs(amount) < 1e6)) return 'Montant ou intitulé manquant';
  if (!CURRENCIES.includes(b.currency) || !Object.hasOwn(PEOPLE, b.payer) || !['both', 'owner', 'partner'].includes(b.split) || !/^\d{4}-\d\d-\d\d$/.test(b.day || '') || Number.isNaN(Date.parse(b.day))) return 'Dépense invalide';
  const cat = b.cat === 'versement' || CATS.includes(b.cat) ? b.cat : title === 'Remboursement' ? 'versement' : guess(title);
  if (cat === 'versement' && (amount < 0 || b.currency !== 'CHF' || b.split === 'both' || b.split === b.payer)) return 'Versement invalide';
  const c = { amount, currency: b.currency, day: b.day, chf: Number(b.chf), ...(b.fixed == null ? {} : { fixed: !!b.fixed }) };
  if (Math.abs(c.chf) >= 1e6) return 'Montant invalide';
  const old = await env.DB.prepare('SELECT title, amount, currency, chf, payer, split, day, cat, fixed, edit_by, edit_at FROM tp_costs WHERE id = ?').bind(b.id).first();
  const chf = keptChf(c, old) ?? cents(amount * (await rates(env, b.day))[b.currency]) / 100;
  const fixed = b.currency !== 'CHF' && c.chf && c.chf > 0 === amount > 0 && (c.fixed ?? true) ? 1 : 0;
  // Qui l'a ajoutée ne change pas ; une correction qui change quelque chose est signée et datée.
  const now = new Date().toISOString(), next = { title, amount, currency: b.currency, chf, payer: b.payer, split: b.split, day: b.day, cat };
  const changed = old && Object.entries(next).some(([k, v]) => (k === 'cat' ? old.cat && old.cat !== v : old[k] !== v));
  await env.DB.prepare('INSERT OR REPLACE INTO tp_costs (id, title, amount, currency, chf, payer, split, day, by, cat, fixed, created_at, edit_by, edit_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, coalesce((SELECT "by" FROM tp_costs WHERE id = ?1), ?9), ?10, ?11, coalesce((SELECT created_at FROM tp_costs WHERE id = ?1), ?12), ?13, ?14)')
    .bind(b.id, title, amount, b.currency, chf, b.payer, b.split, b.day, who, cat, fixed, now, changed ? who : old?.edit_by ?? null, changed ? now : old?.edit_at ?? null).run();
  return null;
}
