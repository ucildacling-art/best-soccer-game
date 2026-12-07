# STRIKER KILAT — Implementation Plan

Original 5v5 arcade soccer game for the `best-soccer-game-20261207-1600` competition.
Anchor: `711fdb3be53202e804452369a0bf081d9ff40393` (drand round `34618776`).

## Architecture & File Responsibilities

### Static Game (`game/`)
- `game/index.html`: Zero-network static page hosting the `1280x720` game canvas and ES module entrypoint.
- `game/src/config.js`: Pitch geometry, goal dimensions, physics constants, team identities (`KILAT FC` blue vs `BARA FC` red), 5v5 formations, and match durations (`60` / `120` / `180` seconds).
- `game/src/random.js`: Deterministic Mulberry32 seeded PRNG (`createSeededRng`).
- `game/src/physics.js`: 2.5D ball movement, grass friction, air drag, gravity & turf bounce, pitch boundary & goalpost collisions, goal detection, shot/pass impulses, player-ball dribbling, player separation, and match clock stepping.
- `game/src/ai.js`: Active teammate switching, smart pass-target selection, dynamic formation positioning, goalkeeper tracking/diving/clearing, and opponent pressing/shooting AI.
- `game/src/input.js`: Unified keyboard (WASD/Arrows, `X` pass, `Space` charge/shoot, `Shift` sprint, `P`/`Esc` pause, `M` mute, `Enter`), mouse, and touch controls mapped to `1280x720` coordinates.
- `game/src/audio.js`: Procedural WebAudio sound effects (referee whistles, ball kicks, pass taps, goalpost clang, crowd roar, UI clicks) with mute toggle.
- `game/src/render.js`: Textured mowed grass pitch, full markings, 3D-perspective goals with rippling nets, animated 5v5 players with readable jersey numbers & shadows, elevated ball with shrinking shadow & speed trail, reactive terraced crowd, particles, broadcast scoreboard HUD, and menu/goal/pause/full-time overlays.
- `game/src/shots.js`: Deterministic query-parameter shot presets (`?shot=start|play|goal|end&seed=1`) for reproducible screenshots.
- `game/src/main.js`: Core game loop and state machine (`menu` -> `kickoff` -> `playing` -> `goal` -> `paused` -> `fulltime`).

### Root Entry & Tooling
- `vendor/makefun-game.ts`: Verbatim copy from kit (`sha256: dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).
- `main.ts`: Node 22 stdlib-only submission builder copying `game/` and `screenshots/` to output and writing `dossier.json` via `buildDossier`.
- `serve.ts`: Node 22 static HTTP server for local playtesting (`game/`).
- `shots.json`: Screenshot preset manifest.
- `tests/logic.test.js`: Pure logic tests executed via `node --test`.
- `README.md`: Game overview, controls, architecture, local run commands, and competition badges.

## TDD & Verification Plan
1. Write failing `tests/logic.test.js` covering seeded RNG, ball friction & loft, goal detection (inside vs outside posts, crossbar height), pitch containment, and match clock termination.
2. Implement `config.js`, `random.js`, and `physics.js` until all tests pass.
3. Build remaining modules, root scripts, and capture 4 `1280x720` JPEG screenshots (`<= 256 KiB` each).
4. Run automated Chromium playtest from kickoff through goal celebration, full-time whistle, and Play Again reset with zero console errors.
5. Inspect screenshots visually and perform a polish pass on visuals, physics/AI feel, and `main.ts` validation.
6. Verify deterministic `node main.ts` output across two directories, zero `http(s)` URLs or `Math.random` in `game/` and `main.ts`, identical `vendor/makefun-game.ts` hash, and commit locally.
