[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Rifat7600/racing-game-20261202-1/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Rifat7600/racing-game-20261202-1/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Metro Rush GP — Bayline Street Circuit

An original arcade street-circuit racing game for the
[make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

Race 3 laps around the Bayline Street Circuit, a day-time city loop with a
hairpin, a chicane and a long bay straight. Six cars on the grid, you start
last — brake early, cut the corners, and mind the traffic.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network request is made; all sound is synthesized with WebAudio.

- **↑ / W** accelerate, **↓ / S** brake and reverse
- **← → / A D** steer, **SPACE** handbrake (drift)
- **P** pause, **M** mute, **R** race again after the finish

The HUD shows your position, lap, race time, best lap, a live minimap and
your speed. First across the line after 3 laps wins.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `buildDossier`.
- `game/index.html` — canvas, HUD and screens.
- `game/src/track.js` — the circuit: Catmull-Rom loop, arc-length table,
  gates, and the deterministic city around it.
- `game/src/car.js` — arcade car physics with drift, wall and car
  collisions, and the AI driver.
- `game/src/audio.js` — synthesized engine, skid, impact and beep sounds.
- `game/src/race.js` — grid, countdown, laps, positions, timing, particles.
- `game/src/render.js` — city, road, cars, particles and the minimap.
- `game/src/main.js` — game loop, input, screens and `?scene=` presets.

## Screenshots

`?scene=cover`, `?scene=race`, `?scene=crash` and `?scene=menu` open
deterministic snapshots of the game for the entry's screenshots.

## License

MIT — see `LICENSE`.
