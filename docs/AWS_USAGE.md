# How SnowHelp uses AWS

All of SnowHelp's backend and hosting run on AWS, in **ap-southeast-2 (Sydney)**. The backend is one AWS SAM template, [`backend/template.yaml`](../backend/template.yaml), so every resource below is created, updated and deleted together with `sam deploy`. Diagram: [ARCHITECTURE.md](ARCHITECTURE.md).

Live proof: open the app, scroll to the footer and tap **How this runs on AWS** (or add `#aws` to the address). It calls `GET /api/aws`, which runs a Lambda function that reads DynamoDB and returns the region, the Lambda and API Gateway request ids, the runtime, whether it was a cold start and how long the read took.

## Services, what they do here, and the features they power

| AWS service | What it does in SnowHelp | Features it powers |
|---|---|---|
| **AWS Amplify Hosting** | Serves the React PWA over HTTPS from `main.d1mgdn23xn0huf.amplifyapp.com`. Deployed by `frontend/deploy.ps1` (zip upload, no Git connection needed). | Everything in the app; the offline cache and the SOS relay page are served from here |
| **Amazon API Gateway (HTTP API)** | One API for every `/api/*` route. CORS allows only the SnowHelp site and local dev. A default throttle (10 requests a second, bursts of 20) caps cost if a client misbehaves. | All online features |
| **AWS Lambda** (13 functions, Node.js 22, arm64 Graviton, 256 MB) | All server logic. Each function is bundled with esbuild and has its own least-privilege IAM role. | See the function table below |
| **Amazon DynamoDB** (4 tables, on-demand, TTL on all) | Stores every piece of data. TTL deletes old records by itself, so nothing piles up. | Verdicts, trips, SOS, crowd reports, route alerts, rate limits |
| **Amazon EventBridge** (3 schedule rules) | Runs the background jobs: ingest every hour, trip checks every 5 minutes, route alerts every 15 minutes. | Feature 1 (fresh data), 3 (dead man's switch), 14 (route alerts) |
| **Amazon SNS** (topic `snowhelp-trip-alerts`, email) | Sends every email. Each contact subscribes once, with a filter policy, so a message reaches only the person it is for. SMS is not used: this AWS organisation denies SMS. | Feature 3 (overdue alerts and all-clear), the I'm stranded SOS email (with 4 and 6), 14 (verdict changed) |
| **Amazon Location Service** (Maps, API key) | Map tiles in the app, with India's official borders (`political-view=IND`). The browser key can only fetch tiles, and only from the SnowHelp site. | Live tracking page and trip map (feature 3), SOS position |
| **Amazon Location Service** (Places, SearchNearby) | Once a week per district, `ingest` asks for hospitals, police stations and fuel within 60 km of the district's forecast point (`IntendedUse: Storage`, since we keep the results). They go to the phone inside `/api/status`, so they are there with no signal. | Nearest help card (Plan my trip; I'm stranded → Numbers) |
| **Amazon Location Service** (Routes CalculateRoutes, Places Geocode) | In When should I leave?, the `geo` function finds a starting town by name (Geocode, India only) and works out the car route time and distance from the start to the district's forecast point (CalculateRoutes). Nothing is stored. |
| **Amazon Location Service** (Routes CalculateRoutes, live traffic incidents) | Every hour, `ingest` asks for the route along one main road per district with `LegAdditionalFeatures: Incidents` (HERE traffic data) and keeps the incidents for 3 hours. A reported `RoadClosure` closes the verdict; no closure is shown as "no closure reported", labelled as live traffic data, not an official report. | Live road check on the verdict card; Danger verdict on a reported closure |
| **Amazon Polly** (neural voice Kajal, Hindi and Indian English) | `speak` reads the district's verdict or a survival guide topic aloud and returns MP3. Only those fixed texts can be spoken. Guide audio is cached on the phone after first play, or all at once with "Save the spoken guide for offline". | Read aloud (verdict, survival guide) |
| **Amazon CloudWatch Logs** | One log group per function, kept 14 days. Every request is findable by its Lambda request id. | Debugging and the demo's live proof |
| **AWS IAM** | One role per function, allowing only the exact calls it makes on the exact table or topic (for example `getStatus` may only `Query`). | Security |
| **AWS CloudFormation, via AWS SAM** | Creates and updates the whole stack (`snowhelp`) from one template; SAM bundles the TypeScript with esbuild. Feature switches are stack parameters. | Deployment, feature flags |
| **Amazon S3** (SAM's managed bucket) | Holds the built function code during `sam deploy`. Not used by the app at run time. | Deployment |

## Lambda functions

| Function | Trigger | Reads and writes | Feature |
|---|---|---|---|
| `getStatus` | `GET /api/status` | Query `DistrictStatus`, `Community` | 1 verdict (avalanche, roads, weather), 19 storm warning, 15 reports in status |
| `departure` | `GET /api/departure` | Query `DistrictStatus` | 2 departure window |
| `listDistricts` | `GET /api/districts` | none (bundled list) | district picker |
| `trips` | `POST /api/trips`, `GET /api/trips/{id}`, check-in, safe, `GET /api/track/{id}` | `Trips`; SNS subscribe and publish; rate limit in `Community` | 3 dead man's switch, live tracking |
| `checkTrips` | EventBridge, every 5 minutes | `Trips` (index `by-status-deadline`); SNS publish | 3 overdue alert, sent exactly once |
| `distress` | `POST /api/distress`, `GET /api/distress/{id}` | `Distress`, `Trips`; SNS; rate limit in `Community` | I'm stranded SOS, 4 Background Sync retry, 6 QR relay |
| `ingest` | EventBridge, every hour | Writes `DistrictStatus`; reads NDMA SACHET (avalanche and weather warnings), DGRE, Open-Meteo; Amazon Location Places weekly | 1 and 19 data, weather warnings, nearest help |
| `reports` | `GET` and `POST /api/reports` | `Community` | 15 crowd reports |
| `watch` | `POST /api/watch`, stop link | `Community`; SNS subscribe | 14 route alerts |
| `checkWatches` | EventBridge, every 15 minutes | `DistrictStatus`, `Community`; SNS publish | 14 route alerts |
| `awsInfo` | `GET /api/aws` | GetItem `DistrictStatus` | "How this runs on AWS" page |
| `speak` | `GET /api/speak` | Query `DistrictStatus`; Polly `SynthesizeSpeech` | Read aloud |

## DynamoDB tables

| Table | Keys | What is in it | Kept for |
|---|---|---|---|
| `snowhelp-DistrictStatus` | `district`, `record` | Avalanche level per bulletin, road reports (demo data labelled), latest forecast | 30 days past validity; latest forecast replaced hourly |
| `snowhelp-Trips` | `tripId`; index `by-status-deadline` | Trips, contacts, last location, alert state | 1 year after the deadline (TTL) |
| `snowhelp-Distress` | `id` | Each SOS, stored once even if sent many times | 1 year (TTL) |
| `snowhelp-Community` | `pk`, `sk` | Crowd reports (7 days), route alert subscriptions and last verdict, rate-limit counters (2 hours) | TTL per item |

## Why these choices

- **Serverless and on-demand everywhere**: nothing runs or costs money while nobody uses it, which suits a hackathon budget of AWS credits. arm64 Lambda is cheaper per millisecond than x86.
- **No card-only services**: everything here works on the credits this account has.
- **One region**: this account allows only Sydney. Data sources in India are read over the internet; the DGRE site refuses connections from outside India, so DGRE alerts come through NDMA SACHET instead (see [SOURCES.md](SOURCES.md)).
- **Email, not SMS**: the AWS organisation denies SMS. The app's own `sms:` button covers texts, and the user always taps to send.
