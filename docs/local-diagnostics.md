# Local diagnostics

## Reading results after the foundation update

Use `npm run build` before measuring a release. The generated page and worker carry the same 16-digit content fingerprint alongside the Git commit and a local-edit flag. The development server and older events may lack a fingerprint. The CLI's `builds` list separates these groups. The dashboard compares timing percentiles only when each commit has a single observed build. An empty hour bucket means no observations, including partial boundary hours. It does not prove an outage.

Click timing runs from capture to the second visible animation frame. Navigation away, freezing, visibility changes and recording changes discard pending probes. The slow list omits gesture, choreography and audio spans. Their durations remain available in timings or the startup sequence. A missing duration may indicate an interrupted measurement. Audio clock movement measures playback progression and cannot establish when the speaker became audible.

The worker reports install and activation outcomes once per attempt to an available local tab. Registration is a separate per-page operation. If no local tab is listening the report can be missed. Check core readiness and optional pack health before interpreting an install failure. Asset reports capture type, online status and worker control where available. They exclude resource URLs and search text.

## Regression checks

The existing publishing job runs `npm run check:budgets` after building. The uncompressed limits are 4.5 MB for core files, 1.3 MB for JavaScript and 17 MB for the offline packs combined. They guard against accidentally bundling unused assets. Browser checks cover the welcome sequence, fallback artwork, interrupted clicks and directory search. Run `npm test` and `npm run test:browser` locally after building.

Run `npm run audit:guide` separately on an idle machine. The mobile Lighthouse run saves the report before returning a failing status for a missing measurement or a breached timing budget. Thresholds are 4 seconds for median cold LCP, 2 seconds for median returning LCP, 0.1 layout shift and 200 ms to the next frame for accommodation search, and 150 ms for the 95th percentile frame gap during island switching or opening a saved place. These are regression guardrails for the simulated profile. Reproduce timing regressions in isolation before drawing conclusions about phones.

Start the guide with `npm run dev`, or build it and use `npm run preview`. Open it through localhost or 127.0.0.1. The collector shares the Vite port. Python 3 with its standard SQLite module must be available as `python` on Windows or `python3` on macOS/Linux. Set `MALAGA_PYTHON` to an executable path if needed.

Open **Settings → Command centre** for the current browser. The workstation dashboard is at `/malaga-o-samoa/__diagnostics/command` on the same local server. The localhost guide records by default. Turn **Record local diagnostics** off in Settings to pause it. Public GitHub Pages and browsers on separate phones cannot write to this workstation. A new installation starts with an empty report.

## Ask for the last 24 hours

Run these from the repository on the computer where the guide ran. They work with Vite stopped. The output is JSON with UTC epoch milliseconds, release revisions and observation counts.

```sh
npm run --silent diagnostics -- summary --since 24h
npm run --silent diagnostics -- errors --since 24h
npm run --silent diagnostics -- slow --since 6h --screen map
npm run --silent diagnostics -- health
npm run --silent diagnostics -- incident <incident-uuid>
```

For a general investigation, start with **summary**. Check sessions, hourly coverage and last received time. Use **errors** for fault families and affected sessions, **slow** for individual action and frame timings and **health** for release and delivery history. An incident query shows the preceding five minutes of that session, up to 100 breadcrumbs. Pass `--jsonl` to print one sanitized breadcrumb per line. A missing or expired code returns exit status 2. An empty window means no observations were received for that filter.

Filter by `--since 1h` through `24h`, `--screen`, `--release`, `--engine` or `--style`. Percentiles use nearest rank within groups sharing an action, metric, motion preference, style, engine and sampling rate. p75 requires 30 observations and p95 requires 100. Smaller groups report a count and maximum. A frame-p95 event describes one measured animation. Its group percentile is a percentile of those observations. Sampled counts describe observed activity.

## Storage and access

### Map and app responsiveness

In **Settings → Command centre**, Refresh attempts delivery and reads this workstation's last 24 hours. The dashboard separates camera windows, stationary map windows and animated wave draws. It shows up to 100 configurations ordered by highest window p95 and the latest 60 map observations. Compare like builds, motion settings and engines. A slow window with rain on does not establish that rain caused the delay. Repeat the same movement with only one setting changed.

```sh
npm run --silent diagnostics -- slow --screen map --style studio --ocean 23 --land 11 --icons 38 --since 24h
```

The three optional numbers match the studio controls. In `mapLog` and incident timelines, `scene.mix` is ocean, land and icon number. `waves` holds intensity, density, size, detail and speed. `sky` holds cloud cover, cloud size, sun rays, rain, motion, maximum enlargement in tenths, fade start and end. `zoom` is the last settled map zoom in tenths. No camera coordinates, saved places, search strings, typed values or URLs are included.

`scene.camera` holds the profile number (1 Original, 2 Precision, 3 Silk, 4 Drift, 5 Cinematic), wheel sensitivity, pinch sensitivity, smoothing in milliseconds and deceleration. Compare the same gesture at the same zoom with matching map, weather and wave settings. Original uses Leaflet's built-in handlers until edited. Smoothing and deceleration apply to wheel and double-tap zoom. Pinching keeps its midpoint under the fingers without a delayed glide.

Camera movement starts a 1.2 second sample unless one is underway. A stationary sample is attempted after 3.5 seconds and every 30 seconds while visible. Wave intervals come from the existing draw loop, which targets 30 fps and can draw more often during gestures. A wave window closes after the first five seconds, then every 30 seconds, or earlier on pause, adjustment or 1,800 intervals. Gaps over 50 ms are counted as slow. Renderer reductions report the new pixel budget. Timings measure browser callbacks and draw submissions, not GPU completion. Input timings measure trusted clicks through the second animation frame. Long tasks require browser support and use the screen active when the observer runs.

The loopback client allows 8 MiB of attempted deliveries per rolling day across tabs. It queues up to 200 observations, prioritising incidents and errors. Recent activity is local to the tab. Collector summaries only include delivered events. Public builds on non-loopback hosts never start reporting.

SQLite lives outside the repository in `%LOCALAPPDATA%/Malaga-o-Samoa/diagnostics.sqlite3` on Windows and `$XDG_STATE_HOME/Malaga-o-Samoa/diagnostics.sqlite3` (default `~/.local/state`) elsewhere. The CLI and Vite must run as the same user, or share an explicitly configured `MALAGA_DIAGNOSTICS_DB` path. For isolated testing set that variable to a fresh local path before starting both.

Each query and write removes events older than 24 hours. An hourly cleanup runs while Vite is active. After shutdown, cleanup resumes on next access. Storage is capped at 50,000 events. Replayed event IDs are acknowledged once in the database. The collector accepts only known screen/action/result enums, bounded numbers and random correlation IDs. Its routes require a loopback connection and a local hostname. All API reads return uncached JSON. The dashboard polls once per minute while visible.

The scoped endpoints are `v1/events` (POST), `v1/summary`, `v1/slow-interactions`, `v1/errors`, `v1/health` and `v1/incidents/<uuid>` under `__diagnostics/`. An unavailable store returns 503 and busy ingestion returns 429 with a retry delay. If reporting stops, run the health command, verify the Python interpreter and data path, then check last-received time after a new local session. Backend tests use a disposable database with `node --test tests/diagnostics-service.test.js`.

## Locate a runtime fault in the source

An error from an emitted first-party JS bundle can include its hashed basename, line and column. The browser discards query strings, full URLs, stack traces and messages. Use the release and position from `errors` or an incident timeline:

```sh
npm run --silent diagnostics -- symbolicate <release> <bundle.js> <line> <column>
```

A local build keeps code-position mappings under `symbols/<release>/` next to the workstation database. It stores only repository-relative source locations and mappings. Published assets omit all source maps. CI builds skip symbol generation. `missing_symbols` means the exact build is unavailable here. `unmapped` includes dependency code and generated code without a source location. Development-server source paths, provider scripts and rejected promises keep their fault family only. For testing you can isolate symbols with `MALAGA_SOURCEMAPS_DIR`.

## Repeatable lab checks

Build the current revision, install Playwright Chromium, then run `node scripts/benchmark-guide.mjs`. To take one arm only, pass `on` or `off`. The default interleaves recording disabled and enabled. Each arm runs three cold welcomes and eight crossings per map style. It uses separate browser profiles, a disposable SQLite store, radio off, a 390 × 844 viewport at DPR 2, 4× CPU throttling and 1.2-second frame windows. Chromium runs headlessly and the script writes JSON to stdout. Save stdout outside the repository to compare builds. Run on an idle machine without competing browser tests. Compare each style and startup task duration with the [recorded baseline](performance-and-diagnostics-plan.md#map-motion-baseline). CPU throttling and frame callback intervals cannot establish physical phone GPU or audio behavior.

The first paired run on the 12 December 2026 development build used Chromium 151.0.7922.34. Median per-crossing p95s (recording off/on) were 33/33 ms for Kingdom Hexes, 183/250 ms for Watercolour Relief and 233/242 ms for Golden Hour. Welcome Get Started medians were 7.55/7.91 seconds. The largest startup tasks in the three runs were 746, 749 and 963 ms with recording off, and 1156, 649 and 1411 ms with it on. Both paired profiles had a loaded map and the development workstation was active. These observations exceed the proposed performance budget on Watercolour Relief. The script now freezes the inactive comparison page between trials. Repeat on a quiet workstation and reference phone before attributing a regression or accepting the motion budget.

## Published guide checks

### Local Lighthouse reports

After `npm run build`, run `npm run audit:guide` on this workstation with Playwright Chromium installed. The audit copies the build, serves it on loopback and uses disposable profiles. Each of three profiles measures a first visit, completes onboarding with radio disabled, waits for a controlling worker, then measures a returning visit. The first profile also audits the six onboarding states, map and card, filters, Saved, Handbook, Settings, Menu and an empty accommodation search. The five timed interactions record layout shift, input-to-next-frame delay and frame gaps. The camera samples include a settling window. A frame callback measures rendering opportunity and does not establish physical display latency.

Open Settings → Command centre → Open performance dashboard to see navigation medians, accessibility findings with element selectors, and the previous measured release with the same browser and Lighthouse profile. Scores apply to navigation or accessibility snapshots. Timespans supply individual metrics. Compare timings on an idle machine. Each completed run writes a dated JSON summary to `lab/lighthouse` beside the workstation database; failed runs leave existing baselines intact. `npm run --silent diagnostics -- lab` reads the latest and comparison summaries even when the guide is stopped. These reports contain synthetic measurements. The local session coverage and error counts above them describe the current filtered reporting window.

GitHub Actions runs **Guide health** after each successful Pages deployment and every four hours. Each run opens the public URL in fresh Chromium, Firefox and WebKit profiles, completes onboarding with radio disabled, selects and saves Lalomanu, checks worker readiness, and reopens Saved. Chromium and Firefox disable the network for reopening. WebKit verifies the public reload came from the worker and separately runs against a local origin that drops every connection. A deployment check also compares the public build revision to the published commit. A failed journey fails its workflow job. The JSON artifacts include step timings and cache counts. These are synthetic sessions and the timings include the guide's transitions.

For a review of the last day, open **Actions → Guide health** or run `gh run list --workflow guide-health.yml --limit 12`. Use the run timestamp and status to spot a missing or failed check. Run `gh run download RUN_ID --name guide-health-chromium --dir TEMP_FOLDER` to retrieve the check and content freshness reports. Each browser has its own artifact. Artifacts expire after seven days. On the Chromium job, the editorial report checks the published price review date, the exchange provider timestamp, and eight rotating public source links. It flags missing editorial review dates separately. Link reachability alone cannot verify prices, service details or membership availability.

Visitors can use **Settings → Device backup** to download or merge a versioned local file of Saved places and trip-tool records, including journal photos. The restore screen previews counts and asks for confirmation. Identical records keep their existing copy, existing Saved order takes priority, and a failed import can be retried. Files remain under visitor control and are limited to 64 MB.

## Automated traveller journeys

Every deployment first replays a trip from the published release on a disposable loopback origin. It interrupts a save and a service-worker update, reopens the previous guide offline and retries the update. The release gate compares the saved order, expense, itinerary and language and writes transfer bytes by pack. Download the `release-upgrade` artifact from **Publish mobile guide**. To repeat locally against a candidate build, run `node scripts/release-upgrade.mjs dist upgrade-report.json`. An identical published manifest is reported as already deployed.

Run `node scripts/mobile-journey.mjs chromium 20 journey-chromium.json` or substitute `webkit` after a production build. The journey uses a temporary profile and an emulated touch viewport. Its JSON includes first and last crossing frame times, repeated map and media element counts, and offline checks. Run timed comparisons on an idle workstation. Keep reports in the local lab directory if they should be available in a later chat. Real handset audio routing, thermal throttling and spoken VoiceOver or TalkBack output require a connected device with those facilities.

Editorial reports list each reviewed price and its source, plus unknown dates for other records. The [source and provider rules](source-freshness.md) describe revision dates, feed expiry and offline display.
## Map renderer comparison

Settings → Map rendering lets you choose Classic (default) or Experimental. The choice is local to this browser. With reduced motion and default waves the guide shows the still Classic map. If the optional renderer cannot start, the session falls back to Classic. To retry, select Classic, then Experimental. Building with `VITE_DISABLE_GPU=1` hides the experiment and ignores the stored choice.

The experiment shares the WebGL 1 context and shader already used by Classic. A Vite production import trial of PixiJS 8.23.0 with WebGLRenderer, Mesh, Shader, Texture, Sprite, RenderTexture and Geometry emitted about 388 kB across three JavaScript chunks. That exceeded the approximately 143 kB of remaining uncompressed JS budget before any application logic. Reusing WebGL 1 avoids a second context, a second shader port and an extra library. The experimental pass caches the overscanned ocean in a framebuffer, projects it under a native-resolution island texture and draws the atmosphere. Weather gradients and shadows are approximations. If the cloud pack is unavailable, CSS continues to draw the weather. Both choices use Leaflet signs, selection glow, accessible targets, popups, labels and clustering. Moving sign faces into another batch is deferred until measurements justify changing that interaction layer.

Use `npm run --silent diagnostics -- slow --since 24h --pipeline gpu` or substitute `classic`. Pipeline is independent of browser engine and ocean state. Historical events without a pipeline are excluded when filtering. Saved response measures the delay to a requestAnimationFrame callback. Saved flight measures frame gaps through movement and two final frames. For the map location button, `locate-response` measures pointer release to the first animation callback after the click. Keyboard input starts at the click. `locate-flight` records frame gaps during the trip and the elapsed milliseconds until the popup opens. A tap on an already open destination has no new flight. These are scheduling observations. No location coordinates are recorded. The GPU totals are cumulative per compositor lifetime in the order composite draws, ocean draws, cache hits, uploads and estimated KiB of terrain, sea target and weather textures. These estimates omit the shared wave inputs, default framebuffer, compositor surfaces and driver overhead.

After a production build run `node scripts/renderer-compare.mjs` on a quiet host for ten alternating pairs plus warmups and separate screenshots. Use `--pairs 1 --quick` for a smoke check. Read results via `npm run --silent diagnostics -- renderer` or the local workstation dashboard. The report is synthetic. Review incomplete trials, actual engine, frame counts and worst gaps as well as p95. The active interval ends around the last observed camera change, unlike Lighthouse's fixed wait. Screenshots are live endpoint comparisons and can differ in wave and cloud phase. To run the full audit or mobile journey with Experimental, set `MALAGA_MAP_RENDERER=gpu` for the command. Keep the original budget and compare only matching profiles.

### Mobile touch performance

Weather starts off, including when upgrading an older mix. Open **Weather** on the map to enable it. The **Effects** tab switches Clouds, Rain, Sun rays and Atmosphere independently. Use **Conditions** to adjust their intensity and **Cloud zoom** to tune zoom scaling and fade. Atmosphere controls the sky tint, mist, rainbow and lighting. Switching everything off stops the forecast timer and detaches weather from camera movement. The scene and sliders are retained. The next explicitly enabled Live view can reuse an island forecast.

The experimental map normally draws up to two pixels per CSS pixel on each axis, capped at 1.6 million pixels for the frame. After sustained stalls it shares the wave renderer’s reduced pixel budget. The camera, pins, labels and controls keep their original coordinates and timing.

Run the following checks on a quiet workstation after `npm run build`. They use fresh Chromium mobile contexts with touch input, full motion and a repeatable forecast preview. They write JSON to standard output. They do not send data to the local visitor collector.

```sh
node scripts/map-touch.mjs --repeat 3
node scripts/map-touch.mjs --renderer gpu --scene storm --weather on --repeat 3
```

Use `--weather on` for builds before the master switch, `--dist` to select another build directory and `--cpu 4` for an optional CPU slowdown. Each round includes a drag, pinch in and pinch out. Each gesture sends 72 touch moves over 1.2 seconds. Compare runs on the same hardware with the same browser, scene and throttling. `p95` is the 95th percentile of animation callback gaps in milliseconds during active input. `settlePeak` measures the longest gap for about 600 ms after release. `draws` counts WebGL submissions during input. A single displayed frame can have several submissions. `surface` gives the canvas width and height in pixels at the end of that gesture. The resources snapshot is cumulative. These measurements do not count physical screen refreshes.

#### Physical phone comparison, 20 December 2026

On a connected Android phone with Chrome 159, a 411 × 727 CSS pixel viewport and a pixel ratio of 2.625, the same touch sequence was sent through Chrome's debugging protocol. The two Classic rounds ran in opposite order. The table shows the range of the two p95 readings, rounded to whole milliseconds. The old build was `3577bd62e356`. Weather-on trials used Overcast, default waves and no network forecast.

| Classic build | Drag | Zoom in | Zoom out | Pinch gaps over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Original, weather on | 35–36 ms | 154–176 ms | 121–189 ms | 42 of 98 |
| Updated, weather on | 21–23 ms | 17–18 ms | 28–35 ms | 0 of 342 |
| Updated, weather off | 17 ms | 16 ms | 19–20 ms | 0 of 474 |

These are short synthetic runs on one device. They exclude the release animation. The largest observed post-release gap in the updated rounds was 61 ms with weather on and 44 ms with it off. Check other devices, sustained use and denser scenes separately. Keep this baseline separate from desktop browser emulation and the last 24 hours of visitor reports.
