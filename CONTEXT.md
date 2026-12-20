# SnowHelp — Project Context

> Living briefing for anyone (human or AI) working on this repo. Kept at the repo root and updated as we go.
> Last updated: 2026-12-19 (Phase 7)

## The hackathon

- **Winter Hacks**, WeMakeDevs x AWS "Bharat Builds Tour". Online.
- Starts **Thu 17 Dec 2026, 8 AM IST**. Submissions close **Sun 20 Dec 2026, midnight IST**. No late submissions.
- **Theme:** help people through winter or make a seasonal celebration more fun. Must use AWS services (or an AWS open-source project), and the demo video must visibly show AWS being used.
- **Judging:** (1) idea and impact, (2) built on AWS, (3) design and usability, (4) execution: "one feature that runs beats five that almost do", (5) demo video of 3 minutes or less.
- **Submission:** public GitHub repo + short writeup (problem, build, where AWS fits, AI tools used) + YouTube demo under 3 minutes.
- **Rules:** all work starts at the hackathon opening; repo history must match the event dates; credit and licence anything we did not write; list AI tools in the writeup.

## The project

SnowHelp is a winter safety PWA for people travelling hill roads in India: Himachal Pradesh, Uttarakhand, Jammu & Kashmir, Ladakh and Sikkim. Roads close from snow, avalanches and fog. Stranded travellers run their engine for heat and die of carbon monoxide poisoning and hypothermia, often with no signal.

Three layers:

1. **Prevention.** Is the road open, closed or risky today, and will it still be open when I arrive?
2. **Communication when stranded.** A layered fallback so a distress message gets out even with no data signal.
3. **Survival while waiting.** Offline tools that address the real causes of death.

It is a PWA, so it installs on any Android phone without an app store and keeps working offline. **Software only. No hardware.**

## Hard constraints

- Software only. No hardware, sensors or ESP32.
- **No credit or debit card.** Only services that need no card. About $80–90 of AWS credits. Region **ap-southeast-2 (Sydney)**: the AWS project account is locked to Sydney (see decisions log).
- Keep costs tiny: Lambda, DynamoDB on-demand, HTTP API, EventBridge schedules no more often than every 15 minutes (the trip checker runs every 5). **Set an AWS Budgets alert at $20.**
- **Never invent data.** If an official source is unavailable, the verdict is `unknown` and `coverage.note` says why. Hand-entered demo data is labelled "demo data" in the JSON and in the UI.
- **Safety honesty.** Not a replacement for emergency services. Always show "In an emergency call 112". Never auto-call or auto-message; the user always taps to send. Never claim a browser can do satellite messaging.
- **GitHub** (account `Repo-pr`, repo `Repo-pr/SnowHelp`, private until submission): nothing is created, pushed, changed or deleted without the owner's explicit go-ahead. No secrets, keys or AWS credentials in the repo.
- **Scope discipline.** All 22 features stay in the plan, but we build in priority order and never leave the core broken to start an extra feature.

## Tech stack

- **Frontend:** React + Vite + TypeScript, PWA (service worker, manifest, offline cache), hosted on AWS Amplify Hosting.
- **Backend:** AWS Lambda (Node.js 22, TypeScript; see decisions log), API Gateway HTTP API, DynamoDB on-demand, EventBridge schedules, SNS alerts, optional Amazon Bedrock for plain-language bulletin summaries. Infrastructure as code with AWS SAM (`backend/template.yaml`).
- **Data sources:** DGRE avalanche bulletins (via NDMA/DGRE), district daily road status reports, IMD forecasts, Open-Meteo (free, no key), NASA GIBS satellite pictures (MODIS + VIIRS). Ingestion uses pluggable **source adapters**, and every record stores its source name and timestamp.
- **SNS caveat:** SMS to Indian numbers needs sender registration, and new accounts start in the SNS sandbox. Demo alerts go to email subscribers and verified phone numbers only.

## Folder structure

```
/frontend      React PWA
/backend       Lambda functions + SAM template.yaml
/docs          README, architecture, API, writeup, demo script, sources
/data          seed/demo data files (clearly labelled)
CONTEXT.md     this file
```

## Data contract (frozen)

See [`docs/API.md`](docs/API.md). `GET /api/status?district=<slug>&date=<YYYY-MM-DD>` returns one district's verdict (`open | caution | closed | unknown`) with avalanche, roads, forecast, coverage and reports. Never change the shape without agreement. New endpoints are added to `docs/API.md` the moment they are created.

## Features, in build order

**Tier 1: must work in the demo**

| # | Feature |
|---|---------|
| 1 | Verdict engine: district to open / caution / closed / unknown |
| 2 | Departure window: "leave before X" |
| 3 | Dead man's switch: ETA + grace based, never a constant heartbeat |
| 5 | SMS fallback via `sms:` URI, user taps to send |
| 9 & 22 | SOS flashlight, SOS sound, full-screen flashing visibility beacon |
| 11 | Survival protocol: CO, hypothermia, frostbite, snowed-in car (offline) |
| 12 | Offline cache + dead-zone warning |
| 16 | Fuel runtime calculator |
| 17 | 30-minute CO alert timer |
| 21 | Emergency numbers, cached, one-tap dial, each verified against an official source |

**Tier 2:** 4 Background Sync auto-send · 6 QR emergency relay · 10 Satellite SOS guidance (guidance only) · 13 Avalanche golden-hour countdown · 18 Hypothermia/frostbite risk calculator · 19 Pressure-drop storm warning (server-side Open-Meteo) · 20 Spot words (our own reversible offline encoding, not what3words)

**Tier 3, stretch:** 7 BLE mesh (Chrome Android, foreground only; built as an experimental screen, a browser cannot make a mesh) · 8 WebRTC local P2P · 14 Route subscription + SNS alerts · 15 Crowd reports (unverified, labelled). All four built in Phase 5 behind feature switches.

**Ruled out, do not suggest again:** Web NFC, WiFi Direct, direct satellite APIs, auto-SOS to authorities.

## Working agreement

- Small steps. After each step: what was created, how to run it, how to test it.
- Exact copy-paste commands (PowerShell on Windows). Anything needing an AWS login is handed to the owner.
- Keep `docs/API.md` and this file up to date.
- Push back honestly on anything that will not work or will hurt the demo.
- End every work session with a STATUS UPDATE: Done / In progress / Broken / Next / Decisions made.
- Prefer the simplest thing that runs end to end on AWS.

## Progress log

### 2026-12-17: Phase 1 (end-to-end slice)
- Step 1: repo structure, CONTEXT.md, docs/API.md, .gitignore, licence. *(done)*
- Step 2: SAM template (HTTP API, getStatus Lambda, DistrictStatus table). *(done)*
- Step 3: source adapters. *(done)* DGRE is **live** (real-text PDF, parsed automatically). Open-Meteo is **live**. District road status has no machine-readable source, so it is **demo data** from `data/demo-roads.json`. IMD is not used (its API needs IP whitelisting). Details: `docs/SOURCES.md`.
- Step 4: verdict engine, a pure function with 32 unit tests. Rules: `docs/VERDICT_RULES.md`. *(done)*
- Step 5: 6 districts: Lahaul-Spiti and Shimla (HP), Uttarkashi and Chamoli (UK), Ganderbal (J&K), Leh (Ladakh). Live smoke test on 17 Dec gave closed / open / open / caution / unknown / caution. *(done)*
- Step 6: backend deployed to **ap-southeast-2**, stack `snowhelp`. API: `https://9wdypoc2v7.execute-api.ap-southeast-2.amazonaws.com`. All 6 districts verified live. *(done)*
- Step 7: PWA frontend: district picker, verdict card, 112 bar, offline cache. Verified on a 375 px mobile viewport against a local stand-in API. *(done)*
- Step 8: Amplify Hosting app `d1mgdn23xn0huf`, live at **https://main.d1mgdn23xn0huf.amplifyapp.com**. Redeploy with `frontend/deploy.ps1`. Verified in headless Chrome: service worker active, and with the network off it shows the saved verdict and the offline banner. *(done)*
- Budget: `snowhelp-20usd`, $20/month, credits excluded, email alerts at 50%, at 80% and when the forecast passes 100%. *(done)*

### 2026-12-17: Phase 2 (rest of Tier 1)
- Avalanche data automatic via **NDMA SACHET** (no laptop relay). Matched the DGRE PDF for all 6 districts. *(done)*
- Responsive layout: one column on phones, two columns (verdict + trip planner) from 900 px. The PWA installs on Android (Chrome) and Windows (Edge or Chrome). *(done)*
- Feature 2, departure window: `GET /api/departure?district&start&duration_min` returns `verdict_on_arrival`, `confidence`, plain-language `reasons`, `leave_before` / `wait_until`, and a 24 h timeline shown as a colour strip with a slider. Rules in `docs/VERDICT_RULES.md`. *(done)*
- Feature 3, dead man's switch: `snowhelp-Trips` table, SNS topic `snowhelp-trip-alerts`, `trips` API Lambda, `checkTrips` every 5 minutes with exactly-once alerting (conditional claim). "My trip" tab: start, I'm safe, running late, auto location check-in, contact confirmation states. Verified live. *(done)*
- **Live map + tracking link** (owner's request): "My trip" shows an Amazon Location Service map with the route so far (every check-in is kept as a trail), the last location sent and, if allowed, the phone's live position. Each trip has a read-only tracking link (`/#track=<id>.<key>`) that contacts can open; the alert email includes it next to the Google Maps link. The page refreshes every minute and stops showing the location once the trip ends. *(done)*
- Tests: 87 (verdict, sources, departure, trips).

### 2026-12-17: Phase 3 (emergency cascade)
- **SOS tab, "I'm stranded"**: one tap takes GPS (works with no signal), time, people, injuries, fuel, message, then runs a cascade shown as layers a–f with plain status: (a) `POST /api/distress` → DynamoDB `snowhelp-Distress` + SNS email, stored once per phone-made id; (b) Background Sync (Workbox queue in the service worker) when the request fails, plus in-app retry and `GET /api/distress/{id}` to confirm delivery; (c) pre-filled `sms:` to numbers from Setup and to 112; (d) QR code made on the phone (plain text, or a SnowHelp relay link that a passer-by can send on); (e) SOS flashlight (torch constraint / ImageCapture, Chrome Android) + 2.8 kHz beep + full-screen orange/white beacon in the SOS pattern, Wake Lock; (f) satellite SOS guidance cards, stating SnowHelp cannot trigger it and it does not work in India. *(done, features 4, 5, 6, 9, 10, 22)*
- **Numbers tab** (feature 21): verified numbers with sources, one-tap dial, offline. *(done)*
- **Spot words** (feature 20): own reversible 3-word encoding, ~5 m cells over 6–38°N, 66–98°E, offline, 8 tests. *(done)*
- Tests: 94 backend + 8 frontend.

### 2026-12-17: Phase 4 (offline survival toolkit)
- **Survive tab** (new 5th tab). Everything is in the app bundle, which the service worker precaches, so it works with no signal. A badge at the top says whether the app is saved on the phone.
  - Feature 11, **survival protocol**: snowed-in car (stay with the car, keep the exhaust clear and let air in, keep warm, help rescuers find you, what not to do), carbon monoxide, hypothermia, frostbite. **English and Hindi.** Marked as general guidance, not medical advice. Every line cites NWS, CDC, CDC NIOSH or NDMA (tested). *(done)*
  - Feature 16, **fuel calculator**: tank size and gauge (or litres), idling use by engine type (Argonne "with load" figures, or your own), litres to keep back. Adds a 25% safety margin, gives "heat for about X" and the plan "run the engine 10 minutes, off 50", and lists its assumptions. *(done)*
  - Feature 17, **CO alarm**: start and stop, full-screen "TURN ENGINE OFF. Check the exhaust pipe for snow." after 10 minutes of engine, plus "check the exhaust pipe for snow" every 30 minutes. Beep, vibration, Wake Lock, kept across reloads (clock-based). Warns that phones may silence web apps when locked. *(done)*
  - Feature 18, **cold risk**: temperature, wind, wet or dry, time outside → wind chill (NWS 2001 formula), Environment Canada risk level and time to frostbite, plain actions. Optional "fill in the weather here" from Open-Meteo using the phone's location. *(done)*
  - Feature 13, **avalanche golden-hour timer**: counts up from burial with the survival phases from Haegeli et al. (CMAJ 2011), plus a companion-rescue checklist. Says clearly it does not replace training or professional rescue. Kept across reloads. *(done)*
- Feature 19, **pressure-drop storm warning**: `storm_warning`, an additive field on `GET /api/status` (docs/API.md), computed from the Open-Meteo pressure the hourly ingest already stores. Shown under "Next 24 hours". Needs `sam deploy`. *(done)*
- Feature 12, **dead-zone warning**: Roads tab (full) and My trip (short). Only gaps that TRAI measured in drive tests (`data/coverage-gaps.json`): 3 Leh routes today. Other districts say TRAI has not tested their roads. *(done)*
- Formulas and worked examples: `docs/SURVIVAL_MATHS.md`. Review pass: idling rate is now always editable; alarm sound resumes after the phone sleeps and asks for a tap after a reload; Hindi wording fixes. `cfn-lint` clean.
- **Storm warning fix (17 Dec, after the first deploy):** the live API said "warning" for Leh (7.5 hPa in 3 h from 2 PM). The raw rule counted the normal afternoon pressure dip. It now subtracts the usual 3-hour change for that hour of day, learned from 7 past days (`past_days=7`) plus the 3 forecast days. New additive fields `usual_fall_hpa_3h`, `beyond_usual_hpa_3h`. Deployed 17 Dec 20:41 IST: all 6 districts now `none` (Leh: 7.5 hPa fall, 5.1 usual, 2.4 beyond).
- Tests: 103 backend + 41 frontend.

### 2026-12-17: Phase 5 (Tier 3 extras, each behind a feature switch)
- Before starting: Tier 1 and 2 checked against the live API (all 6 districts, departure, input errors) and all tests. Nothing found broken. Not yet checked on a phone: the phase 3 checklist (distress email, Background Sync, SMS, flashlight and beacon, QR relay).
- **Feature switches:** backend parameters `CrowdReports` and `RouteAlerts` (`on`/`off`), frontend `VITE_FLAG_*` and a `localStorage` override; each screen in its own error boundary (docs/API.md, "Feature switches").
- Feature 15, **crowd reports**: `GET`/`POST /api/reports`, new DynamoDB table `snowhelp-Community`. Kinds (blocked, snow, ice, landslide, stuck, open, other), 140-character note, no links or phone numbers, 3 an hour per phone and 20 per network. Shown in a separate dashed card marked "Unverified" under the verdict; also in `status.reports` (one line per kind, count of phones). Never changes the verdict. *(done, needs `sam deploy`)*
- Feature 14, **route alerts**: `POST /api/watch` for a district or a route (`data/routes.json`), email only through the existing SNS topic. `checkWatches` every 15 minutes compares each district's verdict with the last one and emails on a change. Stop link with a confirm button. *(done, needs `sam deploy`)*
- Feature 8, **phone to phone (WebRTC)**: SOS tab → "No signal, someone nearby?". One phone shares its hotspot; the phones swap two QR codes (no server, no internet) and then share name, people, injuries, fuel, GPS, spot words and short messages every 30 s, with distance and direction. Not testable here: needs two phones. *(built, untested on phones)*
- Feature 7, **Bluetooth (experimental)**: a browser can connect to a Bluetooth device but cannot advertise, so two phones running SnowHelp can't find each other and a mesh is impossible. The screen says so, checks whether Bluetooth is available and lists nearby devices; it is labelled experimental, says a device nearby may mean someone close, and says it cannot send messages yet. *(experimental, as briefed)*
- Two-device test plans: `docs/PHONE_TEST_PHASE5.md`.
- Tests: 121 backend + 55 frontend. `cfn-lint` clean.

**Daily operation:** nothing. The hourly Lambda reads DGRE avalanche alerts from NDMA SACHET, which AWS Sydney can reach. Optional backup: `npm run relay:dgre` in `backend/` from any computer in India (needs `aws login`).

**Architecture now:** HTTP API → `getStatus` / `departure` / `listDistricts` / `trips` (incl. `/api/track`) Lambdas; maps from **Amazon Location Service** (API key restricted to the app); EventBridge every 5 min → `checkTrips` → SNS email; → DynamoDB `snowhelp-DistrictStatus`; EventBridge hourly → `ingest` Lambda → DGRE PDF + NDMA SACHET alerts + Open-Meteo + demo roads → DynamoDB. Frontend on Amplify Hosting calls the API.

### 2026-12-17: Phase 6 (AWS made visible, hardening)
- **Architecture diagram:** `docs/ARCHITECTURE.md` (Mermaid, every AWS service and the four main flows).
- **`docs/AWS_USAGE.md`:** each AWS service, what it does here and the feature it powers; every Lambda with its trigger; every table with its retention.
- **"How this runs on AWS" page** (`#aws`, linked from the footer): calls new `GET /api/aws` (new `awsInfo` Lambda), which returns the region, the Lambda and API request ids, runtime, arm64, cold start, a timed DynamoDB read and the schedules. No account id or ARN. *(needs `sam deploy`)*
- **Demo guide:** `docs/DEMO_AWS_CONSOLE.md` (console screens in order, what to click). **Checklist:** `docs/PRE_DEMO_CHECKLIST.md`.
- **Hardening:** CORS now only the Amplify app and localhost (was `*`); `POST /api/trips` limited to 20 an hour per network; distress never refused, but new email contacts limited to 30 an hour per network (stops the API being used to send AWS confirmation emails to strangers); `nosniff` header on every response; map shows a message if tiles fail; `/api/aws` never cached by the service worker. Limits fail open if the table can't be reached.
- **Secret scan:** working tree and all 27 commits: no AWS keys, secret keys, private keys, map keys, tokens or passwords. Only `frontend/.env.example` (placeholders) is committed. The map key is built into the public JS by design; it is a browser key limited to map tiles and the app's address.
- Tests: 125 backend + 64 frontend. `cfn-lint` clean.

- **Recheck of phases 1 to 6 (18 Dec, 00:15 IST):** all 125 backend and 64 frontend tests pass, `cfn-lint` clean; every live endpoint answers correctly, including bad input (400), unknown ids (404) and oversized bodies. Hard rules hold: 112 line on every screen, nothing sent to emergency services by itself, demo road data labelled, `unknown` with a reason for Ganderbal, satellite guidance says SnowHelp cannot use satellites. Fixed: README (it claimed Sikkim and listed docs that don't exist; now lists the six districts, AWS services and deploy steps), phone test plan step 1 (five tabs) and step 9 (big text under the QR), AWS page now opens at the top. Not covered: no Sikkim district.

### 2026-12-19: Phase 7 (can a stranger use it?)
- **Home screen with three paths** (Plan my trip · I’m travelling now · I’m stranded) replaces the five tabs. Sub-screens get a "‹ Home" button and a thumb-reach bottom bar; the phone's Back button returns home. An open SOS or running trip still opens straight on its screen. *(done)*
- **English and Hindi** on the emergency screens: 112 bar, I’m stranded button and form (people, fuel, injuries, message), SOS cascade headings, relay page, Numbers, stranded sub-tabs. Hindi is under the English as real text with `lang="hi"`. Not checked by a professional translator. *(done)*
- **First-run walkthrough:** 4 cards, about 20 s, Skip on every card, shown once (`snowhelp:walkthrough-seen`), never over an open SOS or trip, and again from "How SnowHelp works" on the home screen. *(done)*
- **One accent colour** (#0b4fb3) for every interactive element; emergency red only for 112 and SOS; one typeface (system UI). Darker text and borders for glare; 48 px minimum tap targets; visible focus rings; planner heading renamed "When should I leave?". *(done)*
- Checked with axe-core on every screen (390 px phone): no findings; before phase 7 every screen had contrast failures. Tests: 70 frontend (6 new), 125 backend. Rules in `docs/DESIGN.md`; phone test docs updated to the new navigation.

### 2026-12-19 (22:30 IST): review of everything built today
Fixed before deploy:
- **Weather warnings could say "none" when one was in force:** SACHET's feed lists only the latest alerts, and a bad hour of fetches would have saved an empty list. Now unexpired warnings from the last read are carried forward unless SACHET cancels them (CAP `Cancel` references), an hour where most alert files fail keeps the old record, and the card says "in the latest alerts".
- **Hindi-only state nowcasts were never matched:** districts now have Hindi `alert_names`, and the district matcher treats Devanagari letters as part of a word (so लेह doesn't match लेहरा).
- **Read aloud on iPhone:** the audio element is unlocked inside the tap before the fetch, so Safari doesn't block playback after the wait; object URLs are released.
- **Nearest help distances** were measured from any old GPS fix (e.g. "1200 km from you" when planning from home); now only a fix under 6 h old and near the district is used.
- **Polly errors** now return a clear 502 instead of a bare 500; failed Places look-ups are logged with the cause; the walkthrough keeps keyboard focus inside the dialog.
- Checked and fine: IAM resource for Places (`arn:${Partition}:geo-places:${Region}::provider/default`), category IDs, HTTP API binary audio, service-worker rules order. Tests: 143 backend, 80 frontend; cfn-lint clean.

### 2026-12-19: Nearest help (Amazon Location Places) and read aloud (Amazon Polly)
- **Nearest help** (`backend/src/sources/nearby.ts`): ingest calls Places `SearchNearby` weekly per district (categories hospital/hospital_emergency_room/hospital_or_health_care_facility, police_station, fueling_station/petrol-gasoline_station; 60 km; `IntendedUse: Storage`), keeps up to 5 per kind in `nearby#current`, sent in `/api/status` as additive `nearby`. App card in Plan my trip and I'm stranded → Numbers, with call (only when a number is listed) and map buttons, distance from the last GPS fix if any. IAM `geo-places:SearchNearby` on `provider/default`. The Places client is bundled (not taken from the Lambda runtime).
- **Read aloud** (`backend/src/handlers/speak.ts`, `GET /api/speak`): Polly neural voice Kajal (hi-IN, en-IN) for the verdict or a survival guide topic only (no free text). The guide text is imported from `frontend/src/lib/survival.ts`, so voice and screen match. Listen buttons under the verdict and in each guide topic; "Save the spoken guide for offline" prefetches; the service worker caches guide audio (CacheFirst), never the verdict.
- Not yet seen live: Places results in our districts and Polly audio, until the next deploy. Tests: 140 backend, 80 frontend. axe-core: no findings.

### 2026-12-19: Official weather warnings and snow from space
- **Weather warnings via NDMA SACHET** (`backend/src/sources/sachetWarnings.ts`): the hourly ingest now also reads SACHET's non-avalanche CAP alerts (category Met; IMD and state authorities), matches them to districts by `alert_names`, and stores `warnings#current` per district (TTL 36 h). Additive `weather_warnings` in `/api/status` (docs/API.md). App: "Official weather warnings" card in Plan my trip, sender named, link to the original alert, never changes the verdict. IMD's own API is not used: it needs IP whitelisting. Ingest timeout raised to 240 s for the extra fetches. Not yet seen live with a real IMD alert for our districts: check after deploy.
- **Snow from space** (`frontend/src/components/SnowFromSpace.tsx`): NASA GIBS WMS picture (MODIS Terra true colour + NDSI snow-cover layer), about 100 km around the forecast point, yesterday or 2 to 3 days ago. Fetched by the phone from NASA, no key, no backend. Could not load NASA from the build sandbox, so it must be checked on a phone.
- Researched and not used: ISRO/NRSC snow cover (fortnightly), MOSDAC (registration), NASA LHASA landslides (rain-driven). Tests: 135 backend, 75 frontend.

### 2026-12-19: Ganderbal roads and Sikkim
- **Ganderbal** had no demo road scenario (left out on purpose to show `unknown`), so its verdict was always unknown. At his request it now has a labelled demo scenario (Srinagar-Sonamarg caution, Zoji La closed). Avalanche data for it was already live.
- **Sikkim added:** Mangan (North Sikkim; forecast point Lachung) and Gangtok (forecast point Tsomgo Lake). DGRE prints both in its bulletin table under "(E) Sikkim" (`dgre_name` Mangan, Gangtok); SACHET names Mangan / North Sikkim and Gangtok / East Sikkim. Labelled demo road scenarios, two routes (Gangtok to Nathu La, NH 310; Gangtok to Lachung, North Sikkim Highway). Emergency numbers already had Sikkim. TRAI has a Sikkim drive test (NH 310 to Nathu La) not yet copied into `coverage-gaps.json`, so the dead-zone card says not tested. Now 8 districts.

## Decisions log

- 2026-12-17: MIT licence for our own code (owner may change before submission).
- 2026-12-17: Lambda runtime is **Node.js 22** (`nodejs22.x`), not 20. Node 20 reached end of life in April 2026 and AWS is retiring it in Lambda; 22 is current and matches the dev laptop. Code is unchanged either way.
- 2026-12-17: Lambdas run on arm64 (Graviton, cheaper). HTTP API throttled to 10 req/s (burst 20) as a cost guard. Log retention 14 days.
- 2026-12-17: DynamoDB key design: partition `district` (slug), sort `record` (`avalanche#<issue date>`, `roads#<date>` / `roads#demo`, `forecast#latest`). District names and coordinates live in `data/districts.json`, bundled into the Lambdas, not in the table.
- 2026-12-17: The API reads only normalised DynamoDB records; adapters feed them via the hourly `ingest` Lambda. Swapping a source never touches the API.
- 2026-12-17: Demo road scenarios apply to any date (they are a labelled scenario, not dated reports) and keep their real entry time in `as_of`. A fresh official report, once a real adapter exists, always wins over demo data.
- 2026-12-17: "Open" requires roads + avalanche + forecast all present and clean; a missing bulletin or forecast caps the verdict at caution.
- 2026-12-17: Additive API fields added (`date`, `demo_data`, `ref_point`, `avalanche.danger_level/above_m`, extra forecast fields) plus a new endpoint `GET /api/districts`. Original contract fields unchanged.
- 2026-12-17: Frontend deployed to Amplify by manual zip upload ("Deploy without Git"), so Amplify needs no access to the private GitHub repo. Can switch to Git-connected later with the owner's OK.
- 2026-12-17: **Region changed from ap-south-1 (Mumbai) to ap-southeast-2 (Sydney).** The AWS account is a "project" ("Sky is the Limit") that only allows Sydney. Users don't notice the extra distance (small JSON responses, and the PWA works offline). The data sources stay Indian.
- 2026-12-17: drdo.gov.in refuses connections from outside India, so DGRE bulletins come in via an **India relay** script (`backend/scripts/relayDgre.ts`) run on the owner's laptop. It is still the same official data, parsed by the same code.
- 2026-12-17: **Avalanche data is now automatic via NDMA SACHET** (no laptop). DGRE pushes the same warnings into SACHET as CAP alerts and SACHET is reachable from Sydney. A district with no alert counts as level 1 (marked `inferred`) only when alerts for the same state are in force; otherwise unknown. A stated level always beats an inferred one. Verified: all 6 districts matched the DGRE PDF on 17 Dec. The PDF relay stays as an optional backup.
- 2026-12-17: Frontend deployed by CLI (`frontend/deploy.ps1`) as an Amplify manual deployment, with `Cache-Control: no-cache` on `sw.js` and `index.html` so updates reach phones.
- 2026-12-17: `samconfig.toml` is committed (no secrets) and sets `build_in_source = true`, which esbuild needs to bundle `../data/*.json`.
- 2026-12-17: **Departure window** uses only what can be predicted honestly: heavy-snow timing (Open-Meteo, >= 1 cm/h, our own threshold), sunset (calculated) and avalanche-warning expiry. It never predicts road closures: a closed road gives "do not go" with no window, and an unknown road gives "unknown". It is a new endpoint (`/api/departure`); `/api/status` is unchanged.
- 2026-12-17: **One responsive PWA for Android and Windows** instead of separate apps. Same code, installable from Chrome on Android and from Edge or Chrome on Windows.
- 2026-12-17: **Departure window v2** follows the owner's spec (`start`, `duration_min`, `verdict_on_arrival`, `confidence`, `wait_until`, timeline). "Typical closure patterns" has no official dataset, so it is two documented rules of thumb (closed during heavy snow + 6 h clearing; darkness), not invented data.
- 2026-12-17: **Automatic check-ins do not postpone the alert.** Only "I'm safe" or a new ETA does. Reason: a phone can have signal while its owner is unconscious from CO. Check-ins still update the last known location sent to contacts.
- 2026-12-17: **Alerts are email only.** This AWS account's organisation denies SMS (explicit deny in its service control policy on `sms-voice`), so SNS SMS is impossible here, sandbox or not. Contacts' phone numbers are kept for the app's own `sms:` button (feature 5).
- 2026-12-17: **One SNS topic, one subscription per contact email** with a filter policy on that address: each contact confirms once (not once per trip) and receives only messages meant for them. Unconfirmed contacts get nothing, so the app shows each contact's state.
- 2026-12-17: Trips get a secret token (only its SHA-256 is stored); wrong token = 404. Trips and locations are kept for 1 year after the deadline (owner's decision), then deleted by TTL. No product limit on contacts; a technical ceiling of 50 per trip guards against abuse and the 30 s API timeout. Grace can be as short as 5 minutes, for the demo video.
- 2026-12-17: **Maps: Amazon Location Service**, drawn with MapLibre (open source). A browser API key restricted to map tiles and the app's own address (plus localhost), created by the SAM template. Its value is not in git: it goes into `frontend/.env.production.local` (`VITE_MAP_KEY`, get it with `aws location describe-key --key-name snowhelp-map-key --query Key --output text`). The map code (1 MB) is not in the offline install; tiles need signal anyway.
- 2026-12-17: **Tracking link** uses a separate read-only key, not the trip token, so a contact who has the link can see location but cannot end or change the trip. Location sharing stops when the trip ends.
- 2026-12-17: **Distress ids are made by the phone**, so Background Sync, in-app retries and QR relays can all resend safely: the server stores and emails each id once.
- 2026-12-17: **Spot words cover 6–38°N, 66–98°E only** (all of India incl. J&K, Ladakh, Sikkim): that gives ~5 m cells with 3 words from a 7,776-word list. Coordinates are always sent too, because a wrong word decodes to a wrong place without error.
- 2026-12-17: **Emergency numbers: only ones found on an official source.** J&K and Sikkim have no verified state number online, so the app says "use 112" there. 1070 is a state number (HP, Uttarakhand), not national.
- 2026-12-17: **Satellite SOS is guidance only and marked "not available"**: Apple's and Google's lists do not include India.
- 2026-12-17: SOS flash pattern is never faster than 2 changes per second (below the 3 Hz photosensitive-seizure threshold).
- 2026-12-17: CO alarm runs the engine 10 minutes in each hour (NWS and CDC advice), with a separate exhaust-pipe check every 30 minutes. A 30-minute engine run, as first briefed, would go against that advice.
- 2026-12-17: Fuel calculator uses Argonne idling rates "with load" (heater on): petrol up to ~2 L 1.1 L/h, small diesel 1.48 L/h, large engine 2.23 L/h, or the user's own figure.
- 2026-12-17: Fuel calculator adds a 25% safety margin (SnowHelp's own choice, stated on screen) so it errs short.
- 2026-12-17: Cold risk is raised one level for wet clothes or wind over 50 km/h. SnowHelp's own rule, based on Environment Canada's notes; stated on screen.
- 2026-12-17: Storm warning uses Met Office pressure tendency terms (3.6 / 6.0 hPa in 3 hours) over the next 48 hours, applied to the fall beyond the usual daily change for that hour (median of 7 past + 3 forecast days; our own correction after Sen 1951). Additive only; the verdict rules are unchanged.
- 2026-12-17: Dead-zone data is official TRAI drive-test figures only, not "approximate" stretches: approximate stretches would be invented data. TRAI's tests for HP (Una–Mandi), J&K (Srinagar–Gulmarg/Pahalgam), Sikkim (NH 310) and Uttarakhand (Haridwar/Rishikesh) are not on roads in SnowHelp's districts, so they are left out rather than stretched to fit. OpenCelliD (crowd data, needs a sign-up) was not used.
- 2026-12-17: **Phase 5 features sit behind switches** (backend SAM parameters, frontend build flags) and error boundaries, so a failure in an extra can't break Tier 1 or 2. `status.reports` gives up after 1.5 s and returns `[]`.
- 2026-12-17: **One `snowhelp-Community` table** for reports, rate-limit counters and route watches (keys `report#`, `limit#`, `watch#`), with TTL. Only hashes of device ids and IPs are stored.
- 2026-12-17: **Crowd reports refuse links and phone numbers** and are capped per phone and per network: a public board on a safety app is an easy target for spam and scams.
- 2026-12-17: **Route alerts ignore `unknown`.** A missing source would otherwise send "now unknown" and then "open again" mails. Checker runs every 15 minutes (the brief's limit). Routes list only covered districts; the rest are named as not covered.
- 2026-12-17: **Stop links need a button press**, because mail scanners open links automatically.
- 2026-12-17: **WebRTC with no server at all:** no STUN or TURN, host addresses only, offer and answer squeezed into short QR codes and rebuilt on the other phone. The app asks for camera access first (it needs it to scan anyway), because Chrome hides the phone's local address until a camera or microphone permission is given.
- 2026-12-17: **BLE is experimental, not a mesh.** Web Bluetooth has no advertising (peripheral) role and its scanning API is behind a flag, so phones can't discover each other. We say so rather than fake it.
- 2026-12-17: **Phone to phone is one Connect button.** Both phones press Connect, each shows its code and a camera at once, and each scans the other once. Two scans, one each way, is the least a serverless WebRTC link can need; pairing is untested on real phones yet.
- 2026-12-17: **SMS and QR map link fixed.** It was `maps.google.com/?q=` with no https, so QR scanners searched it on google.com. Now `https://www.google.com/maps/search/?api=1&query=lat%2Clon`, which pins the exact spot.
- 2026-12-17: **SOS QR opens Messages.** A plain-text QR can't open Notepad or any app: the scanning phone decides, and iPhone's camera ignores plain text. The QR now defaults to the standard `SMSTO:` format, which Android and iPhone cameras open in Messages with the SOS typed in (addressed to the first Setup number, if any); the person who scans presses Send. Plain text and SnowHelp link stay as other choices. The "±" in the message became "+/-" so the SMS stays in the cheaper GSM alphabet.
- 2026-12-17: **SOS QR opens on SnowHelp link.** On his phone both text QRs went to a Google search box (Google Lens). The link opens the relay page, which decodes the SOS on the phone itself, so it works offline on any phone that has used SnowHelp before. Tabs now: SnowHelp link, Text message, Plain text.
- 2026-12-17: **One SOS QR.** His ask: a single QR that opens one way with internet and works offline without. It is a SnowHelp link whose start is readable (`#sos=HELP_<name>_STRANDED_GPS-lat,lon_<n>-people_..._call-112&d=<packed SOS>`), so even a phone that can't open it shows the key facts. Online: the relay page with one-tap email. Offline on a phone that has used SnowHelp: the same page from its saved copy; one tap queues the send for Background Sync. Old `#relay=` links still open. The Text message and Plain text QR modes were removed.
- 2026-12-17: **Relay page sends by itself.** His ask: show the details with no internet, keep checking, send when online. The page checks the phone's connection every 0.5 s (his ask; no data used) and on the online event, with a real request to SnowHelp at most every 3 s while it keeps failing (a fresh GET of /api/distress/{id} so the offline cache can't answer), then POSTs once; the server sends each SOS id once, so repeats are safe. Only the stranded person's own contacts are emailed; 112 is still the helper's own tap. A phone that has never opened SnowHelp can't show any page offline; the readable link text is all it gets.
- 2026-12-17: **Photo of the screen as the last fallback.** On a phone with no internet and no SnowHelp, Chrome shows only its no-internet (dino) page; nothing of ours can run there. So the QR layer now also shows the SOS message in big text for the helper to photograph.

### 2026-12-19: NASA picture fixed (was always black)
- Cause: one MODIS Terra layer only, and the old NDSI snow overlay. Terra often has no data for a day, and GIBS draws "no data" as black, so the card showed a black square.
- Fix (`SnowFromSpace.tsx`): one WMS request stacks MODIS Terra, MODIS Aqua, VIIRS SNPP and VIIRS NOAA-20 as a transparent PNG, so one satellite fills another's gaps. Snow view uses bands 7-2-1 (snow blue, cloud white) instead of the snow-cover overlay. The picture is measured on a 64 px canvas: if over 70% is empty it steps back a day by itself (up to 5). On a load error it tries a smaller stack, then says the picture can't load. Day chips still let the user pick.
- Still can't reach NASA from the build sandbox: check on a phone after deploy.

### 2026-12-19: Phase 8 (prove it works)
- `docs/E2E_TEST_PLAN.md`: 45-minute phone test, Tier 1/2/3 plus offline (O1-O6) and two-device (D1-D5) tests, each with expect and pass.
- Fast dead man's switch: `?test=1` in the address adds a "1 min (test)" wait and sets arrival 2 minutes ahead; backend graceMin lowered from 5 to 1. Force the checker with `aws lambda invoke` on CheckTripsFunction.
- README "Feature status" table: nothing says Working until he confirms it on a phone; experimental and not-built features listed honestly.
- Live check 19 Dec 22:56 IST: backend deployed; 8 districts live; nearby 15 places each; Polly verdict and guide audio return MP3; Sikkim has no row in today's 17:30 DGRE bulletin, so the app says "No current DGRE avalanche bulletin".

### 2026-12-19: Outside review (ChatGPT audit he pasted) — the three urgent points fixed
- **Demo roads never decide the verdict** (verdict.ts R2b, departure.ts): with demo roads the verdict is unknown, "Official road status unavailable" (+ avalanche phrase); DGRE Red/Black still closes. Verdict card heading "Roads (demo scenario, not official)". Effect: all 8 districts now show Unknown unless DGRE level 4+.
- **SOS: received is not emailed**: new layer state `received` ("Received · nobody emailed") when the server emailed 0 confirmed contacts; `emailedCount()` reads emailed / contacts / notified. SMS layer chip says "SMS app opened", not Worked.
- **CO alarm renamed "Carbon monoxide safety timer"** with "This is a reminder timer, not a carbon monoxide detector."
- docs/PRIVACY.md (what is stored, retention: trips and SOS 1 year, reports 7 days, logs 14 days), footer link "What we store".
- Not done (said why): admin dashboard (needs sign-in, too big before the deadline), contact verification wizard, icon set / typography, GitHub description and topics (GitHub change: needs his yes).

### 2026-12-19 late: contact check, icons, fonts (his "do them")
- `POST /api/contacts` (distress function, new route): states of 1-10 emails; `send_confirmation` re-sends AWS's confirm email to unconfirmed ones (newcontact limit 30/h/network; lookups 60/h/network). SOS Setup shows "Who will get my SOS email" after Save, with Check again and Send confirmation email.
- Lucide icons (lucide-react) replace emoji in home, bottom bar, Call/Text, Nearest help, Listen. Self-hosted Inter + Noto Sans Devanagari woff2 (latin and devanagari subsets only), precached; precache now ~690 KiB.
- GitHub description and topics: the GitHub proxy refused ("Repository settings writes are not permitted through this proxy"), so he sets them himself in the repo's About settings. Noticed the repo is already public (private: false).

### 2026-12-20 00:45 IST: design v2 reverted, Apple-style refinement instead
- He preferred the earlier look: c76f456 reverted (6b35ffc). New Apple HIG-based layer at the end of styles.css (grouped grey page, white groups, white large-title nav bar, iOS segmented control and tab bar, increased-contrast system colours, -apple-system then Inter). Original 🆘 restored on home path, tab bar, walkthrough. Images: project files snowhelp-phase7/apple-*.png.

### 2026-12-20 01:30 IST: starting point and real drive time (his ask)
- 20 Dec: design back to the 0e0aec0 look (owner's choice). Home keeps the three paths and adds: Your destination (saved verdict), Official bulletin (DGRE avalanche bulletin + SACHET weather warnings from new GET /api/overview), All districts with verdict chips, Before you go checklist (ticks saved on the phone, `snowhelp:checklist`), quick links. Bottom bar now shows on home too, Home highlighted.
- 20 Dec ~2:30 AM: design back to the audit-stage look (e7a6bcc palette). Home no longer shows the three path cards (bottom bar navigates); it is a dashboard: trip/SOS banner, destination verdict + tiles + calculated sunrise/sunset (frontend/src/lib/sun.ts), official bulletin, emergency help for the destination state, checklist, all districts.
- 20 Dec ~3 AM: full screen sweep at 360 px with live API data. Fixed: road/avalanche badges lost colour (later .chip rule), SOS status badge squeezed the title off screen, numbers list and trip form wider than the screen, detail rows. Smaller type on phones (15-15.5px root), slimmer emergency bar and header. Live API check: every endpoint answers; /api/overview 404 until the backend is redeployed.
- 20 Dec ~3:30 AM: district chooser is one styled box (DistrictPicker, used on home and Plan). SOS step (a) has "Add an email now" (POST /api/distress/{id}/contacts) and the SOS has "Cancel SOS" with a confirm step (POST /api/distress/{id}/cancel emails contacts). Both need the per-SOS x-sos-key header; offline cancels are remembered and sent when signal returns. Unknown headline now leads with the avalanche level and says to check with local police.
- 20 Dec ~4 AM: Conditions summary (Calm/Take care/Risky) beside the verdict; home tool map grouped Before you go / On the road / If you're stuck (opens the right Plan row); 18 FAQs with sources at the end of home; Cancel SOS moved to the top of the SOS screen; best time to leave is daylight-only and at most 3 h; laptop layout (full-width bars, nav at top, two columns on home and Plan), wider tablet column; smaller headings, 48px emergency bar.
- New `geo` Lambda (13th): GET /api/places (Places Geocode, IND) and GET /api/route (Routes CalculateRoutes, Car, DepartNow). IAM geo-routes:CalculateRoutes, geo-places:Geocode on provider/default. Rate limit 120/h/network.
- TripPlanner: Starting from (Use my location, or search a town), drive time card ("About 8 h 32 min · 427 km by road"), drive time feeds the planner (rounded to 15 min, manual override kept), "Best time to leave" card = earliest run of best verdict + confidence (says weather and daylight only when roads are unknown).
- Not seen live yet: Routes and Geocode only run on AWS; check after deploy.

- 2026-12-20 ~04:00 IST, second outside review: the official DGRE avalanche bulletin now drives the verdict when there's no official road report (caution; R1 still closes at Red/Black); no data at all shows "Check locally" (dark blue, not grey). Cancel SOS is a blocking dialog (backdrop/Escape = keep it on) with an "SOS cancelled" message; "Send now without waiting for GPS" after 5 s; layer b says "Not needed"; best-time end shows its day; scroll resets on tab change; AWS page keeps the bottom bar and explains the Sydney region (account only allows Sydney; not migrated on the last day); Nearest help names its district; Plan has "Open all"; Polly labelled; SOS "What happens when I tap it?" preview; tool map links phone-to-phone and spot words; one-line header on phones; checklist collapsed; walkthrough waits for data.
- 2026-12-20 ~16:30 IST: verdict box colour follows the official avalanche level (pale yellow L1, yellow L2, orange L3, red closed) with an alert line; live road check: ingest calls Amazon Location Routes with LegAdditionalFeatures Incidents for one main road per district (src/sources/roadIncidents.ts, record incidents#current, 3 h TTL), shown as "Live road check" on the verdict card; a RoadClosure incident closes the verdict (R2c). Untested live until deployed.
- 2026-12-20 ~16:50 IST: verdict words in the app now match the colour (Low risk / Be careful / High risk / Danger / Check locally / Go), with matched advice; spoken verdict (Polly) uses the same words; planner says DO NOT GO / CHECK LOCALLY; demo road chip 'Take care'; conditions 'Some risk'.
- 2026-12-20 ~17:00 IST, his 12 final-day fixes: planner best time daylight-only, never check-locally, 'No clearly safe time' message, reasons + dark per slot, plan.best; DGRE carry-over 72 h labelled assumed (status, home, planner); demo roads behind 'Show demo scenario'; Cancel SOS message by confirmed contacts (cancel returns contacts/emailed); footnote and legend wording; Low risk green; national fuel helpline label; home header note on road data; AWS page live traffic, doc links, no-generative-AI line; timeline buttons aria-hidden, #root inert behind Cancel SOS (dialog portalled); Try GPS again; cold-risk falls back to the district forecast; alert label nowrap.
- 2026-12-20 ~17:45 IST, his 8 pre-video fixes: home verdict word on one line + alert chip; demo wording replaced by 'No official road report exists…' outside Show demo scenario (backend + frontend rewrite for older text); times shown in IST everywhere (live check said 11:18 AM = UTC); bulletin sentence 'DGRE usually issues a new bulletin each day…'; cancel question by contacts; start-trip email check in the browser; night hatching + best-time bar on the departure strip (strip cells were 48px tall in a 34px strip, hiding the bar); 'Built on official and satellite data' card on home; NASA and IMD rows open on Plan; README Data sources table + docs/screenshots.
