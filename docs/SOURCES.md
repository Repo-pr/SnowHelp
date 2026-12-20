# Data sources: what we checked and what we use

Checked on 17 Dec 2026 (hackathon day 1). Every record SnowHelp stores carries its source name and a timestamp.

| Source | Can it be read automatically? | What SnowHelp does |
|--------|-------------------------------|--------------------|
| **DGRE Avalanche Warning Bulletin** (Defence Geoinformatics Research Establishment, DRDO) | **Yes.** One PDF a day, valid 1700 to 1700 IST. It contains real text (not a scan), with a district table covering J&K, Ladakh, Himachal, Uttarakhand and Sikkim. File names vary slightly (`DGRE_AWB_16-Dec-2026.pdf`, `DGRE_AWB24Nov2025.pdf`) | **Live.** An hourly job downloads the PDF, reads the table and stores each district's danger level. If the bulletin can't be fetched or parsed safely, the avalanche part shows as unavailable; we never guess a level |
| ↳ **Network limit found on deploy** | drdo.gov.in **refuses connections from outside India** (`ECONNREFUSED 164.100.77.87:443` from AWS Sydney), and our AWS account only allows Sydney | **Solved without a laptop: NDMA SACHET** (next row). The PDF path also runs automatically: the hourly Lambda reads DGRE's page and PDF through a free Vercel relay in Mumbai (`relay/`), finding the day's PDF link from DGRE's own page. `npm run relay:dgre` on any computer in India stays as a manual backup |
| **DGRE alerts via NDMA SACHET** (India's official CAP alert system, `sachet.ndma.gov.in`) | **Yes, and reachable from AWS Sydney.** DGRE sends each district warning of level 2 and above into SACHET as a CAP 1.2 alert (XML), directly or via the state SDMA. The public feed is `cap_public_website/rss/rss_india.xml`. Each alert has the danger words (low/medium/high), altitude, area, `effective` 17:30 IST and `expires` 17:30 next day | **Live, fully automatic.** The hourly Lambda reads the feed and keeps only alerts that name DGRE. If a covered district has no alert but alerts **for the same state** are in force, it stores level 1 marked `inferred` (DGRE only alerts at level 2+). If the state has no alerts, nothing is stored and the avalanche part stays unknown. Checked on 17 Dec 2026: all 6 districts matched the DGRE PDF 2026-27/46 (`npm run compare:sachet`) |
| **Open-Meteo** forecast API | **Yes.** Free JSON, no key | **Live.** Hourly snowfall, temperature, wind and surface pressure for 3 days, one reference point per district |
| **District daily road status** (district administrations, HP State Emergency Operation Centre, BRO, PWD) | **No.** No machine-readable feed exists. Closures appear in press notes, PDFs, social-media posts and news reports, in changing formats | **Demo data.** Hand-entered scenarios in [`data/demo-roads.json`](../data/demo-roads.json), labelled "demo data" in the JSON, the API and the app. Every covered district has a scenario (Ganderbal, Mangan and Gangtok added 19 Dec). A district without one gets `unknown` with the reason, never a guess |
| **IMD** district forecasts | **Not openly.** IMD's API needs IP whitelisting, and our Lambda has no fixed IP | **Not used directly.** Open-Meteo provides the forecast instead |
| **Official weather warnings via NDMA SACHET** (IMD and state disaster authorities, CAP 1.2) | **Yes**, same public feed as the avalanche alerts. The feed on 17 Dec 2026 carried IMD fog warnings and state nowcasts (some in Hindi) | **Live (added 19 Dec).** The hourly job reads every non-avalanche, non-forest-fire alert in the feed (at most 60), keeps `category` Met, and stores per district those whose area names the district. Shown as issued, with the sender's own name and a link to the original alert; never folded into the verdict. Warnings still in force are kept between reads (the feed lists only the latest alerts) unless SACHET cancels them; Hindi district names are matched too |
| **NASA GIBS** (Global Imagery Browse Services: MODIS Terra/Aqua and VIIRS SNPP/NOAA-20 corrected reflectance) | **Yes.** Free WMS, no key: https://gibs.earthdata.nasa.gov | **Live in the app (added 19 Dec, fixed same night).** "Snow from space" asks NASA for one transparent 512 px picture about 100 km across around the district's forecast point, stacking four satellites so one fills another's gaps. "Photo" is true colour; "Snow view" uses bands 7-2-1 (VIIRS M11-I2-I1), where snow shows bright blue and cloud white. Black or transparent pixels mean NASA has no data, so the app measures the picture and steps back a day by itself (up to 5 days), then says plainly if nothing is usable. The phone fetches it straight from NASA; nothing passes through our backend |
| **Amazon Location Service Places** (SearchNearby, categories hospital, police_station, fueling_station and similar) | **Yes**, through our AWS account | **Live (added 19 Dec).** Weekly per district, within 60 km of the forecast point; up to 5 of each kind kept. Shown with the source and look-up date; the app says places can be closed or listed wrongly and to call first. Districts where nothing is found say so |
| **ISRO / NRSC** snow cover (NICES), MOSDAC | Snow cover fraction is fortnightly; MOSDAC needs registration | **Not used.** Too slow for a daily road decision |
| **NASA LHASA** landslide nowcast | Yes (ArcGIS image service) | **Not used.** Driven by rainfall, so it adds little in snow season |

## Swapping in a real road source later

Road data enters through the `RoadReportSource` interface in [`backend/src/sources/types.ts`](../backend/src/sources/types.ts). A real parser (for example of SEOC PDFs) is one new class registered in [`backend/src/handlers/ingest.ts`](../backend/src/handlers/ingest.ts). A fresh official report automatically takes priority over demo data, and the API shape doesn't change.

## Credits and licences

- **Avalanche bulletins:** Defence Geoinformatics Research Establishment (DGRE), DRDO, Ministry of Defence, Government of India. Public bulletins, shown with attribution and a link to the original PDF. https://drdo.gov.in
- **Avalanche alerts (CAP):** National Disaster Management Authority (NDMA), SACHET Integrated Alert System, Government of India. Public alerts, shown with attribution and a link to the original alert XML. https://sachet.ndma.gov.in
- **Weather data:** [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credited in the app footer.
- **Satellite pictures:** NASA Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS). Free, no key. https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api
- **Live traffic incidents and drive times:** Amazon Location Service Routes, data © HERE.
- **Maps:** Amazon Location Service (AWS), map data © HERE and its data providers, shown with India's official borders (`political-view=IND`). Attribution is shown on every map. The browser key can only fetch map tiles, and only from the SnowHelp site.
- **Emergency numbers** (checked 17 Dec 2026; shown in the app's Numbers screen (I’m stranded → Numbers) with the source of each):
  - 112, ERSS (also lists SMS, email, app, panic button): https://112.gov.in/faq
  - 1033, NHAI National Highways helpline: Ministry of Road Transport & Highways via PIB, https://pib.gov.in/PressReleasePage.aspx?PRID=2310140
  - 1073, road accident helpline: National Portal of India helpline directory, https://india.gov.in/directory/helpline
  - +91-9711077372, NDRF helpline: https://www.ndrf.gov.in/
  - Himachal Pradesh 1070 (State EOC), 1077 (District EOC): HPSDMA, https://www.hpsdma.nic.in/
  - Uttarakhand 1070 (State EOC), 1077 (District EOC): USDMA, https://usdma.uk.gov.in/
  - Leh District EOC 1800-180-7124: Ladakh DMA EOC SOP (undated, so the app says so), https://ldma.ladakh.gov.in/docs/SOP-EOC.pdf
  - Leh Police Control Room 01982-258880: Ladakh Police, https://police.ladakh.gov.in/
  - J&K and Sikkim: no official state disaster number found online, so the app says to use 112 (Sikkim SDMA: ERSS 112 integrated into disaster operations, https://ssdma.nic.in/).
  - The briefing's "1070 (disaster relief)" is a **state** number (HP, Uttarakhand), not national, so the app lists it per state.
- **Satellite SOS availability** (checked 17 Dec 2026): India is not on Apple's list (https://support.apple.com/en-in/101573) or Google's Pixel Satellite SOS list (https://support.google.com/pixelphone/answer/7055029). The app says SnowHelp cannot use satellites and that these features do not work in India.
- **Spot words list:** EFF Large Wordlist (7,776 words) by the Electronic Frontier Foundation, CC BY 3.0 US, https://www.eff.org/dice. Bundled as `frontend/src/lib/spotwords.json` (copied from the `eff-diceware-passphrase` npm package, ISC). The encoding itself is SnowHelp's own (docs/SPOT_WORDS.md).
- **Survival guide** (checked 17 Dec 2026; every line in the app links its source):
  - US National Weather Service, winter safety: https://www.weather.gov/safety/winter-during
  - CDC, staying safe during a winter storm: https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html
  - CDC, carbon monoxide: https://www.cdc.gov/carbon-monoxide/about/index.html and CDC NIOSH: https://www.cdc.gov/niosh/carbon-monoxide/about/index.html
  - CDC, avoid, spot and treat frostbite (PDF): https://www.cdc.gov/winter-weather/media/pdf/avoid-spot-treat-frostbite.pdf
  - NDMA, cold wave: https://ndma.gov.in/Resources/awareness/Cold_Wave
- **Survival guide in Hindi:** SnowHelp's own translation of the English lines above, same sources. Not reviewed by a professional translator yet.
- **Wind chill formula:** US National Weather Service, https://www.weather.gov/gjt/windchill (2001 NWS / Environment Canada index: WCT = 35.74 + 0.6215T − 35.75V^0.16 + 0.4275TV^0.16, °F and mph, valid above 4 mph). Checked in tests against the NWS chart.
- **Cold risk levels and frostbite times:** Environment Canada wind chill hazard table, https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html
- **Avalanche survival phases:** Haegeli P, Falk M, Brugger H, Etter HJ, Boyd J. Comparison of avalanche survival patterns in Canada and Switzerland. CMAJ 2011;183(7):789-795, https://pmc.ncbi.nlm.nih.gov/articles/PMC3080528
- **Companion rescue steps:** Sierra Avalanche Center, https://www.sierraavalanchecenter.org/blog/companion-rescue, and the Swiss KAT "Avalanche accident" card, https://www.slf.ch/fileadmin/user_upload/SLF/Lawinen/Lawinenkunde_und_Praevention/KAT/2026_KAT_Merkblatt_Lawinenunfall_EN.pdf
- **Pressure tendency thresholds:** Met Office marine glossary ("quickly" 3.6–6.0 hPa, "very rapidly" more than 6.0 hPa in 3 hours), https://weather.metoffice.gov.uk/guides/coast-and-sea/glossary. Pressure itself comes from Open-Meteo.
- **Current weather for the cold-risk calculator:** Open-Meteo (CC BY 4.0), fetched from the phone only when the user taps "fill in".
- **Fuel use while idling:** Argonne National Laboratory idling worksheet, "with load" figures (0.29 / 0.39 / 0.59 US gal/h): https://www.anl.gov/sites/www/files/2018-02/idling_worksheet.pdf
- **Mobile signal gaps (dead-zone warning):** TRAI independent drive test, Ladakh, 17–21 Aug 2026, released 30 Oct 2026: https://pib.gov.in/PressReleasePage.aspx?PRID=2330377. Percentages are worked out from the published sample counts, stored in `data/coverage-gaps.json`. Other TRAI tests checked but not on roads in our districts: HP Una–Mandi (https://www.pib.gov.in/PressReleseDetailm.aspx?PRID=2341750), Sikkim NH 310 to Nathu La (https://www.pib.gov.in/PressReleasePage.aspx?PRID=2280639), J&K Srinagar–Gulmarg/Pahalgam (TRAI press release 110 of 2026).
- **District reference points:** approximate public coordinates of the named towns or passes, used only to request the weather forecast.

## Libraries

| Library | Licence | Use |
|---------|---------|-----|
| [unpdf](https://github.com/unjs/unpdf) (wraps Mozilla PDF.js) | MIT (PDF.js: Apache-2.0) | Reading DGRE PDFs |
| AWS SDK for JavaScript v3 | Apache-2.0 | DynamoDB access |
| React, Vite, vite-plugin-pwa | MIT | Frontend |
| [MapLibre GL JS](https://maplibre.org/) | BSD-3-Clause | Drawing the Amazon Location maps |
| [node-qrcode](https://github.com/soldair/node-qrcode) | MIT | QR relay code, made on the phone |
| Workbox (via vite-plugin-pwa) | MIT | Offline cache and Background Sync queue |
| [Lucide](https://lucide.dev/) (lucide-react) | ISC | Icons |
| [Inter](https://github.com/rsms/inter) | SIL OFL 1.1 | Typeface (licence in `frontend/src/assets/fonts/LICENSE-inter.txt`) |
| [Noto Sans Devanagari](https://github.com/notofonts/devanagari) | SIL OFL 1.1 | Hindi typeface (licence in `frontend/src/assets/fonts/LICENSE-noto.txt`) |
| Amazon Polly (neural voice Kajal) | AWS service | Reading the verdict and guide aloud |

### Daily pressure swing (storm warning correction)

- Atmospheric tide size and timing: University of Wyoming, "Diurnal pressure variation", http://www-das.uwyo.edu/~geerts/cwx/notes/chap01/diurnal.html (semidiurnal amplitude about 1.4 hPa at 25°N, lowest around 4 am and 4 pm). Checked 17 Dec 2026.
- Size by latitude: "Diurnal pressure variation: the atmospheric tide", Weather (RMetS), copy at https://www.patarnott.com/atms411/pdf/class2018/atmosTides.pdf (about 0.3 mb in polar regions to 3.0 mb in the tropics; under 0.8 mb at Jersey). Checked 17 Dec 2026.
- Correcting pressure tendencies for the normal daily variation in Indian forecasting: S.N. Sen, "On the utility of correcting barometric tendencies for normal diurnal variations for forecasting in India", Mausam 2(3), 179-189, 1951, https://mausamjournal.imd.gov.in/index.php/MAUSAM/article/view/4679. Checked 17 Dec 2026.
- Past days of data: Open-Meteo `past_days` (0 to 92), https://open-meteo.com/en/docs. Checked 17 Dec 2026.
- Our median-of-recent-days correction is our own method, built on the idea above. It is not an IMD or Met Office method.

The formulas, thresholds and worked examples that use these sources are in [SURVIVAL_MATHS.md](SURVIVAL_MATHS.md).
