# Mobile audit follow-up

The baseline is 8a67b1cc39da. The goal is to preserve the map, typography, audio cues and animation curves while fixing the 22 findings from the Samsung audit. All data stays on the device. No subscription, payment, location permission, hosted diagnostics or new paid dependency is required.

## First pass

| Owner | Findings | Change and acceptance check |
| --- | --- | --- |
| Trip storage | 01, 02 | Apply edits atomically to current records. Give records durable identities across backups. Exercise two tabs, stale deletes, old files, conflicts and repeated imports. |
| Map | 03, 04 | Derive counts from the visible island. Keep controls clear of pins, including with the card open. Check every filter with the actual centre tap target. |
| Diagnostics | 05 | Attribute input to the visible screen before click handling. Compare interaction records against a known route after dismissing dialogs. |
| Navigation | 06 | Dismiss the top layer on Back. Restore the previous page, focus, scroll and place where appropriate. Preserve normal browser exit at the root. |

## Follow-up passes

1. Keep packing drafts through updates (07). Give the planner ordered Saved choices, safe repeat visits and a route to the map and back (19). Use the same currency notation throughout.
2. Reveal individual search results (08), include stays, services and aliases (09), and retest rotations with the place card (10).
3. Distinguish failed connections from rate limits (11). Check short layouts and translated actions in all ten languages (12, 13). Verify first-tap media after 125 seconds and revisit Saved frame times (14, 15).
4. Test keyboard and voice labels (16). Mark the Apia preview (17). Separate development controls from the visitor experience and make free access explicit (18). Preserve a voluntary replay of the tour after completion (20).
5. Improve accommodation, transport and hire tools using the existing guide and verified public sources. Show real contact choices and clearly identify map-only records (21). Keep handbook topics within reach while reading the timeline (22).

## Verification and release

[Verification by finding](mobile-audit-verification.md) includes the phone results, timing observations and limits of the tests.

- Use isolated data on the Samsung when available. If it disconnects, use touch-enabled Chromium, WebKit and Firefox profiles. Keep timing and offline experiments separate from user diagnostics.
- Exercise happy paths, interruptions, repeated imports, language changes, no-network use, failed resources, direct and repeated visits. Keep the first welcome sequence and allow intentional replay.
- Check the previously unresolved external references individually. A blocked automated check does not prove a public link is dead. Never make a booking, call, payment or reservation during verification.
- Run the unit, browser, offline and build-budget suites. Inspect short-screen screenshots, test the shipped build, and confirm the deployment and commit on main.
