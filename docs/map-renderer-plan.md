> Archived experiment. The guide now ships only the original map with its accelerated ocean.

# A smoother map for Malaga o Samoa

**Design proposal · 14 December 2026 · Repository baseline `228237a` · Implementation has not started**

[Agent assignments and execution order](map-renderer-agent-plan.md) · [Existing local diagnostics](local-diagnostics.md) · [Existing map controller](../src/atlas.js)

## The decision

Keep the current map as **Classic**, the default and immediate fallback. Add **Experimental** inside Settings → Map rendering. Both choices should show the same Samoa. A visitor returning from Saved should see the sign they chose, the existing zoom, the waves still moving and the place card in the right position. The only intended difference is how smoothly it happens.

The first experiment will answer a small question. **Can we move the existing island artwork over the existing animated ocean without paying to redraw both for every camera event?** Prove that on the Saved → Lalomanu flight and a pinch across the coast before moving weather or signs. If that slice fails, we can stop without rebuilding the rest of the app.

The route to a decision is to measure Classic, build a small version of the same scene in two GPU backends, select one, prove camera and ocean alignment, add weather and signs in separate steps, then compare both options in the same build. A later decision about changing the default requires the evidence in this document and the owner's approval. Classic stays available.

### What stays exactly as it is

- **Artwork and motion.** Rainforest islands, Reef break water, Charred oak signs, gold selection pulse, Silk camera, cloud expansion and fade, weather, place-card transitions, sizes, typography and composition. Keep all existing sliders, saved values, resets and the hide-controls button. No new graphics on the map.
- **Interaction.** The same Leaflet map, coordinates, controls, gestures, clusters, Saved order, directions, search, location and card handling. Keep the full map under the card and centre the selected place in the visible area above it.
- **The rest of the guide.** Leave the welcome, music, onboarding map, menu, translations, handbook, trip storage and membership logic alone. The shared art reference in onboarding must still work. Continue to work offline.
- **Cost and privacy.** Use the existing repository, local tools, free libraries and bundled art. No paid services, new remote dependencies, production telemetry, location collection or extra forecast requests. All new performance reports stay local. Run the experiment in the phone-shaped browser view.

### What we know and what still needs proof

Both versions will use the GPU. Classic already has a WebGL ocean. The likely opportunity is coordinating the work required to present a frame, especially when a previously hidden map becomes visible and begins zooming.

| Observation | Consequence for this project |
| --- | --- |
| Earlier unthrottled Saved trials on the current implementation recorded 95th-percentile frame gaps of 67, 50 and 66 ms. Their individual worst gaps were about 317, 199 and 67 ms. | A hitch during the zoom can disappear in a statistic that includes smooth frames after arrival. Record the active flight, worst gap and first visible response separately. |
| The most recent stored Lighthouse comparison returned by the local CLI at planning time includes a dirty build of `8d3e526d5589`, fingerprint `6e3934f7dcbdd5a5`. It measured Saved at 750 ms over 4,150 ms and island switch at 300 ms over 2,870 ms. Chrome 151.0.7922.34, Lighthouse 12.8.2, simulated 390 × 844 at 2×. | These are historical, synthetic observations. They cannot serve as the clean baseline for `228237a`. A separate focused run on the later code also exceeded the budget. Repeat identical tests on a quiet host, with and without tracing. Keep the failed results. |
| The existing renderer already trims water behind the card and prepares a 3040 × 1818 terrain bitmap on Saved. Earlier isolation suggested both shader cost and large-image rasterisation can matter. | Split CPU, layout, decode, texture upload, GPU work and composition measurements. Compare those two optimisations against equivalent behaviour in the experiment. An engine rewrite may have little effect if the bottleneck is elsewhere. |

A 60 Hz screen has about 16.7 ms between refreshes. Aim to spend roughly 10 ms or less on application work on the main thread during movement, leaving room for the browser. A 150 ms gap spans nine refresh intervals. It is an alarm threshold, far too long for the motion we want. [Browser rendering guidance](https://web.dev/articles/rendering-performance) explains the difference.

## Reading guide

| For a decision | For implementation |
| --- | --- |
| [Architecture and backend selection](#1-architecture-and-backend-selection) | [Boundaries and ownership](#2-boundaries-and-ownership) |
| [How to prove the result](#6-proving-the-result) | [Camera and timing](#3-camera-timing-and-coverage) |
| [Acceptance criteria](#proposed-acceptance-criteria) | [Rendering passes](#4-rendering-passes) |
| [Team and milestones](map-renderer-agent-plan.md) | [Performance and recovery](#5-performance-memory-and-failure-handling) |

## 1. Architecture and backend selection

```text
Input, Saved, search, filters, location, Settings, Weather, Waves
                              ↓
             One guide controller and Leaflet map
        Camera · selection · clusters · preferences · forecast
                              ↓
         Frame snapshot in CSS pixels + changed scene data
                              ↓
               Renderer host · one active presenter
                 ├── Classic   Existing Leaflet, CSS and ocean
                 └── Experimental   One WebGL canvas
                       Sea texture → island texture → atmosphere
                       → cloud banks → decorative sign artwork
                              ↓
     Shared DOM hit targets, labels, popups, keyboard focus and cards
                    Local performance observations
```

**Why keep Leaflet?** It already knows how to project Samoa, distinguish a tap from a drag, constrain the camera, handle touch, and open accessible markers. Replacing navigation and graphics simultaneously would make a regression hard to locate. The GPU canvas will be decorative, `aria-hidden` and `pointer-events: none`. Preserve native page scrolling, tab order and control focus outside the map.

**Try PixiJS and direct WebGL2 on equal terms.** Build two disposable, mutually exclusive prototypes against the same small scene. Each must draw real Reef break waves from the existing inputs, the actual land with transparency, one moving cloud and one sign at a fixed screen size. Include a zoom, context loss and recovery. Ship at most one candidate alongside Classic. Do not bundle both trials into the app.

| Candidate | How to test | Decision |
| --- | --- | --- |
| Minimal PixiJS v8 WebGL renderer | Import only the rendering pieces required, use an explicit WebGL backend, mesh or custom shader and render texture. Drive rendering manually. Avoid an automatic application ticker, event system, second context or unrelated asset loaders. Measure the actual production dependency graph and shader integration. | Prefer it if it fits all size limits, matches pixels and frame costs within measurement noise and materially simplifies textures, batching and disposal. Pin a tested version, verify its licence and preserve notices. |
| Direct WebGL2 | Use one context, an indexed quad, reusable buffers, a framebuffer for sea output and a small instance batch for sprites. Keep resource management explicit. | Starting recommendation given the small scene and tight byte budget. Choose it if Pixi exceeds limits, requires duplicate work or complicates exact shader reuse. |
| Neither passes | Keep Classic and the independent test harness. Apply isolated scheduling or layout fixes only after measuring them. | Record the failed comparison. Do not expand budgets or lower detail to declare success. |

Use [PixiJS renderers](https://pixijs.com/8.x/guides/components/renderers) and its [render loop guide](https://pixijs.com/8.x/guides/concepts/render-loop) for the trial. Measure **uncompressed** changes to the whole build with the chosen backend. The previous local build left these approximate limits. Recalculate them from a clean build before deciding.

| Existing gate | Recent bytes | Limit | Remaining bytes |
| --- | ---: | ---: | ---: |
| Core pack | 4,022,138 | 4,500,000 | 477,862 |
| All JavaScript | 1,157,253 | 1,300,000 | 142,747 |
| All offline packs | 16,686,327 | 17,000,000 | 313,673 |

A dynamic import avoids executing the candidate at startup. [The offline builder](../scripts/offline.mjs) still includes ordinary JS chunks in core and [the budget check](../scripts/performance-budgets.mjs) counts every JS file. Include translations, styles, any library support files and new atlases in the calculation. Never use a CDN to get around the limits.

## 2. Boundaries and ownership

Proposed module names below are design targets. Keep the existing public map API in [`atlas.js`](../src/atlas.js) and callers in [`main.js`](../src/main.js) working throughout.

| Owner | Responsibilities and contract |
| --- | --- |
| Guide and map controller | Keep `fit`, `fitOnResize`, `select`, `focusPlace`, `filter`, `locate`, `setWaypoint`, `prepareTerrain` and `releaseTerrain`. Keep `maps ??= atlas(...)`. Handle Saved and tab changes exactly once. Route terrain preparation to the active presenter. |
| Proposed `src/map-render/host.js` | Own preference, capability check, activation, cancellation, pause reasons and recovery. One active engine per map. The host never owns saved data or navigation. |
| Proposed `camera-frame.js` | Adapt [Silk](../src/map-camera.js) and Leaflet events to a reusable camera snapshot. Isolate version-sensitive Leaflet hooks here. |
| Proposed `classic.js` | Wrap [the existing ocean](../src/studio-oceans.js), Leaflet image overlay, Saved terrain cache and CSS weather presentation. Provide lifecycle controls without changing outputs. |
| Proposed `gpu/` | Selected backend, texture ownership, pass order, visibility culling, reusable buffers and recovery. No DOM querying or storage in a draw pass. |
| Existing editors and state | [Wave settings](../src/wave-settings.js), [weather](../src/map-weather.js) and [map appearance](../src/map-appearance.js) remain the single sources of truth. Extract view-independent state and expose snapshots plus change subscriptions. Keep the forecast client and local cache singletons. |
| Existing marker logic | [Clusters](../src/map-clusters.js) publish changes to the visible sign list. Leaflet owns anchors, keyboard interaction and markers. The GPU owns only the visual parts that pass comparison. |
| Proposed `metrics.js` | Extend [map measurements](../src/map-metrics.js) and the current local recorder. Keep synthetic fixtures, clocks and visual inspection helpers out of public builds. |

### Minimum interface agreed before parallel work

| Method or data | Required behaviour |
| --- | --- |
| `prepare(surface, resources, signal)` | Asynchronously load the module and critical resources, validate support, compile programs and configure targets. Return a ready handle or a bounded failure reason. Reject stale generations and release their resources. |
| `setScene(delta)` | Receive versioned changes to waves, weather, sign list, selection, theme and motion policy. Mark only dependent passes dirty. Buffer the latest state while preparing. |
| `present(frame)` | Submit one frame with no asynchronous waits. Return the generation, submitted layers, draws, uploads and estimated allocated bytes for test or summary counters. |
| `pause(reason)`, `resume(snapshot)`, `dispose()` | Allow overlapping pause reasons, preserve animation phase, make cleanup repeatable, invalidate pending work and guarantee no orphan frame callback, map listener or live texture. |
| `CameraFrame` | Sequence, monotonic timestamp, full and visible CSS rectangles, backing dimensions, pixel ratio, projected bounds rectangle, zoom, zoom phase, movement kind, card and editor state, motion policy. Projection data stays in memory. |
| `SceneDelta` | Revisions, changed layers, style and slider values, rendered marker positions and states, weather scene, phase offsets. No traveller data in diagnostic payloads. Use pooled arrays for repeated screen geometry. |

### Settings and safe handover

1. Add a two-option radio group labelled **Map rendering** in [`#settings-template`](../index.html) with **Classic** and **Experimental**. Explain that both use the same map. Show the effective engine and a short fallback explanation when necessary. Bind once to the reused settings panel, localise with [`i18n.js`](../src/i18n.js) and the existing catalogs, and keep it keyboard and screen-reader accessible. No permanent map overlay.
2. Read a versioned device preference such as `malaga-map-renderer-v1` through [preferences.js](../src/preferences.js). Unknown values select Classic. Denied storage allows an in-memory selection. Exclude it from personal backups and sync. Keep requested and effective values separate.
3. During development expose the control on loopback first. The eventual opt-in can ship on the public guide after the safety gates. Never import the GPU module from the welcome screen. On returning from Settings wait for a visible, settled map. While the map is hidden or moving, keep only the newest request. Do not recreate Leaflet, rebind camera handlers, close the card or reset its active tab.
4. Treat a switch as a transaction. Capture the active surface's phase and scene revision, prepare behind the current view, paint the latest snapshot and check completeness. Reveal in one presentation frame. Preserve centre, zoom, filters, selected pin, popup, focus, active card tab and scroll. Stop the outgoing loop before starting the incoming loop. Retire the old resources after successful handoff.
5. Bound overlap. If two contexts or terrain copies would exceed available headroom, use the already available Classic still as a bridge while stationary, release the old allocations, then initialise. Never keep two moving maps or two forecast loops. If the bridge flashes, keep Classic and offer switching on the next map entry.
6. On unsupported capabilities, import/decode failure, shader failure, allocation failure or context loss, cancel the attempt and restore Classic with the current state. If GL itself is unavailable, use Classic's still ocean. Announce a concise status once, retain controls and suppress retry loops. Store a session failure latch. Retry only after an explicit selection. Provide a build flag to disable the experiment and ignore a stored preference on rollback.

## 3. Camera, timing and coverage

### One camera, including the frames between endpoints

Use [Leaflet's map events and coordinate conversions](https://leafletjs.com/reference.html) with the actual [art bounds](../src/bounds.json). Never interpolate raw latitude. Cache layout while the map is visible via the existing resize path. Read measurements together before changing styles. The renderer gets CSS pixels and applies backing resolution once.

- **Full and visible views.** `#map` is the entire map, including the area under the card. `#atlas` is the visible frame. Centre the destination using the existing projected Y offset `(fullHeight - visibleHeight) / 2`. Let the existing controller handle bounds, zoom limits, island framing and interrupted arrivals.
- **Projection.** Convert the northwest and southeast corners through `latLngToLayerPoint` and then `layerPointToContainerPoint`. Match the overlay's rounding. Derive the world rectangle `L, T, W, H` once. A viewport-fixed canvas already includes the map pane displacement in those points. Never add it again. Give projection and CSS-to-framebuffer Y inversion their own fixture tests.
- **Continuous motion.** Pan, pinch, Silk wheel and double click, and `flyTo` can supply intermediate positions. Keep the existing pointer anchor, wheel reversal, trackpad behaviour and one start/end pair per gesture. Consume the newest state at the same visual tick as the markers. Avoid queuing a second animation frame inside the camera callback.
- **CSS zoom.** Saved uses `setView`. Leaflet can emit `zoomanim` with the destination and let CSS interpolate the actual view until `zoomend`. Reading the destination as the current frame causes a jump. Capture the displayed start and target transforms. Use the running Leaflet transform animation's eased progress when available, or the same start time, duration and easing from the installed stylesheet. Prototype against the current 250 ms curve `cubic-bezier(0,0,.25,1)`. Apply interpolation to the world rectangle and screen anchors once. Do not interpolate the raw zoom number linearly or scale fixed-size labels. During the early trial compare against a real overlay at intermediate times. Keep the original path if the clocks cannot be aligned.
- **Interruption.** Invalidate the old target on reversal, pointer input, resize, rotation, motion-policy change, hidden tab or renderer switch. Follow the controller's actual cancellation semantics. Resynchronise from Leaflet on completion. Use generation numbers so a delayed zoom or texture callback cannot resurrect the previous place.
- **Screen layers.** Sun, rain and haze stay aligned to the viewport. Cloud centres, terrain and reefs move together in map space. The island names, tooltip, keyboard focus rings and sign sizes retain their CSS pixel dimensions. Check both centred and edge-of-screen framing for each island.

### One presentation scheduler with independent work rates

All rates are proposed targets. Use a monotonic clock, advance by time and preserve the existing animation curves. A lower update rate for a texture must never quantise the camera.

| Work | Initial target | Reuse on other display frames |
| --- | --- | --- |
| Touch, drag, zoom, marker anchors, selection and cluster scatter | Every available display frame during motion, targeting 60 Hz or better | Latest camera and a stable sign list. No layout reads in the draw loop. |
| Reef break | 30 updates/s, the current target | Reproject a cached ocean texture every camera frame. Redraw early if its coverage or sampling is unsafe. |
| Rain | 30 updates/s | Reuse two rain sheets. Interpolate their offsets with the current animation clock. |
| Cloud drift | Start at 20 updates/s, compare 15 and 24 | Move cached quads every presentation. Camera-driven growth and fade always follow zoom. |
| Rays, haze and ambient light | Start at 12 updates/s, compare 10 and 15 | Reuse gradients and masks. Interpolate angle, opacity and phase. |
| Stationary scene | Wake only for the next visible effect, control change or input | No full-speed loop with motion off. No redraw when nothing changed. |

**Per frame** collect input and resize flags, read one camera snapshot, consume revisions, update due textures at most once, draw visible layers in order, sample bounded counters, and schedule the next necessary wake-up. If a screen effect only changes a cheap uniform, prefer smooth evaluation during an already scheduled frame. Avoid extra framebuffers solely to satisfy the table. Never replay missed ticks in a burst. Keep the sea's existing capped phase integration and slider changes continuous.

A hidden tab, covered map, onboarding, modal or inactive screen must stop unnecessary drawing. Resume with a fresh snapshot and preserved phase. Treat a visible weather or wave editor as a live preview. Reduced motion uses the same still or customised frozen water and disabled motion controls as Classic. Respect speed zero independently for each effect. App audio and navigation continue on their existing clocks.

## 4. Rendering passes

Start with a viewport-sized surface beneath the Leaflet interaction panes. Keep the map background and offshore fallback available during handoff. Preserve the actual stacking order of overlays, including cluster leader lines, labels, tooltips and popups. At each stage disable only artwork that the candidate has taken over. Check for double opacity, duplicated shadows and a second active ocean callback.

### A. Ocean and reef

1. Keep [`createSea`](../src/wave-renderer.js) as the initial reference. It owns a WebGL1 context, resizes the canvas and assumes it owns the GL state. Calling it unchanged on a Pixi or WebGL2 surface would break that contract. Extract shader constants and phase math only after capturing reference frames. Make the GPU pass explicitly bind its program, quad, viewport, texture units, uniforms, blend state and render target. Restore any shared state required by the selected backend.
2. Preserve [the generated fields](../scripts/studio-swell.mjs). The guide already bakes a spectrum, water detail and coastal distance. Preserve `surf.webp` and `offshore-surf.webp` for offline and edge coverage. The poster generator injects `createSea.toString()` into Chromium. If the shader moves out of that function, update the generator in the same change and compare generated output in a temporary directory.
3. For a screen sample `x,y`, calculate the shader position as `p = ((x-L-W/2)/W, (y-T-H/2)/W)`. **Both axes use the projected width.** Coastal UV is `p * (0.8, 1024/872) + 0.5`. Keep texture wrap, filtering, mip levels, colour conversion, texture orientation, precision and time units consistent. Preserve [Reef break defaults](../src/wave-looks.js) of 20, 95, 90, 200 and 50 percent for intensity, density, size, detail and speed.
4. Render the sea to a bounded texture with a stored source world rectangle, scale, revision and phase. For each displayed frame map the current view back into that source rectangle. For example, the land-relative fraction `u=(x-L)/W` corresponds to `sourceL+u*sourceW` in the old view. Convert that position to a UV using the old padded texture origin and extent. Repeat for Y. This keeps reefs fixed to the islands while wave phase advances.
5. Retain the existing 84 CSS px overscan, 36 px edge blend, 22 px sheet corners and 40 px minimum side guard from [the current ocean](../src/animated-ocean.js). Derive density from the entire padded area before trimming hidden whole texels. Start with `min(DPR, 1.5, sqrt(pixelBudget/paddedArea))` and the existing 510,000 to 150,000 adaptive range. Track effective density for both versions. No new resolution reduction to meet a benchmark.
6. Invalidate for changed controls, unsafe UVs, predicted pan beyond the guard, magnification outside a tested tolerance, resize or cache loss. Start with a redraw if any needed sample reaches the feather or if magnification exceeds 1.05×. Always refresh to the exact final camera on settle. Retain the matching poster underneath, including a rapid zoom-out. Never expose an empty rectangle. Suppress redundant draws with the same phase and geometry.
7. Keep the full underlay through sheet entry. Trim after the card has actually stopped moving. Restore before dismissal, opening an editor or changing orientation. If a guard cannot be proven safe, render the full required area. Measure texture reuse, forced refresh reasons and visual samples near the coast.

### B. Terrain and precomputation

Upload the original transparent `rainforest.webp` once per context. Reuse its quad and change only its transform. Match the reference's alpha, colour space, sampling and draw order, especially thin beaches. No retouching, new geographic data, extra relief or sharpening. Test mipmaps against both memory and edge detail before enabling them.

Classic keeps its existing Saved bitmap path. On the GPU path `prepareTerrain` ensures the single GPU resource is ready. It never creates the additional Classic canvas. `releaseTerrain` drops optional preparation and observes the renderer's residency policy. Handle a fast tap before decode completes by continuing the working map. Never block a click on a network fetch or compilation.

| Resource | Plan |
| --- | --- |
| Spectrum, coastal distance, water detail, island lighting | Reuse current bundled data. Verify hashes and sample mappings. |
| Foam and shallow-water detail | Keep animated parts in the shader. Only cache invariant terms if fixed-phase comparisons agree at every tested zoom. Mip derivatives can change their appearance. |
| Cloud shapes and shadows | Reuse the original alpha masks. Try baking soft shadow masks once on upload. Tint, scale and light direction remain adjustable. |
| Rain sheets, light gradients and sign masks | Build once per source or style revision, then move or recolour with transforms and uniforms. Retain visible depth, alpha and edge softness. |

### C. Weather

Split [weather state and controls](../src/map-weather.js) from [CSS presentation](../src/map-weather.css). Keep one forecast owner, town selection, attribution, cache, offline behaviour, ten presets and Live with per-scene overrides. Calling `setActive(false)` would also remove controls and halt weather updates. Instead suspend only the outgoing view and its animations.

- Reproduce screen tone, rays, haze, rainbow and rain in their existing order. Use two seamless 512 × 384 sheets with 225 and 390 streaks. Preserve existing periods, skew, opacity and speed. Share the same generated sheets across a switch. Seed only the test fixture for comparisons.
- Place the eight cloud banks using their geographic anchors and three existing images. Preserve drift periods, delays, cut-edge masks, tint, shadows and maximum sizing. Cull with a padded bounding rectangle that includes shadow, zoom growth and travel. Check the lower screen edge and the region revealed by closing the card.
- Preserve `depth=clamp(100*(zoom-islandZoom)/(maxZoom-islandZoom),0,100)` with a safe zero-range case. For the chosen fade interval compute `t=clamp((depth-start)/(end-start),0,1)` and visibility `1-t²(3-2t)`. Use the current scale factor `1+(1-visibility)*(size-10)/10` when motion is enabled. Honour the existing automatic 1.9-level fade range and customised values. Return seamlessly when zoom reverses.
- Skip passes with zero contribution. Keep updating state so reappearing clouds have the correct position. Test every preset, sliders at extremes, switch during a forecast request, resetting, offline and reduced motion.

### D. Markers, gold edge and accessible interaction

First leave all markers and text in Leaflet. Once ocean, land and weather match, measure the incremental benefit of moving **decorative faces** into a GPU sprite batch.

- Feed the scene from [cluster rendering](../src/map-clusters.js) and [grouping](../src/group-pins.js). Store transient key, displayed position including any separation, original anchor, artwork key, z-order, selected state, focus or hover state, cluster count and scatter start. Rebuild only on a changed group, filter, selection or zoom end. Keep the existing 66/44 px grouping rules, island constraints and 42 px expanded spacing.
- Reuse the actual charcoal wood, symbols and [gold alpha edge](../src/studio-signs.css). Generate an atlas at the required pixel density with padded edges and a cache key for asset version and scale. Animate the existing 1.6 s glow and 340 ms scatter with their original curves. Do not restart effects on pan, renderer swap or weather change.
- Keep the 36 px place and service targets, 38 px groups, 44 px location target, count text, zoom-dependent visual scales and selection priority. Preserve the existing 220 ms hover and focus response. Place the graphic at the rendered marker position and keep the hit target accessible even when its decorative artwork is hidden.
- Keep names, cluster numbers, focus rings, translated labels, tooltip, location popup and visitor-service content in the DOM. Retain `.leaflet-interactive`, native events, keyboard activation, restored focus, background dismissal delay and existing double-tap cancellation. Never add a competing canvas hit test. If a sign cannot occupy the right layer relative to text and leader lines, retain that complete sign in Leaflet. Report which elements remain there.

## 5. Performance, memory and failure handling

### Audit before each change

| Suspected cost | Evidence to collect | Action only if confirmed |
| --- | --- | --- |
| Showing a hidden map and reading layout | Trace `showTab`, `fitOnResize`, card state, label positions, zoom completion and style recalculation. Count reads following writes. | Batch reads, reuse fitted dimensions and invalidate on real size changes. Follow [layout guidance](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing). |
| Multiple draw requests in one refresh | Compare input, Leaflet move events, scheduled callbacks, executed passes and painted scene revisions. | Coalesce repeated work while retaining a same-tick camera update. Cancel stale work after resize and flight interruption. |
| Decode, compile and upload on first tap | Time critical module fetch, image decode, shader readiness, first upload and click-to-first-changed-frame separately. | Prepare once after the main map is active. Defer optional work to an idle interval. Never preload the experiment for Classic. |
| Large hidden or transparent regions | Track padded pixels, covered area, alpha overdraw, texture refreshes and visible instances per pass. | Clip safely, skip zero-opacity layers and cull distant sprites. Compare closeups of seams after every change. |
| Unneeded DOM work and listeners | Count marker construction, tooltip writes, card rebuilds, forecast calls, observers, event handlers and live timers over repeated switches. | Diff by stable keys. Register each controller once. Disconnect every presenter subscription on disposal. |
| Time spent by the monitor itself | Repeat a short identical replay with recording on and off. | Use event summaries and fixed buffers. Leave per-frame captures in development only. |

### Resource lifecycle

- Query capabilities once at startup. Check texture size for 3040 × 1818, viewport and renderbuffer limits, required texture units and framebuffer completeness. Use explicit colour and premultiplied-alpha rules. Avoid expensive synchronous queries, pixel reads and shader checks in the animation loop. Follow [WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices).
- Track estimated bytes by allocation, format, dimensions, samples and mip levels. A 3040 × 1818 RGBA8 terrain is about 21.1 MiB, approximately 28.1 MiB with full mipmaps. A 510,000-pixel RGBA8 ocean target is about 1.95 MiB. Include compositor surfaces, transient decode buffers and overlapping old/new textures as separate estimates where observable. File sizes and JS heap cannot tell us GPU residency.
- Start with one colour buffer per needed target, no depth, stencil, multisampling or preserved drawing buffer unless a measured pass requires it. Reuse textures, vertex arrays and framebuffer objects. Avoid per-frame buffer reallocations. Close uploaded bitmaps and release references. Establish a measured memory limit per reference profile before choosing the backend. Prototype target of 64 MiB for explicitly owned steady GPU allocations at 390 × 844, DPR 2. Count transient peaks separately. Stop or use Classic if the trial requires reducing visible quality to fit.
- On pause cancel work immediately. Hold a bounded warm set for a quick Saved return. Test retention against release under long background periods. On disposal delete programs, buffers, textures, framebuffers and pending queries, unsubscribe callbacks and release owned contexts. Check 20 switches plus a 20-minute session for growing resource counts or memory.
- Exercise `webglcontextlost`, restore, rapid preference changes and navigation during decode. Test with the loss extension where supported. Restore a usable Classic view first. Ignore late completions from a different generation. No blank map or continuing failed render loop.

### Local diagnostics

Keep [the diagnostic contract](local-diagnostics.md). Add an allowlisted `scene.pipeline` for `classic` or `gpu`, a separate requested choice and bounded reason codes for fallback. Existing `engine` identifies the browser and `scene.renderer` describes the ocean. Historical events missing the pipeline remain unclassified. Never relabel old data to fill a chart.

| Measurement | Source and reporting rule |
| --- | --- |
| Start, ready, fallback, context loss and recovery | One event per transition with requested and effective mode, bounded reason, duration and build fingerprint. Count failed attempts as reliability outcomes. |
| Saved flight and island switch | Start at actual activation before the click handler, include keyboard activation, and end at camera completion plus two verification frames. Record summaries for startup delay and motion separately. Mark interruption, visibility loss or switch and discard incomplete timing samples. |
| Camera, ocean, weather and idle | Keep separate distributions for display-frame callbacks and individual pass refreshes. Count late and worst intervals, cache hits, early redraws, draws and uploads in bounded windows. A 30 Hz sea update is expected. |
| GPU cost | Use delayed, non-blocking timer queries in the lab where the [timer extension](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query) is available. Discard disjoint samples. Report unsupported measurements as unavailable. |
| Resource and correctness | Estimated allocation, context and texture counts, high-water marks and fallback rates. Keep detailed draw traces and screenshots in local synthetic runs only. |

Extend [`src/diagnostics.js`](../src/diagnostics.js), [the strict schema](../diagnostics/schema.js), both [JS](../diagnostics/storage.js) and [Python](../diagnostics/store.py) summaries, CLI, Command Centre and workstation dashboard together. Test valid and rejected payloads, opt-out, retention and old rows. Reset the previous scene fields on handoff. No selected place, raw coordinates, free text, full URL, GPU identifier or personal content in event data. Preserve loopback-only reporting and existing quotas. Show sample count, gaps, build, time window and fallback rate alongside timing charts.

Use a separate local `lab/renderer` folder and a proposed `npm run --silent diagnostics -- renderer` reader for paired synthetic results. [The existing lab reader](../diagnostics/lab.js) compares different releases and cannot pair engines in one build. Use atomic writes, a schema version, capped history, explicit completion status and a separate Command Centre comparison panel. Never let test sessions enter the personal 24-hour collector.

## 6. Proving the result

### A repeatable comparison

1. **Freeze the reference.** Build a clean version of Classic, capture filmstrips, timings, size and artwork hashes. After isolating the renderer, prove Classic still matches that reference. Then use one clean production build containing both engines for the actual comparison. Verify served manifest, commit, fingerprint and requested versus active pipeline.
2. **Control the setup.** Use 390 × 844 at DPR 2 as the first reference. Fix language, fonts, saved list, starting island, zoom, card state, audio preference, weather fixture and sliders. Use Reef break and Overcast defaults. Restore full motion after [`enterGuide`](../tests/support/guide.js), which requests reduced motion. Require visible map, settled camera, loaded art and working live waves before warm trials. Measure cold entry separately.
3. **Pair trials.** Run one foreground page at a time on a quiet host with the same browser, acceleration class, display refresh and power conditions. Isolate storage and the diagnostics database. Warm up once per engine and retain warm-ups separately. Alternate Classic-first and Experimental-first with at least ten measured pairs per critical journey. Match cache state in each pair. Do not run other suites or screen recording concurrently.
4. **Preserve definitions.** Keep the original Lighthouse scenarios, 1,600 ms action wait, final verification frames and thresholds unchanged. The current audit runs each interaction in the first context and three navigation visits. Run separately for each engine with the preference set before boot. Keep an independent untraced replay, a separate diagnostic trace and a deterministic visual replay. Never compare one mode's tracing-on result with the other's tracing-off result.
5. **Measure the hitch.** Capture click to first visibly changed frame, motion onset, active flight, end position and settlement separately. A requestAnimationFrame callback is a scheduling signal. Verify presentation in a separate filmstrip. Report per-run p50/p95/p99, maximum, counts above 33/50/100/150 ms, elapsed milliseconds over budget, frame count and elapsed time. Include missed-refresh estimates and longest consecutive stall. Flag tiny samples where p95 is effectively the maximum. Never pad the flight with idle frames.
6. **Report paired results.** Show every run, the median per-run result, paired differences and number of wins. Record cold versus warm, profile, fixture, instrumentation, interruption and reason. A silently fallen-back GPU trial fails eligibility and counts towards fallback reliability. Flag external interruptions with evidence, keep the originals and repeat the whole pair. Report unresolved variance honestly.
7. **Check appearance independently.** Fix time, rain seed, camera poses, device scale and fonts in a test-only fixture. Capture both engines at departure, 25%, 50%, 75%, arrival and after settling. Compare land, shoreline, gold edge, clouds and card corners separately. Use frozen Classic-against-Classic captures to calibrate pixel tolerance before evaluating the candidate. Save originals, diff and overlays. Require manual motion review for shimmer, colour, texture sharpness and easing. No masks over difficult regions.

### Required journeys

| Journey | Cases and expected outcomes |
| --- | --- |
| Saved → map, primary | Lalomanu, Apia and Saleaula. Start with card open and closed, same and opposite islands, already zoomed, clustered target, fast tap before texture preparation and after long idle. One card build, correct pin, smooth arrival, no tooltip jump. |
| Hands on the map | Wheel burst/reversal under pointer, double click, diagonal pinch with pan, rapid zoom-out to minimum, card-open pan and resize. No exposed water tiles, drift or forced snap. |
| Camera changes | Both island directions above and below overview zoom. Interrupt Locate with touch, wheel or another command. Retarget rapidly. No late jump back or second animation. |
| Marker and card | Group expansion and scatter, dense service filter and popup, keyboard navigation, chosen sign, save/unsave, background tap, drag, double tap, Details → Story → Info swipe and reverse. No double activation or hidden focus. |
| Atmosphere | Every scene, live fixture with success, stale data and offline failure, storm with maximum coverage, weather and wave sliders, zero speed, cloud growth and fade, hidden tools, editor dismissal and rotation. |
| Switching and recovery | Settings opened from every main tab, switch repeatedly, denied storage, old preferences, context loss mid-flight, failed import, missing cloud or ocean texture, stale worker, tab backgrounding, reduced-motion change. Editing and navigating must remain usable. |
| Whole guide | Cold and returning launch, audio, onboarding, translated controls, offline reopen, interrupted worker upgrade with saved places and trip data, and long sessions. No extra pre-map renderer requests in Classic's page load. Separate worker precache traffic. |

Use Chromium for the matched timing series, WebKit and Firefox for compatibility, and test small portrait, landscape, desktop phone frame, high DPR and reduced motion. Exercise hardware and software rendering separately. Run an available real Safari/iOS and Chrome/Android check before a mobile-wide recommendation. Where hardware is unavailable, label that coverage pending and keep the choice experimental. Do not buy a device or a test subscription.

### Proposed acceptance criteria

The following new thresholds are engineering targets to fix before the first comparison. Existing repository gates continue to apply.

| Gate | Pass condition |
| --- | --- |
| Visual and spatial | No visible change to artwork, motion sequence, scale or effects. At most 1 CSS px reference error at rest and 3 px at matched in-flight poses. No uncovered edge, duplicate graphic or change in hit target. Compare durations against the reference within one display frame under controlled clocks. |
| Saved and island performance | Existing Lighthouse alarm passes for both paths on the candidate, with p95 **below 150 ms** in repeated comparable runs. Show Classic's results even if they still fail. No promotions based solely on the unthrottled result. |
| Perceived motion | On the 60 Hz reference profile target active camera p95 ≤33.4 ms, median application frame work ≤10 ms, input to first visible response ≤100 ms and no repeatable >150 ms freeze. Report worst frames even when p95 passes. |
| Evidence of benefit | Target at least 20% lower median worst active-flight gap across Saved pairs and a win in at least 8 of 10 pairs. Avoid >5% regression in other major journeys beyond measured run-to-run noise. Investigate any regression in first response, initial load or visual quality. |
| Reliability | Every interaction and offline gate passes. No unexpected fallback on supported reference devices. Explicit fallback tests recover. No growing live resource count after repeated switches. |
| Size, accessibility and privacy | Pass current byte checks, navigation and accommodation budgets. No regression to Classic accessibility, motion preferences, focus, local-only collection or stored data. |

**Release rule.** A safe local prototype can exist with failing performance gates. Document the failed stage and continue only with evidence-driven fixes. Public opt-in requires visual, interaction, storage, accessibility, size, fallback and privacy checks. Default promotion requires all gates plus explicit approval. A failed experiment can still leave useful measurements or isolated Classic fixes. The [agent execution plan](map-renderer-agent-plan.md) defines the order and stop conditions.
