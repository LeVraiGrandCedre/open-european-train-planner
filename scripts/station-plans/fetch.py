"""Télécharge les gares depuis OpenStreetMap (Overpass). python3 fetch.py SECONDES, puis python3 draw.py [gare…].
Données © contributeurs OpenStreetMap, licence ODbL. Les fichiers bruts restent hors du dépôt."""
import json,urllib.request,urllib.parse,time,os,sys
RAW = os.environ.get('GARES_RAW', '/tmp/gares-raw')
G={
'paris-nord':(48.8812,2.3557,330),'paris-lyon':(48.8437,2.3752,380),'paris-est':(48.8775,2.3592,300),
'london-st-pancras':(51.5316,-0.1263,300),'london-kings-cross':(51.5316,-0.1233,260),'london-euston':(51.5288,-0.1340,280),
'edinburgh':(55.9520,-3.1895,330),'glasgow-queen-street':(55.8627,-4.2507,200),'glasgow-central':(55.8580,-4.2585,260),'fort-william':(56.8204,-5.1055,180),
'geneve':(46.2104,6.1427,300),'lausanne':(46.5168,6.6293,300),'bern':(46.9489,7.4375,330),'zurich':(47.3783,8.5393,400),'basel':(47.5472,7.5897,330),
'berlin':(52.5251,13.3694,300),'berlin-sudkreuz':(52.4753,13.3655,260),'berlin-gesundbrunnen':(52.5487,13.3885,260),'hamburg':(53.5530,10.0066,300),'hamburg-altona':(53.5519,9.9352,260),'munchen':(48.1405,11.5583,420),
'frankfurt':(50.1071,8.6627,400),'koln':(50.9430,6.9587,300),'hannover':(52.3768,9.7413,300),'leipzig':(51.3455,12.3815,380),'dresden':(51.0403,13.7325,330),
'nurnberg':(49.4456,11.0826,330),'stuttgart':(48.7840,9.1820,420),'karlsruhe':(48.9936,8.4017,300),'mannheim':(49.4796,8.4697,300),'freiburg':(47.9977,7.8413,280),'dusseldorf':(51.2199,6.7943,300),'bremen':(53.0833,8.8138,280),'praha':(50.0833,14.4359,330)}
U=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter']
def one(n):
    f=f'{RAW}/{n}.json'
    if os.path.exists(f): return True
    a,b,d=G[n]; r=f'(around:{d},{a},{b})'
    q=f'[out:json][timeout:90];(nwr[indoor]{r};nwr[railway~"^(platform|platform_edge|station|subway_entrance|train_station_entrance|rail|subway|light_rail)$"]{r};nwr[public_transport~"^(platform|station)$"]{r};nwr[building~"train_station|roof|transportation"]{r};nwr[highway~"^(elevator|steps|corridor)$"]{r};way[highway][level]{r};way[highway=footway]{r};node[entrance]{r};nwr[amenity~"toilets|luggage_locker|left_luggage|lounge|waiting_room"]{r};nwr[tourism=information]{r};nwr[shop=ticket]{r};nwr["room"]{r};);out geom;'
    for u in U:
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(u,urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'open-european-train-planner'}),timeout=100))
            if len(d['elements'])<20: raise Exception('vide')
            json.dump(d,open(f,'w')); print(n,len(d['elements']),u.split('/')[2],flush=True); return True
        except Exception as e: err=str(e)[:60]
    print(n,'ERR',err,flush=True); return False
if __name__ == '__main__':
    os.makedirs(RAW, exist_ok=True)
    end=time.time()+float(sys.argv[1])
    while time.time()<end:
        left=[n for n in G if not os.path.exists(f'{RAW}/{n}.json')]
        if not left: break
        for n in left:
            if time.time()>end: break
            one(n); time.sleep(3)
    print('manquent',[n for n in G if not os.path.exists(f'{RAW}/{n}.json')])
