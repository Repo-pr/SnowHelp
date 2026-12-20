# SnowHelp: winter hill-road safety, built on AWS

**Winter Hacks (WeMakeDevs x AWS), December 2026 · Team Nexora**

- Live app: https://main.d1mgdn23xn0huf.amplifyapp.com
- Demo video: https://youtu.be/vA_I5bdOyjk
- Code: https://github.com/Repo-pr/SnowHelp

> SnowHelp is not a replacement for emergency services. In an emergency call 112.

## The problem

Every winter, travellers get stuck on hill roads in Himachal, Uttarakhand, Jammu and Kashmir, Ladakh and Sikkim. Roads close without warning. Official avalanche warnings exist, but they sit in a daily PDF that travellers never see. Once you're stuck there's often no signal, and people die of cold, or of carbon monoxide from running the engine in a closed car.

## What we built

SnowHelp is a phone web app that keeps working offline once opened. It has three parts:

- **Before you go:** a verdict for each of eight districts (Low risk, Be careful, High risk, Danger or Check locally), set by the official DGRE avalanche level and by closures that live traffic reports on the main road. It gives the real drive time from where you start and the best daylight window to leave, with night hours shaded.
- **On the road:** a trip timer. If you don't check in by your arrival time, your contacts get an email with your last known location.
- **If you're stuck:** an SOS screen that tries every way out: email, an SMS you send yourself, a QR code another phone can relay, an offline queue that sends when signal returns, and a light and sound beacon. Survival tools work offline: a carbon monoxide safety timer, fuel and cold-risk calculators, and a guide in English and Hindi.

## Where AWS fits

The backend is one SAM template: 13 Lambda functions (Node 22, arm64) behind an API Gateway HTTP API, four DynamoDB tables with items that expire, and EventBridge schedules (data every hour, trip checks every 5 minutes, route alerts every 15). SNS sends the email alerts. Amazon Location Service draws the maps, finds the nearest hospitals and fuel, works out drive times and reads live traffic incidents. Amazon Polly reads the verdict aloud in Hindi. Amplify hosts the app, and CloudWatch keeps the logs. The in-app page "How this runs on AWS" shows a live Lambda request id you can find in CloudWatch.

## What was hard

- **There is no road-closure feed.** India publishes none for hill districts, so SnowHelp never claims a road is open. It reads what is official and says plainly what it doesn't know.
- **Getting DGRE's data.** drdo.gov.in refuses connections from outside India, and this AWS account only runs in Sydney. SnowHelp reads DGRE's alerts from NDMA SACHET, and fetches the full PDF through a tiny free relay in Mumbai that can only fetch DRDO pages.
- **Bulletins arrive late or in parts.** Each district shows the bulletin it really uses, with its date, and an older level is carried over for up to 72 hours, labelled as such.
- **Honest SOS.** A message isn't "sent" until someone can receive it, so the app says "Received · nobody emailed" when no contact has confirmed email alerts.

## Team

- **Priyanshu Raj** conceived SnowHelp and owns the product. He chose the problem, researched the official data, designed the product and the serverless AWS architecture, led the build of the backend and data pipeline, made the decisions, ran the deploys and tested it on real phones.
- **Aman Raj** worked on the frontend and usability: reviewing the screens on small phones, checking the English and Hindi wording on the emergency screens, and testing the SOS, trip-timer and offline flows.

## AI tools used

We built SnowHelp with Claude by Anthropic, through Claude Code and Claude Duet, for research, code, tests and documents. The product, its design and every decision are ours.

## What we did not build

- Real-time official road status, because no official feed exists.
- Satellite messaging, because a web page can't use it.
- Automatic SOS to the police or 112: the user always decides.
- SMS alerts, because SMS is blocked on this AWS account.
- A dashboard where officials could publish verified road status. That is the next step.

The full feature status, including what is still experimental, is in the README.
