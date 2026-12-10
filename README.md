# Malaga o Samoa

A phone-sized field guide to independent Samoa. [Open the live guide](https://dottereldesign.github.io/malaga-o-samoa/).

Explore a relief map of Upolu and Savaiʻi, tap a place, read its story and visitor notes, or keep it in Saved. The bottom navigation, paginated lists and full-height map keep the page stationary. Larger screens display the same narrow layout. The map is for discovery; pins represent approximate visitor areas.

## Local development

Use Node 22 and run:

```sh
npm ci
npm run dev
```

Open the local or network URL printed by Vite, including `/malaga-o-samoa/`. A phone on the same Wi-Fi can use the network address. Vite hot-updates CSS and refreshes the page for content and script edits. The service worker runs only in the production build.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

Pushes to main build and deploy the static site using GitHub Pages Actions. The production worker precaches the shell, indexed places, relief and illustrations after the first successful online load. Saved places stay on the device. Source links open external websites and need a connection.

## Research behind the guide

| Visitor question | Implementation and source |
| --- | --- |
| Where can I go on this island? | Switch islands, search, filter by activity, or tap the fourteen place pins. The initial selection is Lalomanu. Each entry links to its [Samoa Tourism Authority place or activity listing](https://www.samoa.travel/plan-book/sites-attractions/). |
| What should I bring or ask before entering? | The handbook covers village fees, cash and permission. [Money and banks](https://www.samoa.travel/samoa-travel-advice/currency-banks/) and [village protocols](https://www.samoa.travel/samoa-travel-advice/cultural-protocols/). |
| How do I plan a Sunday or change islands? | Both ferry terminals are mapped. Visitor notes link to current ferry information rather than embedding fares or times that change. [Ferry information](https://www.samoa.travel/plan-book/getting-around-samoa/ferry-information/). |
| What happened here? | Local stories introduce the Saleaula eruption, living craft traditions, and coastal fale. History cards cover the Mau in Apia and independence in 1962. [NZ History](https://nzhistory.govt.nz/politics/samoa/black-saturday) and [National Park Service](https://home.nps.gov/npsa/learn/historyculture/history-and-the-islands-of-samoa.htm). |
| Where do I find emergency information? | The handbook carries the official emergency numbers and a link to [Samoa Tourism's emergency guidance](https://www.samoa.travel/samoa-travel-advice/health-wellbeing/in-an-emergency-dial-911/). |

This independent prototype uses published visitor guidance. Local community review and traveller interviews would be needed to validate a wider release. The search index contains the curated guide entries, not a full directory of businesses.

## Map and artwork credits

The locally bundled cartography uses the Samoa polygons in **Natural Earth 1:10m Admin 0 Countries**, [public domain](https://www.naturalearthdata.com/about/terms-of-use/), and a shaded relief derived from **Mapzen/Terrain Tiles** on the [Registry of Open Data on AWS](https://registry.opendata.aws/terrain-tiles/). Global GMTED2010 and SRTM elevation data courtesy of the U.S. Geological Survey; global ETOPO1 terrain data from the U.S. National Oceanic and Atmospheric Administration. [Terrain source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The app uses Leaflet to align the map and pins in Web Mercator. It does not contact tile servers at runtime.

The satellite and infrared views use the 2021 Sentinel-2 RGB/NIR annual composite. The thematic maps use ESA WorldCover 2021 v200, rendered on the atlas grid. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [Data and CC BY 4.0 licence](https://esa-worldcover.org/en/data-access) · [Zanaga et al., 2022](https://doi.org/10.5281/zenodo.7254221). The road and river layers are rendered from © OpenStreetMap contributors ([ODbL](https://www.openstreetmap.org/copyright)), using the [January 2026 Samoa shapefiles](https://download.geofabrik.de/australia-oceania/samoa-260101-free.shp.zip).

To rebuild the island styles, install the Python packages listed in `scripts/make_map.py` and run `python scripts/make_map.py` from the project root. Each WebP contains the original ocean pixels and the new land rendering. The renderer checks the decoded output against the original water mask. All 22 maps ship with the offline guide. Styles 12–22 use flat game artwork. The two Kingdom hexes SVGs share the original tile layout and colours. Each hex has its own group for future animation, and the river-free edition omits the waterway paths. Pixel grove uses selected tiles from [Kenney’s CC0 Tiny Town pack](https://kenney.nl/assets/tiny-town). The decorative patterns and cells are illustrative.

The coastal vignette in `public/assets/fale.webp` was generated with the built-in ImageGen tool as an interpretive illustration. Art direction: “An antique olive-ink engraving of coconut palms and an open-sided Samoan beach fale on a quiet coast, with a distant volcanic island and hatched waves on ivory paper.” Interface icons by Lucide (ISC), map UI by Leaflet (BSD-2-Clause).

The loader reveals the [Samoan flag artwork from Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Flag_of_Samoa.svg) through animated paint masks.

Visitor-service pins in `src/service-points.json` are a bundled extract of [OpenStreetMap contributors’ data](https://www.openstreetmap.org/copyright), distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), from the [Geofabrik Samoa extract](https://download.geofabrik.de/australia-oceania/samoa.html). Each row contains an OSM node or way ID, service category, display name, latitude and longitude. Way coordinates approximate the centre. The data describes mapped facilities and does not include live opening hours or availability.
