# SnowHelp API

Base URL: set after the first deploy (the SAM output named `ApiUrl`). Region: ap-south-1.

All times are ISO 8601 with the IST offset (`+05:30`). Every piece of data carries its `source` and a timestamp.

---

## `GET /api/status` (frozen contract)

Returns the travel verdict for one district on one date.

**Query parameters**

| Name | Required | Example | Notes |
|------|----------|---------|-------|
| `district` | yes | `lahaul-spiti` | District slug (lower-case, hyphenated) |
| `date` | no | `2026-12-17` | Defaults to today in IST |

**Response 200**

```json
{
  "district": "Lahaul-Spiti",
  "state": "Himachal Pradesh",
  "as_of": "2026-12-17T06:30:00+05:30",
  "verdict": "closed",
  "headline": "Rohtang Pass and Shinku La closed",
  "avalanche": {
    "level": "orange",
    "source": "DGRE Avalanche Warning Bulletin",
    "bulletin_id": "2026-27/142",
    "issued_at": "2026-12-16T17:00:00+05:30",
    "valid_until": "2026-12-17T17:00:00+05:30",
    "url": "https://..."
  },
  "roads": [
    { "name": "Rohtang Pass-Gramphu", "status": "closed", "reason": "snowfall",
      "source": "district daily road status report", "as_of": "2026-12-17T06:00:00+05:30" }
  ],
  "forecast": { "snow_next_24h": true, "source": "IMD" },
  "coverage": { "complete": false, "note": "No official road report published for this district today" },
  "reports": [
    { "text": "Turned back at Jalori Jot, deep snow", "verified": false, "count": 3, "at": "2026-12-17T08:10:00+05:30" }
  ]
}
```

**Field rules**

- `verdict` is exactly one of `open | caution | closed | unknown`. When the data is missing or stale, the verdict is `unknown`; we never guess.
- `coverage.note` explains anything missing. Hand-entered demo data is labelled "demo data" in the source fields and in the UI.
- `reports` are unverified user reports, always kept separate from official data.

**Errors** (body: `{ "error": "<plain-language message>" }`)

| Status | When |
|--------|------|
| 400 | `district` missing or malformed, or `date` not `YYYY-MM-DD` |
| 404 | Unknown district slug |
| 429 | Too many requests (API throttle: 10/s, burst 20) |

---

## Additional endpoints

*None yet. Every new endpoint is added here the moment it is created.*
