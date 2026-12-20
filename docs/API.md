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
  "ref_point": { "name": "Keylong", "lat": 32.5716, "lon": 77.032 },
  "storm_warning": {
    "level": "watch",
    "max_fall_hpa_3h": 5.1,
    "usual_fall_hpa_3h": 0.9,
    "beyond_usual_hpa_3h": 4.2,
    "at": "2026-12-18T05:00:00+05:30",
    "window_hours": 48,
    "text": "Pressure is forecast to fall quickly: 5.1 hPa in 3 hours, 4.2 hPa more than the usual daily change. Weather may turn. Check again before you set out.",
    "source": "Open-Meteo forecast",
    "as_of": "2026-12-17T16:00:00+05:30"
  }
}
```

**Field rules**

- `live_roads` (added 20 Dec, may be null): `{ fetched_at, source, routes: [{ name, found, incidents: [{ type, severity, description, start, end }] }] }`, live traffic incidents on the district's main road from Amazon Location Routes (HERE). Not an official report. Present only for today and while under 3 hours old.
- `verdict` is exactly one of `open | caution | closed | unknown`. Without an official road report it is never `open`: a current DGRE avalanche bulletin gives `caution` (or `closed` at Red/Black), no official data gives `unknown` (rules: `docs/VERDICT_RULES.md`).
- `avalanche` is `null` when no DGRE bulletin is valid at that time. `forecast` is `null` when no current forecast exists. `roads` is `[]` when there is no road report.
- `coverage.note` explains anything missing. Demo data is labelled in `roads[].source`, `roads[].demo_data`, the top-level `demo_data` and `coverage.note`.
- `reports` holds unverified traveller reports, always kept separate from official data and never used for the verdict. Filled since Phase 5 (17 Dec 2026): one entry per kind of report in the last 24 hours, newest first, `{ "text": "Road blocked", "verified": false, "count": 2, "at": "...", "kind": "blocked" }`. `text` is the kind's label (the free notes are only in `GET /api/reports`), `count` is how many different phones reported it, `kind` is additive. Empty when crowd reports are switched off or cannot be read in 1.5 s, so the verdict never waits on them.

**Additive fields** (added 17 Dec 2026; the original contract fields are unchanged): `date`, `avalanche.danger_level`, `avalanche.above_m`, `roads[].demo_data`, the forecast fields `snowfall_cm_24h`, `temp_min_c`, `wind_max_kmh`, `pressure_change_hpa_24h` and `as_of`, the top-level `demo_data`, and `ref_point`.

**Additive field `storm_warning`** (added 17 Dec 2026, feature 19; does not change the verdict):

- From Open-Meteo surface pressure at the district's reference point: the 3-day forecast plus the 7 days before today.
- Air pressure also rises and falls every day on its own (lowest around 4 pm). So for each hour of the day, SnowHelp takes the usual 3-hour change at that point (the median over all those days, at least 5 needed): `usual_fall_hpa_3h`, negative when pressure usually rises then.
- In the next 48 hours it finds the 3 hours whose fall is furthest beyond the usual: `max_fall_hpa_3h` (the forecast fall, positive = falling), `beyond_usual_hpa_3h` (fall minus usual) and `at` (when it starts).
- `level` is set from `beyond_usual_hpa_3h`: `warning` above 6.0 hPa (Met Office "falling very rapidly"), `watch` from 3.6 to 6.0 hPa ("falling quickly"), `none` below that, `unknown` when the forecast is missing, more than 12 hours old, or there are not yet enough days of readings. `text` explains it in plain language, including why it is `unknown`.
- `usual_fall_hpa_3h` and `beyond_usual_hpa_3h` were added later on 17 Dec 2026; `max_fall_hpa_3h` used to be the raw biggest fall.
- Older clients ignore it; the app treats it as optional.

**Additive field `weather_warnings`** (added 19 Dec 2026; does not change the verdict): official weather warnings for the district, read every hour from NDMA SACHET, where IMD and the state disaster authorities publish their district warnings as CAP alerts. `null` until the first read.

```json
"weather_warnings": {
  "fetched_at": "2026-12-19T21:00:00+05:30",
  "source": "NDMA SACHET (CAP alerts from IMD and state disaster authorities)",
  "items": [
    { "id": "IN-…", "event": "Snowfall", "headline": "…as issued…", "severity": "Moderate",
      "sender": "the sender named in the alert", "effective": "…", "expires": "…",
      "area": "…districts of Himachal Pradesh", "url": "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=…" }
  ]
}
```

- Only alerts with CAP `status` Actual, not cancelled, `category` Met, and an event other than Avalanche (avalanche has its own field). The English block is used when an alert has several languages.
- An alert belongs to a district when its area text names one of the district's `alert_names` (whole words). One per event (the latest to start), soonest-ending first; expired ones are dropped when the status is built.
- `sender` is the alert's own sender name, so a warning is only credited to IMD when the alert says IMD.
- The feed lists only the latest alerts, so a warning still in force that has dropped off it is kept from the previous read, unless SACHET has sent a CAP `Cancel` for it. An hour in which most alert files can't be read leaves the previous record untouched.
- Hindi area names (state nowcasts) are matched too, as whole words.
- The stored record expires 36 hours after the last read, so an ingest that stops can't leave old warnings showing.

**Additive field `nearby`** (added 19 Dec 2026): `{ fetched_at, source, radius_km, from, places: [{ kind: "hospital"|"police"|"fuel", name, lat, lon, distance_km, address, phone }] }`, or `null` before the first look-up. From Amazon Location Places, refreshed weekly per district; `distance_km` is straight-line from the district's forecast point (`from`). `phone` and `address` are `null` when the provider has none.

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

### `GET /api/overview` (added 20 Dec 2026): the home screen's bulletin

Built from the same stored records as `/api/status` for every district, so it adds no source and invents nothing. Served by the GetStatus function. The app saves the last copy for offline use.

```json
{
  "as_of": "2026-12-20T02:00:00.000Z",
  "districts": [{ "slug": "leh", "name": "Leh", "state": "Ladakh", "verdict": "caution", "headline": "…", "avalanche_level": 3, "avalanche_label": "orange", "avalanche_issued_at": "2026-12-20T17:30:00+05:30", "avalanche_carried": false, "warnings": 0 }],
  // avalanche_bulletin also lists covers (district names on the newest issue) and older ([{ name, issued_at, carried }]) — added 20 Dec
  "avalanche_bulletin": { "issued_at": "…", "bulletin_id": "…", "url": "…", "source": "DGRE" },
  "elevated_avalanche": [{ "name": "Leh", "level": 2, "label": "yellow" }],
  "warnings": [{ "district": "Chamoli", "event": "Cold Wave", "headline": "…", "sender": "IMD …", "severity": "Moderate", "expires": "…", "url": "…" }],
  "demo_roads": true
}
```

- `avalanche_bulletin` is the newest DGRE bulletin seen across districts, or `null`.
- `elevated_avalanche` lists districts at danger level 2 or higher.
- `warnings`: up to 8 official weather warnings in force, the same headline only once, soonest to expire first.
- `demo_roads` is `true` when any district's roads are labelled demo data.

### `GET /api/departure` (added 17 Dec 2026, parameters changed in Phase 2)

"If I leave at X and the drive takes N minutes, will the road still be open when I arrive?" Feature 2.

| Parameter | Required | Meaning |
|---|---|---|
| `district` | yes | destination slug, e.g. `shimla` |
| `duration_min` | yes | drive time in minutes, 15 to 1440 |
| `start` | no | ISO departure time, 1 hour ago to 48 hours ahead. Default: now |

(`depart` and `hours` are still accepted as old names for `start` and `duration_min`.)

```
GET /api/departure?district=shimla&start=2026-12-17T18:00:00%2B05:30&duration_min=240

{
  "district": "Shimla", "state": "Himachal Pradesh", "as_of": "2026-12-17T17:50:00+05:30",
  "start": "2026-12-17T18:00:00+05:30", "arrive": "2026-12-17T22:00:00+05:30", "duration_min": 240,
  "verdict_on_arrival": "caution",       // open | caution | closed | unknown  (same words as /api/status)
  "confidence": "medium",                // low | medium | high
  "summary": "Risky conditions when you arrive at 10:00 PM. Go only if you must, with care. Safer: wait and leave at Fri 7:30 AM.",
  "reasons": [
    { "kind": "demo_data", "severity": "info", "text": "The road status is demo data ..." },
    { "kind": "dark", "severity": "caution", "text": "Part of the drive is in the dark: you would start after sunset (5:20 PM). ..." }
  ],
  "leave_before": null,                  // latest start that still arrives before heavy snow and before dark
  "wait_until": "2026-12-18T07:30:00+05:30",   // first later start that is better. Never given for an official closure
  "heavy_snow_from": null, "snow_during_trip_cm": 0, "sunset": "2026-12-17T17:20:00+05:30",
  "timeline": [                          // every 30 min for the next 24 h, from the next half hour (48 slots)
    { "start": "2026-12-17T18:00:00+05:30", "arrive": "...", "verdict": "caution", "confidence": "medium", "summary": "..." }
  ],
  "demo_data": true,
  "sources": { "road": "...", "avalanche": "...", "snow": "Open-Meteo forecast, fetched ...", "daylight": "calculated ..." },
  "note": "Road closures cannot be predicted. Snow timing is a weather-model forecast, not a guarantee."
}
```

`timeline[]` entries also carry `dark` (part of the drive between sunset and sunrise) and `reasons` (added 20 Dec). `best` is `{ start, arrive, verdict }` or null (no daylight slot that is open or caution). `avalanche.assumed_from` (status and planner) is the IST issue date when a bulletin is carried over after it ran out.

`reasons[].kind`: `road_closed`, `road_unknown`, `road_caution`, `avalanche`, `avalanche_missing`, `avalanche_expires`, `heavy_snow`, `recent_snow`, `light_snow`, `dark`, `no_forecast`, `old_forecast`, `far_ahead`, `demo_data`. `severity`: `danger`, `caution`, `missing` (data we don't have), `info`. Errors: 400, 404. Rules: `docs/VERDICT_RULES.md`.

### Trips: the dead man's switch (added 17 Dec 2026)

You start a trip with an ETA, a grace period and any number of contacts (technical ceiling: 50 per trip, so one request cannot make AWS email thousands of people). If the trip is still active at **deadline = ETA + grace**, the server emails each contact once, with your last known location and a Google Maps link. A scheduler checks every 5 minutes, so the alert goes out within 5 minutes of the deadline.

**Auth:** starting a trip returns a secret `token`, shown once. Every other call needs the header `Authorization: Bearer <token>`. A wrong token and an unknown trip both give `404`, so trip ids can't be probed.

**Only the traveller stops the alert.** An ordinary check-in (location only) does **not** move the deadline, because a phone with signal does not prove the person is all right (carbon monoxide). Only `safe`, or a check-in with `new_eta`, does.

#### `POST /api/trips`: start
```
{ "name": "Priya", "destination": "Keylong", "district": "lahaul-spiti",
  "eta": "2026-12-18T14:00:00+05:30", "grace_minutes": 30,          // 5 to 240
  "contacts": [ { "email": "friend@example.com", "phone": "+919876543210" } ],   // 1 to 50; phone optional
  "location": { "lat": 32.24, "lon": 77.19, "accuracy_m": 25 } }    // optional
-> 201 { "trip": Trip, "token": "…", "contacts": { "friend@example.com": "pending" } }
```
Each contact's email is subscribed to the SNS topic once. AWS emails them a confirmation link. **Until they click it they receive nothing** (`pending`). After that it works for all future trips (`confirmed`).

#### `GET /api/trips/{id}`
`-> 200 { "trip": Trip, "contacts": { email: "confirmed" | "pending" | "not_subscribed" }, "server_time": "…" }`

#### `POST /api/trips/{id}/checkin`
```
{ "location": { "lat": 32.3, "lon": 77.21, "accuracy_m": 15 },   // optional
  "new_eta": "2026-12-18T16:00:00+05:30" }                         // optional: only when the traveller taps "Running late"
-> 200 { "trip": Trip, "server_time": "…" }
```
Location updates are accepted even after an alert (contacts can be told the newer position later). `new_eta` is refused (`400`) once an alert has gone out. `409` means the trip changed at the same moment (for example, the alert was just sent); reload it.

#### `POST /api/trips/{id}/safe`: end the trip
`-> 200 { "trip": Trip, "all_clear_sent": true | false }`. If an alert had already gone out, contacts get an **all-clear** email. Calling it twice is harmless.

#### `Trip` object
`tripId, name, destination, district, contacts[{email, phone?}], eta, graceMinutes, deadline, status, createdAt, lastCheckIn, lastKnownLocation{lat, lon, accuracy_m, at}, trail[{lat, lon, accuracy_m, at}] (every location received, oldest first, up to 2000), viewKey (read-only key for the tracking link), checkIns, alertClaimedAt?, alertedAt?, alertResult?, endedAt?`. Times are UTC ISO.

`status`: `active` → (`alerting` → `alerted`) → `safe`. `alerting` is a short internal step: the checker has claimed the trip and is sending. See "Background jobs" below.

Stored in DynamoDB `snowhelp-Trips`; **deleted automatically 1 year after the deadline** (TTL), locations included.

`POST /api/trips` and `GET /api/trips/{id}` also return `tracking_url`: the live location page to share with contacts. The alert email includes it next to the Google Maps link.

#### `GET /api/track/{id}?key=<viewKey>` (added 17 Dec 2026): live location for contacts
No token: the `key` from the tracking link is enough, and it is read-only. The link is `<app>/#track=<tripId>.<viewKey>` (the key sits in the `#fragment`, so it never reaches a server log; the app passes it to this endpoint).
```
-> 200 { "name", "destination", "eta", "deadline", "status", "alertedAt", "endedAt", "lastCheckIn",
         "lastKnownLocation": {lat, lon, accuracy_m, at} | null, "trail": [...], "server_time", "note" }
-> 404 { "error": "Tracking link not found or expired." }   (wrong key, wrong id, or deleted trip)
```
Never includes contacts or the token. Once the traveller presses "I'm safe", `lastKnownLocation` is `null` and `trail` is empty: sharing stops when the trip ends.

### `POST /api/distress` (added 17 Dec 2026): "I'm stranded"

The answer includes `emailed` (how many confirmed contacts were emailed). The app shows "Received · nobody emailed" when it is 0.
The phone makes the `id` (a UUID), so the same message can be retried any number of times (Background Sync, flaky signal, a passer-by relaying the QR code): it is **stored and emailed once**. Everything except `id` and `sent_at` is optional, so one tap works.
```
POST /api/distress
Authorization: Bearer <trip token>        (optional: only with trip_id, adds that trip's contacts)
{
  "id": "3f2b8c1e-4a5d-4e6f-8a9b-0c1d2e3f4a5b",
  "sent_at": "2026-12-17T11:58:00Z",                  // phone clock; up to 7 days old (queued offline)
  "name": "Priya",
  "location": { "lat": 32.24321, "lon": 77.18921, "accuracy_m": 12, "at": "2026-12-17T11:57:30Z" } | null,
  "spot": "pumice.disdain.passover" | null,          // SnowHelp spot words (docs/SPOT_WORDS.md)
  "people": 3,                                        // 1..200
  "injuries": ["hypothermia"],                        // none|bleeding|broken_bone|head_injury|hypothermia|frostbite|breathing|unconscious|other
  "fuel": "quarter",                                  // full|half|quarter|reserve|empty|no_vehicle|unknown
  "note": "Stuck below Rohtang",                      // up to 500 characters
  "contacts": ["family@example.com"],                 // up to 50 emails
  "trip_id": "…", "relayed": false
}
-> 201 { "id", "received": true, "received_at", "notified": "published to 1 contact(s); 1 confirmed at send time",
         "contacts": { "family@example.com": "confirmed" }, "emailed": 1, "note": "Emailed 1 confirmed contact(s). Also call 112." }
-> 200 { …same…, "duplicate": true }      (this id was already received: nothing sent again)
-> 400 { "error": "…" }
```
Emails go through the same SNS topic as trip alerts: only contacts who have confirmed their subscription receive them. A contact who has never subscribed is subscribed now (AWS sends them a confirmation email for next time). Stored in DynamoDB `snowhelp-Distress`, deleted after 1 year (TTL).

### `POST /api/distress/{id}/contacts` and `POST /api/distress/{id}/cancel` (added 20 Dec 2026): change a sent SOS

Only the phone that sent the SOS can use these. When the app sends an SOS it adds a header `x-sos-key` (16 to 128 URL-safe characters, random per SOS, never in the QR link); the server stores only its SHA-256. Both routes need the same header. Wrong or missing key: `403`. SOS not received yet: `404`.

- `/contacts` body `{ "emails": ["a@b.in"] }` (1 to 5). New addresses join the SOS. Confirmed SnowHelp contacts get the SOS email now; others get AWS's confirmation email first (limited per network). Answer: `{ ...status, contacts: {email: state}, emailed, note }`. A cancelled SOS answers `400`.
- `/cancel` body `{}`. Marks the SOS cancelled once and emails its contacts that it was cancelled. Answer: `{ ...status, cancelled_at, told }`; a second call answers `already: true`.

`GET /api/distress/{id}` now also returns `cancelled_at` (`null` unless cancelled). CORS allows the `x-sos-key` header.

### `POST /api/contacts` (added 19 Dec 2026): SOS setup contact check

Body: `{ "emails": ["a@example.com"], "send_confirmation": false }` (1 to 10 addresses). Answers `{ "contacts": { "a@example.com": "confirmed" | "pending" | "not_subscribed" } }`. Only `confirmed` addresses receive SOS and trip emails. With `"send_confirmation": true`, every address that is not confirmed gets AWS's "Confirm subscription" email (counted against the same per-network limit of 30 new addresses an hour as SOS and trips). Lookups are limited to 60 an hour per network. Served by the distress function.

### `GET /api/distress/{id}` (added 17 Dec 2026)
Delivery status only, no personal data: `{ "id", "received": true, "received_at", "notified" }`, or `404 { "received": false }`. The app uses it to show "delivered" after an offline message is sent by Background Sync.

### `GET /api/reports?district=<slug>` and `POST /api/reports` (added 17 Dec 2026, feature 15): crowd reports

Unverified reports from travellers. They never change `verdict`, and the app shows them in their own card marked "Unverified".

`GET` returns `{ "district", "verified": false, "note", "summary": [...same as status.reports], "reports": [{ "id", "kind", "label", "text", "at", "verified": false }] }`, newest first, last 24 hours (stored 7 days, then deleted by TTL).

`POST` body: `{ "district": "leh", "kind": "blocked", "text": "optional, max 140 characters", "device": "<random id the app keeps>" }`.

- `kind` is one of `blocked`, `snow`, `ice`, `landslide`, `stuck`, `open`, `other` (`other` needs text).
- Text with a link or a phone number is refused, so reports can't be used for spam or scams.
- Limits: 3 reports an hour per phone, 20 an hour per network (IP). Over the limit: `429` with a plain message.
- Only a hash of the device id and of the IP is stored, never the raw values.
- `201 { "report", "note" }`; `400` for bad input; `404` when the feature is switched off.

### `POST /api/watch` (added 17 Dec 2026, feature 14): email me when the verdict changes

Body: `{ "email": "a@b.com", "district": "leh" }` or `{ "email", "route": "manali-leh" }`, plus `"device"`. Routes are listed in `data/routes.json`; a route only watches the districts SnowHelp covers on it (`not_covered` lists the rest).

- Uses the same SNS topic and one-subscription-per-email filter as trip alerts. A new email address gets AWS's "Confirm subscription" mail first; nothing arrives until it is confirmed.
- Limits: 5 a hour per phone, 20 per network.
- `201 { "id", "watching", "districts", "email_state": "confirmed" | "pending", "note" }`.

### `GET` and `POST /api/watch/{id}/off?k=<key>`: stop alerts

The link at the bottom of every alert. `GET` shows a page with a "Stop alerts" button; only the `POST` from that button stops them, because mail scanners open links on their own. A wrong key changes nothing.

### `GET /api/aws` (added 17 Dec 2026, Phase 6): live AWS proof

Used by the app's "How this runs on AWS" page (footer link, or `#aws` on the app address). It runs one Lambda function that reads one DynamoDB item and reports how the request ran. It returns no account id, no ARN and nothing about the caller, and the app never caches it.

```json
{
  "service": "SnowHelp API",
  "region": "ap-southeast-2",
  "request": { "lambda_request_id": "6f1c…", "api_request_id": "Xk2…=", "received_at": "2026-12-17T18:30:00.000Z" },
  "lambda": {
    "function_name": "snowhelp-AwsInfoFunction-AbC123", "version": "$LATEST", "runtime": "AWS_Lambda_nodejs22.x",
    "architecture": "arm64", "memory_mb": 256, "cold_start": true,
    "instance_started_at": "2026-12-17T18:29:59.500Z", "log_group": "/aws/lambda/snowhelp-awsInfo"
  },
  "dynamodb": {
    "ok": true, "table": "snowhelp-DistrictStatus", "read": "GetItem lahaul-spiti / forecast#latest",
    "read_ms": 14, "item_found": true, "forecast_fetched_at": "2026-12-17T23:00:00+05:30"
  },
  "schedules": [ { "job": "Ingest avalanche alerts and weather", "every": "1 hour", "by": "EventBridge" } ]
}
```

If DynamoDB can't be read, `dynamodb` is `{ "ok": false, "table": "…", "error": "Could not read DynamoDB just now." }` and the status is still 200. The same request ids are logged as one JSON line (`"msg":"aws-info"`), so the request can be found in CloudWatch Logs.

### `GET /api/places?q=<text>[&near=lat,lon]` (added 20 Dec 2026): find a starting town

Up to 5 places in India from Amazon Location Places (Geocode): `{ "places": [{ "name", "label", "lat", "lon" }] }`. `q` is 2 to 80 characters. Nothing is stored. Limited to 120 lookups an hour per network, shared with `/api/route`.

### `GET /api/route?from=lat,lon&district=<slug>` (added 20 Dec 2026): drive time

Car route from the start to the district's forecast point, from Amazon Location Routes (CalculateRoutes): `{ "duration_min", "distance_km", "source", "to" }`. 404 when there is no road route; 502 when the service is unavailable, and the app then lets the user set the drive time. The app rounds the time to 15 minutes and passes it to `/api/departure` as `duration_min`.

### `GET /api/speak` (added 19 Dec 2026): read aloud with Amazon Polly

- `?what=guide&id=<topic>&lang=en|hi`: a survival guide topic (`car`, `co`, `hypothermia`, `frostbite`), the same words the app shows. `Cache-Control: max-age=604800`; the app's service worker keeps it for offline use.
- `?what=verdict&district=<slug>&lang=en|hi`: the district's current verdict and headline (Hindi: a fixed sentence per verdict, since headlines are English). `Cache-Control: max-age=300`, never served from the app's cache.
- Response: `audio/mpeg` (MP3), voice Kajal (neural, bilingual). Only these texts can be spoken; anything else is 400 (`what` or `lang` missing) or 404 (unknown topic or district).

### Limits and errors (all endpoints)

- Browsers may call the API only from the SnowHelp site (and `localhost:5173` / `4173` for development). CORS is not a security wall for scripts; the limits below are.
- Whole API: 10 requests a second, bursts of 20 (API Gateway throttle). Over it: `429`.
- `POST /api/trips`: 20 trips an hour per network address. Over it: `429` with a plain message.
- `POST /api/distress`: never refused for volume. At most 30 new contact addresses an hour per network address get AWS's confirmation email; the SOS itself is always stored and sent to confirmed contacts.
- `POST /api/reports`: 3 an hour per phone, 20 per network address. `POST /api/watch`: 5 an hour per phone, 20 per network address.
- Bodies over 64 KB (2 KB for reports and watches) get `400 Request too large`. A body that isn't JSON gets `400 The request body must be JSON.` Every error is `{ "error": "<plain sentence>" }`; server faults never return stack traces.
- Network addresses are stored only as a hash, in counters that delete themselves after 2 hours.

### Feature switches

Each Phase 5 feature can be switched off without touching the rest.

- Backend: `sam deploy --parameter-overrides CrowdReports=off RouteAlerts=off` (either one). Switched-off endpoints return `404`, `status.reports` is `[]`, and the checker does nothing.
- Frontend: `VITE_FLAG_CROWD_REPORTS`, `VITE_FLAG_ROUTE_ALERTS`, `VITE_FLAG_P2P`, `VITE_FLAG_BLE` set to `off` in `frontend/.env.production.local`, then `.\deploy.ps1`. On one phone for testing: in the browser console, `localStorage.setItem('snowhelp:flags', '{"ble":false}')`.
- Each feature's screen sits inside its own error boundary, so if it crashes the rest of the app keeps working.

## Background jobs (not HTTP endpoints)

**`IngestFunction`** runs every hour (EventBridge schedule) and can be run by hand. It pulls the DGRE bulletin (today's and yesterday's, if not already stored), the road reports and the Open-Meteo forecasts into DynamoDB, and returns a summary such as `["avalanche 2026-12-16: bulletin 2026-27/45 saved for 6 districts", ...]`.

### `checkTrips`: every 5 minutes
1. Query the `by-status-deadline` index for `active` trips whose deadline has passed (and `alerting` claims older than 10 minutes).
2. **Claim** each one with a conditional write: `active → alerting`, only if it is still active and due. If two runs overlap, only one claim succeeds, so only one alert is sent.
3. Email every contact (SNS, one message each, filtered to that address), then mark the trip `alerted`.
4. If sending fails, the trip stays `alerting`. Ten minutes later the claim counts as stale and the next run retries, because a lost alert is worse than a late one.

### `checkWatches`: every 15 minutes (feature 14)
1. For each district with at least one watch, build today's verdict exactly as `GET /api/status` does.
2. Compare it with the verdict saved at the last run. An `unknown` verdict is never alerted on and never saved, so a missing data source can't cause a flood of "now unknown / now open again" mails.
3. On a real change (for example `caution` → `closed`), email each watcher through SNS, with a "Stop these alerts" link. The first run for a district only saves the verdict.
