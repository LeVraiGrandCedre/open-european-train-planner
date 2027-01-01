/* v6.0 */
// Carte OpenStreetMap (OpenFreeMap, sans clé) dessinée avec MapLibre, aux couleurs du site.
// Chaque morceau de carte vu ou téléchargé est gardé sur le téléphone.
const OFM = 'https://tiles.openfreemap.org';
const CACHE = 'tp-map-v1';
const key = (path) => `${location.origin}/_carte/${path}`;
let base = null, map = null, ready = null, wanted = null;

const get = (url, signal) => fetch(url, { signal, referrerPolicy: 'strict-origin-when-cross-origin' });
async function tileBase() {
  if (base) return base;
  const cache = await caches.open(CACHE);
  try {
    const res = await get(`${OFM}/planet`, AbortSignal.timeout(6000));
    if (!res.ok) throw 0;
    base = (await res.clone().json()).tiles[0];
    await cache.put(key('base'), res);
  } catch {
    const saved = await cache.match(key('base'));
    if (saved) return (await saved.json()).tiles[0];
    throw new Error('Carte indisponible hors ligne');
  }
  return base;
}
async function piece(path, signal) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(key(path));
  if (saved) return saved.arrayBuffer();
  const [kind, ...rest] = path.split('/');
  const url = kind === 't' ? (await tileBase()).replace('{z}', rest[0]).replace('{x}', rest[1]).replace('{y}', rest[2]) : `${OFM}/fonts/${rest.join('/')}.pbf`;
  const res = await get(url, signal);
  if (!res.ok && res.status !== 404) throw new Error(`Carte ${res.status}`);
  const data = res.ok ? await res.arrayBuffer() : new ArrayBuffer(0);
  await cache.put(key(path), new Response(data)).catch(() => {});
  return data;
}

// ---- téléchargement hors ligne, lancé par un appui (règles d'OpenFreeMap : 3000 morceaux, 50 Mo, 4 à la fois)
function tilesFor(points) {
  const out = new Set();
  const at = (lat, lon, z) => { const n = 2 ** z; return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n]; };
  const box = (z, x0, y0, x1, y1) => { for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.floor(y0); y <= Math.floor(y1); y++) out.add(`t/${z}/${x}/${y}`); };
  for (let z = 0; z <= 6; z++) box(z, ...at(59, -8, z), ...at(45.5, 8, z));
  for (const [lat, lon] of points) for (let z = 7; z <= 14; z++) { const [x, y] = at(lat, lon, z), r = z > 11 ? 0.55 : 0.3; box(z, x - r, y - r, x + r, y + r); }
  return [...out].slice(0, 1500);
}
export async function download(points, tell) {
  const list = tilesFor(points);
  for (const f of ['Noto Sans Regular', 'Noto Sans Bold']) for (const r of ['0-255', '256-511']) list.push(`f/${f}/${r}`);
  let n = 0, bad = 0;
  await tileBase();
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let p; (p = list.pop());) { try { await piece(p); } catch { bad++; } tell(++n, n + list.length); }
  }));
  if (bad) throw new Error(`${bad} morceaux manquants, réessaie`);
}
export const missing = async (points) => {
  if (!points.length) return 0;
  const cache = await caches.open(CACHE);
  const have = new Set((await cache.keys()).map((r) => decodeURIComponent(new URL(r.url).pathname).split('/_carte/')[1]));
  return tilesFor(points).filter((p) => !have.has(p)).length;
};
export const forget = () => caches.delete(CACHE);

// ---- style
const z = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
const layer = (id, src, type, paint, more = {}) => ({ id, type, source: 'osm', 'source-layer': src, paint, ...more });
const cls = (...c) => ['match', ['get', 'class'], c, true, false];
const name = ['coalesce', ['get', 'name:latin'], ['get', 'name']];
const label = (id, src, filter, size, more = {}, paint = {}) => layer(id, src, 'symbol', { 'text-color': '#111111', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6, ...paint },
  { filter, ...more, layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...more.layout } });
const line = { 'line-cap': 'round', 'line-join': 'round' };
const empty = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
const style = {
  version: 8, glyphs: 'tp://f/{fontstack}/{range}',
  sources: {
    osm: { type: 'vector', tiles: ['tp://t/{z}/{x}/{y}'], maxzoom: 14, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' },
    route: empty, calls: empty, stops: empty, others: empty, train: empty, me: empty,
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#F6F6F4' } },
    layer('wood', 'landcover', 'fill', { 'fill-color': '#E6EAE2' }, { filter: cls('wood', 'grass') }),
    layer('park', 'park', 'fill', { 'fill-color': '#E3E9DD' }),
    layer('water', 'water', 'fill', { 'fill-color': '#CBD6DA' }),
    layer('river', 'waterway', 'line', { 'line-color': '#CBD6DA', 'line-width': z(9, 0.5, 16, 5) }),
    layer('building', 'building', 'fill', { 'fill-color': '#E7E6E2', 'fill-outline-color': '#D6D5D0' }, { minzoom: 13 }),
    layer('path', 'transportation', 'line', { 'line-color': '#C9C8C3', 'line-width': 1, 'line-dasharray': [3, 2] }, { filter: cls('path'), minzoom: 15 }),
    layer('minor', 'transportation', 'line', { 'line-color': '#FFFFFF', 'line-width': z(12, 0.6, 15, 4, 18, 16) }, { filter: cls('minor', 'service'), minzoom: 12, layout: line }),
    layer('major-edge', 'transportation', 'line', { 'line-color': '#D2D1CC', 'line-width': z(6, 0.8, 12, 3, 18, 25) }, { filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary'), minzoom: 6, layout: line }),
    layer('major', 'transportation', 'line', { 'line-color': '#FFFFFF', 'line-width': z(9, 0.4, 12, 1.8, 18, 22) }, { filter: cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary'), minzoom: 9, layout: line }),
    layer('rail', 'transportation', 'line', { 'line-color': '#8A8A86', 'line-width': z(8, 0.6, 15, 1.6) }, { filter: cls('rail'), minzoom: 8 }),
    layer('border', 'boundary', 'line', { 'line-color': '#9A9A95', 'line-width': 0.8, 'line-dasharray': [3, 2] }, { filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]] }),
    { id: 'route', type: 'line', source: 'route', filter: ['!', ['get', 'walk']], paint: { 'line-color': ['coalesce', ['get', 'color'], '#B23A1E'], 'line-opacity': ['case', ['boolean', ['get', 'dim'], false], 0.28, 1], 'line-width': ['interpolate', ['linear'], ['zoom'], 6, ['case', ['has', 'color'], 4, 2.5], 14, ['case', ['has', 'color'], 6, 5]] }, layout: line },
    { id: 'route-walk', type: 'line', source: 'route', filter: ['get', 'walk'], paint: { 'line-color': ['coalesce', ['get', 'color'], '#0A5FCC'], 'line-opacity': ['case', ['boolean', ['get', 'dim'], false], 0.28, 1], 'line-width': 5, 'line-dasharray': [0.1, 1.7] }, layout: line },
    label('street', 'transportation_name', cls('primary', 'secondary', 'tertiary', 'minor', 'trunk'), z(13, 10, 18, 14), { minzoom: 14, layout: { 'symbol-placement': 'line' } }, { 'text-color': '#5B5B58' }),
    label('metro', 'poi', ['all', cls('railway'), ['match', ['get', 'subclass'], ['station', 'subway', 'halt'], true, false]], 12, { minzoom: 13 }, { 'text-color': '#0066FF' }),
    // Arrêts de bus et de tram, visibles de près : la gare routière est souvent juste à côté.
    layer('bus', 'poi', 'circle', { 'circle-radius': z(15, 3, 18, 7), 'circle-color': '#FFFFFF', 'circle-stroke-color': '#6B3FA0', 'circle-stroke-width': 2.5 }, { filter: ['any', cls('bus'), ['==', ['get', 'subclass'], 'tram_stop']], minzoom: 14.5 }),
    label('bus-name', 'poi', ['any', cls('bus'), ['==', ['get', 'subclass'], 'tram_stop']], 11.5, { minzoom: 15, layout: { 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.8 } }, { 'text-color': '#6B3FA0' }),
    label('area', 'place', cls('suburb', 'neighbourhood', 'quarter'), 12, { minzoom: 11.5 }, { 'text-color': '#5B5B58' }),
    label('town', 'place', cls('town', 'village'), z(8, 11, 14, 16), { minzoom: 8 }),
    label('city', 'place', cls('city'), z(4, 11, 11, 20), { maxzoom: 13 }),
    { id: 'calls', type: 'circle', source: 'calls', paint: { 'circle-radius': z(5, 2.5, 10, 4.5), 'circle-color': '#FFFFFF', 'circle-stroke-color': '#B23A1E', 'circle-stroke-width': 2 } },
    { id: 'call-names', type: 'symbol', source: 'calls', layout: { 'text-field': ['format', ['get', 'name'], {}, ['concat', '\n', ['get', 'time']], { 'font-scale': 0.85, 'text-color': ['case', ['boolean', ['get', 'late'], false], '#B23A1E', '#111111'] }], 'text-font': ['Noto Sans Regular'], 'text-size': 12.5, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.7, 'text-justify': 'auto' }, paint: { 'text-color': '#111111', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.8 } },
    { id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': 5, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#111111', 'circle-stroke-width': 3 } },
    { id: 'stop-names', type: 'symbol', source: 'stops', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.9, 'text-justify': 'auto', 'text-max-width': 9 }, paint: { 'text-color': '#111111', 'text-halo-color': '#FFFFFF', 'text-halo-width': 2 } },
    { id: 'others', type: 'circle', source: 'others', paint: { 'circle-radius': z(6, 4, 11, 7), 'circle-color': ['match', ['get', 'kind'], 'same', '#0A5FCC', 'face', '#C4231B', 'sel', '#FFC629', '#8A8A86'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2, 'circle-opacity': ['step', ['zoom'], ['match', ['get', 'kind'], 'other', 0, 1], 7.5, 1], 'circle-stroke-opacity': ['step', ['zoom'], ['match', ['get', 'kind'], 'other', 0, 1], 7.5, 1] } },
    { id: 'other-names', type: 'symbol', source: 'others', minzoom: 7, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.8, 'symbol-sort-key': ['match', ['get', 'kind'], 'other', 2, 1] }, paint: { 'text-color': '#111111', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.8 } },
    { id: 'train', type: 'circle', source: 'train', paint: { 'circle-radius': 9, 'circle-color': '#FFC629', 'circle-stroke-color': '#111111', 'circle-stroke-width': 3 } },
    { id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 8, 'circle-color': ['case', ['boolean', ['get', 'old'], false], '#9A9A95', '#0066FF'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 3 } },
  ],
};

const point = (p, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [p[1], p[0]] } });
const set = (id, features) => map.getSource(id)?.setData({ type: 'FeatureCollection', features });

// Une seule carte pour tout le carnet : elle se déplace de l'onglet Carte à l'étape en cours ou à une fiche.
const box = document.createElement('div');
box.className = 'mapbox';
// Prêter la carte à une autre fenêtre, puis la rendre où elle était, telle qu'elle était.
export function borrow() {
  const host = box.parentNode, live = !box.classList.contains('still'), view = wanted;
  return () => { if (!host?.isConnected || !view) return false; mount(host, live); show(view, true).catch(() => {}); return true; };
}
// Le plan en plein écran : la même vue, qu'on peut déplacer ; en fermant, la carte revient dans sa miniature.
function zoom() {
  const give = borrow(), view = wanted, win = document.createElement('dialog'), field = document.createElement('div'), shut = document.createElement('button');
  if (!view) return;
  win.className = 'zoom'; shut.className = 'close'; shut.textContent = '×'; shut.setAttribute('aria-label', 'Fermer le plan');
  shut.onclick = () => win.close(); win.onclose = () => { win.remove(); give(); };
  win.append(field, shut); document.body.append(win); win.showModal();
  mount(field, true); show(view, true).catch(() => {});
  // Les lieux suivent la carte en grand ; en toucher un ferme le plan et l'ouvre.
}
export function mount(host, live) {
  if (live && host.classList.contains('mini')) {
    live = false;
    if (!host.dataset.zoom) {
      host.dataset.zoom = '1'; host.setAttribute('role', 'button'); host.setAttribute('aria-label', 'Ouvrir le plan en grand');
      host.addEventListener('click', (e) => { if (!e.target.closest('a, button, summary')) zoom(); });
    }
  }
  if (box.parentNode !== host) { host.append(box); others([]); }
  box.classList.toggle('still', !live);
  if (map) for (const h of ['dragPan', 'scrollZoom', 'touchZoomRotate', 'doubleClickZoom', 'keyboard']) map[h][live ? 'enable' : 'disable']();
  if (map && live) map.touchZoomRotate.disableRotation();
  map?.resize();
}
async function start() {
  if (!window.maplibregl) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = '/vendor/maplibre.js'; s.onload = ok; s.onerror = () => ko(new Error('Carte indisponible')); document.head.append(s); });
  const gl = window.maplibregl;
  gl.setWorkerUrl('/vendor/maplibre-worker.js');
  gl.addProtocol('tp', async ({ url }, abort) => ({ data: await piece(decodeURIComponent(url.slice(5)), abort.signal) }));
  map = new gl.Map({ container: box, style, center: [-1, 52], zoom: 4, maxZoom: 18, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, fadeDuration: 0 });
  map.touchZoomRotate.disableRotation();
  await new Promise((ok) => map.once('style.load', ok));
  map.on('click', (e) => {
    const { x, y } = e.point, found = onLine && wanted?.lines.some((l) => l.id) && map.queryRenderedFeatures([[x - 14, y - 14], [x + 14, y + 14]], { layers: ['route', 'route-walk'] }).find((f) => f.properties.id);
    if (found) onLine(found.properties.id);
  });
  map.on('click', (e) => {
    const { x, y } = e.point, near = [[x - 18, y - 18], [x + 18, y + 18]];
    if (!onStop || box.parentNode?.id !== 'map' || (onTrain && map.queryRenderedFeatures(near, { layers: ['others', 'other-names'] }).some((f) => f.properties.id))) return;
    const f = map.queryRenderedFeatures(near, { layers: ['stops', 'stop-names', 'calls', 'call-names'] }).find((q) => q.properties.name);
    if (f) onStop(f.properties.name, [f.geometry.coordinates[1], f.geometry.coordinates[0]]);
  });
  map.on('click', (e) => { if (!onTrain) return; const { x, y } = e.point, hit = map.queryRenderedFeatures([[x - 18, y - 18], [x + 18, y + 18]], { layers: ['others', 'other-names'] }).find((f) => f.properties.id); if (hit) onTrain(hit.properties.id); });
}
export const warm = () => (ready ||= start().catch((e) => { ready = null; throw e; }));
// Les tuiles de la carte affichée sont dessinées. Sans carte à l'écran, c'est déjà prêt.
export const settled = () => (map && box.isConnected && !(map.loaded() && map.areTilesLoaded()) ? new Promise((ok) => map.once('idle', ok)) : null);
export function times(calls) {
  if (!map?.getSource('calls')) return;
  map.getContainer().dataset.times = calls.map((c) => `${c[0]} ${c[3]}`).join('|');
  set('calls', calls.map((c) => point([c[1], c[2]], { name: c[0], time: c[3], late: !!c[4] })));
}
// view : { lines: [[p, p]], stops: [[lat, lon, nom]], me, focus: [points] }
export async function show(view, move) {
  ready ||= start().catch((e) => { ready = null; throw e; });
  wanted = view;
  await ready;
  if (wanted !== view) return;
  map.resize();
  set('route', view.lines.map((l) => ({ type: 'Feature', properties: { walk: !!l.walk, ...(l.color ? { color: l.color } : {}), ...(l.dim ? { dim: true } : {}), ...(l.id ? { id: l.id } : {}) }, geometry: { type: 'LineString', coordinates: l.map((p) => [p[1], p[0]]) } })));
  set('calls', view.calls.map((c) => point([c[1], c[2]], { name: c[0], time: c[4] || c[3] })));
  set('stops', view.stops.map((p) => point(p, { name: p[2] || '' })));
  train(view.train);
  locate(view.me);
  if (move) fit(view.focus, view.tight, view.side, view.pad);
}
export const train = (p) => map && set('train', p ? [point(p)] : []);
// Autres trains : [[lat, lon, nom, 'same' | 'face' | 'other']]
export const others = (list) => map && set('others', list.map((t) => point(t, { name: /^[A-Z]{2}\d{5,}$/.test(t[2]) ? '' : t[2], kind: t[3], id: t[4] || '' })));
// Toucher un chemin : seules les lignes qui portent un « id » répondent.
let onLine = null;
export const tapLine = (fn) => { onLine = fn; };
// Toucher un arrêt de la grande carte.
let onStop = null;
export const tapStop = (fn) => { onStop = fn; };
// Toucher un train : large zone autour du doigt.
let onTrain = null;
export const tapTrain = (fn) => { onTrain = fn; };
export const locate = (p, old = false) => map && set('me', p ? [point(p, { old })] : []);
export function fit(points, tight, side = 44, pad = null) {
  if (!map || !points.length) return;
  const lon = points.map((p) => p[1]), lat = points.map((p) => p[0]);
  map.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]], { padding: pad || (tight ? { top: 34, bottom: 64, left: side, right: side } : { top: 110, bottom: 175, left: 60, right: 95 }), maxZoom: 16, duration: tight || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500 });
}
