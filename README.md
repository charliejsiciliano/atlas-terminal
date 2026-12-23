# Atlas Terminal

A globe you can spin, zoom and stack maps on: economy, people, politics, nature and resources. Click a country, state or city for its numbers, and compare up to eight countries.

No build step and no libraries. Open it through any web server:

    python3 -m http.server 8000

## Put it online for free (GitHub Pages)

1. Make a public repository called `atlas-terminal` and upload everything in this folder, including the hidden `.github` folder.
2. In the repository: Settings, Pages, Source, pick **GitHub Actions**.
3. Actions tab, open **Update data and publish**, press **Run workflow**.

The site goes live at `https://<your name>.github.io/atlas-terminal/`. Every Monday it pulls the newest World Bank and Our World in Data numbers and republishes itself.

## What is where

| Path | What it does |
|---|---|
| `js/globe.js` | Draws the globe (WebGL 2): sunlight, city lights, borders, arcs, points |
| `js/app.js` | Maps, legend, clicking, side panel, search |
| `js/compare.js`, `js/charts.js` | Comparison screen and charts |
| `js/demos.js` | Events and Stocks previews, About |
| `data/indicators.json` | The list of statistics. Add a World Bank code here to add a map |
| `data/wdi/` | One file per statistic, every country and year |
| `data/x/` | Cities, airports, ports, plants, cables, conflicts, alliances |
| `data/demo/` | The two worked examples |
| `scripts/update_data.py` | Weekly refresh |

## Updated by hand

These do not refresh on their own yet: central bank rates, government debt, S&P ratings, conflicts, alliances, and the Events and Stocks examples. The trade partners, languages and religions come from the final CIA World Factbook.

## Data and credits

World Bank WDI (CC BY 4.0). Our World in Data (CC BY 4.0). V-Dem v16. CIA World Factbook (public domain). IMF WEO, central banks and S&P via Wikipedia (CC BY-SA). Natural Earth (public domain). NASA Blue Marble and night lights (public domain). Köppen-Geiger grid via kgcpy. WRI Global Power Plant Database (CC BY 4.0). OurAirports (public domain). Countries States Cities Database (ODbL). Tectonic plates: Bird 2003, digitized by Hugo Ahlenius (ODC-BY). Shipping lanes: newzealandpaul/Shipping-Lanes, from a CIA map. US EIA. Council on Foreign Relations.
