# SnowHelp: what we store, and for how long

SnowHelp has no accounts and no login. This page lists everything the live deployment keeps.

## On your phone only

| What | Why | How to remove it |
|---|---|---|
| Your name, SOS contacts (emails and phone numbers) | So the SOS and trip forms are filled in for you | Clear SnowHelp's site data in Chrome |
| Last GPS position, last district, saved status, saved voice guide | So the app works with no signal | Clear SnowHelp's site data in Chrome |

## On the SnowHelp server (AWS, Sydney region)

| What | Why | Kept for |
|---|---|---|
| Trips: your name, destination, arrival time, contact emails and phones, location updates | To email your contacts if you don't check in | Deleted automatically 1 year after the trip's deadline (DynamoDB TTL) |
| SOS messages: your name, GPS position, people, injuries, fuel, message, contact emails | To email your contacts and let a relay phone confirm delivery | Deleted automatically 1 year after it was received |
| Crowd reports: report type and short note, with a hashed device id | To show other travellers | Deleted automatically after 7 days |
| Route alert sign-ups: your email and the districts or route | To email you when the verdict changes | Until you press "Stop these alerts" in any alert email |
| Contact email subscriptions in Amazon SNS | So AWS can deliver alert emails to confirmed contacts | Until the contact unsubscribes from the AWS email |
| Rate limits | To stop the service being used to spam people | Only a hash of the network address, per hour |

Logs in Amazon CloudWatch record errors and which trips were alerted, by trip id. They don't copy SOS messages, and they are deleted after 14 days.

## What we never do

- We never call or message 112 or any authority by ourselves. You always tap to send.
- We never sell or share data. Emails go only to the contacts you entered.

To have your data deleted before the automatic deletion, ask the person who runs this deployment through the repository's issue page.
