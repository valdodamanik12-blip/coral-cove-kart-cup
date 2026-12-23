# coral-cove-kart-cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/valdodamanik12-blip/coral-cove-kart-cup/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/valdodamanik12-blip/coral-cove-kart-cup/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

🏝️ **Coral Cove Kart Cup** — a complete tropical kart racer in plain static
files. Eight karts line up on a sunset island circuit for three laps: drift
the lighthouse hairpin to charge a mini-turbo, smash the glowing ? crates for
a turbo chili, a coconut, a soap shield or a sunscreen slick, ride the cyan
boost pads, and gamble on the sandy hairpin shortcut. Trailing racers draw
better items, so last place can still pull the golden pineapple and come
back. Seven AI rivals race the line, brake for corners, drift, and use their
items with intent. Position, lap counter, race clock, live order, minimap,
countdown lights and a finish standings screen are all in; every sound is
synthesised with WebAudio, so the game loads nothing from the network.

**Controls:** WASD / arrow keys drive · Shift or Space drifts (release for a
mini-turbo) · E / Enter / click uses the item · P pauses · M mutes · R
restarts. Mouse players can hold the on-screen pedals and click the item slot.

The screenshots in `screenshots/` are real renders of the game itself: the
starting grid under the countdown lights, a lap-2 fight through the
lighthouse hairpin, a golden-pineapple comeback, and the finish standings.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open
`game/index.html`. The hand-in program is `main.ts` (Node 22, standard
library only): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

Source layout: `game/src/config.js` (tuning, racers, items),
`game/src/track.js` (the circuit spline), `game/src/karts.js` (physics, AI,
items), `game/src/render.js` (the island painter and HUD),
`game/src/input.js`, `game/src/audio.js`, `game/src/main.js` (race loop).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
