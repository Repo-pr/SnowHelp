# SnowHelp architecture on AWS

Everything runs in one AWS region, **ap-southeast-2 (Sydney)**, and the whole backend is one SAM template (`backend/template.yaml`) deployed with `sam deploy`. GitHub draws the diagram below; to get a picture for slides, open this file on GitHub and take a screenshot.

```mermaid
flowchart TB
  user(["Traveller's phone<br/>SnowHelp PWA, works offline"])
  contacts(["Family and friends<br/>email inbox"])
  helper(["Passer-by's phone<br/>scans the SOS QR"])

  subgraph aws["AWS, region ap-southeast-2 (Sydney)"]
    amplify["AWS Amplify Hosting<br/>serves the app over HTTPS"]
    location["Amazon Location Service<br/>map tiles, India borders"]
    api["Amazon API Gateway, HTTP API<br/>/api/*, CORS, rate cap 10 per second"]

    subgraph lambdas["AWS Lambda, Node.js 22 on arm64 Graviton"]
      status["getStatus<br/>verdict"]
      departure["departure<br/>leave-before window"]
      districts["listDistricts"]
      trips["trips<br/>dead man's switch"]
      distress["distress<br/>I'm stranded"]
      reports["reports<br/>crowd reports"]
      watch["watch<br/>route alert sign-up"]
      awsinfo["awsInfo<br/>live AWS proof"]
      speak["speak<br/>read aloud"]
      ingest["ingest"]
      checktrips["checkTrips"]
      checkwatches["checkWatches"]
    end

    subgraph ddb["Amazon DynamoDB, on-demand"]
      tStatus[("DistrictStatus<br/>avalanche, roads, forecast")]
      tTrips[("Trips")]
      tDistress[("Distress")]
      tCommunity[("Community<br/>reports, alerts, rate limits")]
    end

    eb["Amazon EventBridge rules<br/>every 1 h, 5 min, 15 min"]
    sns["Amazon SNS topic<br/>snowhelp-trip-alerts, email"]
    logs["Amazon CloudWatch Logs<br/>one log group per function"]
    polly["Amazon Polly<br/>voice Kajal, Hindi and English"]
    places["Amazon Location Places<br/>hospitals, police, fuel"]
  end

  subgraph outside["Official and open data, read by ingest"]
    sachet["NDMA SACHET<br/>DGRE avalanche alerts,<br/>IMD and state weather warnings"]
    dgre["DGRE bulletin PDF"]
    meteo["Open-Meteo<br/>snow, wind, pressure"]
  end

  user -->|loads app| amplify
  user -->|map tiles| location
  user -->|HTTPS| api
  helper -->|relays SOS| api

  api --> status & departure & districts & trips & distress & reports & watch & awsinfo & speak
  speak --> polly
  speak --> tStatus
  ingest -->|weekly| places
  user -->|satellite picture| nasa["NASA GIBS<br/>MODIS snow cover"]

  status --> tStatus
  status --> tCommunity
  departure --> tStatus
  awsinfo --> tStatus
  trips --> tTrips
  distress --> tDistress
  distress --> tTrips
  reports --> tCommunity
  watch --> tCommunity
  trips -.->|rate limit| tCommunity
  distress -.->|rate limit| tCommunity

  eb -->|every 1 h| ingest
  eb -->|every 5 min| checktrips
  eb -->|every 15 min| checkwatches

  ingest --> sachet & dgre & meteo
  ingest --> tStatus
  checktrips --> tTrips
  checkwatches --> tStatus
  checkwatches --> tCommunity

  trips --> sns
  distress --> sns
  watch --> sns
  checktrips --> sns
  checkwatches --> sns
  sns -->|email| contacts

  lambdas -.-> logs
```

## The four flows

1. **Is my road safe?** Every hour an EventBridge rule runs `ingest`, which reads NDMA SACHET (DGRE avalanche alerts), the DGRE bulletin and Open-Meteo, and saves one record per district and source in DynamoDB `DistrictStatus`. The app calls `GET /api/status` through API Gateway; `getStatus` reads that table and works out open, caution, closed or unknown. Phones keep the last answer for offline use.
2. **Dead man's switch.** `POST /api/trips` stores the trip in `Trips` and subscribes each contact to the SNS topic (they confirm once). Every 5 minutes `checkTrips` looks for trips past their deadline and publishes one email per contact through SNS, exactly once.
3. **I'm stranded.** `POST /api/distress` stores the SOS once in `Distress` and emails confirmed contacts through SNS. If the phone has no signal, the service worker retries it later (Background Sync), or a passer-by scans the QR and their phone sends it.
4. **Community.** Crowd reports and route alerts live in `Community`. Every 15 minutes `checkWatches` compares each district's verdict with the last one and emails subscribers through SNS when it changes.

What each service does, and the feature it powers: [AWS_USAGE.md](AWS_USAGE.md).
