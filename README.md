# STRIKER KILAT

[![best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/ucildacling-art/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/ucildacling-art/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original 5v5 & penalty shootout arcade soccer game built for the make.fun [best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty.

**Kilat FC** (Blue/Gold) takes on **Bara FC** (Red/Amber) across two playable modes: **PERTANDINGAN 5v5** (1-, 2-, or 3-minute matches) and **ADU PENALTI** (5-kick alternating shootout with sudden death) — featuring 2.5D lofted ball physics, smart passing, pressing AI, goalkeeping, crowd reactions, and synthesized WebAudio sound effects completely offline with zero external assets.

## Controls

| Action | Input |
| :--- | :--- |
| **Move / Aim / GK Move** | `WASD` or Arrow Keys (or Mouse in Adu Penalti) |
| **Pass to Best Teammate (5v5)** | `X` (or Right Click) |
| **Charge & Shoot** | Hold & Release `Space` (or Left Click) |
| **Sprint (5v5)** | Hold `Shift` (uses Stamina, regenerates while walking) |
| **Pause / Resume** | `P` or `Esc` |
| **Mute / Unmute Sound** | `M` or Top-Right Sound Button |

## Features

- **Two Game Modes (`PERTANDINGAN 5v5` & `ADU PENALTI`)**: Play full 5v5 matches or jump straight into a 5-kick alternating penalty shootout (Kilat FC shoots first, player aims & shoots then controls the goalkeeper on Bara FC's turn, seeded AI keeper/kicker, early clinch detection, and sudden death if tied 5–5).
- **2.5D Ball Physics**: Grass friction, air drag, gravity and turf bounce, shrinking ball elevation shadow, speed trails on hard shots, goalpost collisions, and rippling goal nets.
- **Match Flow & Stadium Atmosphere**: Duration selector (`1 MIN`, `2 MIN`, `3 MIN`), referee whistles, goal celebration with confetti, camera shake, and jumping spectators, plus a full-time summary screen with match stats and instant Play Again.
- **Zero-Network Static Build**: All rendering and WebAudio synthesis run locally inside `game/`.

## Project Structure

- `game/index.html` — Static game page (`1280x720` responsive canvas).
- `game/src/config.js` — Pitch geometry, physics constants, team kits, and 5v5 formations.
- `game/src/random.js` — Deterministic Mulberry32 seeded PRNG.
- `game/src/physics.js` — Ball kinematics, friction, bounces, goal detection, and match clock.
- `game/src/ai.js` — Teammate selection, pass targeting, formation positioning, and goalkeeper/opponent AI.
- `game/src/input.js` — Keyboard, mouse, and pointer input controller.
- `game/src/audio.js` — Procedural WebAudio whistles, kicks, post clangs, and crowd roar.
- `game/src/render.js` — Pitch, 3D-perspective goals, players, ball, crowd, particles, and HUD rendering.
- `game/src/penalty.js` — Penalty shootout rules, turn/round progression, early clinch & sudden death, and seeded AI choices.
- `game/src/shots.js` — Deterministic `?shot=start|play|penalty|goal|end&seed=1` presets for screenshots.
- `game/src/main.js` — Game loop and match state machine.
- `tests/logic.test.js` — Pure logic unit tests (`node --test`).
- `serve.ts` — Local static server (`node serve.ts`).
- `main.ts` — Entry builder producing `dossier.json` via `vendor/makefun-game.ts`.

## Local Commands

```bash
# Run pure logic unit tests
node --test tests/logic.test.js

# Play locally in browser
node serve.ts

# Build dossier output locally
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
