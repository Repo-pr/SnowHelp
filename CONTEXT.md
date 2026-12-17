# SnowHelp — Project Context

> Living briefing for anyone (human or AI) working on this repo. Kept at the repo root and updated as we go.
> Last updated: 2026-12-17 (Phase 1 started)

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
- **No credit or debit card.** Only services that need no card. About $80–90 of AWS credits. Region **ap-south-1 (Mumbai)**.
- Keep costs tiny: Lambda, DynamoDB on-demand, HTTP API, EventBridge schedules no more often than every 15 minutes (the trip checker runs every 5). **Set an AWS Budgets alert at $20.**
- **Never invent data.** If an official source is unavailable, the verdict is `unknown` and `coverage.note` says why. Hand-entered demo data is labelled "demo data" in the JSON and in the UI.
- **Safety honesty.** Not a replacement for emergency services. Always show "In an emergency call 112". Never auto-call or auto-message; the user always taps to send. Never claim a browser can do satellite messaging.
- **GitHub** (account `Repo-pr`, repo `Repo-pr/SnowHelp`, private until submission): nothing is created, pushed, changed or deleted without the owner's explicit go-ahead. No secrets, keys or AWS credentials in the repo.
- **Scope discipline.** All 22 features stay in the plan, but we build in priority order and never leave the core broken to start an extra feature.

## Tech stack

- **Frontend:** React + Vite + TypeScript, PWA (service worker, manifest, offline cache), hosted on AWS Amplify Hosting.
- **Backend:** AWS Lambda (Node.js 22, TypeScript; see decisions log), API Gateway HTTP API, DynamoDB on-demand, EventBridge schedules, SNS alerts, optional Amazon Bedrock for plain-language bulletin summaries. Infrastructure as code with AWS SAM (`backend/template.yaml`).
- **Data sources:** DGRE avalanche bulletins (via NDMA/DGRE), district daily road status reports, IMD forecasts, Open-Meteo (free, no key), optional NASA GIBS snow-cover tiles. Ingestion uses pluggable **source adapters**, and every record stores its source name and timestamp.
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

**Tier 3, stretch:** 7 BLE mesh (Chrome Android, foreground only) · 8 WebRTC local P2P · 14 Route subscription + SNS alerts · 15 Crowd reports (unverified, labelled)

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
- Step 2: SAM template (HTTP API, getStatus Lambda, DistrictStatus table). *(done; placeholder handler always answers `unknown`)*
- Step 3: source adapters. *(next)*
- Steps 3–8: source adapters, verdict engine + tests, 6 seeded districts, backend deploy, PWA frontend, Amplify deploy.

## Decisions log

- 2026-12-17: MIT licence for our own code (owner may change before submission).
- 2026-12-17: Lambda runtime is **Node.js 22** (`nodejs22.x`), not 20. Node 20 reached end of life in April 2026 and AWS is retiring it in Lambda; 22 is current and matches the dev laptop. Code is unchanged either way.
- 2026-12-17: Lambdas run on arm64 (Graviton, cheaper). HTTP API throttled to 10 req/s (burst 20) as a cost guard. Log retention 14 days.
- 2026-12-17: DynamoDB key design: partition `district` (slug), sort `record` (`meta`, `avalanche#<date>`, `roads#<date>`, ...).
