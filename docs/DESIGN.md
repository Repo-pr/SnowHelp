# Design rules (phase 7)

SnowHelp has to work for a stranger who opens it once, outdoors, in glare, with cold hands, often holding the phone in one hand.

## Structure

- **Home is a dashboard, the bottom bar navigates:** a banner for a running trip or open SOS; Your destination (district picker, verdict, avalanche, snow, lowest temperature, wind, calculated sunrise and sunset, button to the full plan); the official bulletin with sources; Emergency help (Call 112, the destination state's numbers, 1033); the Before you go checklist; all districts; links to the survival guide and walkthrough.
  - Plan my trip: district verdict, departure check, dead-zone warning, traveller reports, route email alerts.
  - I’m travelling now: trip timer (check in / I’m safe), plus a link to the stay-safe tools.
  - I’m stranded: Send SOS · Stay safe (survival guide, fuel and CO timers, cold risk, avalanche timer) · Numbers. Phone to phone and Bluetooth hang off Send SOS.
- **Stranded** sits at the right of the bottom bar, in red with the 🆘 logo, on every screen.
- **Every screen, home included,** has the bottom bar (Home, Plan, Travelling, Stranded) within thumb reach, with the current screen highlighted. Sub-screens also have a "‹ Home" button at the top. The phone’s Back button returns to the home screen instead of leaving the app.
- If an SOS is open or a trip is running, SnowHelp opens straight on that screen, not on the home screen, and the walkthrough never shows.

## Colour

- **One accent colour, `--accent` #0b4fb3:** every button, link, focus ring, selected state and slider.
- **Emergency red, `--sos` #c62828:** only Call 112, I’m stranded and SOS actions. It is the same red as a Closed verdict, and both always come with words.
- **Status colours** (open green, caution yellow, closed red, unknown grey) are never the only signal: each verdict has a word and an icon, each road has a word chip, the departure strip has a slider that reads out the time and verdict.
- Navy is the header background, not an accent.
- The SOS beacon keeps its orange/white flash: that is a signal for rescuers, not part of the interface.

## Type

- **One typeface:** the phone’s own UI font (`system-ui`), which also has Devanagari for the Hindi lines. Base size 17 px. Monospace only for codes a person may need to copy.

## Language

- English and Hindi on the emergency screens: the 112 bar, the I’m stranded button and form, the SOS cascade headings, the relay page a passer-by sees, the Numbers heading and the stranded sub-tabs. The Hindi sits under the English as real text (`lang="hi"`), not behind a toggle, so a reader of either language finds the button. The survival guide already has a full English / हिंदी switch.
- The Hindi was written for this app and has not been checked by a professional translator.

## Accessibility

- Every tap target is at least 48 × 48 px; the home paths are 96 px tall, the bottom bar 64 px.
- Visible focus ring (3 px, accent colour) on every control; DOM order is reading order.
- Every input has a visible label; icons are `aria-hidden` and never carry meaning alone.
- Text contrast meets WCAG AA. An axe-core check of all screens on 19 Dec found no contrast, label or landmark problems (the version before phase 7 had contrast failures on every screen).
- The walkthrough is a labelled modal dialog: focus moves to its main button, Escape or Skip closes it, and it never shows again once closed.

## 19 Dec: one icon set and one typeface
- **Icons:** [Lucide](https://lucide.dev) (ISC licence) replaces emoji on the home screen, the bottom bar, Call and Text buttons, Nearest help and Listen. Icons are `aria-hidden`; every button keeps its text label.
- **Typeface:** Inter for Latin text and Noto Sans Devanagari for Hindi, self-hosted in `frontend/src/assets/fonts/` (SIL OFL 1.1, licences beside the files) and precached, so they work offline. Tabular figures for times and distances.

## 20 Dec: Apple-style refinement (replaces the reverted "design v2")
Based on Apple's Human Interface Guidelines (Color) and Apple's guidance on fonts:
- **Layout:** iOS grouped style: a light grey page (#f2f2f7) with white, rounded content groups, hairline separators, a white navigation bar with a large title, an iOS segmented control and a translucent tab bar that tints only the current tab.
- **Colour:** one tint colour for actions (blue #0a5bd6). Status uses Apple's system colours in their increased-contrast variants (green #007a2d, red #d70015, yellow #ffcc00 with black text, grey #6c6c70), because Apple notes colours look darker and more muted in bright sunlight. Every text pair passes WCAG AA; axe finds nothing. Colour is never the only signal: every verdict and chip has words.
- **Typeface:** the device's own system font first (`-apple-system`), which is SF Pro on iPhone and Mac. Apple's font licence doesn't allow embedding SF Pro on a website, so other phones get the self-hosted Inter.
- **Look (20 Dec, owner's choice):** the original navy header, red emergency bar and blue accents from the audit stage (e7a6bcc), kept with every later feature: Plan my trip rows and glance tiles, drive time, the fuller home screen and the bottom bar on every screen.
- **SOS logo:** the original 🆘 stays on the home screen, the tab bar and the walkthrough, at the owner's request.
- **Motion:** short fade-and-rise on screens, a sheet animation for the walkthrough, a press-down on buttons; off with reduced motion.
- **Plan my trip as a list:** under the verdict, four at-a-glance tiles (avalanche level, snow in 24 h, lowest temperature, wind). Roads, avalanche and the 24-hour forecast open from rows inside the verdict card. The other cards (when to leave, warnings, nearest help, snow from space, signal, traveller reports, email alerts) are rows with an icon tile and a one-line summary that open in place. The page is less than half as long. Nearest help is a compact list with round call and map buttons.

- **Laptop (960 px and wider):** the emergency bar and header run full width, the four destinations (Home, Plan, Travelling, Stranded) sit in a bar under the header, home and Plan use two columns, and content is at most 1180 px wide. Tablets get a 760 px column.
- **Finding things:** home lists every tool under Before you go, On the road and If you're stuck; a tap opens the right screen and, on Plan, the right row.
