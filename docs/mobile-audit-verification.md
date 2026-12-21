# Mobile audit verification

Checked 21 December 2026 (New Zealand time). The baseline was `8a67b1cc39da`. See the [work plan](mobile-audit-plan.md), [reference checks](reference-recheck.md) and [public contact sources](stay-contacts.md).

These are deliberate tests with disposable data. They are separate from the local Command centre's visitor sessions. The Samsung ran the production build through a dedicated USB preview origin. The tests used a separate browser tab and storage, leaving existing GitHub Pages data alone. Desktop Chromium, WebKit and Firefox provided additional mobile-sized and offline checks. WebKit emulation does not cover a physical iPhone.

## Six high-priority findings

| ID | What changed | Evidence |
| --- | --- | --- |
| 01 | Trip edits now read and write in one transaction. Only fields the traveller changed are applied. Concurrent edits to the same field need a decision. | On the phone, one tab changed planned spending from 200 to 250 and the other changed actual spending from 40 to 80. Both survived. Tests also covered a stale delete and edits to a removed row. |
| 02 | Backups retain record identities. The preview separates new, unchanged and conflicting rows. It defaults to the local version and checks for intervening changes before merging. | After changing the ferry expense to WST 92.10, merging the WST 80 backup twice added zero rows. Invalid files did not enable confirmation. A pre-update packing item renamed in the backup produced one review, no duplicate and a valid re-export. Tests also cover legitimate purchases with the same title. |
| 03 | A service summary tracks the island in view. | Crossing from Savaiʻi to Upolu changed the medical care count from 5 to 24. |
| 04 | Map controls leave room for taps on signs and groups. Group expansion respects the visible part of the map. | Across 192 browser configurations, 37 intercepted sign centres before the fix fell to zero in 568 centre checks. All 69 visible centres in the phone sweep were reachable, including the Savaiʻi group of nine. |
| 05 | Command centre attributes input to the visible screen before an action changes the page. | The controlled 18-action journey distinguished open dialogs, dismissed dialogs and the underlying pages without collecting search text. |
| 06 | Android Back closes an overlay first, then returns to the previous view. Forward restores the selected card or listing. | The Samsung's system Back dismissed Menu over Lalomanu's Story and closed Settings. Back returned to Saved. Forward reopened the same stay and the same Story tab in separate journeys. Reloading after six page changes left one guide root. The next Settings dialog still closed with a single hardware Back. |

## Remaining findings

| ID | Result and verification |
| --- | --- |
| 07 | Ticking an item kept a partially typed packing entry. Undo restored a removed entry. Navigating from an unfinished budget edit to Search and back twice kept the draft. Drafts live in this open page only and do not survive a reload. |
| 08 | Search and Saved focus the individual sign and clear unrelated popups. All 14 guide destinations were checked on the phone, including card text, island and directions. |
| 09 | Global search covers places, accommodation, services and common aliases. Checked Amoa Resort, Maota Airport and both waterfalls. Unmapped stays open their directory listing. |
| 10 | Resizing uses the visible map area with the card open. Portrait to landscape and back in Samsung Chrome's viewport simulation kept the anchor within one pixel on return. |
| 11 | An interrupted exchange-rate request now allows a short retry and reconnect recovery. A provider rate limit remains respected. The offline screen offers no invented quote. |
| 12 | Long membership and menu actions wrap without covering headings. Checked ten languages at narrow widths, including Fijian, German and Dutch cases. |
| 13 | Backup, sound and trip controls gained translations for the nine additional languages. Automated checks cover layout and known keys. Native-speaker review is still useful. |
| 14 | Sou Radio recovers a stale first read. After 125 seconds on the opening portrait, the first tap started playback. All three tracks advanced on the offline Samsung. |
| 15 | Saved transitions reuse prepared map layers and avoid repeated synchronous layout. See timing observations below. |
| 16 | The opening control's accessible name includes CS in preview mode. Text regions support keyboard focus. Axe reported zero violations across 29 checked states. Manual screen reader testing is still valuable. |
| 17 | The guide explicitly labels the example as Apia. Google Maps links use the displayed preview origin and the selected destination. No GPS permission is requested. |
| 18 | Visitor mode hides experimental selectors. Settings → Design previews restores them. The membership price is marked as a preview. There is no checkout. |
| 19 | Trip Planner respects Saved order, warns about a repeated stop on the same day and permits intentional repeats. On the Samsung, opening a planned stop and going Back returned focus to it. |
| 20 | The first portrait sequence remains available. After completing the tour, Open guide skips a compulsory replay. Checked after a normal and an offline reload. |
| 21 | Of 151 stays, 121 have at least one phone, email, booking or website action. Unconfirmed properties retain their source. Tested the direct-contact and published-rate filters, bus stop map, hire listings and WST amounts. |
| 22 | Topics returns to the handbook navigation. Revisiting History restores the reader's place. All 23 history illustrations decoded offline. Food now includes three articles. |

## Timing observations

On the same Samsung, six Saved-to-map transitions with design controls visible had a maximum frame gap of 133 ms in the audit and 67 ms after the changes. With the normal visitor view, the final six alternations between Lalomanu and Saleaula had median frame gaps of 17 ms, 95th-percentile gaps of 17–33 ms and a maximum gap of 58 ms. Screen samples showed the ocean and the expected place each time. Frame intervals measure animation pacing, not the time until an entire camera move finishes. These short runs still include occasional missed frames.

Repeated taps at the original position of Preview Apia previously caught the moving filter button or cancelled the camera move. Five Samsung tests with pauses from 38 to 220 ms each produced one trip. The popup appeared after 1,446–1,456 ms with less than half a pixel of error on each axis. A drag or pinch still interrupted the flight, and a deliberate tap on Filter still opened it.

## Additional release checks

A WebKit check against the published guide timed out waiting for the offline worker. Its rerun passed. That timeout did not identify the cause. In a separate controlled test, returning a single 503 response for the Inter font left a new Chromium or WebKit visit without an offline copy even though the device was still online.

Required files now get one retry after a transient failure, using a versioned URL with the same integrity check. With a fresh profile in Chromium, WebKit and Firefox, both a single 503 and a dropped connection recovered without reloading. A persistent outage or wrong file content stopped after two requests and left no partial installation. The upgrade fixture also verified that a failed update retains the working guide. Optional packs continue to use their own repair path.

The camera test samples the pan from the tap in the page. All ten observed crossings panned before zooming. Delaying the test driver by 660 ms demonstrated how checking only after the click returned could miss all 21 frames of a valid pan. The test also verifies the final destination.

## Limits

No payments, bookings, calls, emails, on-road navigation or real GPS tests were performed. A valid link does not guarantee that rates or opening hours remain current. Backups with the old format lack durable identities. Review differences before merging them, especially when an entry has been renamed. The guide does not upload trip data to a new service.
