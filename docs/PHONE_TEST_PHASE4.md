# Phone test: phase 4 (offline survival toolkit)

Deploy first (backend with `sam deploy`, then `frontend\deploy.ps1`), then open
https://main.d1mgdn23xn0huf.amplifyapp.com on your phone **with signal** once.

## Offline
1. Open **I’m stranded** → **Stay safe**. The green badge says "Saved on this phone".
2. Turn on airplane mode, close the app, open it again. Every tool below still works.

## CO safety timer (feature 17; a reminder, not a gas detector)
1. Tap **Start: engine is ON**. You see a 10:00 countdown to switch off and a 30:00 exhaust check.
2. Reload the page: the timer keeps counting.
3. Wait 10 minutes (screen on): full screen **TURN ENGINE OFF**, "Check the exhaust pipe for snow", beep and vibration. Tap **Engine is off**.
4. Tap **Stop the alarm timer** to end it.

## Fuel (feature 16)
1. Petrol car, 35 L tank, gauge Half, keep 5 L: shows "Heat for about …", the plan "run the engine 10 minutes, then off for 50", and the list of assumptions.
2. Type 1.5 in **Idling fuel use**: the answer gets shorter and the assumptions say "1.5 L/h, the figure you entered". Clear the box: it goes back to the default.

## Cold risk (feature 18)
1. −20 °C, 30 km/h, 15 minutes: "FEELS LIKE −33°C · RISK: HIGH", "Frostbite is likely in that time".
2. Tick **Wet skin or clothes**: risk goes up to VERY HIGH, with the reason shown.
3. With signal, tap **Fill in the weather here** and allow location: numbers fill in, with the Open-Meteo note.

## Avalanche timer (feature 13)
1. Tap **Start timer: someone is buried**. The time counts up; after 10 minutes the message changes.
2. Reload: it keeps counting. **Stop the timer** ends it.

## Survival guide (feature 11)
1. Tap **हिंदी**: all four topics show in Hindi. Tap **English** to switch back.
2. Every line has a source link.

## Storm check (feature 19, needs the new backend)
1. Plan my trip, any district: under "Next 24 hours" there is a "Storm check (next 48 h)" line.
2. On 17 Dec 2026 every district said "✓ No sharp pressure drop beyond the usual daily change". A watch or warning also says how far beyond the usual it is, and from when.

## Dead-zone warning (feature 12)
1. Plan my trip, **Leh**: "You may lose signal on this road" lists 3 routes with TRAI percentages.
2. **Chamoli**: says TRAI has not published a drive test there.
3. I’m travelling now: the short card is above the trip form.
