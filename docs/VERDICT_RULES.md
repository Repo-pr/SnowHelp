# How SnowHelp decides a verdict

SnowHelp gives every district one of four verdicts: **open**, **caution**, **closed** or **unknown**.

**Principle: unknown beats guessing.** We only say "open" when every source is present and clean. When we lack data, we say so.

The rules are checked **in order**, and the first one that matches decides the verdict. They are implemented as one pure function, `computeVerdict` in [`backend/src/lib/verdict.ts`](../backend/src/lib/verdict.ts), and covered by unit tests in [`backend/test/verdict.test.ts`](../backend/test/verdict.test.ts).

| # | If… | Verdict | Why |
|---|-----|---------|-----|
| R1 | DGRE avalanche danger is **Red (4) or Black (5)** | **closed** | DGRE's own advice at these levels is to suspend all movement |
| R2 | There is **no current road report** | **unknown** | We never assume a road is open. The headline still mentions any avalanche danger of Yellow or above |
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
- **Demo data:** if the road status comes from our hand-entered demo scenarios, the note says "Road status is demo data (hand-entered scenario, not an official report)". `complete` is then always `false`, and the app shows a DEMO DATA badge.

## Limits we are honest about

- An avalanche level applies to a whole district, sometimes only above an altitude (for example "Yellow above 2900 m"). A road below that altitude may be safer than the verdict suggests. We would rather be cautious.
- The forecast is a model forecast for one reference point per district, not a road-level measurement.
- No verdict replaces local authorities. **In an emergency call 112.**

## Departure window ("leave before X")

`GET /api/departure` takes the destination, a departure time and the drive time. Arrival = departure + drive time.

| Check | Result |
|---|---|
| Road verdict today is **closed** | **closed**: "Do not go". No window is offered, because we can't predict when a road reopens |
| Road verdict is **unknown**, or no forecast covers the arrival time | **unknown**: we say what is missing |
| Heavy snow (**1 cm or more in an hour**, Open-Meteo) starts **before arrival** | **risky** |
| Light snow during the drive, arrival **after sunset**, start **before sunrise**, or road verdict **caution** | **caution** |
| None of the above | **ok** |

**Leave before** = the earlier of (heavy snow starts, sunset on the arrival day) minus the drive time. If that is already before your departure, it says "too late".

Also flagged: the avalanche warning expires before you arrive (a new one comes about 17:00 to 17:30 IST).

Honest limits: the 1 cm/h threshold is SnowHelp's own rule of thumb, not an official one. Sunset is calculated for a flat horizon, so valleys get dark earlier. Snow timing is a model forecast for one reference point per district.
