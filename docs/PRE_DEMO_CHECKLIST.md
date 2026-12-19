# Pre-demo checklist

Do this in order before you record the video (Saturday) and again the hour before you submit (Sunday). Every command is PowerShell on your PC.

## 1. Deploy the latest code

```powershell
cd D:\SnowHelp; git pull
cd backend; npm ci; npm test; npm run build; sam deploy    # answer y
cd ..\frontend; npm ci; npm test; .\deploy.ps1
```

- [ ] `sam deploy` ends with `Successfully created/updated stack - snowhelp`.
- [ ] `deploy.ps1` ends with `Amplify: SUCCEED`.

## 2. Load fresh data

```powershell
aws lambda invoke --function-name snowhelp-IngestFunction-Dpqkz61CyAWP out.json; Get-Content out.json
aws lambda invoke --function-name snowhelp-CheckWatchesFunction-cxFofP1vdREH out.json
```

- [ ] The ingest output starts with `"ok":true` and the weather line has no `failed`.

## 3. Check the API from the PC

```powershell
$api = "https://9wdypoc2v7.execute-api.ap-southeast-2.amazonaws.com"
curl.exe -s "$api/api/aws"
curl.exe -s "$api/api/status?district=lahaul-spiti"
curl.exe -s -o NUL -w "%{http_code}`n" "$api/api/status?district=nowhere"    # expect 404
curl.exe -s -D - -o NUL -H "Origin: https://main.d1mgdn23xn0huf.amplifyapp.com" "$api/api/districts" | Select-String "access-control-allow-origin"
```

- [ ] `/api/aws` shows `"region":"ap-southeast-2"`, a `lambda_request_id` and `"dynamodb":{"ok":true`.
- [ ] Status for lahaul-spiti has a verdict, an avalanche source and a road block marked demo data.
- [ ] The unknown district gives 404.
- [ ] The CORS line shows the Amplify address.

## 4. Check the app on your phone

Open `https://main.d1mgdn23xn0huf.amplifyapp.com/?v=6` (the `?v=` makes the phone load the new version).

- [ ] Footer link **How this runs on AWS** shows live proof with a request id.
- [ ] Status, departure check, map, trip planner and the Stay safe screen all open.
- [ ] The **In an emergency call 112** line is visible.
- [ ] Crowd report: send one, see it in the dashed "Unverified" card.
- [ ] SOS to your demo inbox: the email arrives, with a Google Maps link to the right place.
- [ ] Airplane mode: open the app, the SOS screen and QR still work; turn signal back on and the queued SOS sends.
- [ ] Second phone scans the SOS QR and sees the details.

## 5. Get the demo accounts ready

- [ ] A demo email address (not your personal one) is the contact, and you clicked **Confirm subscription** in its first SNS email.
- [ ] A trip is running with a short deadline so the overdue email lands during recording.
- [ ] AWS console open in Sydney, signed in, on the CloudFormation stack. Order of screens: `docs/DEMO_AWS_CONSOLE.md`.
- [ ] Account id (top right) and real email addresses blurred or cropped.

## 6. Video and submission

- [ ] Video is 3:00 or less, uploaded to YouTube as **Unlisted** or **Public**, and it plays when signed out.
- [ ] Video shows AWS (the `#aws` page plus at least Lambda, DynamoDB, EventBridge, SNS and CloudWatch).
- [ ] Writeup done, with the architecture diagram from `docs/ARCHITECTURE.md`.
- [ ] Last secret check: `git grep -nE "AKIA|ASIA|aws_secret|BEGIN .*PRIVATE KEY|v1\.public\."` prints nothing.
- [ ] Repo `Repo-pr/SnowHelp` made **public** on Sunday, then open it in a private window to check.
- [ ] Submitted before Sunday 20 Dec, 11:59 PM IST.

## If something breaks during the demo

- **Map tiles missing:** the app says so and still shows coordinates. Carry on.
- **Old screens on the phone:** add a new `?v=` number to the address.
- **No email:** check the SNS subscription is **Confirmed**, then CloudWatch `/aws/lambda/snowhelp-distress`.
- **API errors:** CloudWatch → the function's log group → newest stream.

## Phase 7 checks on a phone (2 minutes)

- [ ] First open (or in a private tab): the walkthrough shows; **Skip** closes it and it doesn't come back on reload.
- [ ] Home shows three choices; **I’m stranded** is the red one at the bottom.
- [ ] Each choice opens its screen; **‹ Home**, the bottom bar and the phone's Back button all return home.
- [ ] I’m stranded shows Hindi under the English on the 112 bar, the big button and the form.
- [ ] Outdoors in daylight: the home screen and the verdict are readable at arm's length.

## After the 19 Dec deploy (5 minutes)

- [ ] `out.json` from the ingest run lists `warnings:` and `nearby:` lines, with no `ERROR`.
- [ ] Plan my trip → the picker shows **Sikkim** with Mangan (North Sikkim) and Gangtok; Ganderbal is no longer unknown.
- [ ] Under the verdict: **Listen** and **हिंदी में सुनें** play the verdict.
- [ ] **Official weather warnings** card shows warnings or "No official weather warning … in the latest alerts".
- [ ] **Nearest help** lists places with Map buttons (Call where a number is known), and still shows with airplane mode on.
- [ ] **Snow from space** shows a real satellite picture, not black. If yesterday is empty it steps back a day by itself and says which day. **Snow view** shows snow bright blue and clouds white.
- [ ] I'm stranded → Stay safe → **Save the spoken guide for offline**, then airplane mode → a topic's **Listen** still plays.
