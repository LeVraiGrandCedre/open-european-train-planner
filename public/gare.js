/* v6.0 */
// Plan de gare : un SVG par gare (données OpenStreetMap), étages, zoom à deux doigts, quai en évidence.
import { vector } from './calc.js';
// Nom lu dans les horaires, et position. King's Cross et St Pancras se touchent : le nom passe avant.
export const GARES = {
  'paris-nord': ['Paris Gare du Nord', /gare du nord|paris[ -]nord/i, 48.8809, 2.3553],
  'paris-lyon': ['Paris Gare de Lyon', /gare de lyon/i, 48.8443, 2.3743],
  'paris-est': ['Paris Gare de l’Est', /gare de l.est|paris[ -]est/i, 48.8768, 2.3592],
  'london-st-pancras': ['London St Pancras', /pancras/i, 51.5312, -0.1262],
  'london-kings-cross': ['London King’s Cross', /king.?s cross/i, 51.5309, -0.1233],
  'london-euston': ['London Euston', /euston(?! square)/i, 51.5284, -0.1337],
  edinburgh: ['Edinburgh Waverley', /waverley|^edinburgh$|^édimbourg$/i, 55.9521, -3.1889],
  'glasgow-queen-street': ['Glasgow Queen Street', /queen street/i, 55.8622, -4.2511],
  'glasgow-central': ['Glasgow Central', /glasgow central/i, 55.8587, -4.2577],
  'fort-william': ['Fort William', /^fort william$/i, 56.8204, -5.1061],
  geneve: ['Genève', /^gen[èe]ve( cornavin)?$/i, 46.2102, 6.1424],
  lausanne: ['Lausanne', /^lausanne$/i, 46.5168, 6.6291],
  bern: ['Bern', /^bern(e)?$/i, 46.9488, 7.4391],
  zurich: ['Zürich HB', /^z[üu]rich (hb|hauptbahnhof)$/i, 47.3782, 8.5402],
  basel: ['Basel SBB', /^basel sbb$|^b[âa]le cff$/i, 47.5474, 7.5896],
  berlin: ['Berlin Hauptbahnhof', /berlin (hbf|hauptbahnhof)/i, 52.5251, 13.3694],
  'berlin-sudkreuz': ['Berlin Südkreuz', /s[üu]dkreuz/i, 52.4753, 13.3655],
  'berlin-gesundbrunnen': ['Berlin Gesundbrunnen', /gesundbrunnen/i, 52.5487, 13.3885],
  hamburg: ['Hamburg Hauptbahnhof', /hamburg (hbf|hauptbahnhof)/i, 53.5530, 10.0066],
  'hamburg-altona': ['Hamburg-Altona', /hamburg.altona/i, 53.5519, 9.9352],
  munchen: ['München Hauptbahnhof', /m[üu]nchen (hbf|hauptbahnhof)/i, 48.1403, 11.5600],
  frankfurt: ['Frankfurt (Main) Hauptbahnhof', /frankfurt ?\(main\) ?(hbf|hauptbahnhof)/i, 50.1071, 8.6638],
  koln: ['Köln Hauptbahnhof', /k[öo]ln (hbf|hauptbahnhof)/i, 50.9430, 6.9587],
  hannover: ['Hannover Hauptbahnhof', /hannover (hbf|hauptbahnhof)/i, 52.3768, 9.7413],
  leipzig: ['Leipzig Hauptbahnhof', /leipzig (hbf|hauptbahnhof)/i, 51.3455, 12.3815],
  dresden: ['Dresden Hauptbahnhof', /dresden (hbf|hauptbahnhof)/i, 51.0403, 13.7325],
  nurnberg: ['Nürnberg Hauptbahnhof', /n[üu]rnberg (hbf|hauptbahnhof)/i, 49.4456, 11.0826],
  stuttgart: ['Stuttgart Hauptbahnhof', /stuttgart (hbf|hauptbahnhof)/i, 48.7840, 9.1820],
  karlsruhe: ['Karlsruhe Hauptbahnhof', /karlsruhe (hbf|hauptbahnhof)/i, 48.9936, 8.4017],
  mannheim: ['Mannheim Hauptbahnhof', /mannheim (hbf|hauptbahnhof)/i, 49.4796, 8.4697],
  freiburg: ['Freiburg Hauptbahnhof', /freiburg ?\(?(brsg|breisgau)?\)? ?(hbf|hauptbahnhof)/i, 47.9977, 7.8413],
  dusseldorf: ['Düsseldorf Hauptbahnhof', /d[üu]sseldorf (hbf|hauptbahnhof)/i, 51.2199, 6.7943],
  bremen: ['Bremen Hauptbahnhof', /bremen (hbf|hauptbahnhof)/i, 53.0833, 8.8138],
  praha: ['Praha hlavní nádraží', /praha hl|praha,? hlavn/i, 50.0833, 14.4359],
};
// La gare d'un nom et d'une position : le nom doit coller à l'endroit, sinon la plus proche à moins de 300 m.
export function gareOf(name, p) {
  const all = Object.entries(GARES).map(([id, [label, re, lat, lon]]) => ({ id, label, p: [lat, lon], named: re.test(String(name || '').trim()), km: p ? vector(p, [lat, lon]).km : null }));
  return all.find((g) => g.named && (g.km === null || g.km < 1.2)) || (p && all.filter((g) => g.km < 0.3).sort((a, b) => a.km - b.km)[0]) || null;
}
// « 7 », « 8E », « 5AB » (secteurs) : le quai tel qu'il est écrit sur le plan.
export const quayKeys = (q, known) => { const v = String(q || '').trim().toLowerCase(), n = v.match(/^\d+/)?.[0], has = known.find((x) => x.toLowerCase() === v); return has ? [has] : n ? (known.includes(n) ? [n] : known.filter((x) => x.toLowerCase().replace(/[a-z]$/, '') === n)) : []; };
// Une position sur la Terre vers sa place sur le plan. geo : latitude et longitude d'origine, puis la rotation et le décalage.
export function onPlan(geo, [lat, lon]) {
  const v = String(geo || '').split(' ').map(Number); if (v.length !== 8 || v.some((n) => !Number.isFinite(n))) return null;
  const [la, lo, a, b, c, d, e, f] = v, east = (lon - lo) * 111320 * Math.cos((la * Math.PI) / 180), south = (la - lat) * 110574;
  return [a * east + b * south + e, c * east + d * south + f];
}
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, props = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; };
const PIC = {
  tick: 'M-7-4H7V-1.2A1.6 1.6 0 0 0 7 1.8V4.6H-7V1.8A1.6 1.6 0 0 0-7-1.2ZM2-4V4.6',
  lift: 'M-5-7H5V7H-5ZM-2.6-1 0-4 2.6-1M-2.6 1.5 0 4.5 2.6 1.5', exit: 'M-1-6H5.5V6H-1M-6.5 0H2M-1-3 2 0-1 3', bag: 'M-6-3H6V6H-6ZM-2.5-3V-6H2.5V-3', wait: 'M0-6.5A6.5 6.5 0 1 0 .01-6.5M0-3V.5L2.6 2',
};
const TXT = { wc: 'WC', info: 'i', metro: 'M' };
export function plan(host, text, { quay = null, metro = 'M', onlevel } = {}) {
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement, [, , W, H] = svg.getAttribute('viewBox').split(' ').map(Number);
  svg.classList.add('gare'); svg.removeAttribute('viewBox'); svg.setAttribute('role', 'img');
  const world = s('g', { class: 'monde' }), every = [...svg.querySelectorAll('.niv')], ways = (l) => l.querySelectorAll('.pi[data-k=exit],.pi[data-k=metro]').length;
  // Étages utiles : ceux où l'on prend un train ou un métro, et le hall aux plus nombreuses sorties.
  const hall = every.filter((l) => !l.dataset.quais && !l.querySelector('.quai.m') && ways(l)).sort((a, b) => ways(b) - ways(a))[0];
  const levels = every.filter((l) => l.dataset.quais || l.querySelector('.quai.m') || l === hall);
  world.append(...levels); svg.replaceChildren(world); host.replaceChildren(svg);
  const want = new Set(quayKeys(quay, levels.flatMap((l) => l.dataset.quais.split(' ')))), has = (e) => (e.dataset.q || '').split(' ').some((x) => want.has(x));
  const main = levels.find((l) => l.dataset.quais.split(' ').some((x) => want.has(x))) || levels.find((l) => l.dataset.n === svg.dataset.main) || levels[0];
  // Repères : toujours à la même taille à l'écran.
  const marks = [];
  for (const g of svg.querySelectorAll('.pq,.pi,.pm')) {
    const label = g.textContent, kind = g.dataset.k, on = g.classList.contains('pq') && has(g); g.textContent = '';
    if (kind) { g.append(s('circle', { r: 13 })); g.append(PIC[kind] ? s('path', { d: PIC[kind], transform: 'scale(1.05)' }) : Object.assign(s('text', { y: 4.4 }), { textContent: kind === 'metro' ? metro : TXT[kind] })); }
    else { const t = on ? [...want].filter((x) => g.dataset.q.split(' ').includes(x)).join('/') : label, w = Math.max(23, t.length * (g.classList.contains('pm') ? 6.8 : 8.2) + 11) * (on ? 1.6 : 1), h = on ? 36 : 22; g.append(s('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: on ? 8 : 5 }), Object.assign(s('text', { y: on ? 8 : 5 }), { textContent: t })); g.dataset.w = w; }
    if (on) { g.classList.add('on'); g.parentNode.append(g); }
    marks.push({ g, x: +g.dataset.x, y: +g.dataset.y, on, w: (+g.dataset.w || 26) + 2, h: on ? 38 : 24, tilt: +g.dataset.p || 0, dir: +g.dataset.s || -1, kind, lv: g.closest('.niv'), rank: on ? 0 : g.classList.contains('pq') ? 1 : g.classList.contains('pm') ? 2 : ['exit', 'metro', 'wc', 'tick', 'lift', 'bag', 'info', 'wait'].indexOf(kind) + 3 });
  }
  marks.sort((a, b) => a.rank - b.rank);
  for (const e of svg.querySelectorAll('.quai[data-q],.bord')) if (has(e)) e.classList.add('on');
  svg.classList.toggle('cherche', want.size > 0 && marks.some((m) => m.on));
  let k = 1, x = 0, y = 0, cur = main, fit = 1, base = 1, me = null;
  // Ma position : le plan connaît sa place sur la Terre (1 unité = 1 m). L'étage, lui, reste inconnu.
  const halo = s('circle', { class: 'halo' }), dot = s('g', { class: 'moi' }, s('circle', { r: 10 }), s('circle', { r: 7 })); world.append(halo, dot);
  const pin = () => { for (const v of [halo, dot]) v.style.display = me ? '' : 'none'; if (!me) return; for (const [a, v] of [['cx', me.x], ['cy', me.y], ['r', me.r]]) halo.setAttribute(a, v); dot.setAttribute('transform', `translate(${me.x} ${me.y}) scale(${1 / k})`); };
  const draw = () => {
    world.setAttribute('transform', `translate(${x} ${y}) scale(${k})`); pin();
    // Les repères se cachent plutôt que de se chevaucher ; en zoomant, ils apparaissent.
    // D'abord quais, sorties, métro, toilettes et billets. En s'approchant : ascenseurs et escaliers.
    const put = [], near = k > base * 1.4; svg.classList.toggle('pres', near);
    for (const m of marks) {
      if (m.lv !== cur) continue;
      const far = m.kind && !near && !/^(exit|metro|wc|tick)$/.test(m.kind);
      // Un numéro serré entre deux autres glisse le long de son quai, sur une deuxième puis une troisième ligne.
      let at = null;
      for (let n = 0; n < (far ? 0 : m.g.classList.contains('pq') ? 3 : 1) && !at; n++) {
        const dy = (n * 25 * m.dir) / k, wx = m.x + dy * m.tilt, wy = m.y + dy, px = wx * k, py = wy * k;
        if (!put.some((o) => Math.abs(o.px - px) < (o.w + m.w) / 2 && Math.abs(o.py - py) < (o.h + m.h) / 2)) at = { wx, wy, px, py };
      }
      m.g.style.display = at ? '' : 'none'; if (!at) continue;
      put.push({ px: at.px, py: at.py, w: m.w, h: m.h }); m.g.setAttribute('transform', `translate(${at.wx} ${at.wy}) scale(${1 / k})`);
    }
  };
  let queued = false; const paint = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const size = () => host.getBoundingClientRect();
  const hold = () => { const b = size(); k = Math.max(fit * .8, Math.min(12, k)); x = Math.min(b.width * .6, Math.max(b.width * .4 - W * k, x)); y = Math.min(b.height * .6, Math.max(b.height * .4 - H * k, y)); };
  const whole = () => { const b = size(); fit = k = Math.min(b.width / W, b.height / H) || 1; x = (b.width - W * k) / 2; y = (b.height - H * k) / 2; base = k; draw(); };
  // À l'ouverture : la largeur de la gare, calée sur les numéros de quai (le mien au milieu s'il est connu).
  const start = () => {
    whole(); const b = size(), nums = marks.filter((v) => v.lv === cur && v.g.classList.contains('pq')), m = nums.find((v) => v.on) || nums.sort((a, c) => a.y - c.y)[nums.length >> 1]; if (!m) return;
    const xs = nums.map((v) => v.x), wide = Math.max(60, Math.max(...xs) - Math.min(...xs) + 50); k = Math.max(fit, Math.min(4, (b.width * .92) / wide, fit * (+svg.dataset.cul ? 4 : 2.8))); if (m.on) k = Math.max(k, Math.min(2.4, b.width / 200)); base = k;
    const cul = +svg.dataset.cul; x = m.on ? b.width / 2 - m.x * k : (b.width - (Math.max(...xs) + Math.min(...xs)) * k) / 2; y = b.height * (cul > 0 ? .58 : cul < 0 ? .4 : .5) - m.y * k;
    // Mon quai et moi, ensemble à l'écran.
    if (m.on && me) { k = Math.max(fit, Math.min(k, (b.width - 110) / Math.max(1, Math.abs(m.x - me.x)), (b.height - 170) / Math.max(1, Math.abs(m.y - me.y)))); base = k; x = b.width / 2 - ((m.x + me.x) / 2) * k; y = b.height / 2 - ((m.y + me.y) / 2) * k; }
    hold(); draw();
  };
  const place = (p, acc, old) => { const q = p && acc <= 200 ? onPlan(svg.dataset.geo, p) : null; me = q && q[0] > -120 && q[1] > -120 && q[0] < W + 120 && q[1] < H + 120 ? { x: q[0], y: q[1], r: Math.max(4, acc) } : null; dot.classList.toggle('old', !!old); pin(); return !!me; };
  const mine = () => { if (!me) return; const b = size(); k = Math.max(k, base); x = b.width / 2 - me.x * k; y = b.height / 2 - me.y * k; hold(); draw(); };
  const level = (n) => { const was = cur; cur = levels.find((l) => l.dataset.n === String(n)) || cur; for (const l of levels) l.style.display = l === cur ? '' : 'none'; if (cur !== was) start(); else draw(); onlevel?.(cur.dataset.n); };
  const zoom = (f, cx, cy) => { const o = k; k = Math.max(fit * .8, Math.min(12, k * f)); x = cx - ((cx - x) * k) / o; y = cy - ((cy - y) * k) / o; hold(); paint(); };
  const pts = new Map(); let gap = 0, tap = 0;
  const at = (e) => { const b = size(); return [e.clientX - b.left, e.clientY - b.top]; };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); gap = 0; });
  svg.addEventListener('pointermove', (e) => {
    const old = pts.get(e.pointerId); if (!old) return; const now = at(e); pts.set(e.pointerId, now);
    if (pts.size === 1) { x += now[0] - old[0]; y += now[1] - old[1]; hold(); paint(); }
    else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); x += (now[0] - old[0]) / 2; y += (now[1] - old[1]) / 2; if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; }
  });
  const up = (e) => { if (!pts.delete(e.pointerId)) return; gap = 0; if (e.type === 'pointerup' && !pts.size) { const p = at(e); if (tap && Date.now() - tap.t < 300 && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) < 24) { zoom(2, ...p); tap = 0; } else tap = { t: Date.now(), p }; } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY / 300), ...at(e)); }, { passive: false });
  level(cur.dataset.n); start();
  return { level, place, mine, zoom: (f) => { const b = size(); zoom(f, b.width / 2, b.height / 2); }, reset: start, found: marks.some((m) => m.on), north: +svg.dataset.nord, levels: levels.filter((l, n) => l.dataset.quais || l === hall || !levels.slice(0, n).some((x) => !x.dataset.quais && x !== hall)).map((l) => ({ n: l.dataset.n, quays: l.dataset.quais.split(' ').filter(Boolean), metro: !!l.querySelector('.quai.m') })), now: () => cur.dataset.n };
}
