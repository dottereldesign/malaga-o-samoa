> Archived experiment. The guide now ships only the original map with its accelerated ocean.

# Experimental map renderer · Agent execution plan

**Ready for a future implementation prompt.** This file assigns the work. No renderer, setting, package or test described as proposed here has been added. Read the [technical design](map-renderer-plan.md) before starting.

## Mission and sequence

A traveller should be able to open a saved place, interrupt the flight, zoom in through the clouds and return to the island overview with the same artwork and interactions they have today. Improve the worst visible stalls. Preserve the existing renderer as the default.

Use a lead plus up to three specialists at a time. These are reusable roles. Reassign an available specialist between stages. The lead owns integration and the decision log. No concurrent timing runs on the same workstation. The first usable delivery is a private comparison of the two real maps on a Saved flight.

```text
0  Establish a clean baseline and fixtures
                  ↓
1  Agree on contracts and run two isolated backend trials
                  ↓
2  Wrap Classic, prove it still matches, add safe local switching
                  ↓
3  Experimental terrain and moving water under the existing controls
                  ↓
   Stop for a matched Saved flight, pinch and island comparison
                  ↓
4  Weather, then sign artwork, with separate before/after measurements
                  ↓
5  Independent audit, offline recovery, long runs and side-by-side review
                  ↓
   Keep local, release an opt-in, or reject the candidate
```

## Operating rules for the lead

- Verify the current branch, baseline commit, outstanding work, local instructions and available tools. Rebase the plan on the current source if it has changed since `228237a`. Preserve unrelated changes and local diagnostics. Establish a clean production build and keep its manifest, sizes, fixture hashes and synthetic reports outside the app bundle.
- Publish a short contract for the camera frame, scene revision, scheduler and disposal before assigning any overlapping work. Reserve [`src/atlas.js`](../src/atlas.js), [`src/main.js`](../src/main.js), [`index.html`](../index.html), Vite config, dependency manifests, shared styles and CI for the lead. Specialists provide narrow integration instructions. Only the lead integrates and pushes. Do not publish half-working graphics, trial dependencies or local measurements.
- Use separate paths for disposable trials. Build one candidate at a time with Classic included. Keep both prototypes out of production glob imports, the worker manifest and the final dependency graph. The losing trial leaves a short decision record.
- Keep a switch to disable the entire experiment. No agent changes the default, signs up for a service, weakens an existing assertion or threshold, deletes the Classic implementation or changes animation timing to improve a number.
- Each stage ends with a reviewable change, test results and a clear rollback point. A failed gate blocks its dependent work. Independent measurement and reliability work can continue. If a stage can't improve the experience, document the limiting factor and preserve the last working build.

## Stage 0 · Establish the reference

| Assignment | Work and handoff |
| --- | --- |
| A · Measurement | Own proposed `scripts/renderer-compare.mjs` and test-only fixtures. Reproduce Saved → Lalomanu on a clean production build. Separate input delay, selection, card construction, zoom start/end, settle and worst active gap. Capture warm and cold, full and reduced motion. Run timing after the other agents finish resource-intensive work. |
| B · Visual and interaction reference | Own proposed `tests/support/map-reference.js` and visual fixture definitions. Capture known camera poses, card states, labels, hover, keyboard focus, wave phases, sign pulse and weather. Make a shot list and an A-against-A tolerance report. Preserve the unmodified reference images locally. |
| C · Runtime and offline audit | Inventory mount points, listeners, layout reads, texture sizes, first-use imports, cache groups, hardware fallback and the existing release pipeline. Identify shared lifecycle functions that cannot be registered twice. Verify actual headroom against all three budgets. |

**Lead gate** — reproduce at least one slow or smooth flight with enough detail to repeat it. Record both when behaviour varies. Agree on the test profile, quality rules, timing window and acceptable comparison noise before developing the candidate. Keep synthetic data out of the local visitor database.

## Stage 1 · Decide what should draw the scene

- **A · Direct WebGL2.** Build a disposable vertical slice using the existing GLSL appearance, one sea target, Rainforest art, a cloud and one Charred oak sign. Demonstrate the source and target projection, a 30 Hz texture under a faster camera and context recovery.
- **B · PixiJS.** Build the identical slice using a minimal manually driven WebGL renderer. Test real shader integration, texture reuse, alpha and bundled size. If even the minimal production import exceeds the allowance, record the result and stop that trial early. No broad framework installation in the shipping tree.
- **C · Camera contract.** Independently model continuous Leaflet movement and CSS `zoomanim`. Produce fixtures from both islands and a fixed replay consumed by A and B. Cover a pinch interrupted by a new gesture and the sheet opening over a moving map.
- **Lead.** Compare the same camera replay, visual differences, initialisation, idle work, worst frame, shader/upload count, estimated memory, actual manifest sizes and maintenance cost. Write a decision table for direct, Pixi and Classic. Select one, or stop.

**Gate** — correct land and water registration at intermediate frames, no unwanted loop, no blank fallback and a plausible path to fit the complete feature within the byte and memory budgets. A static screenshot alone cannot pass.

## Stage 2 · Isolate Classic and the switch

| Assignment | Exclusive paths and deliverables |
| --- | --- |
| A · Lifecycle | Proposed `src/map-render/host.js`, `classic.js` and host tests. Wrap existing art, implement pause reasons, generation cancellation, first-frame handover, fallback, context release and full disposal. Prove no duplicate forecast, editor or input listeners. |
| B · Camera and scheduling | Proposed `src/map-render/camera-frame.js`, `scheduler.js` and projection tests. Implement the agreed frame contract, CSS zoom phase, single owner of presentation, dirty revisions and coverage decisions. Keep Silk and Leaflet's input lifecycle intact. |
| C · Diagnostics | Own `src/map-metrics.js`, `src/diagnostics.js`, `diagnostics/`, Command Centre and associated tests. Add pipeline attribution, bounded phase summaries and a separate paired report reader. Preserve the existing browser and ocean fields. Prove privacy, field validation and historical compatibility for both storage backends. |

The lead integrates the radio group in Settings, preference handling, translations, unavailable state and the private feature flag. Reuse the same settings node. First exercise a dummy presenter in tests to force slow loading, cancellation and failure. Keep the switch inaccessible to visitors until a complete frame is possible.

**Gate** — rerun Classic against the frozen reference. Confirm the same controls, click targets, startup, screens and offline behaviour. A failed import must keep or immediately restore Classic. A hidden map must not start rendering.

## Stage 3 · Prove the real Saved flight

- **A · GPU surface and terrain.** Own proposed `gpu/device.js`, `gpu/terrain.js`, texture registry and submission counters. Upload land once. No extra Classic terrain bitmap on this path. Exercise context loss, low texture limits and release.
- **B · Ocean.** Own proposed `gpu/ocean.js`, the shared shader extraction, `src/wave-renderer.js` and `scripts/studio-swell.mjs`. Preserve the Classic wrapper, offline generator, UV mapping, full-density samples, guard bands, adaptive floor, freeze and tuning behaviour. Supply deterministic comparisons at three zoom depths and both coasts.
- **C · Independent replay.** Own proposed `tests/renderer-journeys.spec.js` and paired runner. Test both paths with the same interaction script. Verify that an active candidate actually rendered. Include fast and interrupted entry, repeated Saved navigation, same-place reopen, card dismissal, rotation and weather-editor exposure.

The lead integrates the two passes beneath existing CSS weather and semantic pins. Record the exact list of layers still owned by Classic. Prevent duplicate terrain, water or hidden draws. Compare before extending the candidate.

**Gate** — submit a side-by-side arrival filmstrip and a paired measurement table. Verify that the candidate reduces an identified bottleneck without shifting it to first input, another layer or the next screen. If no benefit is measurable, allow one narrowly targeted experiment based on the trace and reassess. Avoid migrating the whole weather system on speculation.

## Stage 4 · Move the remaining visual layers in measured steps

| Assignment | Ownership | Proof required |
| --- | --- | --- |
| A · Atmosphere | `src/map-weather.js`, its CSS, proposed `gpu/weather.js` and weather fixtures | One state and forecast owner. Tone, rain, rays, mist and cloud banks match all ten scenes and deterministic Live cases. Camera-driven fade and growth stay smooth, no edge cutoff or visible stepping. |
| B · Signs and accessibility | `src/map-clusters.js`, proposed marker scene adapter, `gpu/signs.js`, decorative face styles and sign tests | Reuse the real grouping logic, alpha-shaped gold, counts, scatter and focus. Match marker ordering, target centres and labels during movement. No duplicated targets, keyboard traps or canvas-only interactions. |
| C · Failure and resource tests | Proposed `tests/renderer-recovery.spec.js`, stress harness and offline fixture extensions | Cover denied preferences, unsupported GL, stale asynchronous work, immediate switch back, half-downloaded packs, missing optional assets, context loss, 20 switches and long sessions. Report resources before and after. |

Develop against the agreed snapshots in parallel. Integrate weather first and measure. Integrate sign artwork second and measure. Keep the smaller working combination if a layer adds complexity or cost without an observable benefit. Document it explicitly if a portion remains in the existing presenter.

## Stage 5 · Independent sign-off

Rotate reviewers so the author of a pass does not approve it alone. Run heavy work sequentially.

1. **Functional reviewer** verifies all journeys, translations, tap and gesture handling, disabled movement, semantic labels, keyboard and screen-reader behaviour. Check the current browser suite on Classic before examining candidate-specific assertions.
2. **Visual reviewer** delivers paired full-screen frames and crops of coastlines, card corners, sun, cloud edges, signs and label anchors. Include motion clips and frame overlays. Classify every material difference and reproduce it on a named profile.
3. **Performance reviewer** runs the matched comparison, unchanged Lighthouse guard, device matrix, memory and recovery checks. Include every fallback and failure, engine identity, exact commit, fingerprint, measurement mode and observed duration. A simulated mobile viewport is its own category.
4. **Lead** reviews the clean diff and build artifacts, validates the rollback flag, verifies the published-to-candidate offline upgrade and writes the recommendation. Run the full guide tests, explicitly including the new suites in the release workflow. Keep timing runs local and isolated from competing jobs.

### Existing verification commands

Run from the repository on a clean build. Use separate local output paths for each profile and engine. Keep reports and browser traces outside tracked files. The mobile command currently defaults to the guide's selected renderer. Extend its fixture setup in the future implementation to force and assert the requested engine.

```powershell
$reports = Join-Path $env:TEMP ("malaga-renderer-" + (New-Guid))
New-Item -ItemType Directory -Path $reports | Out-Null
npm run build
npm run check:budgets
npm test
npm run test:browser -- --workers=1
npm run audit:guide
npm run --silent diagnostics -- lab
node scripts/release-upgrade.mjs dist "$reports/upgrade.json"
node scripts/mobile-journey.mjs chromium 20 "$reports/chromium.json"
node scripts/mobile-journey.mjs webkit 20 "$reports/webkit.json"
```

Run each command separately and retain its exit status, including a failing budget. Run the upgrade check before the public baseline changes. Check the embedded status and duration. In [the Pages workflow](../.github/workflows/pages.yml), add explicit test file paths for the new suites and the existing “Saved flight” regression because the current grep list omits it. Keep timing comparisons on a quiet local host.

### Handoff from every assignment

Use this short record so a later agent can reproduce the decision without relying on chat history.

| Field | What to record |
| --- | --- |
| Scope | Stage, owner, hypothesis, files changed, public interface and known limitations |
| Provenance | Revision, build fingerprint, local edits, browser version, acceleration path, motion setting, requested and active renderer |
| Evidence | Exact command, fixture, duration, completed trials, interruptions, failures and local artifact paths |
| Comparison | Classic and candidate values in the same units, paired differences, screenshot discrepancies and remaining uncertainty |
| Decision | Continue, revise, retain Classic or stop. Include the smallest rollback and the next owner's task. |

### Deliverables for the next conversation

- Working Classic and Experimental selection in the agreed environment, a tested escape hatch and a list of layers owned by each.
- Backend decision with actual bytes, risks, memory and reasons for rejecting the other option.
- Local comparison report with before/after clips, screenshot differences, raw per-journey summaries, timing charts, fallback counts, and any untested devices or failed gates.
- An updated local Command Centre showing which renderer ran. A documented CLI query for comparing the two engines without uploading data.
- Release notes listing user-visible differences, recovery steps, test commands, results and exact revision. If the candidate loses, retain Classic and the evidence. A default change is a separate decision.

### Suggested implementation prompt

> Implement the experimental renderer using the technical design and agent execution plan in `docs/`. Start with the clean baseline and the backend comparison. Orchestrate specialists in stages and continue through the gates that pass. Keep Classic as default, protect the existing visuals and motion, stay free and offline-capable, and keep diagnostics local. Show me the paired measurements and visual comparisons. Report any failed gates before proposing a default change.
