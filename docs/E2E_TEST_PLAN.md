# SnowHelp end-to-end phone test (about 45 minutes)

Run this after the full deploy of 19 Dec (backend, ingest, frontend). It covers every feature once.
Use two Android phones with Chrome, called **A** (your main phone) and **B** (any second phone).
Live app: https://main.d1mgdn23xn0huf.amplifyapp.com

- **Tier 1 (about 20 min):** must work for the demo video. Fix these first if any fail.
- **Tier 2 (about 15 min):** shown or mentioned in the video and the writeup.
- **Tier 3 (about 10 min):** extras. A failure here is noted honestly, not fixed tonight.

The offline tests and two-device tests have their own sections after the tiers.

**How to report:** reply with the test ID and pass or fail, and for a fail say what the screen showed. For example: `T1.4 fail: no email after 10 min`. Screenshots help.

## Before you start (2 minutes)

1. On A, open the app with `?v=10` at the end of the address. Close Chrome fully and open the app again.
2. Have your email open on your PC so you can see alert emails arrive.
3. On your PC, get the name of the trip checker (you need it for T1.6):
   ```
   aws cloudformation describe-stack-resource --stack-name snowhelp --logical-resource-id CheckTripsFunction --region ap-southeast-2 --query StackResourceDetail.PhysicalResourceId --output text
   ```

---

## Tier 1: must work for the demo

| ID | What to do | What to expect | Pass if |
|---|---|---|---|
| T1.1 | First open on A (or clear site data first). | A 4-card walkthrough with **Skip** on each card, then a home screen with three choices: Plan my trip, I'm travelling now, I'm stranded (red, at the bottom). | Skip works, and the three choices show with Hindi under I'm stranded. |
| T1.2 | **Plan my trip** → pick **Lahaul-Spiti**. | A verdict card (Go, Caution or Closed) with a headline, the avalanche level from the DGRE bulletin and its time, roads marked **demo data**, and the 24-hour forecast. | Verdict, avalanche time and the demo data label all show. |
| T1.3 | Plan my trip → **Gangtok**. | Verdict from the demo roads. The avalanche part may say there's no current DGRE bulletin, because today's 17:30 bulletin did not include Sikkim. | It says plainly what's missing and invents nothing. |
| T1.4 | Under the verdict, tap **Listen**, then **हिंदी में सुनें**. | A spoken verdict in English, then in Hindi (Polly voice Kajal). | Both play, with the sound on. |
| T1.5 | Scroll to **Nearest help** in Plan my trip (Lahaul-Spiti or Leh). | Up to 3 hospitals, 3 police stations and 3 petrol pumps, each with distance, **Map**, and **Call** where a number exists. | The list shows and Map opens the place. Tap Call only to see the dialer, don't call. |
| T1.6 | **Dead man's switch, fast test.** Open the app with `?test=1` at the end of the address. Go to **I'm travelling now**. Start a trip with your own email as the contact. Arrival is already set 2 minutes ahead and the wait to **1 min (test)**. Press start. | The trip screen shows the deadline about 3 minutes away, an **I'm safe** button, and your contact as "✓ Will receive alerts". Use an email you already confirmed; a new one must press **Confirm subscription** in the AWS mail first. | The trip starts and the contact shows ✓. |
| T1.7 | Do nothing for 3 minutes, then run on your PC (paste the name from step 3): `aws lambda invoke --function-name <name> --region ap-southeast-2 out.json` | Within a minute, an email to your contact says you didn't check in, with your last location and a map link. `out.json` shows one trip alerted. | The alert email arrives **once**. Without the command it still arrives within about 7 minutes, from the 5-minute schedule. |
| T1.8 | Start a second test trip, and press **I'm safe** before the deadline. Run the same command after 3 minutes. | The trip ends. No alert email. | No email for the second trip. |
| T1.9 | **I'm stranded** → Send SOS → fill in Setup (name, your number, your email) → **Save** → press **I'm stranded** and allow location. | "SOS STARTED" with GPS, ± metres and three spot words. Layer a says Worked, and an email "SnowHelp SOS: <name> is stranded" arrives within a minute. | Email arrives with the map link. Then press **Start a new SOS** to reset. |
| T1.10 | Footer → **How this runs on AWS**. | A page listing the AWS services, with live proof from the running Lambda (function name, region, time). | Page opens at the top and the live proof loads. |

## Tier 2: shown in the video or the writeup

| ID | What to do | What to expect | Pass if |
|---|---|---|---|
| T2.1 | Plan my trip, any district: **Official weather warnings** card. | Either the IMD or state warnings for that district, each with sender, severity in words, end time and a source link, or "No official weather warning for … in the latest alerts". | One of the two shows, and the verdict above doesn't change because of a warning. |
| T2.2 | Plan my trip: **Snow from space**. | A real satellite photo around the district, not black. It may say it stepped back to an earlier day. Switch to **Snow view**: snow bright blue, cloud white. | A real picture loads in Photo and Snow view. |
| T2.3 | Plan my trip: **When should I leave?** | A suggested departure window from the forecast, with the reason. | A time and a reason show. |
| T2.4 | Plan my trip: **Storm check (next 48 h)** line, and for **Leh** the "You may lose signal on this road" card. | A storm line with its reason, and 3 Leh routes with TRAI figures. For Chamoli, it says TRAI has no drive test there. | Both cards show as described. |
| T2.5 | I'm stranded → **Stay safe** → **CO safety timer** → Start: engine is ON. Reload the page. | A 10:00 countdown that keeps counting after the reload. Then press **Stop the alarm timer**. (You already saw the full alarm work on 18 Dec, so no need to wait 10 minutes.) | The countdown survives the reload. |
| T2.6 | Stay safe → **Fuel**: petrol, 35 L, Half, keep 5 L. Then **Cold risk**: −20 °C, 30 km/h, 15 min. | "Heat for about …" with the plan and assumptions, then "FEELS LIKE −33°C · RISK: HIGH". | Both give an answer with the assumptions shown. |
| T2.7 | Stay safe → survival guide → **हिंदी**, then the **Listen** button on one topic. Then **Save the spoken guide for offline**. | All topics in Hindi, spoken in Hindi, and a message once the guide is saved. | Text, voice and saving all work. |
| T2.8 | I'm stranded → **Numbers**. Type `pumice disdain passover` in *Find a place from spot words*. | All numbers with sources. The spot words give `32.37134, 77.246599`. | Numbers show and the spot words decode. |
| T2.9 | Use the bottom bar and the phone's **Back** button from several screens. | Back returns to the home screen instead of closing the app. Each screen has "‹ Home". | You can always get home in one tap. |

## Tier 3: extras

| ID | What to do | What to expect | Pass if |
|---|---|---|---|
| T3.1 | I'm stranded → Send SOS → **Start SOS beacon** (Flashlight and Sound ticked). | Screen flashes, flashlight blinks and the phone beeps the SOS pattern. If Chrome can't use the flashlight, it says "Not available…". | Screen and sound work. The flashlight is a bonus. |
| T3.2 | Plan my trip → **Email me if this changes** → pick a district → your email. | A "Subscription Confirmation" mail from AWS, or "SnowHelp alerts on for …" if you confirmed before. | The mail arrives. (A real change-alert needs a verdict change, so it isn't tested tonight.) |
| T3.3 | Plan my trip: the map. | The district map loads with the forecast point. | The map shows. |

---

## Offline tests (airplane mode, about 8 min, phone A)

Open the app once with signal first, then turn on **airplane mode with Wi-Fi off and location on**.

| ID | What to do | What to expect | Pass if |
|---|---|---|---|
| O1 | Close the app fully and open it again. | It opens with the yellow "You are offline" bar. Plan my trip shows the last saved status with its time. | The app opens and shows saved data with its age. |
| O2 | I'm stranded → **Numbers**, then **Nearest help**. | Numbers and the saved nearest places still show. Tap 112: the dialer opens. Don't call. | Both lists work offline. |
| O3 | I'm stranded → Send SOS: People 2, tick **Very cold**, Fuel **Quarter**, a short message → **I'm stranded**. | "SOS STARTED" with GPS. Layer a says **Queued** and will send when signal returns. | Queued, no error. |
| O4 | Look at the QR box. Tap **Text +91…**. | One QR with the SOS text under it in one white box. The SMS app opens with the message filled in. Don't send. | Both show correctly. |
| O5 | Stay safe → the guide → **Listen** on the topic you saved in T2.7. | The saved Hindi or English audio plays offline. | It plays. |
| O6 | Close the app fully. Turn airplane mode off and keep the phone unlocked for 1–3 minutes. | A second SOS email arrives **without opening the app**, with People 2, hypothermia signs and quarter tank. If nothing after 5 minutes, open the app and it sends straight away. | The queued SOS email arrives. |

Then I'm stranded → Send SOS → **Start a new SOS** to reset.

## Two-device tests (about 10 min, phones A and B)

| ID | What to do | What to expect | Pass if |
|---|---|---|---|
| D1 | A: start an SOS (T1.9 or O3). B: scan A's QR with the camera, while B is online. | B opens "SOMEONE NEEDS HELP" with A's details. If A's SOS was already sent: "SnowHelp already had this SOS". | B shows A's SOS, with no duplicate email. |
| D2 | B has opened SnowHelp before. Turn B's internet off, scan A's QR, then turn B's internet back on. | "No internet on this phone yet", then within seconds "Their SOS has reached SnowHelp", with no tap. | The relay sends by itself when signal returns. |
| D3 | A and B: Plan my trip → same district → **Report what you see** → "Road blocked" from both. | Both reports show as **Unverified**, with "2 phones" in the summary. The verdict doesn't change. | Reports show on both phones and the verdict is untouched. |
| D4 | **Phone to phone:** A turns on its hotspot, B joins it, mobile data off on both. Both: I'm stranded → **No signal, someone nearby?** → **Phone to phone** → Connect → scan each other's codes. | **Connected.** within about 20 seconds. Each shows the other's details and distance. Messages go both ways. | Connected, and a message arrives each way. |
| D5 | A: **Bluetooth (experimental)** screen. | The Experimental tag, a line saying it can't send messages yet, and Chrome's device chooser when you tap **Show Bluetooth devices near me**. | The screen is honest and the chooser opens. Nothing claims a message was sent. |

---

## After testing

Reset A: I'm stranded → **Start a new SOS**, and end any trip still running.

Send Claude your results by ID. Claude fixes failures in this order: Tier 1, offline, Tier 2, two-device, Tier 3. Then the feature status table in the README is updated so that only features you confirmed say **Working**.
