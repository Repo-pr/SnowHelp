# How the Stay safe screen works things out

Every number on the Stay safe screen comes from one of the formulas below. Sources are listed in [SOURCES.md](SOURCES.md). All of it runs on the phone, with no signal.

## 1. Fuel runtime (`frontend/src/lib/fuel.ts`)

- Idling fuel use, measured with load (heater, lights) by Argonne National Laboratory, converted from US gallons per hour (1 gal = 3.785 L):
  - small petrol car (2 L): 0.29 gal/h = **1.1 L/h**
  - small diesel car (2 L): 0.39 gal/h = **1.48 L/h**
  - big engine (4.6 L): 0.59 gal/h = **2.23 L/h**
  - The user can type their own figure instead.
- Fuel in the tank = tank size × gauge fraction (or the litres the user types).
- Usable fuel = fuel in tank − fuel the user wants to keep for driving out.
- Engine hours = usable ÷ (rate × 1.25). The 1.25 is our own safety margin, because the gauge and the measured rates are both rough.
- The plan is 10 minutes of engine each hour (CDC), so waiting hours = engine hours × 6.

Worked example: 35 L tank at 1/4, keep 5 L, small diesel.
8.75 − 5 = 3.75 L usable. 3.75 ÷ (1.48 × 1.25) = 2.03 h of engine, so about 12 h 10 min of waiting.

## 2. CO safety timer (`frontend/src/lib/coTimer.ts`)

- Engine on: alarm after **10 minutes** ("Turn engine off").
- Exhaust check: alarm every **30 minutes** while the timer runs ("Check the exhaust pipe for snow"). Running the engine resets it, because snow can block the pipe while it runs.
- Times are stored as clock times in localStorage, so a reload or a closed tab does not lose them. When the page comes back it works out which alarms are due.

## 3. Wind chill and cold risk (`frontend/src/lib/windchill.ts`)

- NWS/Environment Canada formula (2001), in °F and mph:
  `WCT = 35.74 + 0.6215·T − 35.75·V^0.16 + 0.4275·T·V^0.16`
  We convert °C and km/h in and out. At 4 mph (6.4 km/h) or less, the wind chill is the air temperature.
- Risk bands (Environment Canada, by wind chill in °C):

| Wind chill | Risk | Frostbite on exposed skin |
|---|---|---|
| above −10 | low | — |
| −10 to −27 | moderate | — |
| −28 to −39 | high | 10 to 30 min |
| −40 to −47 | very high | 5 to 10 min |
| −48 to −54 | severe | 2 to 5 min |
| −55 and colder | extreme | under 2 min |

- Our own rule: wet clothes or skin, or wind over 50 km/h, raises the risk one level. Environment Canada says wet skin cools faster and frostbite comes faster above 50 km/h, but gives no number, so we use one level.
- Checked against published charts: 0°F and 15 mph gives −19°F (NWS chart). −20°C and 30 km/h gives −33°C (Canada table).

## 4. Avalanche timer (`frontend/src/lib/avalanche.ts`)

From Haegeli et al., CMAJ 2011 (Canadian burials):
- under 10 min: the realistic target for companion rescue
- under 18 min: more than 91% survive
- 18 to 35 min: survival falls steeply to about 34%
- after 35 min: few survive
The timer only shows how long it has been. It does not replace training or rescuers.

## 5. Storm warning (`backend/src/lib/pressure.ts`)

- Input: Open-Meteo hourly `surface_pressure` that the hourly ingest job already fetches: 3 forecast days plus the 7 days before today (`past_days=7`). No new job, schedule or permission.
- **The daily swing.** Air pressure rises and falls every day on its own (the atmospheric tide), lowest around 4 pm. Its top-to-bottom range is up to about 3 hPa in the tropics and subtropics, but under 1 hPa in the UK. The Met Office thresholds below were set for the UK. At our mountain points the usual swing in the forecast is much bigger than the tide alone: on 17 Dec 2026 the usual 3-hour change was up to 5.1 hPa down in the afternoon at Leh and 7 hPa up in the morning at Lahaul-Spiti and Ganderbal. Applied raw, the thresholds turned Leh's ordinary afternoon dip (7.5 hPa, of which 5.1 is usual) into a "warning".
- **Our correction (our own method, not official).** Indian forecasters have corrected pressure changes for the normal daily variation since at least 1951 (S.N. Sen, Mausam). We do it with the data we have:
  1. For each hour of the day, the usual 3-hour change = the median of that change over every day we have at this point (7 past + 3 forecast, at least 5 needed). The median keeps one stormy day from moving it much.
  2. Storm signal = forecast 3-hour fall − usual 3-hour fall at that hour.
- Met Office pressure tendency words, applied to the storm signal: 3.6 to 6.0 hPa in 3 h is "falling quickly" → **watch**. More than 6.0 hPa is "falling very rapidly" → **warning**.
- If the forecast is missing or older than 12 hours, or there are fewer than 5 days for an hour, or fewer than 12 three-hour pairs in the window, the level is **unknown**, never a guess.

Worked example: at 14:00 the pressure usually falls 1.5 hPa by 17:00. The forecast says 655.0 hPa at 14:00 and 649.5 hPa at 17:00 tomorrow, a fall of 5.5 hPa. 5.5 − 1.5 = 4.0 hPa beyond the usual, so a **watch** from about 14:00. A forecast fall of 3.6 hPa at the same hour was a watch under the old rule; now it is 3.6 − 1.5 = 2.1 hPa beyond the usual, so none.
