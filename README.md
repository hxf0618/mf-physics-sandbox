# mf-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hxf0618/mf-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/hxf0618/mf-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Tumbleworks** — a 2D physics sandbox game. Build with bouncy balls, steel
crates and wooden planks, then smash-test your structure with a wrecking
ball or watch it stand under the gold flag.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No build step, no network requests.

- **Tools** — Ball (B), Crate (X), Plank (P, drag to set length and angle),
  Wrecker (W), Delete (D). Click to spawn; drag a part to throw it.
- **Actions** — Smash test (T) swings the wrecking ball into your build,
  Pause (Space), Gravity on/off (G), Clear (C).
- **Goal** — build a tower that reaches the gold flag (5.2 m). The HUD
  shows your tower height, part count and goal status.

## How it works

An original rigid-body engine written for this game (`game/physics.js`):
circles and oriented boxes with SAT collision, sequential impulses with
friction, and a 2×2 block solve for two-point face contacts so stacks stand
instead of walking themselves over. Rendering is plain canvas 2D
(`game/renderer.js`), sounds are synthesized live with WebAudio
(`game/audio.js`), and the toolbar and game loop live in `game/toolbar.js`
and `game/main.js`. No libraries, no copied assets.

## Screenshots

`1-tower` — a five-storey crate tower reaching the flag. `2-collapse` — the
same tower mid-collapse with the wrecking ball swinging in. `3-bridge` — a
plank bridge across the ledges with balls rolling over it. `4-smash` — the
wrecking ball mid-swing at the standing tower.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=rgp2h1ss&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
