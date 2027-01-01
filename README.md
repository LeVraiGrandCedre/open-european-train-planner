# Open European Train Planner

One page for a train trip across Europe: tickets, live delays, platforms, seats and shared expenses. It keeps working without a network, and you host it yourself on Cloudflare's free plan.

*[Version française plus bas](#en-français)*

<p>
<img src="docs/day.png" width="24%" alt="Current day, on board a TGV">
<img src="docs/detail.png" width="24%" alt="Train position and high-speed line">
<img src="docs/seat.png" width="24%" alt="Seat in the coach and direction of travel">
<img src="docs/map.png" width="24%" alt="Map of the journey">
<img src="docs/station.png" width="24%" alt="Station map with the platform highlighted">
<img src="docs/metro.png" width="24%" alt="Next metro departures at the station">
<img src="docs/trains.png" width="24%" alt="Other trains on the same line">
</p>

The screenshots show a made-up trip.

## What it does

- **Tickets offline.** PDFs and images are encrypted on the server and stored on each phone. Everyone only sees their own.
- **Live data.** Delays, platforms and cancellations, with a fallback when a source does not answer.
- **Where you are.** Train position from GPS or the timetable, next stop, changes, high-speed sections.
- **The right screen at the right moment.** Before leaving: when to go. At the station: platform, coach and seat. On board: next stop and arrival. Changing: the next train and its platform. Arriving: what comes next. You can also pick the screen yourself.
- **Where to buy**: each search result links to the operator that sells the ticket, without a reseller fee.
- **Sights you choose**: add or import places along a train (KML from Google My Maps, GPX, GeoJSON or plain text) and tick the ones that should notify you 5 minutes before.
- **Station maps**, floor by floor, with your platform highlighted and your own position. 34 large stations in France, Great Britain, Switzerland, Germany and Prague, drawn from OpenStreetMap and kept on the phone.
- **Metros** at those stations: next departures and disruptions.
- **Eurostar check-in**: when to leave from where you are, with a reminder, before the gates close.
- **Door-to-door search** across Europe, and departures around you.
- **Few notifications**: tomorrow’s first departure, one reminder before each train, platform changes, real delays, connections at risk, and a welcome note in a new city.
- **Light on free services**: answers are cached and shared between travellers, asked rarely until the last hour, and capped per hour.
- **Shared expenses** for two, in CHF, EUR and GBP, balanced in CHF.
- **Main tabs.** Trip: the current step, three or four shortcuts that fit it, then the rest of the day. Map: your journey, and a search to go anywhere. Wallet: tickets and shared expenses.
- **On board screen**: a speedometer (GPS speed, line limit, top speed) that works offline, but not in tunnels, and the other trains on your line: ahead, behind, and when the next one passes you. Their positions are estimated from timetables and announced delays, except in Finland and Norway, which publish real ones.
- **Seat reservations with a pass**: whether the train needs one, what it usually costs and where to book it. Then paste the confirmation: coach, seat and reference are filled in. Includes a reminder to cancel a backup seat bought from Czech Railways.
- **Pass or tickets**: compares an Interrail Global Pass (including reservation fees) with ordinary tickets, in both classes, for the whole trip. It says when a price is missing and what it would have to be for the pass to win.
- **Bikes**, assembled or in a bag: what each operator allows, shown on every search result.
- **People and access**: invite someone to a trip and choose what they can do: view, or add their own steps. Tickets, codes and expenses stay with the organisers.
- **Summary tab**: CO₂ of each journey by energy (electric or diesel) and by the electricity of each country crossed, compared with flying, plus shared expenses.
- **Via**: go through any place on the way, station or village, just passing through or with time to spend there.
- **Coaches** on search results: how many, and first or second class when the source says so.
- **Swipe** a search result right to add it to the trip. Swipe a step left to act on it or remove it.
- **Stations**: the surroundings on a live map with bus stops, platform plans where OpenStreetMap has them, and departures.
- **Devices**: see where you are signed in and sign out remotely.
- Weather, calendar, offline map.

## Coverage

| Country | Timetables | Live | Coach order |
| --- | --- | --- | --- |
| Switzerland | transport.opendata.ch | yes | yes |
| France | Transitous | SNCF feed for TGVs, Transitous | trains shared with Switzerland |
| Great Britain | Realtime Trains, Transitous | yes, with your own free key | no |
| Eurostar | Transitous | Eurostar feed | usual order |
| Finland, Norway, Belgium | Transitous | national sources, no key: Digitraffic, Entur, iRail | Belgium, Finland |
| Sweden | Transitous | Trafikverket, with your own free key | order of the coaches |
| Germany | Transitous | Deutsche Bahn Timetables, with your own free key; Transitous without it | trains shared with Switzerland |
| Others | Transitous | depends on the country | trains shared with Switzerland |

Today’s train formation with 1st and 2nd class: Switzerland and its cross-border trains, Belgium (iRail). Finland (Digitraffic) gives the cars without the classes. Great Britain gives the number of cars, and the classes when the operator publishes them (free National Rail key). Other long-distance trains link to their page on vagonWEB.

Pass days: the app counts the travel days your rail pass needs, keeps the ones that get you home, and tells you whether an extra trip still fits.

Prices, only where someone publishes them without a key: Switzerland (transport.opendata.ch), Great Britain walk-up fares (BR Fares), SNCF price ranges, RegioJet. Everywhere else you type the price you see. Pass prices, reservation fees and bike rules are written in `public/calc.js` (late 2026) and need a yearly update.

Metros: Transport for London (live, with platforms and disruptions), Transitous elsewhere (live in Paris, mostly timetables in Germany). Nothing for the Glasgow Subway yet.

Public data can be late or wrong. **Always trust the station boards and announcements.**

## Settings

Colours and radii are at the top of `public/app.css`, behaviour in `SET` (`public/calc.js`), CO₂ figures in `public/carbone.js`. Change them there once and the whole app follows.

## Install

You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account, with R2 enabled, and Node 22 or later.

```sh
git clone https://github.com/LeVraiGrandCedre/open-european-train-planner
cd open-european-train-planner
npm install
npx wrangler login
npx wrangler d1 create train-planner          # copy the database_id into wrangler.jsonc
npx wrangler r2 bucket create train-planner
npm run deploy                                # or: npm run deploy:fr
npx wrangler secret put SETUP_CODE            # choose a long secret
```

Open the address printed by `deploy`, type your name, your e-mail and the setup code. Your access code is shown once. On a phone, add the page to the home screen: offline mode and notifications need it on iPhone.

**Lost access?** Open `/setup` again with the setup code: you get a new code and keep your data. To close that door, run `npx wrangler secret delete SETUP_CODE`.

**Other people** (⋯ › Settings › People):

- **Travels with me**: same rights on the shared trip, own tickets, shared expenses. One person at most.
- **Guest**: signs in with their e-mail only and reads the shared trip, without tickets, codes or expenses. With a code, they also create their own private trips.

> A guest's e-mail address is enough to read the shared itinerary. If that is too open for you, do not add guests.

**British trains**: get a free token on [api-portal.rtt.io](https://api-portal.rtt.io) and paste it in ⋯ › Settings › Realtime Trains.

**German trains**: on [DB API Marketplace](https://developers.deutschebahn.com/), create an application, subscribe it to “Timetables” (free, 60 requests per minute) and paste its Client ID and API key in the same place. New in 6.0 and only tested with recorded and made-up answers so far: please report what you see.

## Limits and good manners

`src/budget.js` caps the calls to each service, below their real limits. When a cap gets close, the interface says so and guests are slowed down first. A simulation with three phones open all day used less than 10 % of Cloudflare's daily free requests. Please keep these caps: several sources are run by volunteers.

## Privacy

- No analytics, no third-party script, no e-mail sent. E-mail addresses and codes are only stored as hashes.
- Tickets are encrypted (AES-GCM) before reaching R2. The key is in your own D1 database: this protects against a leaked bucket, not against someone who controls your Cloudflare account.
- Stations, times and approximate coordinates are sent to the services above. Names, tickets and seats never are.
- Every page asks search engines not to index it.

Found a security issue? Please open an issue that only says you found one, without any detail, and we will agree on a private way to share it.

## Development

```sh
echo 'SETUP_CODE=secret' > .dev.vars
npm run dev                                   # http://localhost:8787
npm test
```

`test/access.mjs` tries every role on every address (about 2300 checks) and `test/ui.py` opens the screens on two phone sizes in both languages; their headers say how to run them.

To redraw or add a station map: list it in `scripts/station-plans/fetch.py` and in `GARES` (`public/gare.js`), then run `fetch.py` and `draw.py` (Python with `shapely`). Look at the result before publishing it: some stations are poorly mapped.

No framework. The code and its comments are written in French; `scripts/build.mjs` produces the English version from `i18n/en.json` and stops if a sentence is missing. To add a language, copy that file and run `node scripts/build.mjs <language>`. After changing anything in `public/`, bump `VERSION` in `public/sw.js`.

## How it was made

I am not a developer. I built this for my own trip with Claude, Anthropic's assistant, partly while on the train. Read the code before trusting it with anything important, and corrections are welcome.

---

## En français

Une seule page pour un voyage en train en Europe : billets, retards, quais, plans des gares, métros, places et dépenses partagées. Elle fonctionne sans réseau et s'héberge gratuitement sur votre propre compte Cloudflare.

L'installation est la même que ci-dessus, avec `npm run deploy:fr` pour l'interface en français. Ouvrez ensuite l'adresse affichée et saisissez votre prénom, votre e-mail et le code choisi avec `SETUP_CODE`.

Les données publiques peuvent être en retard ou fausses : **les annonces en gare font foi.**

## License

Copyright © 2026-2027 [LeVraiGrandCedre](https://github.com/LeVraiGrandCedre). Code under the [GNU Affero General Public License v3.0](LICENSE) since version 6.0 (versions up to 5.9 were MIT). You can use, change and host it. If you offer a modified version to others, even only online, you must give them its source code: point `SOURCE` in `public/app.js` to it. The high-speed line data and the station maps come from OpenStreetMap and are under the ODbL. See [THIRD_PARTY.md](THIRD_PARTY.md).
