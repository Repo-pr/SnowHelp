# SnowHelp: winter hill-road safety, built on AWS

**Winter Hacks (WeMakeDevs x AWS), December 2026**

- Live app: https://main.d1mgdn23xn0huf.amplifyapp.com
- Demo video: _add the YouTube link here_

> SnowHelp is not a replacement for emergency services. In an emergency call 112.

## The problem

Every winter, travellers get stuck on hill roads in Himachal Pradesh, Uttarakhand, Jammu and Kashmir and Ladakh. Roads close without warning, and official avalanche alerts sit in PDF bulletins that travellers never see. Once you're stuck there's often no mobile signal. People die of cold, and of carbon monoxide from running the engine in a closed car.

## What I built

SnowHelp is a phone web app (PWA) that keeps working offline once it has been opened. The home screen offers three choices, Plan my trip, I’m travelling now and I’m stranded, and the emergency screens are in English and Hindi. It has a modern, high-contrast design that stays readable in glare, with one icon set, one typeface and motion that switches off when the phone asks for less.

- **Before you go:** a go / caution / closed / unknown verdict for each district, built from the official DGRE avalanche bulletin, NDMA SACHET alerts and the Open-Meteo forecast, with the real drive time from where you start (your location or a town you search) and the best time to leave. India has no machine-readable feed of road closures, so road status is a labelled demo scenario that never decides the verdict. Today every district therefore shows **Unknown**, led by the official avalanche level and a prompt to check with local police, unless DGRE's avalanche level closes it. SnowHelp would rather say "we don't know" than show a green light it can't back up.
- **On the road:** a trip timer. If you don't check in by your arrival time, your contacts get an email with your last known location.
- **If you're stuck:** an SOS screen that tries every way out: email through SnowHelp, an SMS you send yourself, one QR code another phone can scan to pass the SOS on (even if neither phone had signal at first), an offline queue that sends when signal returns, and a light and sound beacon. It tells you honestly what happened: "Received · nobody emailed" when no contact has confirmed email alerts, and setup checks which contacts will really get the email. It also has a carbon monoxide safety timer (a reminder, not a gas detector), a fuel and cold-risk calculator, survival steps and local emergency numbers.
- **Community:** road reports from other travellers, and email alerts for a route you watch.
- **Nearest help and read aloud:** the nearest hospitals, police stations and fuel for the district, saved on the phone, and the verdict and survival steps spoken in Hindi or English.
- **Official warnings and a view from space:** IMD and state weather warnings for the district, read every hour from NDMA SACHET, and yesterday's NASA satellite picture of the area with a snow-cover layer.

Districts covered: Lahaul-Spiti and Shimla (HP), Uttarkashi and Chamoli (Uttarakhand), Ganderbal (J&K), Leh (Ladakh), and Mangan (North Sikkim) and Gangtok (Sikkim).

## Honesty rules

- SnowHelp never invents data. If there's no official report, the verdict is `unknown` and the app says why.
- Hand-entered road data is labelled "demo data" in the API and in the app.
- SnowHelp never contacts emergency services by itself. The user always taps to send, and every screen shows "In an emergency call 112".
- It does not claim satellite messaging works from a browser, because it can't.
- What it stores and for how long is listed in [PRIVACY.md](PRIVACY.md): trips and SOS messages delete themselves after a year, crowd reports after 7 days.

## Known limitations

- Road status is demo data in all eight districts until an official feed or a verified admin source exists.
- Phone to phone over a hotspot and the Bluetooth screen are experimental; a web page cannot make phones find each other over Bluetooth.
- Alerts are email only: SMS sending is not available on this AWS account.
- The full feature status, with what has been confirmed on a real phone, is in the README.

## Where AWS fits

The whole backend is one AWS SAM template, deployed to Sydney (ap-southeast-2).

- **AWS Lambda:** 13 functions, Node.js 22 on arm64.
- **Amazon API Gateway:** HTTP API with throttling and CORS limited to the app.
- **Amazon DynamoDB:** 4 on-demand tables (district status, trips, distress, community), with items that expire on their own.
- **Amazon EventBridge:** ingest every hour, trip checks every 5 minutes, route alerts every 15 minutes.
- **Amazon SNS:** email alerts, each contact filtered to their own messages.
- **Amazon Location Service:** map tiles, Places search for the nearest help and for your starting town, and Routes for the real drive time.
- **Amazon Polly:** reads the verdict and survival steps aloud in Hindi and English (neural voice Kajal).
- **Amazon CloudWatch:** logs for every function.
- **AWS Amplify Hosting:** the PWA.

The in-app page **How this runs on AWS** shows a live Lambda request id, region and DynamoDB timing that you can find in CloudWatch. Details are in [ARCHITECTURE.md](ARCHITECTURE.md) and [AWS_USAGE.md](AWS_USAGE.md).

## AI tools used

I built SnowHelp with Claude by Anthropic, through Claude Code and Claude Duet, for planning, code, tests and docs. I designed the product, made the decisions and tested it on real phones.
