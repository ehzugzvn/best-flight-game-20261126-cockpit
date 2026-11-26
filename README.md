# Meridian Courier — a cockpit flight sim

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![make.fun · rank](https://make.fun/badge/best-flight-game-20261126-0057/ehzugzvn/best-flight-game-20261126-cockpit/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![make.fun · reward](https://make.fun/badge/best-flight-game-20261126-0057/ehzugzvn/best-flight-game-20261126-cockpit/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A cockpit-view flight simulator built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057). You sit in the cockpit of a little courier plane over a low-poly island: lit instruments, a spinning prop, runways, rings and weather — and every landing is judged.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server — no network needed, everything is local). Pick a sortie on the menu (click, or press `1`/`2`/`3`, then Enter):

1. **First Solo** — take off from Meridian Field, fly one circuit, land back home.
2. **Island Hop** — fly the ring line east to North Cove and land there. Rings pay 150 pts each.
3. **Storm Courier** — gusts, low cloud, half a tank. Same hop, much less forgiving.

### Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Pitch (pull up / push down) |
| ← / → | Roll — bank to turn |
| W / S (or Shift / Ctrl) | Throttle up / down |
| F | Flaps (slower stall, more drag) |
| G | Gear up / down |
| C | Cockpit / chase camera |
| P | Pause |
| M | Sound on / off |
| R | Restart sortie |

### Flying it well

- **Throttle discipline:** full throttle burns fuel fast and past 88 m/s the airframe takes damage. Cruise around 60–70%.
- **Turn discipline:** bank to turn, but past ~57° of bank you bleed speed and take damage. Level the wings to stop turning.
- **Stall:** below ~30 m/s (23 with flaps) the wing drops and you sink. Nose down, full throttle.
- **Landing:** gear down, flaps down, slow (under ~46 m/s), gentle (under ~4.5 m/s sink), on the centreline. A good landing scores up to 100 and pays 3× in points. Land anywhere else, too fast, too hard, or with the gear up, and it is a crash.
- **Fuel:** flame-out means a glide to the nearest runway. Storm Courier starts at 55% — plan the hop.

Score = rings (150 each) + landing quality + fuel left + time bonus − damage. Land at the wrong field and the landing bonus still counts, but the mission briefing will notice.

## What is in the repo

- `game/index.html` + `game/style.css` — the shell.
- `game/src/flight-model.js` — pure flight physics (speed, pitch, roll, stall, overspeed/overbank damage, fuel, touchdown judging).
- `game/src/terrain.js` — deterministic island heightfield, perspective projection, sky/clouds/runways/rings rendering.
- `game/src/instruments.js` — cockpit panel: artificial horizon, airspeed, altimeter, fuel/damage, throttle lever, annunciator lamps, compass tape, HUD.
- `game/src/missions.js` — the three sorties, ring checks, scoring.
- `game/src/audio.js` — WebAudio engine hum, wind, warning beeps, ring chimes. No audio files.
- `game/src/input.js` — keyboard state.
- `game/src/main.js` — game loop, menu, pause, results, and deterministic `?shot=` states for screenshots.
- `main.ts` — Node 22 stdlib only: copies `game/` + `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json`.
- `vendor/makefun-game.ts` — the make.fun dossier library, unchanged.
- `screenshots/` — renders of the real game from headless Chromium.

All art, names and sounds are original. No real aircraft, places or brands.

## Screenshots

The game supports deterministic staged states for screenshots: `?shot=cover`, `?shot=takeoff`, `?shot=landing`, `?shot=rings`.
