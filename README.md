# SnowHelp

A winter safety web app for people driving hill roads in India: is it safe to go today, when should I leave, and what do I do if I get stuck with no signal?

> **SnowHelp is not a replacement for emergency services. In an emergency call 112.**

- **Live app:** https://main.d1mgdn23xn0huf.amplifyapp.com
- **Demo video:** _add the YouTube link here_
- **Writeup:** [`docs/WRITEUP.md`](docs/WRITEUP.md)

## Who it is for

Tourists, taxi drivers, truckers and families on winter hill roads in eight districts: Lahaul-Spiti and Shimla (Himachal Pradesh), Uttarkashi and Chamoli (Uttarakhand), Ganderbal (Jammu & Kashmir), Leh (Ladakh), and Mangan and Gangtok (Sikkim). Most of them have a phone, patchy signal, and no time to read a PDF bulletin.

- **Before you go:** a verdict for the district (Low risk, Be careful, High risk, Danger or Check locally) from the official DGRE avalanche bulletin and live traffic, the real drive time from where you start, and the best daylight window to leave.
- **On the road:** a trip timer (dead man's switch). If you don't check in by your arrival time, your contacts get an email with your last known location.
- **If you're stuck:** an SOS screen that tries every way out (email, an SMS you send, a QR code another phone can relay, an offline queue, a light and sound beacon), plus offline survival tools: carbon monoxide safety timer, fuel and cold-risk calculators, and a guide in English and Hindi.

Built for Winter Hacks (WeMakeDevs x AWS, 17–20 Dec 2026) on AWS Lambda, API Gateway, DynamoDB, EventBridge, SNS, Amazon Location Service (maps, places, routes and traffic), Amazon Polly, CloudWatch and Amplify Hosting, all in one SAM template. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/AWS_USAGE.md`](docs/AWS_USAGE.md). In the app, **How this runs on AWS** shows live proof from the running Lambda.

## Data sources

India has **no live, machine-readable feed of road closures** for hill districts. So SnowHelp never guesses whether a road is open. Instead it reads official avalanche bulletins, official weather warnings, satellite snow cover and live traffic, and tells you to check the road with the local police.

| Source | What it provides | How SnowHelp uses it | Update frequency | Link |
|---|---|---|---|---|
| DGRE (DRDO) avalanche bulletin, via NDMA SACHET and DGRE's own PDF | Avalanche danger level (1 to 5) and the height above which it applies, per district | Sets the verdict colour and word: Low risk, Be careful, High risk, Danger (Red/Black). Carried over up to 72 h if no new bulletin arrives, labelled as assumed | Daily (read every hour). drdo.gov.in only answers computers in India, so the PDF is read through a small relay in Mumbai (`relay/`) | [sachet.ndma.gov.in](https://sachet.ndma.gov.in/), [drdo.gov.in](https://drdo.gov.in/) |
| IMD weather warnings via NDMA SACHET | Official weather warnings from IMD and state disaster authorities | Shown on Plan my trip with sender, severity and end time; a warning never changes the verdict | As issued (read every hour) | [sachet.ndma.gov.in](https://sachet.ndma.gov.in/) |
| NASA GIBS satellite imagery | Daily satellite pictures (MODIS, VIIRS) and a snow-cover view | "Snow from space" picture around each district, fetched by the phone straight from NASA | Daily | [earthdata.nasa.gov/gibs](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) |
| Open-Meteo forecast | Hourly snow, temperature, wind and pressure | Snow timing for "When should I leave?", the storm (pressure-drop) warning, the cold-risk calculator | Every hour | [open-meteo.com](https://open-meteo.com/) |
| Amazon Location Service (HERE) | Live traffic incidents on routes; places; route times | Live road check on each district's main road (a reported closure gives Danger), nearest hospitals, police and fuel, drive time | Traffic hourly; places weekly | [aws.amazon.com/location](https://aws.amazon.com/location/) |
| TRAI drive tests | Measured mobile signal along highways | "Where you may lose signal" for districts TRAI has tested; none shown where TRAI has no test | As published | [trai.gov.in](https://trai.gov.in/) |

The app shows the same list on the home screen ("Built on official and satellite data"), with when each source was last updated.

### Screenshots

| Official data card (home) | Verdict (phone) | When should I leave? |
|---|---|---|
| ![Official data card](docs/screenshots/official-data-card.png) | ![Verdict on a phone](docs/screenshots/home-verdict-phone.png) | ![Departure planner with night shading](docs/screenshots/departure-planner.png) |

![Home on a laptop](docs/screenshots/home-laptop.png)

## Feature status

Honest status on 20 Dec 2026. **Seen working on a phone** means the owner used it on a real phone against the live backend on 19 or 20 Dec. **Built, not yet confirmed** means it passes automated tests and runs on the live backend, but nobody has run the phone test for it since the latest deploy ([`docs/E2E_TEST_PLAN.md`](docs/E2E_TEST_PLAN.md)).

| Feature | Status | Notes |
|---|---|---|
| District verdict (Low risk, Be careful, High risk, Danger, Check locally) | Seen working on a phone | Set by the official DGRE avalanche level, and by a closure that live traffic reports on the district's main road. A bulletin is carried over up to 72 h, labelled. No data at all gives Check locally |
| Home: official bulletin, "Built on official and satellite data", all districts, FAQs | Seen working on a phone | Each district shows the bulletin it really uses, with its date |
| Live road check (Amazon Location traffic incidents) | Built, not yet confirmed | Hourly. "No closure reported" is never shown as "road open" |
| "When should I leave?": drive time from your start, best daylight window, night shading | Seen working on a phone | Open-Meteo snow timing; drive time from Amazon Location Routes |
| Official weather warnings (IMD and state, via NDMA SACHET) | Seen working on a phone | Shown beside the verdict, never changes it |
| Snow from space (NASA GIBS) | Seen working on a phone | Fetched by the phone straight from NASA |
| Nearest help (Amazon Location Places) | Built, not yet confirmed | Hospitals, police, fuel within 60 km; saved for offline use |
| Read aloud in English and Hindi (Amazon Polly) | Built, not yet confirmed | Verdict and survival guide |
| Dead-zone warning | Built, not yet confirmed | TRAI drive-test figures where published |
| Dead man's switch (trip check-in with email alert) | Built, not yet confirmed | Email only. `?test=1` gives a 1-minute wait; the checker runs every 5 minutes, so the email can take up to 5 minutes more |
| SOS: email, SMS text, QR relay, offline queue, add an email, cancel by mistake | Built, not yet confirmed | Says "Received · nobody emailed" when no contact has confirmed. The SMS step only opens your SMS app. Nothing calls 112 by itself |
| SOS beacon (screen, flashlight, sound) | Built, not yet confirmed | Flashlight depends on the phone |
| Survival tools: CO safety timer (a reminder, not a gas detector), fuel, cold risk, avalanche timer, guide in Hindi | Built, not yet confirmed | Work offline |
| Emergency numbers and spot words | Built, not yet confirmed | Work offline |
| Route alerts by email | Built, not yet confirmed | Email only; SMS is blocked on this AWS account |
| Crowd reports | Experimental | Marked Unverified, never changes the verdict |
| Phone to phone over a hotspot (WebRTC) | Experimental | Needs one phone's hotspot |
| Bluetooth screen | Experimental | Shows what Chrome's Bluetooth can do; cannot send messages between phones |
| Real-time official road closures | Not built | No official feed exists; HP and UK closures appear only in press notes |
| Satellite messaging | Not built | A web page cannot use satellite messaging |
| Automatic SOS to authorities | Not built | Ruled out on purpose: the user always decides |
| Admin dashboard for verified road updates | Not built | Would need sign-in for authorised officials |

## Limits and honest caveats

- **No official road status.** India has no live feed of road closures, so SnowHelp never says a road is open. Demo road scenarios exist only behind "Show demo scenario" and never decide the verdict.
- **Bulletins can be late.** DGRE usually issues a new bulletin around 5:30 PM. Until it arrives for a district, the last level is carried over (up to 72 h) and labelled with its date.
- **Hosted in Sydney.** The AWS account only allows ap-southeast-2. Mumbai would be faster for users; it's one SAM template, so moving is a redeploy.
- **One small part runs outside AWS.** drdo.gov.in refuses connections from outside India, so a free Vercel function in Mumbai (`relay/`) fetches DGRE's page and PDF unchanged. It can only fetch DRDO pages.
- **Email only** for alerts and SOS; SMS sending is blocked on this AWS account. Contacts must confirm AWS's subscription email once.
- **Not a medical or rescue service.** The survival guide quotes official sources (CDC, NWS, NDMA) but isn't professional advice. The Hindi translation hasn't been reviewed by a professional translator.

What the app stores and for how long: [`docs/PRIVACY.md`](docs/PRIVACY.md). Demo video script: [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md). Submission checklist: [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md).

## Repo layout

| Folder | What's inside |
|--------|---------------|
| `frontend/` | React + Vite + TypeScript PWA |
| `backend/` | Lambda functions and the AWS SAM `template.yaml` |
| `docs/` | Writeup, design rules, API, architecture, AWS usage, verdict rules, sources, phone test plans, demo guide and checklist |
| `data/` | Seed and demo data files, clearly labelled |
| `relay/` | The small Mumbai relay (Vercel) that fetches DGRE's PDF, since drdo.gov.in only answers computers in India |

## Run locally

```powershell
cd backend; npm ci; npm test          # 175 tests
cd ..\frontend; npm ci; npm test      # 106 tests
copy .env.example .env.local           # VITE_API_URL = the live API, or your own
npm run dev                            # http://localhost:5173
```

## Deploy

Needs Node 22, the AWS CLI (signed in with `aws login`) and the AWS SAM CLI. No secrets live in the repo.

```powershell
cd backend; npm ci; npm test; npm run build; sam deploy --guided   # first time; later just: sam deploy
aws lambda invoke --function-name <IngestFunctionName output> out.json   # load data once
cd ..\frontend; npm ci
copy .env.example .env.production.local   # put the ApiUrl output (and the map key) in it
.\deploy.ps1                              # builds and publishes to Amplify Hosting (set $AppId in it to your own Amplify app)
```

See [`CONTEXT.md`](CONTEXT.md) for the full project briefing, [`docs/API.md`](docs/API.md) for the API contract and [`docs/PRE_DEMO_CHECKLIST.md`](docs/PRE_DEMO_CHECKLIST.md) for the checks before a demo. The hackathon writeup is [`docs/WRITEUP.md`](docs/WRITEUP.md).

## Licence

MIT. See [`LICENSE`](LICENSE).

## Credits

Official data: DGRE (DRDO) avalanche bulletins, NDMA SACHET alerts, IMD warnings, TRAI drive tests. Weather: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Satellite pictures: NASA GIBS. Maps, places, routes and traffic: Amazon Location Service, map data © HERE. Survival guide sources: CDC, US National Weather Service, NDMA. Spot words: EFF Large Wordlist (CC BY 3.0 US). Fonts: Inter and Noto Sans Devanagari (SIL Open Font License 1.1; licence files in `frontend/src/assets/fonts`). Libraries: React, Vite, vite-plugin-pwa, Workbox, MapLibre GL JS, Lucide icons, node-qrcode, unpdf (PDF.js), AWS SDK for JavaScript. Full list with licences and links: [`docs/SOURCES.md`](docs/SOURCES.md).

Built with help from Claude by Anthropic (Claude Code and Claude Duet).
