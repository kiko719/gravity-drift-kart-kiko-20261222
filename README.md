# Gravity-Drift Kart

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/kiko719/gravity-drift-kart-kiko-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/kiko719/gravity-drift-kart-kiko-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A kart racer where **gravity is the steering**. You race 7 rival karts over
3 laps of a sunset sky circuit — and at every checkpoint gate, the track's
gravity lean flips left, right or level. The road banks, a giant arrow
shows the new pull, and your kart slides downhill unless you fight it.

- **Drift against gravity** (hold `SPACE` while steering into the pull) to
  charge boost — the meter turns blue, orange, then gold for a max boost.
- **Ride the high banked wall**: the glowing orange edge is the fast line,
  and wall-riding charges drift boost at full rate.
- **Item orbs** arc over the brave line: ⚡ boost, ◆ shield (rivals bounce
  off you), ◎ magnet (orbs fly to you). Press `E` to use one.
- Bump a rival unshielded and you spin out. Position, lap counter, minimap,
  speed and the gravity arrow are always on screen; cross the checkered
  finish arch first to win.

## Play

Open `game/index.html` in a desktop browser — no build step, no network.
Or serve the repo root: `node serve.ts`, then http://localhost:8080.

Controls: `↑/W` accelerate, `↓/S` brake, `←/→` or `A/D` steer,
`SPACE` + steer drift, `E` use item, `P` pause, `M` mute, `R` restart.
Mouse: hold the left/right half to steer, double-click to use an item.

## Layout

- `game/` — the playable game as static files (`src/track.js` circuit and
  gravity zones, `src/main.js` race logic, rendering and HUD,
  `src/sprites.js` canvas-drawn karts/orbs/scenery, `src/audio.js` synth)
- `main.ts` — Node 22 hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — grid, drift, item and finish renders of the game itself
  (staged with `?shot=grid|drift|item|finish`, same renderer and HUD)

Everything is original: idea, art, names and sounds are drawn and
synthesised in code. MIT licensed.
