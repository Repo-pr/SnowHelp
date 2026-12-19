# SnowHelp demo video script (3 minutes or less)

Record on a phone screen recorder (Android: Quick Settings → Screen record, sound on). Record the AWS console part on the PC. Cut both together; keep it under 3:00.

**Set up before recording:** open the app once with signal (`?v=12`), Skip the walkthrough, Save SOS Setup with your confirmed email, and have phone B ready to scan a QR. Have the trip alert email from the `?test=1` run (test T1.7) already in your inbox. Blur your AWS account id and email addresses in editing.

| Time | Screen | Say |
|---|---|---|
| 0:00–0:15 | Home screen | "Every winter, travellers get stuck on Himalayan roads with no signal. SnowHelp helps before, during and after: plan, travel, or I'm stranded." |
| 0:15–0:50 | Plan my trip → **Leh** | "The avalanche level comes from DGRE's official bulletin. There's no official road feed in India, so instead of guessing, SnowHelp says **Unknown**. The demo roads below are labelled and never decide the verdict." Scroll: official weather warnings from NDMA SACHET, the NASA satellite picture (switch to Snow view), tap **हिंदी में सुनें** for 3 seconds (Amazon Polly), then **Nearest help** (Amazon Location). |
| 0:50–1:15 | I'm travelling now | "Start a trip timer. If I don't check in, my contacts get an email with my last location." Show the form, then cut to the alert email in your inbox. |
| 1:15–1:55 | I'm stranded → Send SOS | Tap **I'm stranded**. "It tries every way out." Show step a (Worked, emailed 1 confirmed contact), the SMS step, then the QR: scan it with phone B. "Another phone can pass my SOS on, even with no signal at first." Quick cut: airplane mode, the SOS says Queued. |
| 1:55–2:10 | Stay safe | The carbon monoxide safety timer ("a reminder, not a detector") and the cold-risk answer. "All of this works offline, in English and Hindi." |
| 2:10–2:50 | AWS (PC) | Footer → **How this runs on AWS** on the phone, then the console in the order in [DEMO_AWS_CONSOLE.md](DEMO_AWS_CONSOLE.md): Lambda list (12 functions), API Gateway, DynamoDB items, EventBridge schedules, SNS topic, Amazon Location, Polly, CloudWatch log with the same request id. "One SAM template, Sydney region, no servers." |
| 2:50–3:00 | Home screen | "SnowHelp is not an emergency service. In an emergency, call 112." |

**Tips:** speak slowly, show each screen for at least 3 seconds, and don't show any personal phone number or email unblurred.
