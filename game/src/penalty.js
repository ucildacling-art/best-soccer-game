import { PITCH } from './config.js';

export const PENALTY_DEFAULTS = Object.freeze({
  regularKicks: 5,
  keeperReach: 30,
  goalPadding: 14,
});

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function createPenaltyState(seed = 1) {
  return {
    seed,
    regularKicks: PENALTY_DEFAULTS.regularKicks,
    turn: 'home',
    round: 1,
    suddenDeath: false,
    scores: { home: 0, away: 0 },
    taken: { home: 0, away: 0 },
    history: { home: [], away: [] },
    winner: null,
    phase: 'aiming',
    phaseTimer: 0,
    lastOutcome: null,
    lastShooterTeam: null,
    aimY: PITCH.centerY,
    keeperTargetY: PITCH.centerY,
    aiShotTargetY: PITCH.centerY,
    aiShotPower: 0.72,
    aiWindup: 1.1,
    shotResolved: false,
  };
}

export function evaluateShootoutWinner(penalty) {
  const { scores, taken, regularKicks } = penalty;
  if (taken.home < regularKicks || taken.away < regularKicks) {
    const homeRem = regularKicks - taken.home;
    const awayRem = regularKicks - taken.away;
    if (scores.home > scores.away + awayRem) return 'home';
    if (scores.away > scores.home + homeRem) return 'away';
    return null;
  }

  if (taken.home === taken.away) {
    if (scores.home > scores.away) return 'home';
    if (scores.away > scores.home) return 'away';
  }
  return null;
}

export function chooseAiPenaltyDive(rng, pitch = PITCH) {
  const zones = [pitch.goalTop + 26, pitch.centerY, pitch.goalBottom - 26];
  const base = rng.pick(zones) ?? pitch.centerY;
  const offset = rng.range(-10, 10);
  return clamp(base + offset, pitch.goalTop + 18, pitch.goalBottom - 18);
}

export function chooseAiPenaltyKick(rng, pitch = PITCH) {
  return {
    targetY: rng.range(pitch.goalTop + 18, pitch.goalBottom - 18),
    power: rng.range(0.55, 0.92),
  };
}

export function resolvePenaltyShot({
  shotY,
  keeperY,
  keeperReach = PENALTY_DEFAULTS.keeperReach,
  pitch = PITCH,
}) {
  if (shotY <= pitch.goalTop + 4 || shotY >= pitch.goalBottom - 4) {
    return 'miss';
  }
  if (Math.abs(shotY - keeperY) <= keeperReach) {
    return 'save';
  }
  return 'goal';
}

export function recordPenaltyOutcome(penalty, outcome) {
  const team = penalty.turn;
  penalty.taken[team] += 1;
  penalty.history[team].push(outcome);
  if (outcome === 'goal') {
    penalty.scores[team] += 1;
  }
  penalty.lastOutcome = outcome;
  penalty.lastShooterTeam = team;
  penalty.shotResolved = true;
  penalty.winner = evaluateShootoutWinner(penalty);
  penalty.phase = penalty.winner ? 'finished' : 'result';
  return penalty;
}

export function advancePenaltyTurn(penalty) {
  if (penalty.winner) return penalty;

  penalty.turn = penalty.turn === 'home' ? 'away' : 'home';
  penalty.round = Math.min(penalty.taken.home, penalty.taken.away) + 1;
  penalty.suddenDeath = penalty.round > penalty.regularKicks;
  penalty.phase = 'aiming';
  penalty.phaseTimer = 0;
  penalty.shotResolved = false;
  penalty.aimY = PITCH.centerY;
  penalty.keeperTargetY = PITCH.centerY;
  penalty.aiWindup = 1.1;
  return penalty;
}

export function formatPenaltyHudLabel(penalty) {
  const { scores, round, regularKicks, suddenDeath } = penalty;
  if (suddenDeath) {
    return `ADU PENALTI ${scores.home}-${scores.away} · SUDDEN DEATH #${round}`;
  }
  return `ADU PENALTI ${scores.home}-${scores.away} · TENDANGAN ${round}/${regularKicks}`;
}

export function getPenaltyRemainingKicks(penalty) {
  return {
    home: Math.max(0, penalty.regularKicks - penalty.taken.home),
    away: Math.max(0, penalty.regularKicks - penalty.taken.away),
  };
}
