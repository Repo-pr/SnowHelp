# SnowHelp API

Base URL: the SAM output `ApiUrl` after deploy, e.g. `https://abc123.execute-api.ap-southeast-2.amazonaws.com`. Region: ap-southeast-2 (Sydney).

All times are ISO 8601 with the IST offset (`+05:30`). Every piece of data carries its `source` and a timestamp.

---

## `GET /api/status` (frozen contract)

Returns the travel verdict for one district on one date. How the verdict is decided: [VERDICT_RULES.md](VERDICT_RULES.md).

**Query parameters**

| Name | Required | Example | Notes |
|------|----------|---------|-------|
| `district` | yes | `lahaul-spiti` | District slug (see `/api/districts`) |
| `date` | no | `2026-12-17` | Defaults to today in IST. For today the verdict is "as of now"; for other dates, as of 12:00 IST that day |

**Response 200**

```json
{
  "district": "Lahaul-Spiti",
  "state": "Himachal Pradesh",
  "date": "2026-12-17",
  "as_of": "2026-12-17T16:30:00+05:30",
  "verdict": "closed",
  "headline": "Rohtang Pass-Gramphu and Darcha-Shinku La closed",
  "avalanche": {
    "level": "yellow",
    "danger_level": 2,
    "above_m": 2900,
    "source": "DGRE Avalanche Warning Bulletin",
    "bulletin_id": "2026-27/45",
    "issued_at": "2026-12-16T17:00:00+05:30",
    "valid_until": "2026-12-17T17:00:00+05:30",
    "url": "https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/DGRE_AWB_16-Dec-2026.pdf"
  },
  "roads": [
    { "name": "Rohtang Pass-Gramphu", "status": "closed", "reason": "snowfall",
      "source": "demo data: hand-entered scenario, not an official report",
      "as_of": "2026-12-17T15:00:00+05:30", "demo_data": true }
  ],
  "forecast": {
    "snow_next_24h": false,
    "snowfall_cm_24h": 0,
    "temp_min_c": -22.9,
    "wind_max_kmh": 14.2,
    "pressure_change_hpa_24h": -1.3,
    "source": "Open-Meteo forecast",
    "as_of": "2026-12-17T16:00:00+05:30"
  },
  "coverage": { "complete": false, "note": "Road status is demo data (hand-entered scenario, not an official report)." },
  "reports": [],
  "demo_data": true,
  "ref_point": { "name": "Keylong", "lat": 32.5716, "lon": 77.032 }
}
```

**Field rules**

- `verdict` is exactly one of `open | caution | closed | unknown`.
- `avalanche` is `null` when no DGRE bulletin is valid at that time. `forecast` is `null` when no current forecast exists. `roads` is `[]` when there is no road report.
- `coverage.note` explains anything missing. Demo data is labelled in `roads[].source`, `roads[].demo_data`, the top-level `demo_data` and `coverage.note`.
- `reports` holds unverified user reports, always kept separate from official data (empty until the crowd-reports feature is built).

**Additive fields** (added 17 Dec 2026; the original contract fields are unchanged): `date`, `avalanche.danger_level`, `avalanche.above_m`, `roads[].demo_data`, the forecast fields `snowfall_cm_24h`, `temp_min_c`, `wind_max_kmh`, `pressure_change_hpa_24h` and `as_of`, the top-level `demo_data`, and `ref_point`.

**Errors** (body: `{ "error": "<plain-language message>" }`)

| Status | When |
|--------|------|
| 400 | `district` missing or malformed, or `date` not `YYYY-MM-DD` |
| 404 | Unknown district slug |
| 429 | Too many requests (API throttle: 10/s, burst 20) |

---

## Additional endpoints

### `GET /api/districts` (added 17 Dec 2026)

Lists the districts SnowHelp covers, for the district picker. Cached for 5 minutes.

```json
{
  "districts": [
    { "slug": "lahaul-spiti", "name": "Lahaul-Spiti", "state": "Himachal Pradesh" }
  ]
}
```

---

### `GET /api/departure` (added 17 Dec 2026)

"If I leave at X and the drive takes N hours, will I get there before it turns dangerous?" Feature 2, the departure window.

| Parameter | Required | Meaning |
|---|---|---|
| `district` | yes | destination slug, e.g. `leh` |
| `hours` | yes | travel time, 0.5 to 24 |
| `depart` | no | ISO time, from 1 hour ago to 48 hours ahead. Default: now |

```
GET /api/departure?district=leh&depart=2026-12-18T13:00:00%2B05:30&hours=5

{
  "district": "Leh", "state": "Ladakh", "as_of": "2026-12-17T18:05:00+05:30",
  "plan": "caution",                     // ok | caution | risky | closed | unknown
  "summary": "Too late to leave at 1:00 PM. To arrive before dark, you needed to leave before 12:12 PM.",
  "depart": "2026-12-18T13:00:00+05:30",
  "arrive": "2026-12-18T18:00:00+05:30",
  "leave_before": "2026-12-18T12:12:00+05:30",   // null when closed or nothing limits the trip
  "heavy_snow_from": null,                         // first hour with >= 1 cm/h snow in the forecast
  "snow_during_trip_cm": 0,
  "sunset": "2026-12-18T17:12:00+05:30",
  "reasons": [ { "kind": "dark", "text": "You would arrive after sunset (5:12 PM). ..." } ],
  "road_verdict": "caution",             // the /api/status verdict for the departure date
  "demo_data": true,
  "sources": { "road": "...", "snow": "Open-Meteo forecast, fetched ...", "sunset": "calculated ..." },
  "note": "Road closures cannot be predicted. Snow timing is a weather-model forecast, not a guarantee."
}
```

`reasons[].kind` is one of `road_closed`, `road_unknown`, `road_caution`, `snow`, `light_snow`, `dark`, `before_sunrise`, `avalanche_update`, `no_forecast`. Errors: 400 (bad input), 404 (unknown district). Rules: `docs/VERDICT_RULES.md`.

## Background job (not an HTTP endpoint)

**`IngestFunction`** runs every hour (EventBridge schedule) and can be run by hand. It pulls the DGRE bulletin (today's and yesterday's, if not already stored), the road reports and the Open-Meteo forecasts into DynamoDB, and returns a summary such as `["avalanche 2026-12-16: bulletin 2026-27/45 saved for 6 districts", ...]`.
