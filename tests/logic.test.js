import test from 'node:test';
import assert from 'node:assert/strict';

import { PITCH, GOAL } from '../game/src/config.js';
import { createSeededRng } from '../game/src/random.js';
import {
  createBall,
  stepBallPhysics,
  detectGoal,
  applyKick,
  stepMatchClock,
} from '../game/src/physics.js';
import {
  PENALTY_DEFAULTS,
  createPenaltyState,
  resolvePenaltyShot,
  recordPenaltyOutcome,
  advancePenaltyTurn,
  evaluateShootoutWinner,
  chooseAiPenaltyDive,
  chooseAiPenaltyKick,
  formatPenaltyHudLabel,
} from '../game/src/penalty.js';

test('seeded RNG produces deterministic sequences and bounded ranges', () => {
  const rngA = createSeededRng(42);
  const rngB = createSeededRng(42);
  const rngC = createSeededRng(99);

  const seqA = Array.from({ length: 10 }, () => rngA.next());
  const seqB = Array.from({ length: 10 }, () => rngB.next());
  const seqC = Array.from({ length: 10 }, () => rngC.next());

  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);

  for (let i = 0; i < 50; i += 1) {
    const val = rngA.range(-12.5, 18.25);
    assert.ok(val >= -12.5 && val < 18.25, `range out of bounds: ${val}`);
  }
});

test('ground ball slows down due to friction and lofted ball rises then bounces', () => {
  const ball = createBall(PITCH.centerX, PITCH.centerY);
  ball.vx = 400;
  ball.vy = 0;

  let prevSpeed = Math.hypot(ball.vx, ball.vy);
  for (let i = 0; i < 60; i += 1) {
    stepBallPhysics(ball, 1 / 60, PITCH);
    const speed = Math.hypot(ball.vx, ball.vy);
    assert.ok(speed <= prevSpeed, `expected speed to decrease: ${speed} > ${prevSpeed}`);
    prevSpeed = speed;
  }
  assert.ok(prevSpeed < 200, `expected significant friction slowdown, got ${prevSpeed}`);

  for (let i = 0; i < 240; i += 1) {
    stepBallPhysics(ball, 1 / 60, PITCH);
  }
  assert.ok(Math.hypot(ball.vx, ball.vy) < 1, 'ball should come to rest');

  const lofted = createBall(PITCH.centerX, PITCH.centerY);
  applyKick(lofted, 1, 0, 0.9, 'home', 9);
  stepBallPhysics(lofted, 1 / 60, PITCH);
  assert.ok(lofted.z > 0, 'lofted shot must rise above turf');

  let maxZ = lofted.z;
  let bounced = false;
  for (let i = 0; i < 120; i += 1) {
    const prevVz = lofted.vz;
    stepBallPhysics(lofted, 1 / 60, PITCH);
    if (lofted.z > maxZ) maxZ = lofted.z;
    if (prevVz < 0 && lofted.vz > 0) bounced = true;
  }
  assert.ok(maxZ > 15, `expected meaningful arc height, got ${maxZ}`);
  assert.ok(bounced, 'expected lofted ball to bounce on turf');
});

test('goal detection triggers only between posts and below crossbar', () => {
  const homeGoalBall = createBall(PITCH.right + 12, PITCH.centerY);
  homeGoalBall.z = 10;
  assert.equal(detectGoal(homeGoalBall, PITCH), 'home');

  const awayGoalBall = createBall(PITCH.left - 12, PITCH.centerY);
  awayGoalBall.z = 5;
  assert.equal(detectGoal(awayGoalBall, PITCH), 'away');

  const wideRightBall = createBall(PITCH.right + 15, PITCH.goalTop - 25);
  assert.equal(detectGoal(wideRightBall, PITCH), null);

  const wideLeftBall = createBall(PITCH.left - 15, PITCH.goalBottom + 25);
  assert.equal(detectGoal(wideLeftBall, PITCH), null);

  const highBall = createBall(PITCH.right + 15, PITCH.centerY);
  highBall.z = GOAL.crossbarHeight + 8;
  assert.equal(detectGoal(highBall, PITCH), null);

  const pitchBall = createBall(PITCH.right - 2, PITCH.centerY);
  assert.equal(detectGoal(pitchBall, PITCH), null);
});

test('pitch boundaries contain balls outside the goal mouth', () => {
  const topBall = createBall(PITCH.centerX, PITCH.top + 3);
  topBall.vy = -300;
  stepBallPhysics(topBall, 1 / 30, PITCH);
  assert.ok(topBall.y >= PITCH.top + topBall.radius, 'ball should bounce off top touchline');
  assert.ok(topBall.vy > 0, 'ball vy should reverse after top bounce');

  const endlineBall = createBall(PITCH.right - 3, PITCH.goalTop - 50);
  endlineBall.vx = 300;
  stepBallPhysics(endlineBall, 1 / 30, PITCH);
  assert.ok(endlineBall.x <= PITCH.right - endlineBall.radius, 'ball outside posts should bounce off endline');
  assert.ok(endlineBall.vx < 0, 'ball vx should reverse off endline');
});

test('match clock decrements cleanly and stops at zero', () => {
  const step1 = stepMatchClock(10, 0.5);
  assert.equal(step1.remaining, 9.5);
  assert.equal(step1.ended, false);

  const step2 = stepMatchClock(0.25, 0.8);
  assert.equal(step2.remaining, 0);
  assert.equal(step2.ended, true);

  const step3 = stepMatchClock(0, 1.0);
  assert.equal(step3.remaining, 0);
  assert.equal(step3.ended, true);
});

test('penalty shootout alternates turns starting with Kilat FC (home)', () => {
  const penalty = createPenaltyState(1);
  assert.equal(penalty.turn, 'home');
  assert.equal(penalty.round, 1);
  assert.equal(penalty.suddenDeath, false);

  recordPenaltyOutcome(penalty, 'goal');
  assert.equal(penalty.scores.home, 1);
  assert.equal(penalty.taken.home, 1);
  assert.equal(penalty.winner, null);

  advancePenaltyTurn(penalty);
  assert.equal(penalty.turn, 'away');
  assert.equal(penalty.round, 1);

  recordPenaltyOutcome(penalty, 'save');
  assert.equal(penalty.scores.away, 0);
  assert.equal(penalty.taken.away, 1);

  advancePenaltyTurn(penalty);
  assert.equal(penalty.turn, 'home');
  assert.equal(penalty.round, 2);

  assert.match(formatPenaltyHudLabel(penalty), /^ADU PENALTI 1-0/);
});

test('penalty shootout runs 5 regular kicks then enters sudden death on 5-5 tie', () => {
  const penalty = createPenaltyState(7);
  for (let r = 1; r <= 5; r += 1) {
    assert.equal(penalty.turn, 'home');
    recordPenaltyOutcome(penalty, 'goal');
    advancePenaltyTurn(penalty);
    assert.equal(penalty.turn, 'away');
    recordPenaltyOutcome(penalty, 'goal');
    if (r < 5) advancePenaltyTurn(penalty);
  }

  assert.equal(penalty.scores.home, 5);
  assert.equal(penalty.scores.away, 5);
  assert.equal(evaluateShootoutWinner(penalty), null);

  advancePenaltyTurn(penalty);
  assert.equal(penalty.suddenDeath, true);
  assert.equal(penalty.round, 6);
  assert.equal(penalty.turn, 'home');

  // Home scores round 6: must wait for away's kick in round 6
  recordPenaltyOutcome(penalty, 'goal');
  assert.equal(penalty.winner, null);
  advancePenaltyTurn(penalty);
  assert.equal(penalty.turn, 'away');
  assert.equal(penalty.round, 6);

  // Away misses round 6 -> home wins sudden death
  recordPenaltyOutcome(penalty, 'save');
  assert.equal(penalty.winner, 'home');
  assert.equal(penalty.phase, 'finished');
});

test('penalty shootout detects early winner when lead is insurmountable', () => {
  // 3-0 after 3 kicks each (away has 2 left, max 2 < 3) -> home wins immediately
  const earlyHome = createPenaltyState(1);
  for (let i = 0; i < 3; i += 1) {
    recordPenaltyOutcome(earlyHome, 'goal');
    advancePenaltyTurn(earlyHome);
    recordPenaltyOutcome(earlyHome, 'save');
    if (i < 2) advancePenaltyTurn(earlyHome);
  }
  assert.equal(earlyHome.winner, 'home');
  assert.equal(earlyHome.phase, 'finished');

  // 3-0 at taken { home: 3, away: 2 }: away has 3 kicks left and can still tie -> no winner yet
  const stillAlive = createPenaltyState(2);
  stillAlive.scores = { home: 3, away: 0 };
  stillAlive.taken = { home: 3, away: 2 };
  assert.equal(evaluateShootoutWinner(stillAlive), null);

  // 1-4 after 4 kicks each -> away wins early
  const earlyAway = createPenaltyState(3);
  earlyAway.scores = { home: 1, away: 4 };
  earlyAway.taken = { home: 4, away: 4 };
  assert.equal(evaluateShootoutWinner(earlyAway), 'away');
});

test('penalty shot resolution distinguishes goal, keeper save, and wide miss', () => {
  const reach = PENALTY_DEFAULTS.keeperReach;
  assert.equal(
    resolvePenaltyShot({ shotY: PITCH.goalTop + 20, keeperY: PITCH.goalBottom - 20, keeperReach: reach }),
    'goal',
  );
  assert.equal(
    resolvePenaltyShot({ shotY: PITCH.centerY + 10, keeperY: PITCH.centerY - 5, keeperReach: reach }),
    'save',
  );
  assert.equal(
    resolvePenaltyShot({ shotY: PITCH.goalTop + 2, keeperY: PITCH.centerY, keeperReach: reach }),
    'miss',
  );
  assert.equal(
    resolvePenaltyShot({ shotY: PITCH.goalBottom - 2, keeperY: PITCH.centerY, keeperReach: reach }),
    'miss',
  );
});

test('seeded RNG produces identical AI penalty dives and kicks for same seed', () => {
  const divesA = Array.from({ length: 6 }, () => chooseAiPenaltyDive(createSeededRng(17), PITCH));
  const divesB = Array.from({ length: 6 }, () => chooseAiPenaltyDive(createSeededRng(17), PITCH));
  const divesC = Array.from({ length: 6 }, () => chooseAiPenaltyDive(createSeededRng(99), PITCH));

  const seqA = (() => {
    const rng = createSeededRng(17);
    return Array.from({ length: 6 }, () => chooseAiPenaltyDive(rng, PITCH));
  })();
  const seqB = (() => {
    const rng = createSeededRng(17);
    return Array.from({ length: 6 }, () => chooseAiPenaltyDive(rng, PITCH));
  })();
  const seqC = (() => {
    const rng = createSeededRng(99);
    return Array.from({ length: 6 }, () => chooseAiPenaltyDive(rng, PITCH));
  })();

  assert.deepEqual(divesA, divesB);
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, seqC);
  assert.notDeepEqual(divesA, divesC);

  const kicksA = (() => {
    const rng = createSeededRng(17);
    return Array.from({ length: 5 }, () => chooseAiPenaltyKick(rng, PITCH));
  })();
  const kicksB = (() => {
    const rng = createSeededRng(17);
    return Array.from({ length: 5 }, () => chooseAiPenaltyKick(rng, PITCH));
  })();
  assert.deepEqual(kicksA, kicksB);
  for (const k of kicksA) {
    assert.ok(k.targetY > PITCH.goalTop && k.targetY < PITCH.goalBottom);
    assert.ok(k.power >= 0.55 && k.power <= 0.92);
  }
});
