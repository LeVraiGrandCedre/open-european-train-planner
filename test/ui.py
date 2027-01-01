"""Interface checks on two phone sizes, in English and French, alone and travelling together.
Needs Python, `pip install playwright` and `playwright install chromium`. No network: every answer is made up.
    python3 test/ui.py
Pictures go to /tmp/planner-ui."""
import json, mimetypes, os, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/tmp/planner-ui'; os.makedirs(OUT, exist_ok=True)
D, Z = '2027-03-10T', ':00+00:00'
GLA, CAR, PRE, EUS = [55.8597, -4.2576], [54.89, -2.933], [53.755, -2.707], [51.528, -0.134]
fails = []
def ok(c, name):
    print('ok  ' if c else 'FAIL', name)
    if not c: fails.append(name)

def leg(a, b, pa, pb, t1, t2, q1, q2, op, line):
    return {'mode': 'train', 'from': a, 'to': b, 'a': pa, 'b': pb, 'start': D + t1 + Z, 'stop': D + t2 + Z, 'platform': q1, 'arrPlatform': q2, 'operator': op, 'line': line, 'headsign': b}
ONE = {'id': 'one', 'day': '2027-03-10', 'type': 'train', 'title': 'Avanti West Coast Avanti · Glasgow → London', 'from': 'Glasgow Central', 'to': 'London Euston', 'start': D + '12:36' + Z, 'stop': D + '17:11' + Z, 'path': [GLA, EUS],
       'seats': {'owner': {'coach': 'D', 'seat': '24'}}, 'legs': [leg('Glasgow Central', 'London Euston', GLA, EUS, '12:36', '17:11', '1', '4', 'Avanti West Coast', 'Avanti')]}
TWO = {**ONE, 'id': 'two', 'title': 'Trip · Glasgow → London', 'seats': {}, 'legs': [leg('Glasgow Central', 'Carlisle', GLA, CAR, '12:36', '14:00', '1', '3', 'Avanti West Coast', 'Avanti'), leg('Carlisle', 'London Euston', CAR, EUS, '14:15', '17:11', '12a', '4', 'LNER', 'LNER')]}
LONG = {**ONE, 'id': 'long', 'title': 'A railway company with a very long name indeed · A town → Another', 'from': 'A central station with an endless name', 'seats': {}, 'legs': [{**leg('A central station with an endless name', 'London Euston', GLA, EUS, '12:36', '17:11', None, None, 'Unknown', '')}]}
BED = {'id': 'bed', 'day': '2027-03-10', 'type': 'hotel', 'title': 'Test Hotel, London', 'start': D + '21:00' + Z, 'stop': '2027-03-11T10:00:00+00:00'}
SAY = {'en': {'next': 'Next train', 'quay': 'Departing', 'ride': 'On board', 'swap': 'Change', 'end': 'Nearly there', 'free': 'free', 'form': 'Coach and seat', 'data': 'Data services', 'mine': 'My trips'}, 'fr': {'next': 'Prochain train', 'quay': 'Au départ', 'ride': 'À bord', 'swap': 'Changement', 'end': 'Bientôt arrivé', 'free': 'gratuit', 'form': 'Voiture et place', 'data': 'Services de données', 'mine': 'Mes voyages'}}
FRENCH = ('Quai', 'Voiture', 'Arrêts', 'Ensuite', 'à pied', 'Départ', 'Arrivée', 'Prochain', 'Aujourd', 'Dépense', 'Gratuit', 'gratuit', 'Réserver')
HIT = "(e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return x === e || e.contains(x); }"

def me(item, duo):
    calls = [['Carlisle', *CAR, '14:00', '14:02'], ['Preston', *PRE, '15:10', '15:12']]
    return {'who': 'owner', 'title': 'Test', 'name': 'Ana', 'names': {'owner': 'Ana', **({'partner': 'Anton'} if duo else {})}, 'pair': ['owner'] + (['partner'] if duo else []), 'trip': {'pass': {'days': 5}, 'items': [item, BED]},
            'trips': [{'id': 'main', 'title': 'Test', 'role': 'edit', 'owners': ['owner'] + (['partner'] if duo else []), 'members': {}, 'start': '2027-03-10', 'stop': '2027-03-11', 'n': 2}], 'costs': [], 'fx': {'GBP': 1.1, 'EUR': .93}, 'docs': [],
            'geo': {'bed': {'lat': 51.5235, 'lon': -0.1246, 'city': 'London'}}, 'tracks': {item['id']: {'line': [GLA, CAR, PRE, EUS], 'calls': calls if item is not TWO else calls[1:]}}}

def server(state, lang):
    def serve(route):
        path = route.request.url.split('planner.test')[1].split('?')[0]; h = {'X-App': '1', 'X-App-App': '1'}
        js = lambda b: route.fulfill(status=200, headers=h, content_type='application/json', body=json.dumps(b))
        if path.startswith('/api/'):
            k = path[5:]; state['seen'].append(f'{route.request.method} {k}')
            if k == 'me': return js(state['me'])
            if k == 'trip': state['me']['trip'] = json.loads(route.request.post_data); return js({'ok': True})
            if k == 'de' and route.request.method == 'POST': state['de'] = json.loads(route.request.post_data); return js({'set': True, 'ok': True})
            if k in ('de', 'se', 'nre', 'rtt'): return js({'set': False})
            if k == 'quota': return js([])
            if k.startswith('way'): return js({'min': 7, 'dist': 480, 'line': [EUS, [51.5235, -0.1246]]})
            if k.startswith('stops'): return js({'rows': []})
            if k.startswith('coming'): return js({'train': None})
            if k.startswith('run'): return js({'run': None})
            return js({'unknown': True})
        f = f'{ROOT}/dist/public' + (path if path != '/' else '/index.html')
        if os.path.isfile(f): return route.fulfill(status=200, headers=h, content_type='text/javascript' if f.endswith('js') else mimetypes.guess_type(f)[0] or 'application/octet-stream', body=open(f, 'rb').read())
        route.fulfill(status=404, body='')
    return serve

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ('en', 'fr'):
        subprocess.run(['node', 'scripts/build.mjs', lang], cwd=ROOT, check=True, stdout=subprocess.DEVNULL); S = SAY[lang]
        for (w, hh), duo in (((320, 568), False), ((390, 800), True)):
            for item, at, tag, has in [(ONE, '08:00', None, []), (ONE, '11:20', S['next'], ['Glasgow Central', 'D', '24']), (ONE, '12:30', S['quay'], ['1', 'D', '24']), (LONG, '12:30', S['quay'], ['–']), (TWO, '11:20', S['next'], [S['free'], 'Carlisle']),
                                       (ONE, '13:14', S['ride'], ['Carlisle', '24']), (TWO, '13:52', S['swap'], ['12a', '14:15']), (ONE, '17:08', S['end'], ['London Euston'])]:
                name = f"{lang} {item['id']} {at} {w}"; state = {'me': json.loads(json.dumps(me(item, duo))), 'seen': []}
                c = b.new_context(viewport={'width': w, 'height': hh}, has_touch=True, is_mobile=True, service_workers='block', locale='en-GB' if lang == 'en' else 'fr-CH', timezone_id='Europe/London'); c.route('https://planner.test/**', server(state, lang)); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(e.message))
                pg.clock.set_fixed_time(f'{D}{at}:00Z'); pg.goto('https://planner.test/')
                try: pg.wait_for_selector('.now-box', timeout=12000)
                except Exception: ok(False, f'{name}: nothing shown {errs}'); c.close(); continue
                pg.wait_for_selector('#splash', state='detached', timeout=15000); pg.wait_for_timeout(1000)
                if tag is None: ok(pg.locator('.now-tile').count() == 1, f'{name}: too early, small card')
                else:
                    got = pg.inner_text('.hero .tag') if pg.locator('.hero').count() else '(closed)'; ok(got == tag, f'{name}: {tag} / {got}')
                    txt = pg.inner_text('.hero') if got != '(closed)' else ''; ok(all(x in txt for x in has), f'{name}: content {[x for x in has if x not in txt]}')
                    for s in pg.locator('.hero button:visible, .hero a.btn:visible').element_handles(): ok(pg.evaluate(HIT, s), f'{name}: can be tapped: {(s.inner_text() or s.get_attribute("aria-label") or "")[:24]!r}')
                body = pg.inner_text('body'); ok(not any(x in body for x in ('undefined', 'null', 'NaN', '{0}', '{cls}')), f'{name}: no broken text')
                if lang == 'en': ok(not [x for x in FRENCH if x in body], f'{name}: no French left {[x for x in FRENCH if x in body]}')
                ok(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'{name}: nothing sticks out'); pg.evaluate('scrollTo(0, 0)'); pg.screenshot(path=f"{OUT}/{name.replace(' ', '-').replace(':', '')}.png", full_page=True)
                if item is TWO and at == '11:20':
                    pg.locator('.hero .seat.book').first.click(); pg.wait_for_selector('#sbody .steps'); pg.wait_for_timeout(500); body = pg.inner_text('#sheet'); ok('{' not in body and 'gwr.com' in body and not (lang == 'en' and any(x in body for x in FRENCH)), f'{name}: seat reservation sheet'); pg.screenshot(path=f'{OUT}/seat-{lang}-{w}.png'); pg.click('#sheet .close'); pg.wait_for_timeout(500)
                if item is ONE and at == '13:14':
                    pg.locator('.tools button').first.click(); pg.wait_for_selector('#vite .vfoot'); pg.wait_for_timeout(900); ok('Carlisle' in pg.inner_text('#vite'), f'{name}: speed screen')
                elif item is ONE and at == '11:20':
                    for t in ('cal', 'map', 'docs', 'day'):
                        pg.click(f'nav button[data-tab="{t}"]'); pg.wait_for_timeout(700); body = pg.inner_text('body'); ok('undefined' not in body and not (lang == 'en' and [x for x in FRENCH if x in body]), f'{name}: tab {t} {[x for x in FRENCH if x in body] if lang == "en" else ""}')
                        if t == 'docs': ok((pg.locator('input[name=poche]').count() > 0) == duo, f'{name}: shared expenses only when two travel')
                    pg.click('#menu'); pg.wait_for_timeout(600); body = pg.inner_text('body'); ok('undefined' not in body, f'{name}: trip settings'); pg.screenshot(path=f'{OUT}/manage-{lang}-{w}.png', full_page=True)
                    pg.locator('#main button', has_text=S['mine']).click(); pg.wait_for_timeout(600); pg.click('#menu'); pg.wait_for_timeout(500); ok(pg.locator('#sheet a[href*="github.com"]').count() == 1, f'{name}: link to the source code'); pg.locator('#sheet button', has_text=S['data']).click(); pg.locator('#sheet button', has_text='Deutsche Bahn').click(); pg.wait_for_selector('#r0'); pg.wait_for_timeout(400); body = pg.inner_text('#sheet')
                    ok('Timetables' in body and not (lang == 'en' and any(x in body for x in ('Crée', 'Copie', 'clé'))), f'{name}: German key form'); pg.screenshot(path=f'{OUT}/key-{lang}-{w}.png')
                    pg.fill('#r0', 'c' * 32); pg.fill('#r1', 'k' * 32); pg.click('#sheet form button.primary'); pg.wait_for_timeout(400); ok(state.get('de') == {'id': 'c' * 32, 'token': 'k' * 32}, f'{name}: both parts of the key are sent {state.get("de")}')
                ok(not errs, f'{name}: no page error {errs}'); c.close()
    b.close()
print(f'{len(fails)} failed'); sys.exit(1 if fails else 0)
