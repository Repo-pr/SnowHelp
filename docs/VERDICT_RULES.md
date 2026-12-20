# How SnowHelp decides a verdict

SnowHelp gives every district one of four verdicts: **open**, **caution**, **closed** or **unknown**.

**Principle: unknown beats guessing.** We only say "open" when every source is present and clean. When we lack data, we say so.

The rules are checked **in order**, and the first one that matches decides the verdict. They are implemented as one pure function, `computeVerdict` in [`backend/src/lib/verdict.ts`](../backend/src/lib/verdict.ts), and covered by unit tests in [`backend/test/verdict.test.ts`](../backend/test/verdict.test.ts).

| # | If… | Verdict | Why |
|---|-----|---------|-----|
| R1 | DGRE avalanche danger is **Red (4) or Black (5)** | **closed** | DGRE's own advice at these levels is to suspend all movement |
| R2 | There is **no official road report** (none, or only demo data) and a current **DGRE avalanche bulletin** covers the district (any level, including level 1 inferred from same-state alerts) | **caution** | Headline leads with the official avalanche level, then "No official road report: check with local police before you go". The verdict is never **open** without an official road report. R1 (DGRE Red/Black) still closes it. Changed 20 Dec after a second outside review: before, this case was **unknown** for every district |
| R2c | No official road report, but **live traffic data** (Amazon Location Routes, HERE incidents) reports a **road closure** on the district's main road, today | **closed** | Headline: "Road closure reported on <road> (live traffic data)". Live data with no closure only rewords the road line ("Live traffic data shows no closure on <road>, but it isn't an official report: check with local police"); it never makes a district open. Added 20 Dec |
| R2a | No official road report, no avalanche bulletin, but the forecast shows **snow** in the next 24 h | **caution** | Headline gives the forecast snow amount and the same check-with-police line |
| R2b | No official road report, no avalanche bulletin and no snow forecast | **unknown** | Shown as **CHECK LOCALLY** in the app. Demo roads never decide the verdict, in either direction; they are still shown, labelled, below the verdict |
| R3 | **Any road is closed** | **closed** | The headline names the closed roads |
| R4 | **Any road is flagged caution** (snow, ice, one-way, chains) | **caution** | |
| R5 | Avalanche danger is **Yellow (2) or Orange (3)** | **caution** | DGRE advises avoiding snow-loaded slopes |
| R6 | **Snow is forecast**: at least 1 cm in the next 24 hours | **caution** | Roads can close quickly once snow starts |
| R7 | The avalanche bulletin or the weather forecast is **missing** | **caution** | Roads may be open, but we can't confirm the other risks |
| R8 | Everything is present and clean | **open** | |

## What counts as "current"

| Source | Used only if… |
|--------|---------------|
| DGRE avalanche bulletin | The request time falls inside the bulletin's validity window (1700 IST to 1700 IST the next day) |
| DGRE alert via NDMA SACHET | Same rule (alerts run 1730 IST to 1730 IST). A level DGRE actually stated always beats an inferred level 1. "No alert" counts as level 1 only when DGRE alerts for the same state are in force; otherwise the avalanche part is missing |
| Official road report | Dated today or yesterday, and under 24 hours old |
| Weather forecast (Open-Meteo) | Fetched within the last 12 hours, and it covers the next 24 hours |

## Coverage note

Every answer includes `coverage.complete` and a plain-language `coverage.note`:

- `complete: true` only when official road, avalanche and weather data are all present.
- The note lists anything missing, for example "No official road report for this district today" or "No current DGRE avalanche bulletin available".
- **Demo data:** if the road status comes from our hand-entered demo scenarios, the note says "Road status is demo data (hand-entered scenario, not an official report)". `complete` is then always `false`, and the verdict comes from R1/R2/R2a/R2b, never from the demo roads, and the app shows a DEMO DATA badge. The departure planner follows the same rule.

## Limits we are honest about

- An avalanche level applies to a whole district, sometimes only above an altitude (for example "Yellow above 2900 m"). A road below that altitude may be safer than the verdict suggests. We would rather be cautious.
- The forecast is a model forecast for one reference point per district, not a road-level measurement.
- No verdict replaces local authorities. **In an emergency call 112.**

## Departure window: "will it be open when I arrive?"

`GET /api/departure` checks one departure time, and the same for every half hour of the next 24 hours (the slider in the app). Arrival = start + drive time. The **worst** row that applies decides `verdict_on_arrival`.

| What we see | Verdict on arrival | Plain-language reason given |
|---|---|---|
| A road is **closed** now (official report) | **closed** | "We cannot predict when it will reopen, so plan as if it is still closed." No `wait_until` is offered |
| Avalanche danger level **4–5** | **closed** | DGRE advises no movement |
| **Heavy snow** (1 cm or more in an hour) forecast between start and arrival | **closed** (likely) | "Hill roads are often closed during heavy snow" |
| Heavy snow that **stopped less than 6 hours** before arrival | **closed** (likely) | "Roads can stay blocked while they are cleared" |
| **No road report** | **unknown** | We say it is missing |
| Light snow during the drive, a road marked **caution**, avalanche level **2–3**, any part of the drive **in the dark** (before sunrise or after sunset), **no forecast** covering arrival, or **no avalanche warning** covering the trip | **caution** | One line each |
| None of the above | **open** | |

**Confidence** starts at *high* and drops one step for each: demo road data, the avalanche warning expiring before arrival, a forecast older than 6 hours, heavy snow involved (forecast timing is uncertain), planning more than 12 hours ahead (two steps beyond 36 hours). A missing forecast drops it two steps. *Unknown* is always *low*.

**Suggestions:**
- `leave_before`: the latest start that still arrives before heavy snow and before sunset.
- `wait_until`: the first later half-hour slot with a better verdict (open if there is one). It is never offered for an official closure.

**Typical closure patterns, honestly:** we have no official dataset of closure patterns, so SnowHelp uses two documented rules of thumb instead of invented data: (1) roads close during heavy snow and stay blocked about **6 hours** after it stops while they are cleared (often longer); (2) driving in the dark is riskier (black ice, no passing help). Both thresholds (1 cm/h, 6 h) are SnowHelp's own conservative choices, not official numbers. Sunset is calculated for a flat horizon, so valleys get dark earlier.


## Conditions (added 20 Dec 2026)

Shown beside the road verdict, never instead of it. Built in the app (`frontend/src/lib/conditions.ts`) from the official avalanche level, official weather warnings, the storm check and the Open-Meteo forecast. It never looks at roads.

| Level | Any of |
|---|---|
| Risky | avalanche level 3 or more · 20 cm or more snow in 24 h · wind 60 km/h or more · −20 °C or colder · storm warning · a Severe or Extreme official warning |
| Take care | avalanche level 2 · 5 cm or more snow · wind 40 km/h or more · −10 °C or colder · storm watch · any official warning |
| Calm | none of the above |

The thresholds are SnowHelp's own judgement, and each reason is shown with its number.

## Box colour (20 Dec)

The API verdict stays as above. The app shows a plain word matched to the colour: Low risk (caution, level 1 or snow only, pale yellow), Be careful (caution, level 2, yellow), High risk (caution, level 3, orange), Danger (closed, red), Check locally (unknown, dark blue), Go (open). The box colour follows the official DGRE level so danger is felt at a glance: Caution at level 1 (or snow forecast only) is pale yellow, level 2 yellow, level 3 orange; Closed is red; Check locally is dark blue. A small line under the word names the alert, e.g. "Orange avalanche alert (level 3)".

## Carry-over and the departure planner (20 Dec)

- **Bulletin carry-over:** when no DGRE reading is valid at the time asked about, the latest one is used for up to 72 hours after its valid_until, labelled "assuming the level issued <date> holds" (in the headline and the planner reasons). After 72 hours with no new bulletin, the district has no avalanche reading.
- **Best time to leave:** only slots that leave after sunrise and arrive before sunset, and whose verdict is open or caution, are candidates; open beats caution, then the earliest wins (a stretch of up to 3 hours with the same score is shown). A check-locally or closed slot is never offered. When no slot qualifies: "No clearly safe time in the next 24 hours: check locally".
- Every timeline slot carries its own reasons (darkness and black ice included) and a `dark` flag.

## Every bulletin updates every district (20 Dec evening)

- A DGRE bulletin (PDF, via the India relay or the hourly Lambda) rewrites every DGRE-covered district: listed districts get their level; covered districts not listed get level 1 with the bulletin's own issued_at, valid_until and ID (DGRE lists areas at level 2 and above). It no longer skips a date that is "already stored".
- When several readings are valid, the newest issue day wins, whatever the level; within one day a stated level beats an inferred level 1. "Carried over" appears only when no reading is valid now.
