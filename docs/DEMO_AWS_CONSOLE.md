# AWS console screens for the demo video

About 60 to 75 seconds of the 3-minute video. Do it in this order, because each screen proves the one before it is real. Set the console region to **Asia Pacific (Sydney) ap-southeast-2** first (top right).

**Before recording:** blur or crop the account id (top-right menu) and any real email addresses (SNS subscriptions, DynamoDB items). Use a demo inbox as the contact so nothing private shows. Do steps 1 and 2 in the app just before, so there is fresh data to show.

## 0. In the app first (10 s)

1. On the phone or browser, open the app, scroll to the footer, tap **How this runs on AWS**.
2. Point at **Region ap-southeast-2**, the **Lambda request id**, **Cold start**, and the **DynamoDB read in N ms**. Copy the Lambda request id (you need it in step 3).

## 1. CloudFormation: one template, whole backend (8 s)

CloudFormation → **Stacks** → `snowhelp` → **Resources** tab. Scroll once: 11 Lambda functions, 4 DynamoDB tables, the HTTP API, 3 EventBridge rules, the SNS topic, the map key, the log groups. Say: "the whole backend is one SAM template, deployed with one command".

## 2. Lambda: the functions (8 s)

Lambda → **Functions** → type `snowhelp` in the search box. Show the list of 11, with runtime **Node.js 22.x** and architecture **arm64**. Click `snowhelp-CheckTripsFunction-…` → **Configuration** → **Triggers**: the EventBridge rule, every 5 minutes. (Optional: **Monitor** tab for invocations.)

## 3. CloudWatch Logs: the exact request from the app (12 s)

CloudWatch → **Logs** → **Log groups** → `/aws/lambda/snowhelp-awsInfo` → **Search all log streams** → paste the Lambda request id from step 0 → Enter. The `START RequestId …` line and the `"msg":"aws-info"` line appear with the same id the app showed. This is the strongest proof that the page is live.

## 4. DynamoDB: real data with sources (12 s)

DynamoDB → **Tables** → `snowhelp-DistrictStatus` → **Explore table items** → **Query**, partition key `district` = `lahaul-spiti` → **Run**. Open the `avalanche#…` item and expand `data`: show `source` and `issued_at` (the official bulletin the verdict came from). Then open `roads#demo` and point at `demo_data: true` ("road data is hand-entered and labelled demo data; we never invent it").

If you sent an SOS in the demo: `snowhelp-Distress` → **Explore table items** → the newest item (blur contact emails).

## 5. EventBridge: the schedules (6 s)

Amazon EventBridge → **Buses** → **Rules** (event bus `default`) → search `snowhelp`. Three rules: `rate(1 hour)` ingest, `rate(5 minutes)` trip checks, `rate(15 minutes)` route alerts.

## 6. SNS: the alert emails (8 s)

Amazon SNS → **Topics** → `snowhelp-trip-alerts` → **Subscriptions** tab. Show a **Confirmed** email subscription (blur the address) and click it once to show its **Subscription filter policy** `{"contact": [...]}`: each contact only gets their own messages. Then switch to the demo inbox and show the alert email that arrived.

## 7. Amplify: the hosting (5 s)

AWS Amplify → app **SnowHelp** → branch `main` → the latest deployment, **Deployed**, and the domain `main.d1mgdn23xn0huf.amplifyapp.com`.

## Optional, if there is time

- **Amazon Location Service** → **API keys** → `snowhelp-map-key`: allowed actions are only `GetTile` and `GetStaticMap`, and only from the SnowHelp site.
- **IAM** → **Roles** → any `snowhelp-GetStatusFunctionRole-…` → its inline policy allows only `dynamodb:Query` on two tables (least privilege).
