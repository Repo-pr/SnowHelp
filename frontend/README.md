# SnowHelp frontend

React + Vite + TypeScript, installable as a PWA. The service worker precaches the app shell, so it opens with no signal and shows the last saved verdict. Hosted on AWS Amplify Hosting.

## Settings

The API address is set at build time with `VITE_API_URL`. Copy `.env.example` to:

- `.env.local` for `npm run dev`
- `.env.production.local` for `npm run build`

These files are git-ignored.

## Commands (run inside `frontend/`)

| Command | What it does |
|---------|--------------|
| `npm install` | Install (once) |
| `npm run dev` | Local dev server at http://localhost:5173 |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the built app on your Wi-Fi network for phone testing |

## Deploy to Amplify Hosting (manual, no GitHub connection)

One command, run from `frontend/` after `aws login`:

```powershell
.\deploy.ps1
```

It builds the app, zips `dist/` with `tar`, uploads it to Amplify app `d1mgdn23xn0huf` (branch `main`, Sydney) and waits until it's live.

Live URL: **https://main.d1mgdn23xn0huf.amplifyapp.com**

Don't zip with `Compress-Archive` in Windows PowerShell 5.1: it writes backslash paths, and Amplify then returns 404 for every file in a subfolder.

## Files

| Path | What |
|------|------|
| `src/App.tsx` | Page layout, loading and offline states |
| `src/components/VerdictCard.tsx` | Big verdict, roads, avalanche, weather and coverage |
| `src/components/EmergencyBar.tsx` | Always-visible "In an emergency call 112" bar |
| `src/api.ts` | API calls, plus a saved copy in `localStorage` for offline use |
| `vite.config.ts` | PWA manifest and service-worker caching rules |
| `public/icons/` | App icons, generated from `icon.svg` |
