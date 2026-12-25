# Atlas Terminal

Live at https://atlasterminalapp.com/

A globe you can spin, zoom and stack maps on. Click a country, state or city for its numbers, compare up to eight countries, follow live world events, and open any S&P 500 company to see its sites, sales by place, partners and money.

No build step and no libraries. To run it on your own computer:

    python3 -m http.server 8000

## What updates by itself

| What | When | From |
|---|---|---|
| World events, the "In depth" story, earthquakes, storms | Live, every 5 minutes while Events is open | Wikipedia Current Events, USGS, NASA EONET |
| Stock prices and company news | Live | TradingView embeds |
| Country statistics, rates, ratings, debt, conflict counts | Mondays | World Bank, Our World in Data, IMF, Wikipedia |
| Portfolio exposure: company sales and equipment by place, full ETF holdings, oil and gas flows | Mondays | SEC 10-K, 20-F and N-PORT filings, SEC bulk financial data, Our World in Data energy |
| Company sites, sales by place, partners, staff | Mondays, when a new annual report is out | SEC 10-K filings, EPA, Wikidata, Follow the Money |

Store locations refresh once a month. Still updated by hand: alliances, undersea cables and the oil chokepoint volumes.

## Settings the repository needs

- Settings, Pages, Source: **GitHub Actions**.
- Settings, Secrets and variables, Actions: `SEC_USER_AGENT` with a name and email. The SEC asks every program that reads filings for a contact. Without it the site still works, but annual reports stop updating.

## Refreshing by hand

Actions tab, **Update data**, Run workflow. Options: `--tickers AAPL,NVDA` for some companies, `--stores` to refresh store locations, `--force` to read filings again.

## What is where

| Path | What it does |
|---|---|
| `js/globe.js` | Draws the globe (WebGL 2): sunlight, city lights, borders, arcs, points |
| `js/app.js` | Maps, legend, clicking, side panel, search, settings |
| `js/stocks.js` | Company list and company pages |
| `js/events.js`, `js/live.js` | Live events, prices and news |
| `js/sky.js` | The sky behind the globe: stars, Milky Way, galaxies, shooting stars |
| `js/ties.js` | The lines on a country's page: trade partners and S&P 500 companies |
| `js/web.js` | The connections view: trade and company lines all at once, and the 1850 to today time view |
| `js/sound.js` | Volume and sound packs. Each folder in `snd/` is one pack of button sounds, `snd/hum/` holds the background hums, the other files are shared |
| `tex/ids.bin` | Which country each map pixel belongs to, as zlib-packed bytes. Not a picture, because iPhones alter pixel values when they open one. `tex/ids.png` is the backup for old browsers |
| `js/compare.js`, `js/charts.js` | Comparison screen and charts |
| `js/stage.js` | Present mode, the laser, and playing a list of stops |
| `js/tours.js` | The present menu, saved tours and the builder |
| `js/brief.js`, `js/rundown.js`, `js/alerts.js` | Ranks the day's stories, then plays them or matches them to a portfolio |
| `js/studio.js`, `js/plot.js`, `js/card.js`, `js/film.js` | Exports: the editor, chart drawing, what goes over the globe, and video |
| `js/plus.js` | What Plus includes and the box that explains it |
| `data/indicators.json` | The list of statistics. Add a World Bank code here to add a map |
| `data/wdi/` | One file per statistic, every country and year |
| `data/co/` | One file per company, plus store locations |
| `data/x/history.json` | Country pairs trading $4 billion or more a year in today's money, 1850 to 2014 |
| `data/x/` | Cities, ports, plants, cables, conflicts, company index |
| `scripts/update_data.py` | Weekly country refresh |
| `scripts/build_companies.py` | Weekly company refresh |

## Known limits

- Partners are only the companies named in annual reports, sorted by a program that reads the sentence around each name. It can miss some and mislabel others.
- US factories are the ones that report to the EPA. Factories abroad come from annual reports and Wikidata, so many are missing.
- Store counts come from volunteers and are not exact.

## Data and credits

Historical trade: RICardo project (ODbL) to 1938; CEPII TRADHIST, Fouquin and Hugot 2016 (Etalab 2.0) from 1946; prices adjusted with the Minneapolis Fed US CPI. `data/x/history.json` is derived from RICardo and is shared under the ODbL. World Bank WDI (CC BY 4.0). Our World in Data (CC BY 4.0). V-Dem v16. CIA World Factbook (public domain). IMF WEO. Central banks and S&P via Wikipedia (CC BY-SA). Wikipedia Current Events (CC BY-SA). USGS and NASA EONET (public domain). SEC EDGAR and EPA Toxics Release Inventory (public domain). Wikidata (CC0). OpenStreetMap contributors (ODbL). TradingView widgets. Natural Earth (public domain). NASA Blue Marble and night lights (public domain). Köppen-Geiger grid via kgcpy. WRI Global Power Plant Database (CC BY 4.0). OurAirports (public domain). Countries States Cities Database (ODbL). Tectonic plates: Bird 2003, digitized by Hugo Ahlenius (ODC-BY). Shipping lanes: newzealandpaul/Shipping-Lanes, from a CIA map. US EIA.

For learning, not investment advice.

## Pages, previews and hosting
`bash scripts/build_site.sh` builds the finished site into `_site`: a real page for every country, map and company (`scripts/pages.mjs`), the preview pictures people see when a link is shared (`scripts/cards.py`), a sitemap, and the offline copy phones keep (`sw.js`).
Code is published under `v/<release>/`, so two releases can never mix. Do not give that folder a long cache time in `_headers`: Cloudflare puts the same header on a missing file, and a browser that asks too early would remember the miss for a year. `sw.js` keeps the files instead.
Cloudflare runs that script and publishes the result on every push to `main` (settings in `wrangler.jsonc`). The site's address lives in `site.json`. The old GitHub Pages address only forwards people to the same page on the new site (`scripts/forward.mjs`).

## Accounts

Optional Google sign-in keeps a portfolio in step across devices. `worker/index.js` answers only `/api/*` on Cloudflare; every other address is a plain file. The D1 database `atlas-accounts` holds a Google ID number, a first name, holdings, tours and, once Plus is for sale, a Stripe subscription number. The client ID in `wrangler.jsonc` is public by design; leave it empty to switch accounts off. Google settings: console.cloud.google.com, project Atlas Terminal.

## Plus

Free: everything on the globe, the daily rundown, present mode with our name on it, 3 saved tours, 1 portfolio. Plus: presenting any company in one click (`presentCompany` in `js/stocks.js`), exports, 40 saved export setups, alerts, your own rundown, 50 tours, 10 portfolios, no watermark. `js/plus.js` explains it, `worker/index.js` enforces the limits on what is saved. Exports happen in the browser, so that gate is only in the page.

Everyone without Plus sees a Get Plus button in the top bar, a small Plus tag on what it unlocks, and a few cards (`pitch` in `js/plus.js`). All of it hangs on the class `free` on the page. To tag something else, add it to the list under "Plus marks" in `css/app.css`.

`OWNER` in `wrangler.jsonc` is the number of the account that sees "Plus clicks" in its profile card. The site counts four presses a day with nothing about who (`counts` table, one row per day and kind): `open` pressed Get Plus, `gate` tried a locked feature, `sign` went to sign in, `buy` went to pay.

The profile card is `js/profile.js`. Settings that follow someone between devices are in `js/prefs.js` and the `prefs` column.

Saved export setups (My exports) are about 1 KB of text each, 40 at most per account, in the `looks` table. The pictures themselves are never stored.

`PLUS` in `wrangler.jsonc` is `open`, `test` or `paid`. `open`: anyone signed in has Plus. `test`: the same, except in a tab opened at `atlasterminalapp.com/#plus-test`, which sees the paid version. Use it with Stripe's sandbox. `paid`: people pay.

1. In Stripe (sandbox first), turn on Managed Payments, which handles sales tax. Make one product, `Atlas Plus`, category "Software as a service (SaaS) - personal use", with prices of $5 a month and $40 a year. The prices shown on the site are in `js/plus.js`.
2. Add a webhook to `https://atlasterminalapp.com/api/stripe` for `checkout.session.completed` and `customer.subscription.created`, `.updated` and `.deleted`.
3. In Cloudflare, add two secrets, `STRIPE_KEY` and `STRIPE_HOOK`. Never put them in this repository.
4. In `wrangler.jsonc`, set `STRIPE_MONTH` and `STRIPE_YEAR` to the price IDs, `STRIPE_MANAGED` to `yes`, and `PLUS` to `test`. Pay with card 4242 4242 4242 4242.
5. Live since December 24, 2026, with the live keys and prices. To go back to free, set `PLUS` to `open`. When someone returns from paying, the site also asks Stripe directly (`/api/paid`), so a lost webhook message cannot cost them Plus.

Until all of those are there, nothing can be bought.
