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
import {
  PENALTY_DEFAULTS,
  advancePenaltyTurn,
  chooseAiPenaltyDive,
  chooseAiPenaltyKick,
  createPenaltyState,
  recordPenaltyOutcome,
  resolvePenaltyShot,
} from './penalty.js';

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
    mode: '5v5',
    phase: 'menu',
    pausedFromPhase: 'playing',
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
    penalty: null,
    stats: {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      homePossTime: 0,
      awayPossTime: 0,
      homeSaves: 0,
      awaySaves: 0,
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
  let lastPointerY = null;

  function setupPenaltyTurnPositions() {
    const penalty = state.penalty;
    if (!penalty) return;
    const isHomeTurn = penalty.turn === 'home';
    const spotX = isHomeTurn
      ? PITCH.right - PITCH.penaltySpotOffset
      : PITCH.left + PITCH.penaltySpotOffset;

    state.ball = createBall(spotX, PITCH.centerY);

    const homeOutfield = ['home_4', 'home_3', 'home_2', 'home_1'];
    const awayOutfield = ['away_4', 'away_3', 'away_2', 'away_1'];
    const kickerId = isHomeTurn
      ? homeOutfield[penalty.taken.home % homeOutfield.length]
      : awayOutfield[penalty.taken.away % awayOutfield.length];
    const keeperId = isHomeTurn ? 'away_0' : 'home_0';
    penalty.kickerId = kickerId;

    let homeWaitIdx = 0;
    let awayWaitIdx = 0;
    for (const p of state.players) {
      p.vx = 0;
      p.vy = 0;
      p.stamina = 100;
      p.kickCooldown = 0;

      if (p.id === kickerId) {
        p.x = isHomeTurn ? spotX - 30 : spotX + 30;
        p.y = PITCH.centerY;
        p.facing = isHomeTurn ? 0 : Math.PI;
      } else if (p.id === keeperId) {
        p.x = isHomeTurn ? PITCH.right - 18 : PITCH.left + 18;
        p.y = PITCH.centerY;
        p.facing = isHomeTurn ? Math.PI : 0;
      } else if (p.team === 'home') {
        p.x = PITCH.centerX - 28;
        p.y = PITCH.centerY - 110 + homeWaitIdx * 72;
        p.facing = isHomeTurn ? 0 : Math.PI;
        homeWaitIdx += 1;
      } else {
        p.x = PITCH.centerX + 28;
        p.y = PITCH.centerY - 110 + awayWaitIdx * 72;
        p.facing = isHomeTurn ? 0 : Math.PI;
        awayWaitIdx += 1;
      }
    }

    state.activePlayerId = isHomeTurn ? kickerId : 'home_0';
    state.passTargetId = null;
    state.chargingShot = false;
    state.shotCharge = 0;
    state.lastGoalTeam = null;
    state.lastGoalScorer = null;

    if (!isHomeTurn) {
      const aiKick = chooseAiPenaltyKick(rng, PITCH);
      penalty.aiShotTargetY = aiKick.targetY;
      penalty.aiShotPower = aiKick.power;
      penalty.aiWindup = 1.1;
    }
  }

  function startMatch() {
    audio.unlock();
    audio.playClick();
    state.mode = '5v5';
    state.penalty = null;
    state.score = { home: 0, away: 0 };
    state.clock = state.selectedDuration;
    state.stats = {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      homePossTime: 0,
      awayPossTime: 0,
      homeSaves: 0,
      awaySaves: 0,
    };
    state.particles = [];
    state.crowdExcitement = 0.25;
    resetPositionsForKickoff(state);
    state.phase = 'kickoff';
    state.phaseTimer = 0.75;
    audio.playWhistle('start');
  }

  function startPenaltyShootout() {
    audio.unlock();
    audio.playClick();
    state.mode = 'penalty';
    state.score = { home: 0, away: 0 };
    state.clock = 0;
    state.stats = {
      homeShots: 0,
      awayShots: 0,
      homePasses: 0,
      awayPasses: 0,
      homePossTime: 0,
      awayPossTime: 0,
      homeSaves: 0,
      awaySaves: 0,
    };
    state.particles = [];
    state.leftNetRipple = 0;
    state.rightNetRipple = 0;
    state.crowdExcitement = 0.35;
    state.penalty = createPenaltyState(seed);
    setupPenaltyTurnPositions();
    state.phase = 'penalty';
    audio.playWhistle('start');
  }

  function startSelectedMode() {
    if (state.mode === 'penalty') {
      startPenaltyShootout();
    } else {
      startMatch();
    }
  }

  function firePlayerPenaltyShot() {
    const penalty = state.penalty;
    if (!penalty || penalty.phase !== 'aiming' || penalty.turn !== 'home') return;

    const kicker = state.players.find((p) => p.id === state.activePlayerId);
    const dx = PITCH.right - state.ball.x;
    const dy = penalty.aimY - state.ball.y;
    const power = Math.max(0.38, Math.min(1, state.shotCharge || 0.68));

    applyKick(state.ball, dx, dy, power, 'home', kicker?.number ?? 9);
    penalty.keeperTargetY = chooseAiPenaltyDive(rng, PITCH);
    penalty.phase = 'flight';
    penalty.phaseTimer = 1.6;
    state.stats.homeShots += 1;
    state.chargingShot = false;
    state.shotCharge = 0;
    spawnParticles(state, rng, state.ball.x, state.ball.y, 10, ['#ffd43b', '#ffffff', '#b2f2bb'], 40, 145);
    audio.playKick(power);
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
          if (state.phase === 'playing' || state.phase === 'penalty') {
            state.pausedFromPhase = state.phase;
            state.phase = 'paused';
          } else if (state.phase === 'paused') {
            state.phase = state.pausedFromPhase || 'playing';
          }
          return true;
        }
        if (btn.id === 'mode_5v5') {
          audio.playClick();
          state.mode = '5v5';
          state.clock = state.selectedDuration;
          return true;
        }
        if (btn.id === 'mode_penalty') {
          audio.playClick();
          state.mode = 'penalty';
          return true;
        }
        if (btn.id.startsWith('dur_')) {
          audio.playClick();
          state.selectedDuration = btn.duration;
          state.clock = btn.duration;
          return true;
        }
        if (btn.id === 'kickoff' || btn.id === 'playagain' || btn.id === 'restart') {
          startSelectedMode();
          return true;
        }
        if (btn.id === 'resume') {
          audio.playClick();
          state.phase = state.pausedFromPhase || 'playing';
          return true;
        }
        if (btn.id === 'menu') {
          audio.playClick();
          resetPositionsForKickoff(state);
          state.penalty = null;
          state.score = { home: 0, away: 0 };
          state.clock = state.mode === 'penalty' ? 0 : state.selectedDuration;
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
          if (state.phase === 'playing' || state.phase === 'penalty') {
            audio.playClick();
            state.pausedFromPhase = state.phase;
            state.phase = 'paused';
          } else if (state.phase === 'paused') {
            audio.playClick();
            state.phase = state.pausedFromPhase || 'playing';
          }
        } else if (ev.code === 'Enter') {
          if (state.phase === 'menu' || state.phase === 'fulltime') {
            startSelectedMode();
          } else if (state.phase === 'paused') {
            state.phase = state.pausedFromPhase || 'playing';
          }
        } else if (ev.code === 'KeyX' && state.phase === 'playing') {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          const move = input.getMoveVector();
          if (active) performPlayerPass(active, move.x || Math.cos(active.facing), move.y || Math.sin(active.facing));
        } else if (ev.code === 'Space' && state.phase === 'playing') {
          state.chargingShot = true;
          state.shotCharge = 0.12;
        } else if (ev.code === 'Space' && state.phase === 'penalty' && state.penalty?.phase === 'aiming') {
          if (state.penalty.turn === 'home') {
            state.chargingShot = true;
            state.shotCharge = 0.15;
          } else {
            const gk = state.players.find((p) => p.id === 'home_0');
            const move = input.getMoveVector();
            if (gk && Math.abs(move.y) > 0.05) {
              gk.y = Math.max(PITCH.goalTop + 14, Math.min(PITCH.goalBottom - 14, gk.y + move.y * 26));
            }
          }
        }
      } else if (ev.type === 'keyup') {
        if (ev.code === 'Space' && state.chargingShot && state.phase === 'playing') {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          if (active) performPlayerShot(active, state.shotCharge);
          state.chargingShot = false;
          state.shotCharge = 0;
        } else if (ev.code === 'Space' && state.chargingShot && state.phase === 'penalty') {
          firePlayerPenaltyShot();
        }
      } else if (ev.type === 'pointerdown') {
        audio.unlock();
        const handled = handleUiClick(ev.x, ev.y, ev.button);
        if (!handled && state.phase === 'playing' && ev.button === 0) {
          state.chargingShot = true;
          state.shotCharge = 0.18;
        } else if (!handled && state.phase === 'penalty' && state.penalty?.phase === 'aiming' && ev.button === 0) {
          if (state.penalty.turn === 'home') {
            state.penalty.aimY = Math.max(PITCH.goalTop + 10, Math.min(PITCH.goalBottom - 10, ev.y));
            state.chargingShot = true;
            state.shotCharge = 0.18;
          } else {
            const gk = state.players.find((p) => p.id === 'home_0');
            if (gk) {
              gk.y = Math.max(PITCH.goalTop + 14, Math.min(PITCH.goalBottom - 14, ev.y));
            }
          }
        }
      } else if (ev.type === 'pointerup') {
        if (state.chargingShot && state.phase === 'playing' && ev.button === 0) {
          const active = state.players.find((p) => p.id === state.activePlayerId);
          if (active) {
            performPlayerShot(active, state.shotCharge, ev.x - active.x, ev.y - active.y);
          }
          state.chargingShot = false;
          state.shotCharge = 0;
        } else if (state.chargingShot && state.phase === 'penalty' && ev.button === 0) {
          firePlayerPenaltyShot();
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

    if (state.phase === 'penalty') {
      stepPenaltySimulation(dt);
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

  function stepPenaltySimulation(dt) {
    const penalty = state.penalty;
    if (!penalty) return;
    state.clock += dt;

    const move = input.getMoveVector();
    const pointerMoved = lastPointerY !== null && Math.abs(input.pointer.y - lastPointerY) > 0.5;
    lastPointerY = input.pointer.y;

    if (penalty.phase === 'aiming') {
      if (penalty.turn === 'home') {
        if (Math.abs(move.y) > 0.01) {
          penalty.aimY += move.y * 240 * dt;
        } else if (pointerMoved) {
          penalty.aimY = input.pointer.y;
        }
        penalty.aimY = Math.max(PITCH.goalTop + 10, Math.min(PITCH.goalBottom - 10, penalty.aimY));

        const kicker = state.players.find((p) => p.id === state.activePlayerId);
        if (kicker) {
          kicker.facing = Math.atan2(penalty.aimY - state.ball.y, PITCH.right - state.ball.x);
        }
        if (state.chargingShot) {
          state.shotCharge = Math.min(1, state.shotCharge + dt / PHYSICS.maxChargeTime);
        }
      } else {
        const gk = state.players.find((p) => p.id === 'home_0');
        if (gk) {
          if (Math.abs(move.y) > 0.01) {
            gk.y += move.y * 280 * dt;
            gk.stridePhase += (280 * dt) / 26;
          } else if (pointerMoved) {
            gk.y = input.pointer.y;
          }
          gk.y = Math.max(PITCH.goalTop + 14, Math.min(PITCH.goalBottom - 14, gk.y));
        }

        penalty.aiWindup -= dt;
        if (penalty.aiWindup <= 0) {
          const kicker = state.players.find((p) => p.id === penalty.kickerId);
          const dx = PITCH.left - state.ball.x;
          const dy = penalty.aiShotTargetY - state.ball.y;
          applyKick(state.ball, dx, dy, penalty.aiShotPower, 'away', kicker?.number ?? 9);
          penalty.phase = 'flight';
          penalty.phaseTimer = 1.6;
          state.stats.awayShots += 1;
          spawnParticles(state, rng, state.ball.x, state.ball.y, 10, ['#ffa94d', '#ffffff', '#ff8787'], 40, 145);
          audio.playKick(penalty.aiShotPower);
        }
      }
      return;
    }

    if (penalty.phase === 'flight') {
      const ballEvents = stepBallPhysics(state.ball, dt, PITCH);
      if (ballEvents.hitPost) audio.playPostClang();

      const isHomeTurn = penalty.turn === 'home';
      const keeper = state.players.find((p) => p.id === (isHomeTurn ? 'away_0' : 'home_0'));
      if (keeper) {
        if (isHomeTurn) {
          const dy = penalty.keeperTargetY - keeper.y;
          const maxStep = 560 * dt;
          if (Math.abs(dy) > 1) {
            keeper.y += Math.sign(dy) * Math.min(Math.abs(dy), maxStep);
            keeper.stridePhase += maxStep / 24;
          }
        } else {
          if (Math.abs(move.y) > 0.01) {
            keeper.y += move.y * 280 * dt;
            keeper.stridePhase += (280 * dt) / 26;
          } else if (pointerMoved) {
            keeper.y = input.pointer.y;
          }
          keeper.y = Math.max(PITCH.goalTop + 14, Math.min(PITCH.goalBottom - 14, keeper.y));
        }
      }

      if (!penalty.shotResolved && keeper) {
        const inKeeperPlane = isHomeTurn
          ? state.ball.x >= keeper.x - 20 && state.ball.x <= PITCH.right + 4 && state.ball.vx > 0
          : state.ball.x <= keeper.x + 20 && state.ball.x >= PITCH.left - 4 && state.ball.vx < 0;

        if (inKeeperPlane) {
          const shotCheck = resolvePenaltyShot({
            shotY: state.ball.y,
            keeperY: keeper.y,
            keeperReach: PENALTY_DEFAULTS.keeperReach,
            pitch: PITCH,
          });
          if (shotCheck === 'save') {
            state.ball.vx = (isHomeTurn ? -1 : 1) * Math.max(180, Math.abs(state.ball.vx) * 0.42);
            state.ball.vy += (state.ball.y - keeper.y) * 4;
            state.ball.vz = 75;
            if (isHomeTurn) state.stats.awaySaves += 1;
            else state.stats.homeSaves += 1;
            spawnParticles(state, rng, state.ball.x, state.ball.y, 18, ['#ffffff', '#74c0fc', '#ffd43b'], 60, 210);
            audio.playKick(0.65);
            recordPenaltyOutcome(penalty, 'save');
            state.score = { ...penalty.scores };
            state.crowdExcitement = 0.72;
            penalty.phaseTimer = 1.45;
            return;
          }
        }
      }

      const goalTeam = detectGoal(state.ball, PITCH);
      if (goalTeam === penalty.turn && !penalty.shotResolved) {
        recordPenaltyOutcome(penalty, 'goal');
        state.score = { ...penalty.scores };
        state.lastGoalTeam = goalTeam;
        state.lastGoalScorer = state.ball.lastTouchNumber ?? 9;
        state.shakeTime = 0.42;
        state.crowdExcitement = 1.0;

        if (goalTeam === 'home') {
          state.rightNetRipple = 1.0;
          spawnParticles(state, rng, PITCH.right + 10, state.ball.y, 64, ['#ffd43b', '#1b6ef3', '#74c0fc', '#ffffff'], 65, 280, 'rect');
        } else {
          state.leftNetRipple = 1.0;
          spawnParticles(state, rng, PITCH.left - 10, state.ball.y, 64, ['#ffa94d', '#e03131', '#ff8787', '#ffffff'], 65, 280, 'rect');
        }
        audio.playWhistle('goal');
        audio.playCrowdRoar();
        penalty.phaseTimer = 1.65;
        return;
      }

      penalty.phaseTimer -= dt;
      const speed = Math.hypot(state.ball.vx, state.ball.vy);
      if (!penalty.shotResolved && (penalty.phaseTimer <= 0 || ballEvents.hitWall || speed < 25)) {
        recordPenaltyOutcome(penalty, 'miss');
        state.score = { ...penalty.scores };
        penalty.phaseTimer = 1.35;
      }
      return;
    }

    if (penalty.phase === 'result' || penalty.phase === 'finished') {
      stepBallPhysics(state.ball, dt, PITCH);
      penalty.phaseTimer -= dt;
      if (penalty.phaseTimer <= 0) {
        if (penalty.winner) {
          state.phase = 'fulltime';
          state.crowdExcitement = 0.9;
          audio.playWhistle('fulltime');
          audio.playCrowdRoar();
        } else {
          advancePenaltyTurn(penalty);
          setupPenaltyTurnPositions();
          audio.playWhistle('start');
        }
      }
    }
  }

  const isShotMode = applyShotPreset(state, shot, seed);

  // Read-only / test inspection helper on window
  window.__STRIKER_KILAT__ = {
    getState: () => ({
      mode: state.mode,
      phase: state.phase,
      clock: state.clock,
      score: { ...state.score },
      muted: state.muted,
      activePlayerId: state.activePlayerId,
      ball: { x: state.ball.x, y: state.ball.y, z: state.ball.z, vx: state.ball.vx, vy: state.ball.vy },
      activeStamina: state.players.find((p) => p.id === state.activePlayerId)?.stamina ?? 0,
      stats: { ...state.stats },
      penalty: state.penalty
        ? {
            turn: state.penalty.turn,
            round: state.penalty.round,
            regularKicks: state.penalty.regularKicks,
            suddenDeath: state.penalty.suddenDeath,
            phase: state.penalty.phase,
            winner: state.penalty.winner,
            lastOutcome: state.penalty.lastOutcome,
            aimY: state.penalty.aimY,
            scores: { ...state.penalty.scores },
            taken: { ...state.penalty.taken },
            history: {
              home: [...state.penalty.history.home],
              away: [...state.penalty.history.away],
            },
          }
        : null,
    }),
    getButtons: () => getUiButtons(state),
    advanceSeconds: (secs) => {
      const steps = Math.max(1, Math.round(secs * 60));
      for (let i = 0; i < steps; i += 1) {
        stepSimulation(1 / 60);
      }
      renderer.renderFrame(state);
    },
    setupPenaltyTurn: () => {
      setupPenaltyTurnPositions();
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
