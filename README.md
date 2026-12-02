# Ember Circuit GP

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun rank](https://make.fun/badge/best-racing-game-20261202-2000/bbulls013/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![make.fun reward](https://make.fun/badge/best-racing-game-20261202-2000/bbulls013/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete top-down racing game that plays offline in a desktop browser from
static files. Built for the make.fun bounty
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000).

## The game

- **Two circuits** — Ember Loop (fast, flowing, one punishing hairpin) and
  Harbor Serpent (tight esses where grip beats top speed), each drawn from a
  closed spline with kerbs, a checkered start/finish line and a starting grid.
- **Three cars with distinct silhouettes and handling** — Dart 2000 (balanced
  wedge), Mule GT (planted, grippy box) and Wasp R (fastest, nervous sleek).
- **Five AI rivals** that brake for curvature, pick their own lines and
  rubber-band gently so the pack stays close for all three laps.
- **Real race structure** — start lights, a halfway checkpoint so the finish
  line only counts when the lap is honest, lap counter, live position, race
  clock, best/last lap, speedometer in km/h and a minimap.
- **Feel** — handbrake drifts with smoke and skid marks, kerb scrapes with
  sparks, off-road drag, speed lines and a camera that breathes with speed.
- **Sound** — a synthesized engine hum, countdown beeps, scrape noise and a
  finish jingle, all generated with WebAudio (no audio files).

## Controls

- WASD / arrow keys — drive
- Space — handbrake (drift)
- R — reset to track · P — pause · M — mute · T — toggle mouse steering
- Mouse — pick track and car in the menu, click START RACE

## Play it

Serve the `game/` folder with any static HTTP server and open `index.html`,
or run the bundled helper:

```
node serve.ts
```

then open http://localhost:8080. No build step, no network requests: every
file the game loads lives under `game/`.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with the vendored make.fun
library in `vendor/makefun-game.ts`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; loads `game/src/game.js`
- `game/src/track-data.js` — circuit definitions and spline sampling
- `game/src/car-physics.js` — the arcade car model (grip, drift, off-road)
- `game/src/ai-driver.js` — rival steering, braking and rubber-banding
- `game/src/render.js` — world, cars and effects drawing
- `game/src/hud.js` — lap counter, speedometer, minimap, menus, results
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/game.js` — race state machine, laps, positions, camera
- `screenshots/` — four real renders of the game (start grid, mid-race pack,
  final-lap drift, finish results); the first by name is the cover

Screenshots were taken with headless Chrome against the game's own
`?shot=` poses, which place the same cars, track and HUD the game draws in
play at deterministic mid-action moments.

MIT licensed — see `LICENSE`.
