# SnowHelp backend

AWS SAM app in **ap-southeast-2 (Sydney)**: an API Gateway HTTP API, 3 Lambda functions (Node.js 22, TypeScript, arm64), 1 DynamoDB table (on-demand) and an hourly EventBridge schedule.

```
HTTP API ── GET /api/status    ──► getStatus      ──(Query)──► DynamoDB DistrictStatus
         └─ GET /api/districts ──► listDistricts   (no data access)
EventBridge rate(1 hour) ──► ingest ──(PutItem)──► DynamoDB
                               ├─ DGRE avalanche bulletin PDF (drdo.gov.in)
                               ├─ Open-Meteo forecast API
                               └─ demo road scenarios (data/demo-roads.json)
```

## Layout

| Path | What |
|------|------|
| `template.yaml` | All AWS resources (SAM) |
| `samconfig.toml` | Deploy settings: stack `snowhelp`, region `ap-southeast-2`. No secrets |
| `src/handlers/` | Lambda entry points |
| `src/sources/` | Source adapters, one per data source, behind common interfaces |
| `src/lib/verdict.ts` | The verdict engine, a pure function. Rules are in [docs/VERDICT_RULES.md](../docs/VERDICT_RULES.md) |
| `src/lib/select.ts` | Picks the current bulletin, road report and forecast window |
| `test/` | Unit tests (Vitest) |
| `scripts/smoke.ts` | Live end-to-end check against the real sources, no AWS needed |

## Commands (run inside `backend/`)

| Command | What it does |
|---------|--------------|
| `npm install` | Install tools (once) |
| `npm test` | Run unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run smoke` | Fetch real DGRE and Open-Meteo data and print every district's verdict |
| `npm run relay:dgre` | Optional backup: fetch today's DGRE PDF from a computer in India and save it to AWS (drdo.gov.in blocks AWS Sydney). Not needed day to day: the hourly Lambda gets the same warnings from NDMA SACHET |
| `npm run compare:sachet` | Check that SACHET alerts agree with the DGRE PDF for every district (run from India) |
| `npm run build` | `sam build`, then reinstall dev tools (`sam build` removes them) |
| `sam deploy --guided` | First deploy (asks questions, then saves answers) |
| `sam deploy` | Later deploys |
| `sam remote invoke IngestFunction --stack-name snowhelp --region ap-southeast-2` | Load data now instead of waiting for the hourly run |

Requirements: Node.js 22, AWS CLI v2, AWS SAM CLI, and esbuild on PATH (`npm install -g esbuild`).

## Cost guards

- HTTP API throttled to 10 requests/s (burst 20).
- DynamoDB on-demand, with TTL deleting old records.
- Ingest runs hourly (24 runs/day). Lambdas run on arm64.
- Logs kept 14 days.
