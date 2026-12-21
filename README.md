# Malaga o Samoa

A phone-sized field guide to independent Samoa. [Open the live guide](https://dottereldesign.github.io/malaga-o-samoa/).

Explore a hex-tile map of Upolu and Savaiʻi, tap a place, read its story and visitor notes, or keep it in Saved. The bottom navigation, paginated lists and full-height map keep the page stationary. Larger screens display the same narrow layout. The map is for discovery; pins represent approximate visitor areas.

## Copyright and license

**© 2026. All rights reserved.**

You’re welcome to use [Malaga o Samoa](https://dottereldesign.github.io/malaga-o-samoa/) as a travel guide and share the link. To copy, modify, redistribute, sell, or republish the project’s original code, interface designs, written content, or artwork, you need prior written permission from the relevant copyright holder. This applies to both commercial and noncommercial projects.

This notice preserves rights granted by applicable law and [GitHub’s Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service), including viewing and forking a public repository on GitHub. Third-party and separately licensed materials retain their own terms. See the [map and artwork credits](#map-and-artwork-credits), [illustration licenses](src/guide-art.json), and notices bundled with the assets.

## Local development

Use Node 22 and run:

```sh
npm ci
npm run dev
```

Open the local or network URL printed by Vite, including `/malaga-o-samoa/`. A phone on the same Wi-Fi can use the network address. Vite hot-updates CSS and refreshes the page for content and script edits. The service worker runs only in the production build.

```sh
npx playwright install chromium
npm test
npm run build
npm run test:browser
npm run preview
```

Commit your changes on `main`, then run `npm run publish:pages`. This builds locally and pushes the source to `main` and the static site to `gh-pages` in one transaction. GitHub Pages serves the root of `gh-pages`. A plain push to `main` only updates the source.

The production worker precaches the shell, indexed places, island map and illustrations after the first successful online load. Saved places stay on the device. Source links open external websites and need a connection.

## Guide updates

When the next guide is ready, **Update** reloads just the tab you’re using. Save trip edits and finish any backup restore first. **Later** puts a green dot on Settings, where the update remains available. Other open tabs can keep playing music or editing a trip until you choose to refresh them.

The guide checks for updates on load and when you return to a tab after a minute. It compares the page’s build fingerprint with the waiting or active service worker. The first install is silent. A tab opened before this feature shipped can pick it up by closing all guide tabs and reopening the guide once the download finishes. There’s no need to clear site data.

After building, run `npx playwright test tests/guide-update.spec.js` to exercise two releases on an isolated local origin. The tests cover deferral, offline activation, missing files, other open tabs and unfinished trip edits. The design follows the [service worker lifecycle](https://web.dev/articles/service-worker-lifecycle).

## Research behind the guide

| Visitor question | Implementation and source |
| --- | --- |
| Where can I go on this island? | Switch islands, search, filter by activity, or tap the fourteen place pins. The initial selection is Lalomanu. Settings groups each entry’s sources, including its [Samoa Tourism Authority place or activity listing](https://www.samoa.travel/plan-book/sites-attractions/). |
| What should I bring or ask before entering? | The handbook covers village fees, cash and permission. [Money and banks](https://www.samoa.travel/samoa-travel-advice/currency-banks/) and [village protocols](https://www.samoa.travel/samoa-travel-advice/cultural-protocols/). |
| How do I plan a Sunday or change islands? | Both ferry terminals are mapped. Settings includes the ferry information source used by the visitor notes. [Ferry information](https://www.samoa.travel/plan-book/getting-around-samoa/ferry-information/). |
| What happened here? | Local stories introduce the Saleaula eruption, living craft traditions, and coastal fale. History cards cover the Mau in Apia and independence in 1962. [NZ History](https://nzhistory.govt.nz/politics/samoa/black-saturday) and [National Park Service](https://home.nps.gov/npsa/learn/historyculture/history-and-the-islands-of-samoa.htm). |
| Where do I find emergency information? | The handbook carries the official emergency numbers and Settings links to [Samoa Tourism's emergency guidance](https://www.samoa.travel/samoa-travel-advice/health-wellbeing/in-an-emergency-dial-911/). |

This independent prototype uses published visitor guidance. Local community review and traveller interviews would be needed to validate a wider release. The search index contains the curated guide entries, not a full directory of businesses.

## Map and artwork credits

The locally bundled cartography uses the Samoa polygons in **Natural Earth 1:10m Admin 0 Countries**, [public domain](https://www.naturalearthdata.com/about/terms-of-use/), and elevation bands derived from **Mapzen/Terrain Tiles** on the [Registry of Open Data on AWS](https://registry.opendata.aws/terrain-tiles/). Global GMTED2010 and SRTM elevation data courtesy of the U.S. Geological Survey; global ETOPO1 terrain data from the U.S. National Oceanic and Atmospheric Administration. [Terrain source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The app uses Leaflet to align the map and pins in Web Mercator. It does not contact tile servers at runtime.

Map studio starts with Reef break (23), Rainforest (11) and Charred oak (38) unless you’ve saved another selection. The arrows cycle independently through 30 oceans, 20 maps and 40 icon sets. Tap a layer name to see its previews, or open **Looks** to apply a coordinated set. **Illustrated** contains 01–10 and **Natural** contains 11–20. **Ocean → Animated** adds 21–30. Under **Icons**, **Signs** contains 21–30 and **Timber** contains 31–40. Settings → Original maps retains Watercolour Relief, Kingdom Hexes and Golden Hour, with separate preferences for the two relief maps.

The island switch keeps the same black and white design across all map styles. Tap a place and use **Details**, **Story** and **Info** on its card. The widest zoom fits both islands in the space above the card.

**Weather** starts in Live mode with the Overcast mix of 5% cloud cover, 75% cloud size, 0% sun rays, 20% rain and 75% motion. Tap Live to switch to the ten offline previews. The arrows change scenes. Each scene remembers its cloud cover, size, rays, rain and motion settings on this device. Clear sky removes the effects. Reduced motion keeps the layers still.

**Live** uses hourly forecasts from [MET Norway](https://api.met.no/weatherapi/locationforecast/2.0/documentation), adapted for the map under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The active island selects Apia or Salelologa. The browser sends that fixed town location and its IP address to MET Norway. No device location or API key is used. The displayed time is Samoa time. Live follows the forecast scene. Reset in Live mode lets the forecast control all five sliders again. If offline, the map uses a saved forecast for the current hour or falls back to a labelled preview. Download the atmosphere pack before travelling for offline cloud artwork. Follow the [request and caching terms](https://api.met.no/doc/TermsOfService) and add a caching proxy before scaling beyond low-volume use.

Natural uses Mapzen elevations, the geoBoundaries coastline and [ESA WorldCover land cover and Sentinel-2 composites](https://esa-worldcover.org/en/data-access) to render the islands. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sunlight, waves, water colours and weather are artistic interpretations.

Each Natural sea shares the islands’ Leaflet bounds. The detailed coastal image blends into a lower-resolution continuation of the same waves for wide views. Both images move and scale with the terrain. Only the brightness of the glints animates, and reduced motion disables that effect. Run `node scripts/studio-natural-oceans.mjs` to regenerate the bundled WebP artwork, or add `--offshore` to rebuild just the outer water.

On animated oceans 21–30, tap **Waves** above **Looks** to adjust intensity, wave density, wave size, fine detail and speed. Changes appear on the map as you drag. Each ocean remembers its own settings on this device. Set speed to 0% to freeze the waves, or tap **Reset** to restore the current ocean’s defaults. Reef break starts at 20% intensity, 95% density, 90% size, 200% fine detail and 50% speed.

Animated seas use one WebGL canvas on the active map. The shader combines directional wave fields with distance from the island shoreline. It targets 30 frames per second, lowers resolution under load and pauses when the map is hidden or a dialog covers it. Onboarding and devices without WebGL use the matching still artwork. With reduced motion, adjustments preview as a still and Speed is disabled. The studio offline pack includes the fields and stills. Run `node scripts/studio-swell.mjs` to rebuild them with Playwright Chromium, or add `--views-only` after changing just the shader or wave presets.

Watercolour Relief uses the [geoBoundaries gbOpen Samoa coastline](https://github.com/wmgeolab/geoBoundaries/tree/8ce2700661a28ee944350e2b329bbabb58d2ff83/releaseData/gbOpen/WSM/ADM0), © OpenStreetMap contributors, under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), with terrain shaded from Mapzen Terrarium elevations. Offshore washes and surf are illustrative. Run `python scripts/watercolour.py` to bake the coastline and high-density terrain tiles, and `python scripts/ocean.py` to render the ocean surfaces. All map artwork is bundled for offline use.

For Kingdom Hexes, each elevation-coloured hex has its own SVG group. To rebuild it, install the Python packages listed in `scripts/make_map.py` and run `python scripts/make_map.py` from the project root. The renderer uses the bundled ocean texture in `scripts/ocean-source.webp`.

The Lalomanu card uses an interpretive coastal illustration. Its original on-screen monochrome treatment is baked into `public/assets/places/lalomanu.webp`. The other guide cards use ImageGen illustrations generated with each place’s documented photograph as the subject reference and the Lalomanu sketch as the drawing-style reference. The photographer, source image and licence for each adaptation are in `src/guide-art.json` and in Settings under Guide place illustrations. Each adaptation is distributed under its source photograph’s listed licence. Interface icons by Lucide (ISC), map UI by Leaflet (BSD-2-Clause).

The loader reveals the [Samoan flag artwork from Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Flag_of_Samoa.svg) through animated paint masks.

Visitor-service pins in `src/service-points.json` are a bundled extract of [OpenStreetMap contributors’ data](https://www.openstreetmap.org/copyright), distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), from the [Geofabrik Samoa extract](https://download.geofabrik.de/australia-oceania/samoa.html). Each row contains an OSM node or way ID, service category, display name, latitude and longitude. Way coordinates approximate the centre. The data describes mapped facilities and does not include live opening hours or availability.

## Local diagnostics

Open **Settings → Command centre** for device activity and the local workstation report. Run `npm run --silent diagnostics -- summary --since 24h` to inspect the same workstation's rolling report in a future chat. See the [local diagnostics runbook](docs/local-diagnostics.md) for filters, incident timelines and coverage.
