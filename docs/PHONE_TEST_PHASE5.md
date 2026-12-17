# Phase 5 two-device test plans

Two Android phones with Chrome (call them **A** and **B**), both with SnowHelp open from the live address after the Phase 5 deploy. Pull down to refresh once on each so the new version loads.

Do the plans in this order. If one fails, note what the screen said and move on: each feature sits behind its own switch, so a failure does not affect the rest of the app (docs/API.md, "Feature switches").

## 1. Crowd reports (feature 15)

1. A and B: pick the same district (for example Leh) on the Roads tab.
2. A: under the verdict, find the dashed card **What other travellers say** with the **Unverified** tag. It should say "No reports here in the last 24 hours."
3. A: **Report what you see**, pick "Road blocked", type "Snow at km 42", send.
   - Expect: the report appears in A's card at once.
4. B: reload. Expect the same report in B's card, marked Unverified. The verdict card above is unchanged.
5. B: send "Road blocked" too. Expect "Road blocked" with **2** phones in the summary.
6. A: try a note with a phone number (for example 9876543210) or a link (example.com). Expect a refusal message.
7. A: send 2 more reports (any kind). The 4th report in the hour should be refused with "You can send 3 reports an hour".
8. Turn A's mobile data off. Expect "Reports need signal." The rest of the Roads tab still works.

Pass: 3, 4, 5, 6 and 7 behave as described, and the verdict never changes because of a report.

## 2. Route alerts (feature 14)

Needs an email address you can open on A (use your own).

1. A: under the verdict, **Email me if this changes**. Choose "Manali to Leh". Expect it to say SnowHelp has no data for Kullu on this road.
2. Enter your email and send.
   - First time for this address: AWS sends a "Subscription Confirmation" mail. Open it and press **Confirm subscription**. (If you already confirmed it for trip alerts, a "SnowHelp alerts on for …" mail arrives instead.)
3. Wait for a real change, or force one for the test:
   - Run the checker once: `aws lambda invoke --function-name <CheckWatchesFunctionName> out.json` (the name is in the `sam deploy` outputs). The first run only saves today's verdicts; no mail.
   - A verdict change on the live data may take hours. To test now, temporarily add a closed demo road for Leh in `data/demo-roads.json`, `sam deploy`, run the ingest Lambda, then the checker again. Expect one mail: "SnowHelp: Leh is now CLOSED", with a DEMO DATA line. Undo the demo road afterwards.
4. In the mail, press **Stop these alerts**. Expect a page with a "Stop alerts" button. Press it. Expect "Done. You will get no more alerts for this subscription."
5. B: subscribe a second address to just one district (no route). Check it gets its own mails and not A's.

Pass: confirm mail or welcome mail arrives; exactly one alert per change; the stop button works; an `unknown` verdict never sends a mail.

## 3. Phone to phone over a hotspot (feature 8)

**One phone must create a hotspot. The other joins it.** No internet is needed after that; mobile data can be off on both.

1. A: Settings → Hotspot → turn it on. B: join A's hotspot in Wi-Fi settings. Turn mobile data off on both.
2. Both: SnowHelp → SOS tab → **No signal, someone nearby?** → **Phone to phone**.
3. A: **Start: show my code**. Allow the camera when asked (Chrome needs this to find the phone's own address, and the next step scans with it).
4. B: **Join: scan the other phone**, allow the camera, scan A's code. B now shows its own code.
5. A: **2. Now scan their code**, scan B's code.
6. Expect **Connected.** on both within about 20 seconds.
7. On each phone check, under **The other phone**: name, people, injuries, fuel and note from its "I'm stranded" details, GPS position, spot words, and a distance and direction.
   - Walk 20 m apart with GPS on. The distance should grow within a minute (updates every 30 s).
8. Messages: type on A, **Send to the other phone**. Expect it on B at once. Reply from B.
9. Turn A's hotspot off. Expect "The other phone disconnected" on B.

If it fails at step 6, the failure screen lists the addresses each phone offered. Send me a screenshot of both phones: that shows whether it's the hotspot network or Chrome hiding the address.

Pass: steps 6 to 8 work with mobile data off.

## 4. Bluetooth (experimental, feature 7)

**What it can't do:** a web page cannot make a phone discoverable over Bluetooth, so two phones running SnowHelp cannot find each other, and there is no mesh. This screen only shows what Chrome's Bluetooth support can do today.

1. A: Bluetooth on. SnowHelp → SOS → **No signal, someone nearby?** → **Bluetooth (experimental)**.
2. Expect the **Experimental** tag and the line "This is not a way to call for help, and it is not a mesh."
3. Expect "Bluetooth works in this browser." (On Windows or iPhone it should say there is no Web Bluetooth.)
4. Turn Bluetooth off on A, reopen the screen. Expect "Bluetooth is off or not available."
5. Bluetooth on again. B: put B in pairing mode (Settings → Bluetooth, keep that screen open), or use earbuds in pairing mode.
6. A: **Show Bluetooth devices near me**. Expect Chrome's chooser listing nearby devices. B may or may not appear: phones usually don't advertise in a way Chrome lists, which is exactly the limit above.

Pass: steps 2 to 4 behave as described and the chooser opens. Nothing on this screen claims a message was sent.
