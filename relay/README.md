# SnowHelp DGRE relay (Mumbai)

drdo.gov.in, where DGRE publishes the daily avalanche bulletin PDF, refuses
connections from outside India. SnowHelp's AWS account only runs in Sydney, and
NDMA SACHET doesn't always carry every district's alert. This tiny function runs
on Vercel's free Hobby plan (no card) in Mumbai (`bom1`). The hourly AWS job asks
it for DGRE's bulletin page and PDF, and it passes them on unchanged. It only
fetches DGRE's avalanche bulletin pages and PDFs, so it can't be used as an open proxy.

## Set up (once, about 5 minutes)

1. Go to https://vercel.com, sign up with GitHub (Hobby plan, no card).
2. **Add New → Project**, import the SnowHelp repo.
3. Set **Root Directory** to `relay`, Framework Preset **Other**, then **Deploy**.
4. Open `https://<your-project>.vercel.app/api/dgre`. It should show
   `{"ok":true,"region":"bom1"}`. If the region isn't `bom1`, set it to
   Mumbai in Project → Settings → Functions and redeploy.
5. Check it reaches DGRE: open
   `https://<your-project>.vercel.app/api/dgre?url=https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/DGRE_AWB_16-Dec-2026.pdf`
   It should download the PDF.
6. Put the address in `backend/samconfig.toml` under `[default.deploy.parameters]`:
   `parameter_overrides = "DgreRelayUrl=https://<your-project>.vercel.app/api/dgre"`
   then `sam deploy` from `backend`.

After that, every hourly run reads DGRE's page through the relay, finds that
day's PDF link (whatever its file name), and saves the official levels for every
covered district. No laptop needed.
