"""Plans de gare en SVG, par étage, à partir d'OpenStreetMap (raw/*.json). Une gare trop peu décrite n'est pas produite."""
import json, math, re, sys, os, collections
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union, polygonize, linemerge
from shapely import affinity
from fetch import G, RAW
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/gares'); os.makedirs(OUT, exist_ok=True)
def levels(s):
    if s is None: return None
    out = []
    for p in re.split(r'[;,]', str(s)):
        p = p.strip(); m = re.fullmatch(r'(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)', p)
        if m: a, b = float(m[1]), float(m[2]); a, b = min(a, b), max(a, b); out += [a + i for i in range(int(b - a) + 1)] + ([b] if (b - a) % 1 else [])
        else:
            try: out.append(float(p))
            except ValueError: pass
    return sorted(set(math.floor(x) if x % 1 else int(x) for x in out)) or None
def load(n):
    lat, lon, r = G[n]; kx = 111320 * math.cos(math.radians(lat)); P = lambda g: ((g['lon'] - lon) * kx, (lat - g['lat']) * 110574)
    els = []
    for e in json.load(open(f'{RAW}/{n}.json'))['elements']:
        t = e.get('tags') or {}; area = False
        if e['type'] == 'node': g = Point(P(e))
        elif e['type'] == 'way':
            c = [P(q) for q in e.get('geometry', []) if q]
            if len(c) < 2: continue
            closed = c[0] == c[-1] and len(c) > 3
            area = closed and not (t.get('highway') in ('footway', 'steps', 'corridor') and t.get('area') != 'yes' and t.get('indoor') not in ('area', 'corridor', 'room')) and t.get('indoor') != 'wall' and t.get('railway') not in ('rail', 'subway', 'light_rail')
            g = Polygon(c).buffer(0) if area else LineString(c)
        else:
            o = [LineString([P(q) for q in m['geometry'] if q]) for m in e.get('members', []) if m.get('geometry') and m.get('role') != 'inner' and len(m['geometry']) > 1 and m.get('type') == 'way']
            i = [LineString([P(q) for q in m['geometry'] if q]) for m in e.get('members', []) if m.get('geometry') and m.get('role') == 'inner' and len(m['geometry']) > 1]
            if t.get('type') != 'multipolygon' or not o: continue
            g = unary_union(list(polygonize(unary_union(o)))).difference(unary_union(list(polygonize(unary_union(i)))) if i else Polygon()); area = True
        if g.is_empty: continue
        els.append(dict(g=g, t=t, a=area, id=(e['type'][0], e['id'])))
    return els, r
def nums(t):
    v = t.get('local_ref') or t.get('ref') or ''
    if not v and re.fullmatch(r'(Voies?|Gleis|Quai|Platform)s? .+', t.get('name', '')): v = re.sub(r'^\w+ ', '', t['name']).replace(' et ', ';').replace('/', ';')
    out = []
    for p in re.split(r'[;,/+]| - |–', v):
        p = p.strip()
        m = re.fullmatch(r'(\d+)-(\d+)', p)
        if m and 0 < int(m[2]) - int(m[1]) < 4: out += [str(x) for x in range(int(m[1]), int(m[2]) + 1)]
        elif re.fullmatch(r'\d{1,3}[a-zA-Z]?|[A-Z]', p): out.append(p)
    return out
RETOURNE = {'paris-nord', 'paris-lyon', 'london-kings-cross', 'munchen', 'hamburg-altona', 'stuttgart'}
VOISINE = {'london-kings-cross': (51.5321, -0.1272), 'london-st-pancras': (51.5321, -0.1232), 'paris-est': (48.8806, 2.3570)}
def xy(n, q): return ((q[1] - G[n][1]) * 111320 * math.cos(math.radians(G[n][0])), (G[n][0] - q[0]) * 110574)
def build(n, flip=None):
    els, R = load(n); T = lambda e, *k: next((e['t'][x] for x in k if x in e['t']), None)
    rails = [e for e in els if T(e, 'railway') == 'rail' and not e['a']]; lrt = [e for e in els if T(e, 'railway') == 'light_rail' and not e['a']]; metro = [e for e in els if T(e, 'railway') == 'subway' and not e['a']]
    plats = [e for e in els if (T(e, 'railway') == 'platform' or (T(e, 'public_transport') == 'platform' and T(e, 'bus') != 'yes' and T(e, 'highway') != 'bus_stop' and T(e, 'tram') != 'yes' and e['t'].get('train') == 'yes')) and e['g'].geom_type != 'Point' and T(e, 'tram') != 'yes']
    if n in VOISINE: plats = [p for p in plats if (lambda c: math.hypot(c.x, c.y) <= math.dist((c.x, c.y), xy(n, VOISINE[n])) + 25)(p['g'].centroid)]
    # Un quai de grandes lignes longe une voie « rail » ; sinon c'est le métro.
    lay = lambda e: levels(e['t'].get('level')) or ([int(float(e['t']['layer']))] if re.fullmatch(r'-?\d+', e['t'].get('layer', '')) and int(e['t']['layer']) < 0 else None)
    cnt = collections.Counter()
    for p in plats:
        near = lambda L: min((p['g'].distance(x['g']) for x in L if (lay(p) is None or (lay(x) is None and lay(p)[0] >= 0) or set(lay(p)) & set(lay(x) or []))), default=999)
        a, b = near(rails), near(metro); p['main'] = a < 9 and a <= b + 1.5
        p['l'] = near(lrt)
    used = {q for p in plats if p['main'] for q in nums(p['t'])}
    for p in plats: # S-Bahn : numéros à la suite des grandes lignes
        if not p['main'] and p['l'] < 9 and p['t'].get('subway') != 'yes' and nums(p['t']) and not used & set(nums(p['t'])): p['main'] = True
        if p['main']: cnt[(lay(p) or [0])[0]] += p['g'].area or p['g'].length * 4
    main = cnt.most_common(1)[0][0] if cnt else 0
    lv = lambda e, d=None: lay(e) or ([main] if d is None else d)
    # Voies à la verticale, tête de gare en bas.
    ax = ay = 0
    for e in [p for p in plats if p['main'] and (lay(p) or [0])[0] == main]:
        m = e['g'].minimum_rotated_rectangle; c = list(m.exterior.coords)[:3] if m.geom_type == 'Polygon' else []
        if len(c) == 3: c = c[:2] if math.dist(c[0], c[1]) > math.dist(c[1], c[2]) else c[1:]
        for (x1, y1), (x2, y2) in zip(c, c[1:]):
            d = math.hypot(x2 - x1, y2 - y1) ** 2
            if d: th = 2 * math.atan2(y2 - y1, x2 - x1); ax += d * math.cos(th); ay += d * math.sin(th)
    ang = 90 - math.degrees(math.atan2(ay, ax) / 2)
    mp = [p['g'] for p in plats if p['main']]; core = unary_union(mp) if mp else Point(0, 0)
    ctr = core.envelope.centroid
    def turn(a):
        for e in els: e['r'] = affinity.rotate(e['g'], a, origin=(ctr.x, ctr.y))
    turn(ang)
    ends = [e['r'].coords[k] for e in rails for k in (0, -1)]
    y0 = affinity.rotate(core, ang, origin=(ctr.x, ctr.y)).bounds; up = sum(e['r'].intersection(box(-9999, y0[1] - 60, 9999, y0[1])).length for e in rails); dn = sum(e['r'].intersection(box(-9999, y0[3], 9999, y0[3] + 60)).length for e in rails)
    if (dn > up * 1.4) != (n in RETOURNE): ang += 180; turn(ang)
    # ---- étages
    L = collections.defaultdict(lambda: collections.defaultdict(list))
    inside = unary_union([e['r'].buffer(6) for e in els if e['a'] and (T(e, 'building') or e['t'].get('indoor') in ('area', 'corridor', 'room', 'level'))] + [p['r'].buffer(4) for p in plats if p['main']])
    for p in plats:
        g = p['r'] if p['a'] else p['r'].buffer(2, cap_style=2); q = nums(p['t'])
        for l in lv(p): L[l]['quai' if p['main'] else 'metro'].append((g, q, p))
    edges = [e for e in els if T(e, 'railway') == 'platform_edge' and not e['a'] and e['g'].geom_type == 'LineString']
    for e in edges:
        for l in lv(e): L[l]['edge'].append((e['r'], nums(e['t'])))
    for e in els:
        t, g = e['t'], e['r']; ind = t.get('indoor'); hw = t.get('highway')
        if e in plats or T(e, 'railway') in ('platform', 'platform_edge'): continue
        if T(e, 'railway') in ('rail', 'light_rail') and not e['a']:
            for l in lv(e): L[l]['voie'].append(g); L[l]['ref'].append((g, nums({'ref': t.get('railway:track_ref', '')})))
        elif T(e, 'railway') == 'subway' and not e['a']:
            e['ligne'] = re.sub(r'^(M|Métro|Ligne|Line)\s*(?=\d)', '', (t.get('ref') if re.fullmatch(r'[MU]?\d{1,2}(bis)?([;,/] ?[MU]?\d+)*', t.get('ref', '')) else '') or t.get('line') or t.get('name') or '').strip()
            for l in lv(e, [None]):
                if l is not None: L[l]['voiem'].append(g); L[l]['lig'].append((g, e['ligne']))
        elif t.get('amenity') == 'toilets': [L[l]['pt'].append(('wc', g.centroid)) for l in lv(e, [0])]
        elif t.get('amenity') in ('luggage_locker', 'left_luggage'): [L[l]['pt'].append(('bag', g.centroid)) for l in lv(e, [0])]
        elif t.get('amenity') == 'waiting_room' or t.get('room') == 'waiting' : [L[l]['pt'].append(('wait', g.centroid)) for l in lv(e, [0])]
        elif t.get('shop') == 'ticket' and 'tourism' not in t: [L[l]['pt'].append(('tick', g.centroid)) for l in lv(e, [0])]
        elif t.get('tourism') == 'information' and t.get('information') == 'office': [L[l]['pt'].append(('info', g.centroid)) for l in lv(e, [0])]
        elif hw == 'elevator' or t.get('room') == 'elevator':
            for l in lv(e, [0]): L[l]['pt'].append(('lift', g.centroid))
            continue
        elif T(e, 'railway') == 'subway_entrance': [L[l]['pt'].append(('metro', g.centroid)) for l in lv(e, [0])]
        elif 'entrance' in t and t.get('entrance') in ('main', 'yes') or T(e, 'railway') == 'train_station_entrance':
            if inside.contains(g.centroid) and (t.get('entrance') == 'main' or T(e, 'railway') == 'train_station_entrance' or t.get('name')): [L[l]['pt'].append(('exit', g.centroid)) for l in lv(e, [0])]
        if hw == 'steps' and not e['a']:
            k = lv(e, None) if t.get('level') else None
            if k and inside.intersects(g):
                for l in k: L[l]['esc' if t.get('conveying') not in (None, 'no') else 'marche'].append(g)
        elif e['a'] and ind in ('area', 'corridor', 'level'): [L[l]['sol'].append(g) for l in lv(e, [0])]
        elif e['a'] and (ind in ('room', 'yes') and hw not in ('footway', 'corridor')): [L[l]['piece'].append(g) for l in lv(e, [0])]
        elif e['a'] and hw in ('footway', 'corridor', 'pedestrian') and t.get('level'): [L[l]['sol'].append(g) for l in lv(e, [0])]
        elif not e['a'] and hw in ('footway', 'corridor') and t.get('level') and g.geom_type == 'LineString' and inside.intersects(g): [L[l]['chemin'].append(g) for l in lv(e, [0])]
        elif e['a'] and T(e, 'building') in ('train_station', 'transportation') : L['bat']['g'].append(g)
    return n, L, main, ang, inside

# ---- dessin
def draw(n, flip=None):
    n, L, main, ang, inside = build(n, flip)
    bat = unary_union(L.pop('bat')['g']) if 'bat' in L else Polygon()
    quais = {l: d['quai'] for l, d in L.items() if d['quai']}
    if not quais: return None
    allq = unary_union([g for v in quais.values() for g, q, p in v]); x0, y0, x1, y1 = allq.bounds
    halls = unary_union([g for l, d in L.items() for g in d['sol'] + d['piece'] if g.distance(allq) < 90])
    if not halls.is_empty: a = halls.bounds; x0, y0, x1, y1 = min(x0, max(a[0], x0 - 110)), min(y0, max(a[1], y0 - 90)), max(x1, min(a[2], x1 + 110)), max(y1, min(a[3], y1 + 140))
    x0 -= 14; y0 -= 14; x1 += 14; y1 += 14; W, H = x1 - x0, y1 - y0; cadre = box(x0, y0, x1, y1)
    f = lambda v: ('%.1f' % v).rstrip('0').rstrip('.').replace('-0.', '-.') if abs(v) >= .05 else '0'
    def ring(c, z):
        out = []; px = py = None
        for k, (x, y) in enumerate(c[:-1] if z else c):
            x = round(x - x0, 1); y = round(y - y0, 1)
            out.append(f'M{f(x)} {f(y)}' if k == 0 else f'l{f(x - px)} {f(y - py)}'); px, py = x, y
        return ''.join(out) + ('z' if z else '')
    def d(g, s=.3):
        g = g.intersection(cadre); g = g.simplify(s) if s else g; o = []
        for q in getattr(g, 'geoms', [g]):
            if q.is_empty: continue
            if q.geom_type == 'Polygon':
                if q.area < 2: continue
                o.append(ring(list(q.exterior.coords), True)); o += [ring(list(h.coords), True) for h in q.interiors if Polygon(h).area > 3]
            elif q.geom_type == 'LineString' and q.length > 1: o.append(ring(list(q.coords), False))
        return ''.join(o)
    P = lambda c, g, extra='', s=.3: (lambda v: f'<path class="{c}"{extra} d="{v}"/>' if v else '')(d(g, s))
    svg, info = [], []
    ghost = {l: unary_union([g for g, q, p in v]) for l, v in quais.items()}
    for l in sorted(L):
        z = L[l]; sol = unary_union([g for g in z['sol']] + [g.buffer(1.6) for g in z['chemin']]); piece = unary_union(z['piece'])
        zone = allq.buffer(140)
        if not z['quai'] and not any(g.distance(allq) < 60 for g, q, p in z['metro']) and (sol.intersection(zone).area + piece.intersection(zone).area < 500): continue
        if l > max(quais) + 1 or l < min(quais) - 2 and not z['quai']: continue
        o = []
        if l in (0, main): o.append(P('bat', bat, s=.6))
        for k, g in ghost.items():
            if k != l and not z['quai']: o.append(P('ombre', g, s=.8))
        o.append(P('sol', sol.union(piece) if not piece.is_empty else sol)); o.append(''.join(P('piece', g) for g in z['piece'] if g.area > 6))
        if z['voie']: o.append(P('voie', unary_union(z['voie']), s=.4))
        if z['voiem']: o.append(P('voie m', unary_union(z['voiem']), s=.4))
        if z['metro']: o.append(P('quai m', unary_union([g for g, q, p in z['metro']])))
        seen, plaques = {}, []
        for g, q, p in z['quai']:
            o.append(P('quai', g, f' data-q="{" ".join(q)}"' if q else ''))
            for x in q: seen.setdefault(x, []).append(g)
        bord = {}
        for g, q in z['edge']:
            for x in q: bord.setdefault(x, []).append(g)
        rails_ref = z.get('ref', [])
        for x, gs in seen.items():
            g = unary_union(gs); e = unary_union(bord[x]) if x in bord else None
            if e is None or e.length < 30:
                t = unary_union([r for r, w in rails_ref if x in w]); e = g.boundary.intersection(t.buffer(4.2)) if not t.is_empty and g.boundary.distance(t) < 4 else None
            if e is not None and not e.is_empty: o.append(P('bord', linemerge(e) if e.geom_type == 'MultiLineString' else e, f' data-q="{x}"'))
        if z['marche']: o.append(P('marche', unary_union(z['marche']), s=.5))
        if z['esc']: o.append(P('marche esc', unary_union(z['esc']), s=.5))
        # Plaques de quai : une par quai, décalées une fois sur deux pour ne pas se toucher.
        lignes = {}
        for g, q, p in z['metro']:
            c = [(g.distance(r), w) for r, w in z['lig'] if w and len(w) < 28 and g.distance(r) < 7 and r.length > 15]
            if c and cadre.intersects(g):
                w = min(c)[1]; lignes.setdefault(w, []).append(g)
        for w, gs in lignes.items():
            c = unary_union(gs).intersection(cadre).representative_point(); w = re.sub(r' [Ll]ine$', '', w.split(':')[0]).replace('&', '&amp;').replace('<', '')
            plaques.append(f'<g class="pm" data-x="{f(c.x - x0)}" data-y="{f(c.y - y0)}">{w}</g>')
        done = set(); order = sorted(z['quai'], key=lambda v: v[0].centroid.x); k = 0
        groups = {}
        for g, q, p in order:
            q = [x for x in q]
            if q and g.area > 150: groups.setdefault(tuple(q), []).append(g)
        for q, gs in groups.items():
            g = max(gs, key=lambda v: v.area).intersection(cadre); a = g.bounds
            if set(q) <= done or g.is_empty: continue
            done |= set(q); at = None
            for frac in ((.72, .6, .5, .4, .3, .85) if k % 2 else (.82, .7, .5, .4, .3, .9)):
                y = a[1] + (a[3] - a[1]) * frac; cut = g.intersection(LineString([(a[0] - 1, y), (a[2] + 1, y)]))
                cut = max(getattr(cut, 'geoms', [cut]), key=lambda v: v.length) if not cut.is_empty else None
                if cut is not None and cut.length > 2: at = (cut.centroid.x, y); break
            if at: plaques.append(f'<g class="pq" data-q="{" ".join(q)}" data-x="{f(at[0] - x0)}" data-y="{f(at[1] - y0)}">{"/".join(q)}</g>'); k += 1
        pts, kept = [], []
        for kind, c in z['pt']:
            if not cadre.contains(c) or c.distance(allq.union(halls)) > 25: continue
            if any(kk == kind and c.distance(cc) < (14 if kind in ('wc', 'bag', 'tick', 'info', 'wait') else 7) for kk, cc in kept): continue
            kept.append((kind, c)); pts.append(f'<g class="pi" data-k="{kind}" data-x="{f(c.x - x0)}" data-y="{f(c.y - y0)}"/>')
        nq = sorted(seen, key=lambda v: (not v[0].isdigit(), int(re.match(r'\d+', v)[0]) if v[0].isdigit() else 0, v))
        svg.append(f'<g class="niv" data-n="{l}" data-quais="{" ".join(nq)}">{"".join(o)}{"".join(pts)}{"".join(plaques)}</g>'); info.append((l, nq, len(kept), round(sol.area + piece.area)))
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H:.0f}" data-nord="{round(ang) % 360}" data-main="{main}">{"".join(svg)}</svg>'
    open(f'{OUT}/{n}.svg', 'w').write(s); return len(s), round(W), round(H), info
if __name__ == '__main__':
    for n in sys.argv[1:] or G:
        if os.path.exists(f'{RAW}/{n}.json'):
            try: print(n, draw(n))
            except Exception as e: import traceback; print(n, 'ERR'); traceback.print_exc()
