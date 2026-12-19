# SnowHelp

A winter safety web app for people travelling hill roads in India. It covers eight districts: Lahaul-Spiti and Shimla (Himachal Pradesh), Uttarkashi and Chamoli (Uttarakhand), Ganderbal (Jammu & Kashmir), Leh (Ladakh), and Mangan (North Sikkim) and Gangtok (Sikkim).

> **SnowHelp is not a replacement for emergency services. In an emergency call 112.**

- **Prevention:** is the road open, risky or closed today, and will it still be open when I arrive?
- **Communication when stranded:** a layered fallback so a distress message gets out even without data signal.
- **Survival while waiting:** offline guidance and tools for carbon monoxide, hypothermia and frostbite.

Built for Winter Hacks (WeMakeDevs x AWS, 17–20 Dec 2026) on AWS Lambda, API Gateway, DynamoDB, EventBridge, SNS, Amazon Location Service (maps and places), Amazon Polly, CloudWatch and Amplify Hosting, all in one SAM template. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/AWS_USAGE.md`](docs/AWS_USAGE.md). In the app, the footer link **How this runs on AWS** shows live proof from the running Lambda.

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
