# The Lantern Cartographer

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Siksuk72/lantern-cartographer/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Siksuk72/lantern-cartographer/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Wren is a lantern cartographer, and five underground galleries are flooding.
Before the water takes them, she charts each maze by lamplight: the parchment
chart in the corner inks in only what her lantern has actually touched, brass
keys hide in dead ends behind locked gates, and the wardens — Keeper Brine,
Keeper Silt and Keeper Vane — patrol the corridors and hunt her light.

Reach the glowing EXIT stair in each gallery before the rising water does.
Five named galleries of growing size: The Drowned Antechamber, Gallery of
Bells, The Silt Library, Keeper's Crossing, and The Last Stair. Every run is
timed and counted — time, steps, keys, oil, water, and percent charted — and
each gallery ends with a surveyor's certificate and a star rating.

## How to play

- **WASD / arrow keys** — walk (smooth movement, walls bump)
- **Mouse** — aim the lantern cone; the chart inks what the light touches
- **Space** — lantern flare: burns oil, reveals a wide circle of chart, and
  scatters nearby wardens
- **Click** — drop a chalk mark (limited) so wrong turns stay wrong only once
- **P** pause, **M** mute, **R** restart the gallery

Oil drains as the lamp burns; oil fonts in quiet corners refill it. A warden
who catches you spills oil and steals ten seconds of water-time. If the flood
clock runs out, the gallery resets but your inked chart survives. Mazes are
generated from a seed, so the same seed always floods the same way
(`?seed=7` by default). All sound is generated with WebAudio — no audio files,
no network requests, no external assets.

## Run it

Serve the `game/` folder with any static file server and open `index.html`,
for example:

```sh
cd game && python3 -m http.server 8080
# then open the local address it prints
```

Hand-in (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/src/maze-forge.js` — seeded maze generation, gates, keys, routes
- `game/src/cartographer-map.js` — fog-of-war parchment chart / minimap
- `game/src/keepers.js` — warden patrol, chase, scatter
- `game/src/lantern.js` — oil, aimed light cone, flare
- `game/src/water-clock.js` — rising water and the run timer
- `game/src/hud-panels.js` — ledger, survey column, title/pause/certificate
- `game/src/sound-weaver.js` — all WebAudio sound, generated
- `game/src/gallery-data.js` — the five named galleries
- `game/src/main.js` — input, loop, maze painting, screenshot states
