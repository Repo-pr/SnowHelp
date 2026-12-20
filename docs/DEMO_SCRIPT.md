# SnowHelp demo video script (3:00 maximum)

Record the phone with its screen recorder (Android: Quick Settings → Screen record, with sound), and the AWS console on the PC. Cut them together and keep it under 3:00.

## Before you record

- Open the live app once with signal and `?v=26` on the address, so the phone has the newest version. Skip the walkthrough.
- **SOS Setup:** save your own email, already confirmed (it shows ✓ Will receive alerts).
- **Trip email ready:** 15 minutes before, open the app with `?test=1`, start a trip with your own email and don't check in. The email arrives 3 to 8 minutes later (1-minute wait, then the checker runs every 5 minutes). You'll film starting a trip live and cut to this email.
- Pick **Ganderbal** or **Leh** for Act 1: they show today's DGRE bulletin (High risk, orange).
- Have the AWS console open in tabs: Lambda, DynamoDB (DistrictStatus table), EventBridge rules, CloudWatch log group for the status function.
- Blur your AWS account id, email address and phone number when editing.

## Scenes

| Time | On screen | Say |
|---|---|---|
| **0:00–0:25** The problem | A still photo or the home screen, then the red 112 bar | "Every winter, travellers get stuck on Himalayan roads. Roads close without warning, avalanche warnings sit in PDFs nobody reads, and once you're stuck there's no signal. SnowHelp helps before you go, on the road, and when you're stranded." |
| **0:25–1:10** Act 1: verdict and departure | Home → pick **Ganderbal**: the orange **High risk** box and "Orange avalanche alert (level 3)". Scroll to **Built on official and satellite data**. Open **Plan my trip**: tap **Use my location** or search a town, show the drive time, then slide the **When should I leave?** bar: night hours hatched, the green best-time bar in daylight. 2 seconds of **Snow from space**. Tap **हिंदी में सुनें** for 3 seconds | "The verdict comes from DGRE's official avalanche bulletin and live traffic on the main road. India has no road-closure feed, so SnowHelp never says a road is open. It works out the real drive time with Amazon Location, and only suggests leaving when you'll arrive before dark. Amazon Polly reads it aloud in Hindi." |
| **1:10–1:50** Act 2: dead man's switch | **I'm travelling now**: fill arrival time and your contact, press **Start trip**, show the deadline and the **I’m safe** button. Cut to your inbox: the SnowHelp trip alert email with the last known location | "Start a trip timer. If I don't check in by my arrival time, SnowHelp emails my contacts with my last location, through Amazon SNS. For this video I used a one-minute test timer." |
| **1:50–2:35** Act 3: no signal | Turn on **airplane mode** on camera. **I'm stranded** → **Send SOS** → **Send now without waiting for GPS**: the steps show email Queued, the SMS step, the QR code, the offline queue. Show the **beacon** (screen flash) for 2 seconds. Then **Stay safe**: start the **Carbon monoxide safety timer**, then open **Fuel** ("How long will my fuel keep us warm?") and enter a fuel level | "No signal. The SOS tries every way out: it queues the email for when signal returns, opens an SMS, and shows a QR code another phone can scan and pass on. The beacon helps rescuers find you. And while you wait, it tells you when to open a window so you don't breathe in carbon monoxide, and how long your fuel will keep you warm. All of this works offline." |
| **2:35–3:00** AWS and close | Phone: footer → **How this runs on AWS** (live request id). PC: Lambda list (13 functions), DynamoDB item with its source, EventBridge schedules, CloudWatch log with the same request id. End on the home screen | "It's one SAM template on AWS: Lambda, API Gateway, DynamoDB, EventBridge, SNS, Location Service, Polly and Amplify. Here's the same request in CloudWatch. SnowHelp is not an emergency service: in an emergency, call 112." |

## What to rehearse

1. **The departure slider.** Practise sliding slowly from night into the daylight window, so the best-time bar is clearly visible.
2. **Airplane mode on camera.** Turn it on from Quick Settings in one swipe, then go straight to **I'm stranded**. Turn it off before the AWS scene.
3. **The CloudWatch match.** Copy the request id from the app's AWS page and search for it in the log group before recording, so you know where it is.
4. **Saying the Act 3 lines in 45 seconds.** It's the longest speech, so read it aloud twice with a timer.

## If it runs long, cut in this order

1. Snow from space (saves 3 s).
2. The Hindi read-aloud (saves 4 s); mention Polly in the AWS scene instead.
3. The beacon (saves 3 s).
4. The fuel calculator; keep the CO timer, which is the bigger life-saver (saves 6 s).
5. Shorten the AWS console to Lambda and CloudWatch only (saves 8 s).

Never cut the 112 line, the "never says a road is open" line, or the trip alert email.
