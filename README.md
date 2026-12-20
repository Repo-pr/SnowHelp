# SnowHelp

**Winter safety for India's hill roads: is it safe to go today, when should I leave, and what do I do if I get stuck with no signal?**

By **Team Nexora**: Priyanshu Raj and Aman Raj.

> **SnowHelp is not a replacement for emergency services. In an emergency call 112.**

**Live app:** https://main.d1mgdn23xn0huf.amplifyapp.com · **Demo video:** https://youtu.be/vA_I5bdOyjk · **Writeup:** [`docs/WRITEUP.md`](docs/WRITEUP.md)

[Try it in 2 minutes](#try-it-in-2-minutes) · [Built on AWS](#built-on-aws) · [Data sources](#data-sources) · [Feature status](#feature-status) · [Limits](#limits-and-honest-caveats)

| Verdict from official data | When should I leave? |
|---|---|
| ![Verdict on a phone](docs/screenshots/home-verdict-phone.png) | ![Departure planner with night shading](docs/screenshots/departure-planner.png) |

## The problem

On 24 December 2024, about 1,500 vehicles got stuck in snow near the Atal Tunnel on the Manali–Leh highway, and police rescued 8,000 tourists overnight ([The Tribune](https://www.tribuneindia.com/news/himachal/massive-rescue-operation-saves-8000-tourists-stranded-in-kullu-after-snowfall)). It happens every winter across Himachal, Uttarakhand, Jammu and Kashmir, Ladakh and Sikkim.

The warnings that could help already exist. DGRE (part of DRDO) issues an avalanche bulletin every day, and NDMA's SACHET system carries official alerts. But they sit in PDFs and feeds that travellers never see. Once people are stuck there's often no signal, and the dangers are cold and carbon monoxide from running the engine in a closed car.

## Try it in 2 minutes

1. Open the [live app](https://main.d1mgdn23xn0huf.amplifyapp.com) on a phone or laptop and skip the short walkthrough.
2. **Home:** pick **Ganderbal** or **Leh**. The verdict box shows the official DGRE avalanche level in colour, with the bulletin's date. Scroll to **Built on official and satellite data** to see every source and when it last updated.
3. **Plan my trip:** search a starting town to get the real drive time, then slide **When should I leave?** to see night hours shaded and the best daylight window. Tap **Open all** to see the weather warnings, the NASA snow picture and nearest help.
4. **I'm stranded:** tap **What happens when I tap it?** to see every step of the SOS without sending one. Then try **Stay safe** for the carbon monoxide safety timer and the fuel calculator, which work offline.
5. **Footer → How this runs on AWS:** a live Lambda call shows its request id, region and DynamoDB timing.

## What makes it different

- **It never guesses.** India has no live road-closure feed, so SnowHelp never says a road is open. Its verdict comes only from official avalanche levels and reported traffic closures, and it says plainly when it doesn't know ("Check locally").
- **It still works when the signal doesn't.** The app runs offline once opened. The SOS tries email, an SMS you send, a QR code that another phone can pass on, an offline queue and a light and sound beacon, and it tells you honestly what got through.
- **It plans around daylight.** It only suggests leaving when you'll arrive before dark, using the real drive time from where you start.
- **It speaks Hindi.** The emergency screens are in English and Hindi, and Amazon Polly reads the verdict aloud.

## Who it is for

Tourists, taxi drivers, truckers and families on winter hill roads in eight districts: Lahaul-Spiti and Shimla (Himachal Pradesh), Uttarkashi and Chamoli (Uttarakhand), Ganderbal (Jammu & Kashmir), Leh (Ladakh), and Mangan and Gangtok (Sikkim). Most of them have a phone, patchy signal, and no time to read a PDF bulletin.

- **Before you go:** a verdict for the district (Low risk, Be careful, High risk, Danger or Check locally) from the official DGRE avalanche bulletin and live traffic, the real drive time from where you start, and the best daylight window to leave.
- **On the road:** a trip timer (dead man's switch). If you don't check in by your arrival time, your contacts get an email with your last known location.
- **If you're stuck:** an SOS screen that tries every way out (email, an SMS you send, a QR code another phone can relay, an offline queue, a light and sound beacon), plus offline survival tools: carbon monoxide safety timer, fuel and cold-risk calculators, and a guide in English and Hindi.

## Built on AWS

SnowHelp is built for Winter Hacks (WeMakeDevs x AWS, 17–20 Dec 2026), and **every part of it that runs on a server runs on AWS**: the API, the data jobs, the alerts, the maps, the voice and the hosting. The whole backend is **one AWS SAM template** ([`backend/template.yaml`](backend/template.yaml)), deployed with `sam deploy`.

**At a glance:** 12 AWS services · 13 Lambda functions · 4 DynamoDB tables · 3 EventBridge schedules · 1 SNS topic · 13 CloudWatch log groups · one least-privilege IAM role per function · region ap-southeast-2 (Sydney).

```mermaid
flowchart LR
  phone(["Traveller's phone<br/>SnowHelp PWA"])
  inbox(["Contacts' email"])
  subgraph AWS["AWS (ap-southeast-2)"]
    amp["Amplify Hosting<br/>the app"]
    api["API Gateway<br/>HTTP API"]
    fn["Lambda x13<br/>Node 22, arm64"]
    db[("DynamoDB x4")]
    eb["EventBridge<br/>1 h · 5 min · 15 min"]
    sns["SNS<br/>email alerts"]
    loc["Location Service<br/>maps · places · routes · traffic"]
    polly["Polly<br/>Hindi voice"]
    cw["CloudWatch Logs"]
  end
  data["Official data<br/>DGRE · NDMA SACHET · IMD · Open-Meteo"]
  phone --> amp
  phone --> api --> fn
  fn --> db
  fn --> loc
  fn --> polly
  fn --> sns --> inbox
  eb --> fn
  fn --> cw
  fn -->|every hour| data
  phone -->|map tiles| loc
```

### Every AWS service and what it does

| AWS service | What it does in SnowHelp | Feature it powers |
|---|---|---|
| **AWS Lambda** (13 functions, Node.js 22, arm64 Graviton) | All server logic: verdicts, departure planning, trips, SOS, data ingest, alerts, read aloud | Everything online |
| **Amazon API Gateway** (HTTP API) | One API for every `/api/*` route, CORS limited to the app, throttled at 10 requests a second | Everything online |
| **Amazon DynamoDB** (4 on-demand tables, TTL) | District status (avalanche levels, forecasts, traffic incidents), trips, SOS messages, crowd reports and rate limits. Old items delete themselves | Verdict, trips, SOS, reports |
| **Amazon EventBridge** (3 schedules) | Runs `ingest` every hour, `checkTrips` every 5 minutes, `checkWatches` every 15 minutes | Fresh data, dead man's switch, route alerts |
| **Amazon SNS** (email topic with filter policies) | Sends the overdue-trip alert, the SOS email and route alerts. Each contact only gets their own messages | Dead man's switch, SOS, route alerts |
| **Amazon Location Service: Maps** | Map tiles with India's official borders | Trip map, live tracking, SOS position |
| **Amazon Location Service: Places** | Nearest hospitals, police and fuel within 60 km, stored for offline use; town search for your starting point | Nearest help, "Where are you starting from?" |
| **Amazon Location Service: Routes** | Real drive time and distance from your start; hourly live traffic incidents on each district's main road | "When should I leave?", live road check, Danger on a reported closure |
| **Amazon Polly** (neural voice Kajal) | Reads the verdict and survival guide aloud in Hindi and English | Read aloud |
| **Amazon CloudWatch Logs** | One log group per function, 14 days; every request findable by its Lambda request id | Debugging, live proof |
| **AWS Amplify Hosting** | Serves the PWA over HTTPS | The app itself |
| **AWS IAM, CloudFormation (SAM), S3** | One role per function with only the calls it needs; the stack is created and updated from one template; SAM's bucket holds the code during deploys | Security and deployment |

### AWS in each step of a trip

1. **Before you go:** EventBridge runs `ingest` every hour. It reads DGRE and NDMA SACHET, asks Amazon Location Routes for traffic incidents, and writes to DynamoDB. When you open a district, API Gateway calls `getStatus`, which reads DynamoDB and returns the verdict. `departure` and `geo` use Location Routes for your drive time. `speak` uses Polly to read the verdict in Hindi.
2. **On the road:** `trips` saves your trip in DynamoDB and subscribes your contacts to SNS. Every 5 minutes, EventBridge runs `checkTrips`. If you miss your check-in, it sends the alert through SNS, exactly once.
3. **Stranded:** `distress` stores your SOS once in DynamoDB, even if your phone retries it, and emails your contacts through SNS. A passer-by who scans your QR code reaches the same Lambda.

### See it for yourself

- **In the app:** scroll to the footer and tap **How this runs on AWS**. A live Lambda call shows the region, the Lambda and API Gateway request ids, cold or warm start, and how long the DynamoDB read took. You can search that request id in CloudWatch Logs.
- **In the code:** every resource is in [`backend/template.yaml`](backend/template.yaml).
- **In detail:** [`docs/AWS_USAGE.md`](docs/AWS_USAGE.md) lists every function, table and permission, and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) has the full diagram.

**Why it's built this way:** serverless and on-demand, so it costs nothing while nobody uses it. arm64 Lambda is cheaper per millisecond. TTL keeps the tables small. This AWS account only allows Sydney; Mumbai would be faster for users, and because it's one template, moving is a redeploy. One small piece runs outside AWS: drdo.gov.in only answers computers in India, so a free relay in Mumbai fetches DGRE's PDF unchanged (`relay/`).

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

| Official data card (home) | Home on a laptop |
|---|---|
| ![Official data card](docs/screenshots/official-data-card.png) | ![Home on a laptop](docs/screenshots/home-laptop.png) |

## Feature status

Status on 20 Dec 2026. **Built** means it runs on the live backend and the team has used it on a real phone. **Experimental** means it works but has clear limits. **Not built** is listed so nobody assumes it exists. The full phone test is [`docs/E2E_TEST_PLAN.md`](docs/E2E_TEST_PLAN.md).

| Feature | Status | Notes |
|---|---|---|
| District verdict (Low risk, Be careful, High risk, Danger, Check locally) | Built | Set by the official DGRE avalanche level, and by a closure that live traffic reports on the district's main road. A bulletin is carried over up to 72 h, labelled. No data at all gives Check locally |
| Home: official bulletin, "Built on official and satellite data", all districts, FAQs | Built | Each district shows the bulletin it really uses, with its date |
| Live road check (Amazon Location traffic incidents) | Built | Hourly. "No closure reported" is never shown as "road open" |
| "When should I leave?": drive time from your start, best daylight window, night shading | Built | Open-Meteo snow timing; drive time from Amazon Location Routes |
| Official weather warnings (IMD and state, via NDMA SACHET) | Built | Shown beside the verdict, never changes it |
| Snow from space (NASA GIBS) | Built | Fetched by the phone straight from NASA |
| Nearest help (Amazon Location Places) | Built | Hospitals, police, fuel within 60 km; saved for offline use |
| Read aloud in English and Hindi (Amazon Polly) | Built | Verdict and survival guide |
| Dead-zone warning | Built | TRAI drive-test figures where published |
| Dead man's switch (trip check-in with email alert) | Built | Email only. `?test=1` gives a 1-minute wait; the checker runs every 5 minutes, so the email can take up to 5 minutes more |
| SOS: email, SMS text, QR relay, offline queue, add an email, cancel by mistake | Built | Says "Received · nobody emailed" when no contact has confirmed. The SMS step only opens your SMS app. Nothing calls 112 by itself |
| SOS beacon (screen, flashlight, sound) | Built | Flashlight depends on the phone |
| Survival tools: CO safety timer (a reminder, not a gas detector), fuel, cold risk, avalanche timer, guide in Hindi | Built | Work offline |
| Emergency numbers and spot words | Built | Work offline |
| Route alerts by email | Built | Email only; SMS is blocked on this AWS account |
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

## Engineering quality

- **281 automated tests** (175 backend, 106 frontend) cover the verdict rules, bulletin parsing, the departure planner, the SOS steps and the survival maths.
- **Accessibility:** an automated axe scan of the main screens finds no issues; text stays readable at 360 px, and motion stops when the phone asks for less.
- **Security and privacy:** one least-privilege IAM role per Lambda, CORS limited to the app, API throttling and per-person rate limits, no secrets in the repo. Trips and SOS messages delete themselves after a year and crowd reports after 7 days ([`docs/PRIVACY.md`](docs/PRIVACY.md)).
- **Honest by design:** demo data is labelled in the API and the app, carried-over bulletins show their date, and "no closure reported" is never shown as "road open".

## What's next

1. **Verified road status:** a sign-in dashboard where district officials or the police publish road openings, the one thing no feed provides today.
2. **Mumbai region:** move the stack to ap-south-1 for faster answers in India (one SAM template, so it's a redeploy).
3. **SMS alerts** once SMS sending is allowed on the AWS account, for contacts without email.
4. **More districts** (Kullu, Kinnaur, Kargil, Tawang) and a professional review of the Hindi text.

## Team Nexora

- **Priyanshu Raj** conceived SnowHelp and owns the product: the problem, the research into official data, the product design and the serverless AWS architecture. He led the build of the backend and data pipeline, made the decisions, ran the deploys and tested it on real phones.
- **Aman Raj** worked on the frontend and usability: reviewing the screens on small phones, checking the English and Hindi wording on the emergency screens, and testing the SOS, trip-timer and offline flows.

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

Built by Team Nexora with help from Claude by Anthropic (Claude Code and Claude Duet).
