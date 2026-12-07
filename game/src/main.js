import {
  CANVAS,
  DEFAULT_MATCH_DURATION,
  FORMATIONS,
  PHYSICS,
  PITCH,
  TEAMS,
} from './config.js';
import { createSeededRng } from './random.js';
import {
  applyKick,
  applyPass,
  createBall,
  detectGoal,
  resolvePlayerBallInteraction,
  resolvePlayerSeparation,
  stepBallPhysics,
  stepMatchClock,
} from './physics.js';
import {
  chooseBestPassTarget,
  selectActivePlayer,
  updateTeamAI,
} from './ai.js';
import { createInputController } from './input.js';
import { createAudioEngine } from './audio.js';
import { createRenderer, getUiButtons } from './render.js';
import { applyShotPreset, parseShotParams } from './shots.js';

function createPlayers() {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    const formation = FORMATIONS[teamKey];
    formation.forEach((slot, idx) => {
      players.push({
        id: `${teamKey}_${idx}`,
        team: teamKey,
        role: slot.role,
        number: team.numbers[idx],
        x: slot.x,
        y: slot.y,
        anchorX: slot.x,
        anchorY: slot.y,
        vx: 0,
        vy: 0,
        radius: PHYSICS.playerRadius,
        facing: teamKey === 'home' ? 0 : Math.PI,
        stamina: 100,
        stridePhase: 0,
        kickCooldown: 0,
      });
    });
  }
  return players;
}

function resetPositionsForKickoff(state) {
  state.ball = createBall(PITCH.centerX, PITCH.centerY);
  state.players.forEach((p) => {
    p.x = p.anchorX;
    p.y = p.anchorY;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'home' ? 0 : Math.PI;
    p.stamina = 100;
    p.kickCooldown = 0;
  });
  state.activePlayerId = 'home_4';
  state.switchLock = 0;
  state.shotCharge = 0;
  state.chargingShot = false;
}

function createInitialState(seed) {
  return {
    phase: 'menu',
    selectedDuration: DEFAULT_MATCH_DURATION,
    clock: DEFAULT_MATCH_DURATION,
    score: { home: 0, away: 0 },
    players: createPlayers(),
    ball: createBall(PITCH.centerX, PITCH.centerY),
    activePlayerId: 'home_4',
    passTargetId: 'home_3',
    switchLock: 0,
    possessionTeam: 'home',
    chargingShot: false,
    shotCharge: 0,
    phaseTimer: 0,
    elapsed: 0,
    shakeTime: 0,
    leftNetRipple: 0,
    rightNetRipple: 0,
    crowdExcitement: 0.1,
    lastGoalTeam: null,
    lastGoalScorer: null,
    muted: false,
    particles: [],
    stats: {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      homePossTime: 0,
      awayPossTime: 0,
    },
    seed,
  };
}

function spawnParticles(state, rng, x, y, count, colors, speedMin, speedMax, shape = 'circle') {
  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(speedMin, speedMax);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: shape === 'rect' ? rng.range(5, 9) : rng.range(2.5, 4.5),
      color: rng.pick(colors),
      life: shape === 'rect' ? rng.range(0.7, 1.5) : rng.range(0.25, 0.5),
      maxLife: shape === 'rect' ? 1.5 : 0.5,
      rot: rng.range(0, Math.PI * 2),
      shape,
    });
  }
}

function updateParticles(state, dt) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.rot += 3.2 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
    }
  }
}

function boot() {
  const canvas = document.getElementById('pitch');
  const { shot, seed } = parseShotParams(window.location.search);
  const rng = createSeededRng(seed);
  const state = createInitialState(seed);
  const input = createInputController(canvas);
  const audio = createAudioEngine(seed);
  const renderer = createRenderer(canvas, seed);

  function startMatch() {
    audio.unlock();
    audio.playClick();
    state.score = { home: 0, away: 0 };
    state.clock = state.selectedDuration;
    state.stats = {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      homePossTime: 0,
      awayPossTime: 0,
    };
    state.particles = [];
    state.crowdExcitement = 0.25;
    resetPositionsForKickoff(state);
    state.phase = 'kickoff';
    state.phaseTimer = 0.75;
    audio.playWhistle('start');
  }

  function triggerGoal(scoringTeam) {
    state.phase = 'goal';
    state.phaseTimer = 2.1;
    state.score[scoringTeam] += 1;
    state.lastGoalTeam = scoringTeam;
    state.lastGoalScorer = state.ball.lastTouchTeam === scoringTeam ? state.ball.lastTouchNumber : null;
    state.shakeTime = 0.45;
    state.crowdExcitement = 1.0;
    state.chargingShot = false;
    state.shotCharge = 0;

    if (scoringTeam === 'home') {
      state.rightNetRipple = 1.0;
      spawnParticles(
        state,
        rng,
        PITCH.right + 10,
        state.ball.y,
        64,
        ['#ffd43b', '#1b6ef3', '#74c0fc', '#ffffff'],
        65,
        280,
        'rect',
      );
    } else {
      state.leftNetRipple = 1.0;
      spawnParticles(
        state,
        rng,
        PITCH.left - 10,
        state.ball.y,
        64,
        ['#ffa94d', '#e03131', '#ff8787', '#ffffff'],
        65,
        280,
        'rect',
      );
    }

    audio.playWhistle('goal');
    audio.playCrowdRoar();
  }

  function performPlayerPass(active, aimX, aimY) {
    const distToBall = Math.hypot(state.ball.x - active.x, state.ball.y - active.y);
    if (distToBall > active.radius + state.ball.radius + 28) return;

    const homePlayers = state.players.filter((p) => p.team === 'home');
    const awayPlayers = state.players.filter((p) => p.team === 'away');
    const target = chooseBestPassTarget(active, homePlayers, awayPlayers, aimX, aimY);

    if (target) {
      const dx = target.x + target.vx * 0.16 - state.ball.x;
      const dy = target.y + target.vy * 0.16 - state.ball.y;
      applyPass(state.ball, dx, dy, Math.hypot(dx, dy), 'home', active.number);
      state.activePlayerId = target.id;
      state.switchLock = 0.35;
    } else {
      applyPass(state.ball, Math.cos(active.facing), Math.sin(active.facing), 180, 'home', active.number);
    }
    active.kickCooldown = 0.28;
    state.stats.homePasses += 1;
    spawnParticles(state, rng, state.ball.x, state.ball.y, 6, ['#d8f5a2', '#ffffff'], 25, 95);
    audio.playPass();
  }

  function performPlayerShot(active, powerRatio, customDirX = null, customDirY = null) {
    const distToBall = Math.hypot(state.ball.x - active.x, state.ball.y - active.y);
    if (distToBall > active.radius + state.ball.radius + 32) return;

    const move = input.getMoveVector();
    let dirX = customDirX ?? (Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05 ? move.x : Math.cos(active.facing));
    let dirY = customDirY ?? (Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05 ? move.y : Math.sin(active.facing));

    // Slight goal-assist bias if aiming generally toward right goal
    if (dirX > 0.4 && customDirX === null) {
      const goalDirY = (PITCH.centerY - state.ball.y) * 0.0018;
      dirY += goalDirY;
    }

    const power = Math.max(0.22, Math.min(1, powerRatio));
    applyKick(state.ball, dirX, dirY, power, 'home', active.number);
    active.kickCooldown = 0.32;
    state.stats.homeShots += 1;
    spawnParticles(state, rng, state.ball.x, state.ball.y, 10, ['#ffd43b', '#ffffff', '#b2f2bb'], 40, 145);
    audio.playKick(power);
  }

  function handleUiClick(x, y, button) {
    const buttons = getUiButtons(state);
    for (const btn of buttons) {
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        if (btn.id === 'mute') {
          state.muted = audio.toggleMute();
          return true;
        }
        if (btn.id === 'pause') {
          audio.playClick();
          if (state.phase === 'playing') state.phase = 'paused';
          else if (state.phase === 'paused') state.phase = 'playing';
          return true;
        }
        if (btn.id.startsWith('dur_')) {
          audio.playClick();
          state.selectedDuration = btn.duration;
          state.clock = btn.duration;
          return true;
        }
        if (btn.id === 'kickoff' || btn.id === 'playagain' || btn.id === 'restart') {
          startMatch();
          return true;
        }
        if (btn.id === 'resume') {
          audio.playClick();
          state.phase = 'playing';
          return true;
        }
        if (btn.id === 'menu') {
          audio.playClick();
          resetPositionsForKickoff(state);
          state.score = { home: 0, away: 0 };
          state.clock = state.selectedDuration;
          state.phase = 'menu';
          return true;
        }
      }
    }

    if (state.phase === 'playing' && button === 2) {
      const active = state.players.find((p) => p.id === state.activePlayerId);
      if (active) performPlayerPass(active, x - active.x, y - active.y);
      return true;
    }
    return false;
  }

  function processEvents() {
    const events = input.drainEvents();
    for (const ev of events) {
      if (ev.type === 'keydown') {
        audio.unlock();
        if (ev.code === 'KeyM') {
          state.muted = audio.toggleMute();
        } else if (ev.code === 'KeyP' || ev.code === 'Escape') {
          if (state.phase === 'playing') {
            audio.playClick();
            state.phase = 'paused';
          } else if (state.phase === 'paused') {
            audio.playClick();
            state.phase = 'playing';
          }
        } else if (ev.code === 'Enter') {
          if (state.phase === 'menu' || state.phase === 'fulltime') {
            startMatch();
          } else if (state.phase === 'paused') {
            state.phase = 'playing';
          }
        } else if (ev.code === 'KeyX' && state.phase === 'playing') {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          const move = input.getMoveVector();
          if (active) performPlayerPass(active, move.x || Math.cos(active.facing), move.y || Math.sin(active.facing));
        } else if (ev.code === 'Space' && state.phase === 'playing') {
          state.chargingShot = true;
          state.shotCharge = 0.12;
        }
      } else if (ev.type === 'keyup') {
        if (ev.code === 'Space' && state.chargingShot && state.phase === 'playing') {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          if (active) performPlayerShot(active, state.shotCharge);
          state.chargingShot = false;
          state.shotCharge = 0;
        }
      } else if (ev.type === 'pointerdown') {
        audio.unlock();
        const handled = handleUiClick(ev.x, ev.y, ev.button);
        if (!handled && state.phase === 'playing' && ev.button === 0) {
          state.chargingShot = true;
          state.shotCharge = 0.18;
        }
      } else if (ev.type === 'pointerup') {
        if (state.chargingShot && state.phase === 'playing' && ev.button === 0) {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          if (active) {
            performPlayerShot(active, state.shotCharge, ev.x - active.x, ev.y - active.y);
          }
          state.chargingShot = false;
          state.shotCharge = 0;
        }
      }
    }
  }

  function stepSimulation(dt) {
    state.elapsed += dt;
    state.shakeTime = Math.max(0, state.shakeTime - dt);
    state.leftNetRipple = Math.max(0, state.leftNetRipple - dt * 0.9);
    state.rightNetRipple = Math.max(0, state.rightNetRipple - dt * 0.9);
    state.crowdExcitement = Math.max(0.08, state.crowdExcitement - dt * 0.35);
    updateParticles(state, dt);

    if (state.phase === 'menu' || state.phase === 'paused' || state.phase === 'fulltime') {
      return;
    }

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'playing';
      }
      return;
    }

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      stepBallPhysics(state.ball, dt, PITCH);
      if (state.phaseTimer <= 0) {
        resetPositionsForKickoff(state);
        state.phase = 'kickoff';
        state.phaseTimer = 0.7;
        audio.playWhistle('start');
      }
      return;
    }

    // Playing phase
    const clockStep = stepMatchClock(state.clock, dt);
    state.clock = clockStep.remaining;
    if (clockStep.ended) {
      state.phase = 'fulltime';
      state.chargingShot = false;
      state.shotCharge = 0;
      state.crowdExcitement = 0.85;
      audio.playWhistle('fulltime');
      audio.playCrowdRoar();
      return;
    }

    state.switchLock = Math.max(0, state.switchLock - dt);
    const homePlayers = state.players.filter((p) => p.team === 'home');
    const awayPlayers = state.players.filter((p) => p.team === 'away');
    const active = selectActivePlayer(homePlayers, state.ball, state.activePlayerId, state.switchLock);
    state.activePlayerId = active.id;

    // Move active player from keyboard
    const move = input.getMoveVector();
    const sprinting = input.isSprintHeld() && (Math.abs(move.x) > 0.05 || Math.abs(move.y) > 0.05) && active.stamina > 6;
    if (Math.abs(move.x) > 0.01 || Math.abs(move.y) > 0.01) {
      const speed = sprinting ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
      active.vx = move.x * speed;
      active.vy = move.y * speed;
      active.x += active.vx * dt;
      active.y += active.vy * dt;
      active.facing = Math.atan2(move.y, move.x);
      active.stridePhase += (speed * dt) / 26;
      if (sprinting) {
        active.stamina = Math.max(0, active.stamina - PHYSICS.staminaDrainRate * dt);
        if (rng.chance(0.28)) {
          spawnParticles(state, rng, active.x, active.y + 10, 1, ['#b2f2bb', '#d8f5a2'], 12, 36);
        }
      } else {
        active.stamina = Math.min(100, active.stamina + PHYSICS.staminaRegenRate * dt);
      }
    } else {
      active.vx *= 0.65;
      active.vy *= 0.65;
      active.stamina = Math.min(100, active.stamina + PHYSICS.staminaRegenRate * dt);
    }

    if (state.chargingShot) {
      state.shotCharge = Math.min(1, state.shotCharge + dt / PHYSICS.maxChargeTime);
    }

    // Update pass target indicator
    const bestMate = chooseBestPassTarget(
      active,
      homePlayers,
      awayPlayers,
      move.x || Math.cos(active.facing),
      move.y || Math.sin(active.facing),
    );
    state.passTargetId = bestMate ? bestMate.id : null;

    // AI teammates & opponents
    updateTeamAI(state, dt, rng, (kind, strength) => {
      if (kind === 'shot') audio.playKick(strength);
      else audio.playPass();
    });

    // Player collisions and ball touches
    resolvePlayerSeparation(state.players, PITCH);
    for (const p of state.players) {
      if (resolvePlayerBallInteraction(p, state.ball, dt)) {
        state.possessionTeam = p.team;
      }
    }

    if (state.ball.lastTouchTeam === 'home') state.stats.homePossTime += dt;
    else if (state.ball.lastTouchTeam === 'away') state.stats.awayPossTime += dt;

    const ballEvents = stepBallPhysics(state.ball, dt, PITCH);
    if (ballEvents.hitPost) audio.playPostClang();

    const goalTeam = detectGoal(state.ball, PITCH);
    if (goalTeam) {
      triggerGoal(goalTeam);
    }
  }

  const isShotMode = applyShotPreset(state, shot, seed);

  // Read-only / test inspection helper on window
  window.__STRIKER_KILAT__ = {
    getState: () => ({
      phase: state.phase,
      clock: state.clock,
      score: { ...state.score },
      muted: state.muted,
      activePlayerId: state.activePlayerId,
      ball: { x: state.ball.x, y: state.ball.y, z: state.ball.z, vx: state.ball.vx, vy: state.ball.vy },
      activeStamina: state.players.find((p) => p.id === state.activePlayerId)?.stamina ?? 0,
      stats: { ...state.stats },
    }),
    getButtons: () => getUiButtons(state),
    advanceSeconds: (secs) => {
      const steps = Math.max(1, Math.round(secs * 60));
      for (let i = 0; i < steps; i += 1) {
        stepSimulation(1 / 60);
      }
      renderer.renderFrame(state);
    },
    scoreGoal: (team = 'home') => {
      state.ball.x = team === 'home' ? PITCH.right + 16 : PITCH.left - 16;
      state.ball.y = PITCH.centerY;
      state.ball.z = 10;
      state.ball.lastTouchTeam = team;
      state.ball.lastTouchNumber = 9;
      triggerGoal(team);
      renderer.renderFrame(state);
    },
  };

  if (isShotMode) {
    renderer.renderFrame(state);
    return;
  }

  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    processEvents();
    stepSimulation(dt);
    renderer.renderFrame(state);
    window.requestAnimationFrame(frame);
  }

  renderer.renderFrame(state);
  window.requestAnimationFrame(frame);
}

boot();
