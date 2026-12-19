# Phase 3 phone test: "I'm stranded" in airplane mode

Use an Android phone with Chrome. It takes about 20 minutes. A second phone (any phone with a camera) helps for steps 9 and 13.

## Before you start (with internet)

1. **Load the new version.** Open https://main.d1mgdn23xn0huf.amplifyapp.com in Chrome (or the installed app). Close it fully and open it again.
   **Expect:** a short walkthrough the first time (Skip works), then a home screen with three choices: **Plan my trip**, **I’m travelling now**, **I’m stranded**. If you see the old five tabs instead, add `?v=` and a new number to the address and open it again.
2. **Setup.** I’m stranded → Send SOS → *Setup: who gets my SOS* → your name, **your own phone number** (with +91), and **your email** (the one you confirmed for trip alerts) → **Save**.
   **Expect:** the button changes to "✓ Saved".
3. **Online test (layer a).** Press **I'm stranded** → allow location when Chrome asks.
   **Expect:** "SOS STARTED" with your coordinates, ± metres and three spot words. Layer **a: Worked**, "Emailed 1 confirmed contact(s)". Within about a minute, an email **"SnowHelp SOS: <your name> is stranded"** arrives with a map link.
   Then scroll down → **Start a new SOS** → OK.

## In airplane mode

4. **Airplane mode on**, and make sure **Wi-Fi is off too**. Leave **Location on** (on Android, airplane mode does not turn GPS off).
5. **Open SnowHelp from the home screen** (or the same Chrome tab).
   **Expect:** the app opens normally, with the yellow "You are offline" bar.
6. **I’m stranded → Numbers.**
   **Expect:** all numbers with sources. Tap **112**: the dialer opens with 112. **Do not press call.** Come back.
   Type `pumice disdain passover` in *Find a place from spot words*. **Expect:** `32.37134, 77.246599`.
7. **I’m stranded → Send SOS:**
   - set People **2**
   - tick **Very cold, shivering or confused**
   - Fuel **Quarter**
   - type a short message
   - press **I'm stranded**.

   Stand near a window or go outside.
   **Expect:**
   - "Getting your GPS position…" (up to 20 s), then "SOS STARTED" with coordinates and spot words.
   - Layer **a: Queued**, "No connection. Queued: it will send automatically when signal returns, even if you close SnowHelp."
   - Layer **b: Queued**, "will send automatically".

   If indoors with no GPS, it says "No GPS position": go outside and press **Start a new SOS**, then try again.
8. **Layer c (SMS).** Tap **Text +91…**.
   **Expect:** your SMS app opens with the message filled in: SOS, your name, GPS, spot words, people 2, hypothermia, fuel quarter, a map link, "Please call 112". **Don't send it** (it can't go in airplane mode anyway). Go back to SnowHelp.
9. **Layer d (QR).**
   **Expect:** one QR code, with the SOS message in big text right under it in the same white box (for a helper to photograph). Scan it with a second phone's camera: it shows a link starting with `https://main.d1mgdn23xn0huf.amplifyapp.com/#sos=HELP_<name>_STRANDED_GPS-...`, readable before you open it.
   - Second phone online: it opens "SOMEONE NEEDS HELP".
   - Second phone has opened SnowHelp before, then internet off: the same page opens and says "No internet on this phone yet". Leave it open and turn internet back on: within a few seconds it shows "Their SOS has reached SnowHelp" and the contacts get the email, with no tap.
10. **Layer e (beacon).** Keep **Flashlight** and **Sound** ticked → **Start SOS beacon** → allow the camera if asked.
    **Expect:**
    - The screen flashes orange/white, the flashlight blinks and the phone beeps, all in short-short-short, long-long-long, short-short-short.
    - The panel says "🔦 Flashing SOS", "🔊 Beeping SOS", "📱 Screen will stay on".
    - If your phone can't control the flashlight from Chrome, it says "Not available…" instead. That is a phone limit, not a bug.

    Press **Stop**.
11. **Layer f (satellite).** Expand it.
    **Expect:** the warning that SnowHelp cannot use satellites and that Apple's and Google's satellite SOS do not work in India, then two instruction cards.
12. **Background Sync.**
    - **Close SnowHelp completely** (swipe it away from recent apps).
    - Turn **airplane mode off** and keep the phone unlocked for 1–3 minutes.

    **Expect:**
    - A second SOS email arrives **without opening the app**, with People 2, hypothermia signs and quarter tank.
    - Then open SnowHelp → I’m stranded: **a: Worked**, **b: Worked**, "Sent automatically after signal returned" (or "Delivered after signal returned").
    - Chrome sometimes waits a few minutes before a background send. If nothing has come after 5 minutes, open the app: it sends straight away itself.

## Optional

13. **Relay.** With the second phone online, scan the QR → it opens "SOMEONE NEEDS HELP" and sends by itself.
    **Expect:** "SnowHelp already had this SOS (it was sent before)". No third email.
14. **Clean up.** I’m stranded → Send SOS → **Start a new SOS** → OK.

Tell Claude the step number and what you saw for anything that did not match.
