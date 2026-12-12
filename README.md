# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/upayy9234-art/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/upayy9234-art/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern of the Sunken Vault** — a complete maze game for the browser. Five
procedurally-dug vault floors (seeded, so a maze can be replayed and shared),
each hiding a golden key, a locked golden exit gate, gems with a combo
multiplier, lantern-oil flasks, spike traps on a rhythm, violet portal pairs,
and hooded sentinels that pathfind through the corridors to hunt you. Your
lantern burns down and shrinks your circle of sight; the vault chart (minimap)
fills in as you explore, and every run is timed and step-counted against par.

Controls: WASD / arrow keys or touch joystick to move, mouse click to chart a
path the bearer walks, Shift to sprint (stamina), Space to dash (crosses
spikes), F for a flare that reveals the chart, P pause, H help, M mute.
All art is canvas-drawn and every sound is synthesized with WebAudio — no
assets, no libraries, no network requests.

Source layout: `game/src/config.js` (tuning), `random.js` (seeded RNG),
`maze.js` (digging + BFS pathfinding), `state.js` (the run: levels, sentinels,
traps, portals, scoring), `render.js` (vault, fog, chart panel, screens),
`input.js` (keyboard/mouse/touch), `audio.js` (synthesized SFX + drone),
`shots.js` (deterministic screenshot staging), `main.js` (loop).

## Run it

```sh
node serve.ts
# open http://localhost:8080
# hand-in build:
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
