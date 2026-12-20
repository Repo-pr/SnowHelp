# Final submission checklist (Winter Hacks, closes 20 Dec 2026, midnight IST)

Tick each line yourself. Nothing on GitHub changes without the owner's yes.

## Code and history

- [x] **No commits before 17 Dec, 8:00 AM IST.** First commit: `ca85884`, 17 Dec 2026, 4:03 PM IST (checked 20 Dec with `git log --reverse`).
- [x] **Everything is on GitHub.** `main` on GitHub matches the local copy (checked 20 Dec, 7:45 PM IST).
- [x] **No secrets in the repo.** Scan for AWS keys and private keys found nothing. Config lives in environment variables and `samconfig.toml` (which holds only the public relay address).
- [x] **Tests pass:** backend 175, frontend 106.
- [x] **Repo is public.** GitHub reports `visibility: public` (checked 20 Dec, 7:50 PM IST), so nothing needs changing. Still open https://github.com/Repo-pr/SnowHelp in a signed-out browser once to see it yourself.
- [ ] **GitHub About:** description and topics (GitHub refused setting them from Claude's session, so the owner sets them in About).

## Credits

- [x] Data: DGRE (DRDO), NDMA SACHET, IMD, TRAI, Open-Meteo (CC BY 4.0), NASA GIBS, Amazon Location (HERE). In the README, `docs/SOURCES.md` and the app footer.
- [x] Fonts: Inter and Noto Sans Devanagari, SIL OFL 1.1, licence files in `frontend/src/assets/fonts`.
- [x] Code libraries: React, Vite, vite-plugin-pwa, Workbox, MapLibre GL JS, Lucide, node-qrcode, unpdf (PDF.js), AWS SDK. Listed with licences in `docs/SOURCES.md`.
- [x] Survival guide sources: CDC, US NWS, NDMA, Environment Canada, CMAJ. Each line in the app links its source.
- [x] AI tools: Claude (Claude Code and Claude Duet), stated in the writeup and README.

## Live app

- [ ] Backend deployed from the latest `main` (`sam deploy`, type `y`).
- [ ] Frontend deployed from the latest `main` (`.\deploy.ps1`), opened with `?v=26`.
- [ ] Open the live app in a signed-out (private) browser window: home loads, a district shows a verdict, How this runs on AWS shows a request id.

## Video

- [ ] 3:00 or shorter, follows `docs/DEMO_SCRIPT.md`, shows AWS.
- [ ] Account id, email addresses and phone numbers blurred.
- [ ] Uploaded to YouTube as **Public** or **Unlisted** (not Private).
- [ ] Link opened in a signed-out browser window, and it plays.
- [x] Link added to `README.md` and `docs/WRITEUP.md`: https://youtu.be/vA_I5bdOyjk

## Form

- [ ] Repo link, live app link, video link and writeup pasted into the Winter Hacks form.
- [ ] Form submitted **before midnight IST, 20 Dec**. Keep a screenshot of the confirmation.
