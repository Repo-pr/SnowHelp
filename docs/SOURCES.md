# Data sources: what we checked and what we use

Checked on 17 Dec 2026 (hackathon day 1). Every record SnowHelp stores carries its source name and a timestamp.

| Source | Can it be read automatically? | What SnowHelp does |
|--------|-------------------------------|--------------------|
| **DGRE Avalanche Warning Bulletin** (Defence Geoinformatics Research Establishment, DRDO) | **Yes.** One PDF a day, valid 1700 to 1700 IST. It contains real text (not a scan), with a district table covering J&K, Ladakh, Himachal, Uttarakhand and Sikkim. File names vary slightly (`DGRE_AWB_16-Dec-2026.pdf`, `DGRE_AWB24Nov2025.pdf`) | **Live.** An hourly job downloads the PDF, reads the table and stores each district's danger level. If the bulletin can't be fetched or parsed safely, the avalanche part shows as unavailable; we never guess a level |
| ↳ **Network limit found on deploy** | drdo.gov.in **refuses connections from outside India** (`ECONNREFUSED 164.100.77.87:443` from AWS Sydney), and our AWS account only allows Sydney | **India relay:** `npm run relay:dgre` (in `backend/`) runs on a computer in India. It downloads the same official PDF, parses it with the same code and writes to DynamoDB. The hourly Lambda still tries DGRE directly. Run the relay once a day after 17:00 IST |
| **Open-Meteo** forecast API | **Yes.** Free JSON, no key | **Live.** Hourly snowfall, temperature, wind and surface pressure for 3 days, one reference point per district |
| **District daily road status** (district administrations, HP State Emergency Operation Centre, BRO, PWD) | **No.** No machine-readable feed exists. Closures appear in press notes, PDFs, social-media posts and news reports, in changing formats | **Demo data.** Hand-entered scenarios in [`data/demo-roads.json`](../data/demo-roads.json), labelled "demo data" in the JSON, the API and the app. Ganderbal is left out on purpose, to show the `unknown` verdict |
| **IMD** district forecasts | **Not openly.** IMD's API needs IP whitelisting | **Not used.** Open-Meteo provides the forecast instead |

## Swapping in a real road source later

Road data enters through the `RoadReportSource` interface in [`backend/src/sources/types.ts`](../backend/src/sources/types.ts). A real parser (for example of SEOC PDFs) is one new class registered in [`backend/src/handlers/ingest.ts`](../backend/src/handlers/ingest.ts). A fresh official report automatically takes priority over demo data, and the API shape doesn't change.

## Credits and licences

- **Avalanche bulletins:** Defence Geoinformatics Research Establishment (DGRE), DRDO, Ministry of Defence, Government of India. Public bulletins, shown with attribution and a link to the original PDF. https://drdo.gov.in
- **Weather data:** [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credited in the app footer.
- **District reference points:** approximate public coordinates of the named towns or passes, used only to request the weather forecast.

## Libraries

| Library | Licence | Use |
|---------|---------|-----|
| [unpdf](https://github.com/unjs/unpdf) (wraps Mozilla PDF.js) | MIT (PDF.js: Apache-2.0) | Reading DGRE PDFs |
| AWS SDK for JavaScript v3 | Apache-2.0 | DynamoDB access |
| React, Vite, vite-plugin-pwa | MIT | Frontend |
