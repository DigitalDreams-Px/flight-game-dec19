# Kestrel Relief Run

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/DigitalDreams-Px/flight-game-dec19/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/DigitalDreams-Px/flight-game-dec19/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete original flight game for the desktop browser. You fly the
*Kestrel*, a little orange rescue plane, over an invented coastal valley —
sea and lighthouse to the west, a river town in the middle, pine ranges and
wind turbines to the east, and one grass-strip runway by the harbour.

Four sorties, each with its own sky and weather:

1. **Coastal Mail** — thread six orange rings down the coast at morning, then land.
2. **River Rescue** — fly the river low at midday, drop a medicine crate on the red cross, then land.
3. **Range Crossing** — climb through pine passes at dusk in gusting wind.
4. **Storm Relief** — rain, a crosswind, rings, a relief drop, and a dark strip.

Speed bleeds in climbs and hard turns, the nose drops in a stall, fuel and
wind turn every sortie into decisions, and every landing is graded from
GREASED IT to CRASH on sink rate, speed, alignment and centreline.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step, no assets to load — the
whole valley, aircraft, instruments and sound are drawn and synthesised
in code.

Pick a sortie with **1–4** or a click, press **ENTER** (or the FLY button),
thread every orange ring in order, make the supply drop if you are carrying
one, then land on Harbour Strip and stop.

## Controls

| Input | Action |
|---|---|
| ↑ / W, ↓ / S | Pitch up / down |
| ← → / A D | Roll into a turn |
| Mouse drag | Pitch and roll |
| Mouse wheel | Throttle |
| SHIFT / R, CTRL / F | Throttle up / down |
| G | Landing gear |
| SPACE | Drop the supply crate |
| B | Air brake |
| C | Chase view ⇄ cockpit with lit gauges |
| P / ESC | Pause |
| H | Help |
| M | Mute |

The HUD shows airspeed and altitude tapes, a compass ribbon with heading,
an artificial horizon, throttle, fuel, score, time against par, a valley
chart minimap, and an objective arrow with distance. The cockpit view adds
a lit six-pack of gauges and a moving yoke.

## Run the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` with the vendored make.fun library. Node 22.18 or later.

## Structure

- `main.ts` — deterministic dossier hand-in program
- `vendor/makefun-game.ts` — make.fun kit library, unchanged
- `game/index.html` — page shell
- `game/src/config.js` — sorties, skies and tuning
- `game/src/world.js` — deterministic valley geography and props
- `game/src/flight.js` — flight model, stall, wind, landing grades
- `game/src/render.js` — canvas 3D terrain, rings, runway, aircraft, cockpit
- `game/src/hud.js` — instruments, minimap and screens
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — procedural WebAudio engine, wind and chimes
- `game/src/main.js` — game state, objectives and scoring
- `screenshots/` — four real renders of the game (cover first)

## Licence

MIT — see `LICENSE`.
