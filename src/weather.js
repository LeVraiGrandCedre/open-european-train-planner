// Météo : institut norvégien MET (monde entier, gratuit, sans clé). Un lieu par passage, rafraîchi toutes les 6 h.
import { getJson, setKv, kk } from './store.js';
import { local } from './routes.js';
import { agent } from './config.js';

export const zoneOf = ([a, b]) => (a > 49.8 && b < 1.8 && a < 61 ? 'Europe/London' : 'Europe/Paris');
// Prévisions brutes vers un résumé par jour local : min, max, pluie (mm), vent (km/h) et ciel de la mi-journée.
export function daily(series, tz) {
  const days = {};
  let until = 0;
  for (const s of series) {
    const t = Date.parse(s.time), here = local(s.time, tz), d = here.slice(0, 10), hour = Number(here.slice(11, 13));
    const x = s.data.instant.details, one = s.data.next_1_hours, six = s.data.next_6_hours;
    const o = (days[d] ||= { min: Infinity, max: -Infinity, rain: 0, wind: 0, sky: null, gap: 99 });
    o.min = Math.min(o.min, x.air_temperature); o.max = Math.max(o.max, x.air_temperature);
    o.wind = Math.max(o.wind, Math.round((x.wind_speed || 0) * 3.6));
    // Les tranches de 1 h et de 6 h se chevauchent : chaque heure n'est comptée qu'une fois.
    const slot = one || six;
    if (slot && t >= until) { o.rain += slot.details?.precipitation_amount || 0; until = t + (one ? 1 : 6) * 3600e3; }
    const sky = (one || six || s.data.next_12_hours)?.summary?.symbol_code, gap = Math.abs(hour - 13);
    if (sky && gap < o.gap) { o.gap = gap; o.sky = sky.replace(/_(day|night|polartwilight)$/, ''); }
  }
  for (const o of Object.values(days)) { o.min = Math.round(o.min); o.max = Math.round(o.max); o.rain = Math.round(o.rain * 10) / 10; delete o.gap; }
  return days;
}
function spots(trip, geo) {
  const pts = [...trip.items.filter((i) => i.type === 'train' && i.path).flatMap((i) => [i.path[0], i.path.at(-1)]), ...Object.values(geo || {}).filter((g) => g.lat).map((g) => [g.lat, g.lon])];
  return [...new Set(pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`))].slice(0, 20);
}
const met = async (p) => {
  const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${p[0]}&lon=${p[1]}`, { headers: { 'User-Agent': agent() }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`met ${res.status}`);
  return (await res.json()).properties.timeseries;
};
// Temps qu'il fait maintenant, et prochaine pluie dans les 6 h si le ciel est sec. Fonction pure.
export function current(series, now) {
  const n = Math.max(0, series.findLastIndex((s) => Date.parse(s.time) <= now)), s = series[n], code = (x) => (x?.data.next_1_hours || x?.data.next_6_hours)?.summary?.symbol_code?.replace(/_(day|night|polartwilight)$/, '') || null;
  const wet = (x) => (x.data.next_1_hours?.details?.precipitation_amount || 0) >= 0.2;
  const next = wet(s) ? null : series.slice(n + 1).find((x) => Date.parse(x.time) < now + 6 * 3600e3 && wet(x));
  return { t: Math.round(s.data.instant.details.air_temperature), sky: code(s), wet: wet(s), next: next?.time || null, wind: Math.round((s.data.instant.details.wind_speed || 0) * 3.6) };
}
// Les prochaines heures, une par une. Fonction pure.
export function hourly(series, now, count = 24) {
  return series.filter((s) => Date.parse(s.time) > now - 3600e3 && s.data.next_1_hours).slice(0, count).map((s) => ({ at: s.time, t: Math.round(s.data.instant.details.air_temperature), sky: s.data.next_1_hours.summary?.symbol_code?.replace(/_(day|night|polartwilight)$/, '') || null, rain: s.data.next_1_hours.details?.precipitation_amount || 0, wind: Math.round((s.data.instant.details.wind_speed || 0) * 3.6) }));
}
// À l'endroit où l'on est, à 10 km près : seule cette zone arrondie est envoyée. Une réponse sert une heure, à tout le monde.
export async function skyAt(env, at, now = Date.now()) {
  const k = at.split(',').map((x) => Number(x).toFixed(1)).join(), id = `live:sky:${k}`, old = await getJson(env, id);
  if (old?.data.hours && now - old.at < 60 * 60000) return old.data;
  const p = k.split(',').map(Number), series = await met(p), data = { ...current(series, now), hours: hourly(series, now), days: daily(series, zoneOf(p)) };
  await setKv(env, id, JSON.stringify({ at: now, data }));
  return data;
}
export async function weather(env, trip, now, t = 'main') {
  const all = (await getJson(env, kk(t, 'meteo'))) || {}, keys = spots(trip, await getJson(env, kk(t, 'geo')));
  const k = keys.sort((a, b) => (all[a]?.at || 0) - (all[b]?.at || 0))[0];
  if (!k || now - (all[k]?.at || 0) < 6 * 3600e3) return;
  const p = k.split(',').map(Number);
  all[k] = { ...all[k], at: now - 5.5 * 3600e3 }; // en cas d'échec : nouvel essai dans 30 min, l'ancienne prévision reste
  try {
    all[k] = { at: now, days: daily(await met(p), zoneOf(p)) };
  } catch (e) { console.error('météo', e.message); }
  for (const old of Object.keys(all)) if (!keys.includes(old)) delete all[old];
  await setKv(env, kk(t, 'meteo'), JSON.stringify(all));
}
