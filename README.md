# SnowHelp

A winter safety web app for people travelling hill roads in India. It covers eight districts: Lahaul-Spiti and Shimla (Himachal Pradesh), Uttarkashi and Chamoli (Uttarakhand), Ganderbal (Jammu & Kashmir), Leh (Ladakh), and Mangan (North Sikkim) and Gangtok (Sikkim).

> **SnowHelp is not a replacement for emergency services. In an emergency call 112.**

- **Prevention:** is the road open, risky or closed today, and will it still be open when I arrive?
- **Communication when stranded:** a layered fallback so a distress message gets out even without data signal.
- **Survival while waiting:** offline guidance and tools for carbon monoxide, hypothermia and frostbite.

Built for Winter Hacks (WeMakeDevs x AWS, 17–20 Dec 2026) on AWS Lambda, API Gateway, DynamoDB, EventBridge, SNS, Amazon Location Service (maps and places), Amazon Polly, CloudWatch and Amplify Hosting, all in one SAM template. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/AWS_USAGE.md`](docs/AWS_USAGE.md). In the app, the footer link **How this runs on AWS** shows live proof from the running Lambda.

## Data sources

India has **no live, machine-readable feed of road closures** for hill districts. So SnowHelp never guesses whether a road is open. Instead it reads official avalanche bulletins, official weather warnings, satellite snow cover and live traffic, and tells you to check the road with the local police.

| Source | What it provides | How SnowHelp uses it | Update frequency | Link |
|---|---|---|---|---|
| DGRE (DRDO) avalanche bulletin via NDMA SACHET | Avalanche danger level (1 to 5) and the height above which it applies, per district | Sets the verdict colour and word: Low risk, Be careful, High risk, Danger (Red/Black). Carried over up to 72 h if no new bulletin arrives, labelled as assumed | Daily (read every hour) | [sachet.ndma.gov.in](https://sachet.ndma.gov.in/) |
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

Honest status as of 19 Dec 2026. **Working** means confirmed on a real phone. **Built, not yet confirmed** means it passes automated tests and runs on the live backend, but nobody has checked it on a phone since the latest deploy. The phone test is [`docs/E2E_TEST_PLAN.md`](docs/E2E_TEST_PLAN.md).

| Feature | Status | Notes |
|---|---|---|
| Road verdict per district (Go / Caution / Closed / Unknown) | Built, not yet confirmed | Avalanche level from DGRE bulletins. Road status is **demo data** in all 8 districts, so it never decides the verdict: without an official road report the verdict is Unknown, unless DGRE's avalanche level closes the area |
| Weather forecast, storm check, "When should I leave?" | Built, not yet confirmed | Open-Meteo forecast |
| Official weather warnings (IMD and state, via NDMA SACHET) | Built, not yet confirmed | Shown beside the verdict, never changes it |
| Snow from space (NASA GIBS satellite picture) | Built, not yet confirmed | Fixed 19 Dec after it showed black |
| Nearest help (Amazon Location) | Built, not yet confirmed | Hospitals, police, fuel within 60 km; saved for offline use |
| Read aloud in English and Hindi (Amazon Polly) | Built, not yet confirmed | Verdict and survival guide; guide audio can be saved offline |
| Dead-zone warning | Built, not yet confirmed | TRAI drive-test figures where published |
| Dead man's switch (trip check-in with email alert) | Built, not yet confirmed | Email only; `?test=1` gives a 1-minute wait for testing |
| SOS: email, SMS text, QR relay, offline queue | Built, not yet confirmed | Setup checks which emails will really get the SOS and can send AWS's confirmation email. Shows "Received · nobody emailed" when no contact has confirmed; the SMS step only opens your SMS app. Nothing calls 112 by itself |
| SOS beacon (screen, flashlight, sound) | Built, not yet confirmed | Flashlight depends on the phone |
| Survival tools: CO safety timer (a reminder, not a gas detector), fuel, cold risk, avalanche timer, guide in Hindi | Built, not yet confirmed | Work offline |
| Emergency numbers and spot words | Built, not yet confirmed | Work offline |
| Home screen with three paths, official bulletin, all districts, checklist, walkthrough, Hindi on emergency screens | Built, not yet confirmed | Automated accessibility scan (axe) finds no issues |
| Route alerts by email | Built, not yet confirmed | Email only; SMS is blocked on this AWS account |
| Crowd reports | Experimental | Marked Unverified, never changes the verdict |
| Phone to phone over a hotspot (WebRTC) | Experimental | Needs one phone's hotspot; no internet needed after that |
| Bluetooth screen | Experimental | Shows what Chrome's Bluetooth can do; cannot send messages between phones |
| Real-time official road closures | Not built | No official feed exists; HP and UK closures appear only in press notes |
| Satellite messaging | Not built | A web page cannot use satellite messaging |
| Automatic SOS to authorities | Not built | Ruled out on purpose: the user always decides |
| Admin dashboard for verified road updates | Not built | Would let an authorised person publish official road status; needs sign-in |

What the app stores and for how long: [`docs/PRIVACY.md`](docs/PRIVACY.md). Writeup: [`docs/WRITEUP.md`](docs/WRITEUP.md). Demo video script: [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md).

## Repo layout

| Folder | What's inside |
|--------|---------------|
| `frontend/` | React + Vite + TypeScript PWA |
| `backend/` | Lambda functions and the AWS SAM `template.yaml` |
| `docs/` | Writeup, design rules, API, architecture, AWS usage, verdict rules, sources, phone test plans, demo guide and checklist |
| `data/` | Seed and demo data files, clearly labelled |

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

MIT. See [`LICENSE`](LICENSE). Third-party data and content are credited in `docs/SOURCES.md`.
