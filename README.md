# Aurora Post Odyssey — 20 Routes, 10 Planes, 5 Modes: Storm Boss, Aurora Rings, Cargo & Rescue

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ZyanMicky/flight-dec20-v4-src/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ZyanMicky/flight-dec20-v4-src/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete seaplane flight game for the make.fun flight bounty. Fly the mail
around an archipelago in chase view under four skies — turquoise day, ember
sunset, lantern night and violet aurora: thread rings in order, drop cargo
crates onto painted pads, swoop low over rescue beacons to pick up
castaways, dodge radio towers, birds and wandering storm cells, watch fuel,
hull and the stall warning — then land on the home runway. In **Storm Boss**
mode a giant typhoon with a health bar hunts you down; every aurora ring you
thread tears 34% out of it.

## What's inside

- **20 postal routes** — seeded island layouts across day / sunset / night /
  aurora skies, rising wind, storms and par times
- **10 seaplanes** — unlockable by lifetime score, each with its own speed,
  turn rate, tank, hull and crate capacity
- **5 mission modes** — Reef Rings, Cargo Drops, Rescue Beacons, Grand Tour,
  and Storm Boss (aurora rings vs the TYPHOON KAIJU health bar)
- **4 hangar upgrade tracks × 3 levels** — engine, wings, tank, armour,
  bought with banked score and folded into the plane's real stats
- **8 achievement badges** with in-flight toast popups, floating score
  popups and a combo meter that drains as the combo window closes
- Lit instruments: speed and altitude dials, compass tape, heading readout,
  fuel/hull/throttle bars, route-line minimap with numbered objectives and
  your flown breadcrumb trail, objective arrow + distance
- Synthesized engine/chime audio, pause, win/lose results with badge tally

## Play

Open `game/index.html` in a desktop browser, or run `node serve.ts` and visit
http://localhost:8080. No network, no build step.

Controls: ←→ bank · ↑↓ climb/dive · Q/E throttle · SPACE drop crate ·
P pause · M mute · mouse picks route/plane/mode/upgrades in the hangar and
can steer.

## Layout

- `game/index.html` + `game/src/` — the game (`data.js` catalogue,
  `world.js` archipelago + storm boss, `render.js` canvas art + HUD,
  `game.js` flight model + objectives, `audio.js` WebAudio synth)
- `main.ts` — hand-in program: verifies the 20/10/5 catalogue and the
  screenshot budget, copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — maker's renders (cover, sunset ring run, aurora storm
  boss, hangar with upgrades)

Built for [make.fun](https://make.fun/r/3p4skphc) by ZyanMicky
(flight-dec20-v4-src). MIT licensed.
