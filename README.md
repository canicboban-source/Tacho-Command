# TachoCommand

**Read a supported tachograph. Understand your recorded day.**

TachoCommand is a mobile-first web app for professional truck and bus drivers. Connect a supported tachograph over Bluetooth, download the Slot 1 driver card and inspect recorded activity on your phone.

**Open, free beta:** no account, email confirmation, purchase or configured expiry during the beta.

[Open the app](https://tachocommand.com/app) · [Serbian landing & connection guide](https://tachocommand.com/sr#connect) · [English](https://tachocommand.com/en#connect) · [Deutsch](https://tachocommand.com/de#connect)

## Start with the proven setup

- **Hardware:** the strongest recorded physical evidence is for Continental VDO DTCO 4.1a / GEN2 V2, Driver Card Slot 1.
- **Phone:** Android with Chrome and Web Bluetooth. Other tachographs, firmware and browsers require their own evidence; iPhone/Safari support is not established for this path.
- **When:** connect, configure and read only while safely stationary.
- **How:** follow the connection guide, connect the tachograph, then choose **Read driver card**. Inspect **History**, **Periods**, **Attention** and **Card** after completion.
- **Privacy:** card identity/history stays in the local browser profile. Keep the same browser/origin to access saved data; clearing site data can remove it.

The app supports Serbian, English, German, Russian, Bulgarian, Romanian and Hungarian. Translation and device-menu parity still need native/field review.

## Production release checkpoint — December 26, 2026

| Evidence | Status |
| --- | --- |
| Release | `2026.12.26-beta.1`: card fixes from PR #122 and the React security update from PR #121. Live only after its own verified deployment; compare `/api/version`. |
| Landing update | `2026.12.26-beta.2`: corrected landing page text only. Live only after its own verified deployment. |
| Diagnostics update | `2026.12.27-beta.1`: admin panel and technical diagnostics. Live only after its own verified deployment, including D1 migrations 0007 and 0008. |
| Previous release | `2026.12.25-beta.2` |
| Automated verification | CI, quality and production build checks are required before deployment. |
| Physical verification | One owner card was read on December 26 with the isolated preview of this code and parsed completely. Comparison with a tachograph printout, older-vehicle days, damaged records and crew driving are still to be confirmed on real cards. |

This is a dated checkpoint, not a guarantee of current service health or universal device compatibility. This README update itself changes no application behavior and requires no deployment.

## Recent improvements

- **Complete coverage:** a date alone no longer makes a period complete. Missing intervals leave the period unconfirmed while known daily activity remains visible (PR #107).
- **Readable day details:** activity colors, a legend, 1×–8× zoom, horizontal scrolling and selectable segments (PR #110).
- **Clock changes:** 23/25-hour local days use actual elapsed time. Repeated-hour intervals remain distinct and ordered, with historical UTC offsets (PR #111).
- **Card events:** removal/reinsertion survives unknown activity, including consecutive-day midnight transitions and the read cutoff (PR #111).
- **Support reports:** final transfer reports fit D1 statement limits; preparation and stationary-response diagnostics distinguish failure stages (PRs #108–#110).

Saved canonical activity benefits from the new timeline projection. Card events omitted by an older parser require a **fresh read**; they cannot be reconstructed from an old summary.

## Current capabilities

| Area | Implemented behavior |
| --- | --- |
| LIVE | Activity, continuous driving and cumulative break; optional daily/weekly driving values remain unknown when unavailable. Confirmed samples and saved values are distinguished. |
| Card | Full Driver Card Slot 1 BLE download, actual packet/byte progress, cancellation, wake-lock request and bounded waits. |
| History | Available recorded history is retained without an arbitrary 56-record cutoff; missing calendar dates show No data rather than assumed rest or days off. Older- and newer-generation activity lists are combined per day; an unreadable day is reported without rejecting the rest of the card. Day details have timeline, durations and available insertion/removal markers. |
| Periods | LIVE daily/weekly values and a card-derived previous-calendar-week plus current-week total. Missing dates keep the latter unknown; unknown intervals inside a day also keep the aggregate unconfirmed. |
| Other card data | Vehicles, places, ferry/train and OUT, events, faults, controls, GPS places, border crossings and loading, as recorded on the card. They do not change the break screening. An event or fault is not presented as an infringement. |
| Break screening | Scoped standard 4 h 30 min driving-break check: 45-minute break or ordered 15 + 30-minute split. Crew passenger time of 45 minutes marks an exceedance as possible instead of certain. Not a full infringement engine. |
| Local data | Explicit saved-card selection, deletion, CSV overview and, right after a successful read, the original DDD from the card. A saved driver card DDD can be opened for display without a tachograph. Failed reads preserve the previous good snapshot; failed persistence is clearly labelled. |
| Product | Seven-language landing/app surfaces, installation help and pairing guidance; guide parity and translations need device/native review. |
| Support | Random attempt codes, restricted technical telemetry, queued delivery and authenticated admin overview. |
| PWA | Offline shell, explicit updates and exclusion of API/admin responses from caching. Shell availability does not prove every workflow works offline. |

Detailed speed history, LIVE use while driving, payments, DDD signature validation and full legal analysis are **not current capabilities**. LIVE closes before card download; automatic LIVE continuation afterward is not implemented.

## Compatibility and proof

The strongest checked-in physical proof covers **Continental VDO DTCO 4.1a / GEN2 V2, Android Chrome, Driver Card Slot 1**. See the [App V2 field proof](docs/field-evidence/2026-09-19-app-v2-card-field-proof.md).

The owner has also reported successful DTCO 4.0 and 4.1 reads and the same pairing menu on both. Current landing copy mentions 4.0 / 4.1 / 4.1a. An individual successful run is not certification of every firmware, phone or card. Other models, Stoneridge and iPhone/Safari remain unconfirmed for this path. New claims need recorded model/firmware/browser/build evidence.

One complete sample contained **269 submessages, 67,295 bytes and 61 TLV objects**. These are sample values, not mandatory counts for every card. Transfer completion, parser acceptance, independently checked accuracy and cryptographic authenticity are separate checks.

## Testing and reporting a problem

Keep the last good saved card. Record the app's **Build**, tachograph model/firmware, phone/browser, the **TC-… attempt code**, what you expected and what happened. Useful checks include an ordinary day, a known card removal/reinsertion and the repeated clock hour if present. See the [November field-check plan](docs/releases/2026-11-01-day-integrity.md#morning-field-check--november-2-2026-europevienna).

[Report an issue](https://github.com/canicboban-source/Tacho-Command/issues). Do not post raw card downloads, identity, card numbers or unredacted personal history in public issues. Attempt codes and sanitized technical diagnostics are the intended support path.

## What remains to verify

- A fresh physical read and phone visual check for the November update.
- Independent comparison of selected days against an authorized card reader/source record.
- Broader hardware/firmware evidence, first-use recovery and installed-PWA/background behavior.
- Actual return use and campaign attribution: existing product events and technical reports do not establish a complete visitor → successful read → returning driver funnel.

## Documentation and historical findings

- [Documentation index](docs/README.md)
- [November day-integrity changes and field-check plan](docs/releases/2026-11-01-day-integrity.md)
- [October timeline and final-report improvements](docs/releases/2026-10-02-terminal-telemetry-and-timeline.md)
- [Coverage changes](docs/releases/2026-10-01-card-coverage-candidate.md)
- [Open-beta access policy](docs/releases/2026-09-30-open-beta.md)
- [October 1 source review](docs/audit/2026-10-01-source-review.md), [project-state checkpoint](docs/project-state/TACHOCOMMAND-CANONICAL-STATE.md) and [roadmap](docs/product/TACHOCOMMAND-ROADMAP.md)

The October 1 documents describe their dated baseline. Their statements that TC-DATA-01, TC-TIME-02, TC-EVENT-03 or zoom remain unimplemented are superseded by PRs #107, #110 and #111. Preserve those reviews as historical evidence; source fixes do not imply independent accuracy certification or new hardware proof.

## Golden 0.32c is locked

Immutable reference: [original field artifact and evidence](docs/field-evidence/2026-09-16/README.md).

`docs/field-evidence/2026-09-16/TachoCommand-0.32c-driver-card-slot1-field-test.html`

SHA-256: `cd9caab9829cd1523c68b5cc8725edf81c42ba27c45135a6d00934f49d092908`

Do not edit, reformat or replace that artifact. Preserve proven protocol commands and credit/ACK behavior. Protocol research belongs in a separate isolated candidate and must never silently replace the golden path. Current operational wrapper bounds differ from historical artifact timing; neither is changed by this update.

## Honest data and privacy

- Connect, configure and read only while safely stationary. LIVE has a stationary guard; card reading has a preflight. Continuous app-side speed monitoring during the separate download is not established.
- Unknown is not zero, rest, compatibility confirmation or a clean legal verdict.
- Card identity/history stays local in the browser profile. Shared-phone users must explicitly select/delete saved data; there is no account isolation.
- Technical telemetry is stored and sent only after the driver chooses "Turn on". It excludes identity, card number, vehicle identity, location, device name, raw bytes and measured tachograph values. Page opens are counted by the server as totals per UTC day, country and page, without a visit ID or anything sent by the page; this is not a blanket anonymity claim about hosting logs.
- Technical-event retention is 60 days; page-open counts are kept for 90 days. Scheduled cleanup exists; actual execution must be checked separately.
- CSV is a user overview, **not an official signed DDD file**. The original DDD is saved exactly as received; the app does not claim official recognition, and reading it in independent software is not yet confirmed. DDD signature/certificate validation is not implemented.
- Operator identity, privacy/legal review and commercial/payment requirements remain release work, not completed compliance claims.

## Development and verification

Node.js **22.13 or newer**; CI uses Node 22. Dependencies are locked in `package-lock.json`.

```bash
npm ci
npm run dev
```

```bash
npm run typecheck
npm run lint
npm test
npm run validate:artifact
npm run build:cloudflare
```

`npm test` builds/validates the artifact and runs the Node suite. The November 1 candidate passed 353 tests, typecheck, standard and Cloudflare builds; lint had zero errors and two existing warnings. GitHub CI/quality checks also passed on Node 22. These checks do not replace hardware/mobile testing.

## Source map

| Path | Responsibility |
| --- | --- |
| `app/app/page.tsx`, `app/app-v2/app-v2-client.tsx` | Active app and LIVE/card lifecycle |
| `app/app/field-proven-premium-ui.tsx`, `app/app/day-timeline.tsx` | Driver screens, day details and interactive timeline |
| `lib/app-v2-golden-card-*.js` | Golden-compatible protocol/browser transport |
| `lib/app-v2-canonical-card-parser.js` | TLV and activity parsing |
| `lib/app-v2-parser-card-adapter.js`, `lib/app-v2-phone-timeline.js` | UTC normalization and local display |
| `lib/card-coverage.js`, `lib/card-period.js` | Continuous activity coverage and calendar-period aggregates |
| `lib/card-utc-review.js`, `lib/card-break-analysis.js` | UTC break screening and CSV |
| `lib/last-good-card-snapshot.js` | Snapshot validation/persistence |
| `app/api/`, `app/admin/`, `db/`, `drizzle/` | Telemetry, analytics, admin and schema |
| `public/sw.js`, `app/service-worker-register.tsx` | Offline shell and updates |
| `worker/index.ts`, `wrangler.jsonc` | Independent Cloudflare Worker |

Legacy/manual and field-test surfaces remain; they are not the authoritative `/app` product. Classify before removal.

## Delivery

`main` is the integration target. Production uses independent Cloudflare Worker `tachocommand`, binding `DB` to `tachocommand-prod`. Retained Sites files are history/build support, not a direction to deploy there.

Use the existing **Cloudflare production deploy** workflow with the full reviewed `main` SHA. It builds, tests, checks the fixed target, applies versioned migrations and deploys. A merge or successful workflow does not replace live origin/build/API checks and required hardware verification. Documentation-only changes do not require deployment.

### Release history

| Release | Update date | Changes |
| --- | --- | --- |
| 2026.12.28-beta.6 | 2026-12-28 | Preview only: the app opens at once with the last known access state and stops waiting for the server after 10 seconds, so a weak signal does not hold the driver on "Checking access". Production stays the free open beta. |
| 2026.12.28-beta.5 | 2026-12-28 | Preparation for paid access, switched off in production: the public app stays the free open beta, with no access request and no new cookie. A preview build for the isolated test address adds a 3-day trial that starts with the first card shown, viewing without DDD or CSV files, and a test purchase of a 12-month access that charges nothing. App texts in seven languages. No payment provider is connected. Card parser and Golden 0.32c unchanged. |
| 2026.12.28-beta.4 | 2026-12-28 | A card read stopped with "Cancel" while connecting or receiving is reported as cancelled instead of an unknown error, and the admin panel no longer counts it as a failure. The same applies to reports already stored by the affected versions. Lost connections and all other stops stay failures. Card parser and Golden 0.32c unchanged. |
| 2026.12.28-beta.3 | 2026-12-28 | Landing page: English step-by-step video of the first connection, from inserting the card to viewing a day, above the written steps in all seven languages. Compatibility text and the pairing guide now name DTCO 4.0 beside 4.1 / 4.1a, as confirmed by the owner. The guide now says how to leave the tachograph menu after ITS and which DRIVER 1 entry to pick. The video loads only when played. App, card parser and Golden 0.32c unchanged. |
| 2026.12.27-beta.5 | 2026-12-27 | Diagnostics describe only the read itself. Phone model, Android and browser version, battery, network and day counts are no longer collected, and one question in 7 languages is asked before the first read: without "Turn on" no report is stored or sent, not even the basic one. Reports add the last Bluetooth steps before a stop, the pace of the last packets and failed writes; tachograph type is part of every report. Page opens are counted by the server per day and country, without a visit ID, language or traffic source from the phone (D1 migration 0009). Golden 0.32c unchanged. |
| 2026.12.27-beta.4 | 2026-12-27 | Shows the rest of the driver card: vehicles, start and end of work, ferry/train and OUT, events, faults, controls, GPS places, border crossings and loading, per day and as full lists. A damaged list is named without hiding the days. "Open DDD" shows a previously saved driver card file without a tachograph, from page memory only and without replacing the saved card. Break screening and golden 0.32c unchanged. |
| 2026.12.27-beta.3 | 2026-12-27 | Card screen can save the original DDD from the card, byte for byte as received, right after a fully successful read. The file stays in page memory only: it is not uploaded, put into telemetry or stored by the app, and is unavailable after a failed or cancelled read and for a restored overview. Golden 0.32c unchanged. |
| 2026.12.27-beta.2 | 2026-12-27 | Technical reports record whether the screen lock was really held. The admin panel no longer names the screen as a cause without proof, and says when the app stayed on screen for the whole read. Reports add who closed the link, the last tachograph response, stalls, the exact last packet after a killed page and the previous attempt; battery and network state are sent only after a renewed opt-in. |
| 2026.12.27-beta.1 | 2026-12-27 | Admin panel rebuilt around why card reads stop, and it no longer loses older attempts behind the progress events of newer ones. Technical reports add app version, step timing, Bluetooth state and screen-off or page-closed signals. Phone, Android, browser, tachograph model and day counts are sent only after a separate opt-in. Visits store the country only. Privacy text updated in seven languages. Card parser and Golden 0.32c unchanged. |
| 2026.12.26-beta.2 | 2026-12-26 | Landing page in all seven languages: history is no longer described as limited to 56 days, the app is described as a personal overview for drivers and as Bluetooth-only, and the outdated history screenshot, search descriptions and duplicated page titles are corrected. App, card parser and Golden 0.32c unchanged. |
| 2026.12.26-beta.1 | 2026-12-26 | Days recorded in older vehicles are combined with newer records; one unreadable day no longer rejects the card; 45 minutes as crew passenger gives a possible instead of a certain exceedance (PR #122). React Server Components updated to 19.2.9 (PR #121). Golden 0.32c unchanged. |
| 2026.12.25-beta.2 | 2026-12-25 | Correct release ID, visible app/admin build, public version endpoint and enforced release-version gate. Incorporates prior card history / CSV / diagnostics updates from PR #119. Golden 0.32c unchanged. |
| 2026.11.27-beta.1 | 2026-11-27 | Filtered Bluetooth selection with an all-devices fallback, localized connection guidance, partial LIVE status and ordered card diagnostics. |

Every production release must bump `lib/product-version.js` as well as root `package.json` and `package-lock.json`, and append its changes here. The production workflow checks the bump and release log before deploying. App and admin headers, plus the public `/api/version` endpoint, identify the release and build SHA. Golden transport is versioned independently and remains locked.
