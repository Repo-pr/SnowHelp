# SnowHelp

A winter safety web app for people travelling hill roads in India: Himachal Pradesh, Uttarakhand, Jammu & Kashmir, Ladakh and Sikkim.

> **SnowHelp is not a replacement for emergency services. In an emergency call 112.**

- **Prevention:** is the road open, risky or closed today, and will it still be open when I arrive?
- **Communication when stranded:** a layered fallback so a distress message gets out even without data signal.
- **Survival while waiting:** offline guidance and tools for carbon monoxide, hypothermia and frostbite.

Built for Winter Hacks (WeMakeDevs x AWS, 17–20 Dec 2026) on AWS Lambda, API Gateway, DynamoDB, EventBridge, SNS and Amplify Hosting.

## Repo layout

| Folder | What's inside |
|--------|---------------|
| `frontend/` | React + Vite + TypeScript PWA |
| `backend/` | Lambda functions and the AWS SAM `template.yaml` |
| `docs/` | API, architecture, verdict rules, sources, writeup, demo script |
| `data/` | Seed and demo data files, clearly labelled |

Setup and deploy instructions will be added as each part is built. See [`CONTEXT.md`](CONTEXT.md) for the full project briefing and [`docs/API.md`](docs/API.md) for the API contract.

## Licence

MIT. See [`LICENSE`](LICENSE). Third-party data and content are credited in `docs/SOURCES.md`.
