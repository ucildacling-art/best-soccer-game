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
- `game/src/shots.js`: Deterministic query-parameter shot presets (`?shot=start|play|goal|penalty|end&seed=1`) for reproducible screenshots.
- `game/src/penalty.js`: Pure penalty shootout state machine (alternating turns starting with Kilat FC, 5 regular kicks each, early-clinch detection, sudden death after a 5-5 tie, seeded AI keeper dive & AI shot selection, goal/save/miss resolution, and shootout HUD label formatting).
- `game/src/main.js`: Core game loop and state machine (`menu` -> `kickoff` -> `playing` -> `goal` -> `penalty` -> `paused` -> `fulltime`), supporting both `PERTANDINGAN 5v5` and `ADU PENALTI`.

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

## Revision: Mode 2 — ADU PENALTI (Penalty Shootout)
- **Module (`game/src/penalty.js`)**: Pure shootout logic separated cleanly from rendering and DOM so `tests/logic.test.js` tests every rule directly:
  - 5 regular kicks per team, alternating turns (`home` Kilat FC first, then `away` Bara FC).
  - Early winner detection when the trailing team cannot mathematically catch up in its remaining regular kicks.
  - Sudden death after a `5-5` tie (`round > 5`), evaluated only after both teams have taken equal kicks in that round.
  - Seeded RNG (`createSeededRng`) for AI goalkeeper dive target (`chooseAiPenaltyDive`) and AI kicker target/power (`chooseAiPenaltyKick`).
  - Shot resolution (`resolvePenaltyShot`) returning `'goal'`, `'save'`, or `'miss'` based on post bounds and goalkeeper reach.
- **Menu, HUD & Controls (`render.js`, `main.js`)**:
  - Main menu clearly shows `PERTANDINGAN 5v5` and `ADU PENALTI` mode buttons (plus `1 MIN` / `2 MIN` / `3 MIN` selector for 5v5).
  - Penalty HUD retains the large scoreboard & clock at top, adds an `ADU PENALTI X-Y` shootout tally bar with per-kick status dots, and adapts the bottom HUD for aiming/power (`Space` hold/release, Arrows/Mouse aim or GK control).
  - Reuses `physics.js` (`applyKick`, `stepBallPhysics`, `detectGoal`), `render.js` (pitch, goals, players, crowd, banners), and `audio.js` (whistles, kicks, post clang, crowd roar).
  - Full-time overlay displays shootout winner, tally, kick dots, and Play Again / Main Menu actions.
- **Screenshots & Preset (`shots.js`, `shots.json`, `README.md`)**:
  - Add `?shot=penalty&seed=1` deterministic preset showing a penalty kick goal with `GOAL!` overlay and shootout tally.
  - Replace `03-goal.jpg` with `03-penalty.jpg` (keeping exactly 4 screenshots `1280x720`, `<= 256 KiB` each) and update `01-cover.jpg` to show both modes.
- **Revision TDD & Verification**:
  - Add failing penalty shootout tests in `tests/logic.test.js` first, observe failure, then implement `game/src/penalty.js` to pass all tests.
  - Playtest both `ADU PENALTI` (kicks, opponent turns, sudden death, full-time, play again) and `5v5` (kickoff to full-time) in headless Chrome with zero console errors.
