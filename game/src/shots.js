import { PITCH } from './config.js';
import { createSeededRng } from './random.js';
import { createPenaltyState } from './penalty.js';

export function parseShotParams(search) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  const seedRaw = Number(params.get('seed'));
  const seed = Number.isInteger(seedRaw) && seedRaw > 0 ? seedRaw : 1;
  return {
    shot: shot ? shot.toLowerCase() : null,
    seed,
  };
}

function setPlayerPose(players, id, x, y, facing, stamina = 88, stride = 0.8) {
  const p = players.find((item) => item.id === id);
  if (!p) return;
  p.x = x;
  p.y = y;
  p.facing = facing;
  p.stamina = stamina;
  p.stridePhase = stride;
}

function makeConfetti(originX, originY, count, seed, colors) {
  const rng = createSeededRng(seed);
  const particles = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(45, 290);
    particles.push({
      x: originX + rng.range(-18, 18),
      y: originY + rng.range(-36, 36),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: rng.range(5, 10),
      color: rng.pick(colors),
      life: rng.range(0.5, 1.4),
      maxLife: 1.4,
      rot: rng.range(0, Math.PI * 2),
      shape: 'rect',
    });
  }
  return particles;
}

export function applyShotPreset(state, shotName, seed = 1) {
  if (!shotName) return false;

  if (shotName === 'start') {
    state.mode = '5v5';
    state.phase = 'menu';
    state.selectedDuration = 120;
    state.clock = 120;
    state.score = { home: 0, away: 0 };
    state.elapsed = 1.2;
    state.crowdExcitement = 0.16;
    setPlayerPose(state.players, 'home_2', 460, 418, 0, 100, 0.2);
    setPlayerPose(state.players, 'home_3', 460, 535, 0, 100, 0.4);
    setPlayerPose(state.players, 'away_2', 820, 418, Math.PI, 100, 0.2);
    setPlayerPose(state.players, 'away_3', 820, 535, Math.PI, 100, 0.4);
    setPlayerPose(state.players, 'home_4', 586, 396, 0, 100, 0.1);
    setPlayerPose(state.players, 'away_4', 694, 396, Math.PI, 100, 0.1);
    return true;
  }

  if (shotName === 'play') {
    state.phase = 'playing';
    state.clock = 68;
    state.score = { home: 2, away: 1 };
    state.elapsed = 52.4;
    state.activePlayerId = 'home_4';
    state.passTargetId = 'home_3';
    state.shotCharge = 0.84;
    state.crowdExcitement = 0.35;

    setPlayerPose(state.players, 'home_0', 142, 369, 0, 98, 0.3);
    setPlayerPose(state.players, 'home_1', 560, 355, 0.05, 86, 1.1);
    setPlayerPose(state.players, 'home_2', 780, 205, 0.25, 79, 2.0);
    setPlayerPose(state.players, 'home_3', 890, 488, -0.35, 84, 1.4);
    setPlayerPose(state.players, 'home_4', 948, 352, -0.1, 72, 2.5);

    setPlayerPose(state.players, 'away_0', 1148, 344, Math.PI - 0.15, 92, 1.7);
    setPlayerPose(state.players, 'away_1', 1020, 396, Math.PI + 0.1, 68, 2.2);
    setPlayerPose(state.players, 'away_2', 910, 274, 2.7, 74, 0.9);
    setPlayerPose(state.players, 'away_3', 840, 462, -2.5, 65, 1.8);
    setPlayerPose(state.players, 'away_4', 690, 336, Math.PI, 77, 1.2);

    state.ball.x = 1044;
    state.ball.y = 336;
    state.ball.z = 26;
    state.ball.vx = 720;
    state.ball.vy = -85;
    state.ball.vz = 90;
    state.ball.spin = 1.4;
    state.ball.trail = [
      { x: 1030, y: 338, z: 24 },
      { x: 1014, y: 340, z: 21 },
      { x: 998, y: 343, z: 18 },
      { x: 982, y: 345, z: 14 },
      { x: 966, y: 348, z: 9 },
      { x: 952, y: 351, z: 4 },
    ];
    return true;
  }

  if (shotName === 'goal') {
    state.phase = 'goal';
    state.clock = 46;
    state.score = { home: 2, away: 1 };
    state.lastGoalTeam = 'home';
    state.lastGoalScorer = 9;
    state.elapsed = 74.2;
    state.rightNetRipple = 0.85;
    state.crowdExcitement = 1.0;
    state.activePlayerId = 'home_4';

    setPlayerPose(state.players, 'home_0', 175, 369, 0, 95, 0.2);
    setPlayerPose(state.players, 'home_1', 640, 355, 0.1, 82, 1.2);
    setPlayerPose(state.players, 'home_2', 895, 224, 0.4, 78, 2.2);
    setPlayerPose(state.players, 'home_3', 980, 460, -0.45, 76, 2.9);
    setPlayerPose(state.players, 'home_4', 1054, 330, -0.2, 66, 0.6);

    setPlayerPose(state.players, 'away_0', 1154, 396, Math.PI * 0.75, 84, 2.5);
    setPlayerPose(state.players, 'away_1', 1068, 412, Math.PI, 62, 1.1);
    setPlayerPose(state.players, 'away_2', 990, 290, 2.5, 69, 0.8);
    setPlayerPose(state.players, 'away_3', 915, 488, -2.6, 61, 1.5);
    setPlayerPose(state.players, 'away_4', 730, 360, Math.PI, 74, 0.5);

    state.ball.x = PITCH.right + 28;
    state.ball.y = 338;
    state.ball.z = 16;
    state.ball.trail = [
      { x: PITCH.right + 12, y: 342, z: 18 },
      { x: PITCH.right - 6, y: 345, z: 19 },
      { x: PITCH.right - 24, y: 349, z: 16 },
    ];
    state.particles = makeConfetti(
      PITCH.right + 14,
      PITCH.centerY,
      78,
      seed + 303,
      ['#ffd43b', '#1b6ef3', '#74c0fc', '#ffffff', '#ff922b'],
    );
    return true;
  }

  if (shotName === 'penalty') {
    state.mode = 'penalty';
    state.phase = 'penalty';
    state.clock = 42;
    state.score = { home: 3, away: 2 };
    state.lastGoalTeam = 'home';
    state.lastGoalScorer = 9;
    state.elapsed = 42.4;
    state.rightNetRipple = 0.92;
    state.crowdExcitement = 1.0;
    state.shotCharge = 0.86;
    state.activePlayerId = 'home_4';

    const penalty = createPenaltyState(seed);
    penalty.turn = 'home';
    penalty.round = 4;
    penalty.scores = { home: 3, away: 2 };
    penalty.taken = { home: 4, away: 3 };
    penalty.history = {
      home: ['goal', 'goal', 'save', 'goal'],
      away: ['goal', 'save', 'goal'],
    };
    penalty.phase = 'result';
    penalty.lastOutcome = 'goal';
    penalty.lastShooterTeam = 'home';
    penalty.shotResolved = true;
    state.penalty = penalty;

    const spotX = PITCH.right - PITCH.penaltySpotOffset;
    setPlayerPose(state.players, 'home_4', spotX - 10, PITCH.centerY, -0.22, 92, 2.2);
    setPlayerPose(state.players, 'away_0', PITCH.right - 20, PITCH.goalBottom - 24, Math.PI * 0.72, 86, 2.6);

    setPlayerPose(state.players, 'home_0', PITCH.centerX - 28, PITCH.centerY - 120, 0, 100, 0.2);
    setPlayerPose(state.players, 'home_1', PITCH.centerX - 28, PITCH.centerY - 40, 0, 96, 0.3);
    setPlayerPose(state.players, 'home_2', PITCH.centerX - 28, PITCH.centerY + 40, 0, 94, 0.4);
    setPlayerPose(state.players, 'home_3', PITCH.centerX - 28, PITCH.centerY + 120, 0, 95, 0.3);

    setPlayerPose(state.players, 'away_1', PITCH.centerX + 28, PITCH.centerY - 120, 0, 90, 0.2);
    setPlayerPose(state.players, 'away_2', PITCH.centerX + 28, PITCH.centerY - 40, 0, 88, 0.3);
    setPlayerPose(state.players, 'away_3', PITCH.centerX + 28, PITCH.centerY + 40, 0, 91, 0.2);
    setPlayerPose(state.players, 'away_4', PITCH.centerX + 28, PITCH.centerY + 120, 0, 89, 0.4);

    state.ball.x = PITCH.right + 28;
    state.ball.y = PITCH.goalTop + 34;
    state.ball.z = 18;
    state.ball.spin = 2.1;
    state.ball.trail = [
      { x: PITCH.right + 10, y: PITCH.goalTop + 38, z: 20 },
      { x: PITCH.right - 14, y: PITCH.goalTop + 44, z: 22 },
      { x: PITCH.right - 40, y: PITCH.goalTop + 52, z: 18 },
      { x: PITCH.right - 68, y: PITCH.goalTop + 60, z: 12 },
      { x: spotX + 18, y: PITCH.centerY - 6, z: 4 },
    ];
    state.particles = makeConfetti(
      PITCH.right - 8,
      PITCH.centerY + 12,
      68,
      seed + 505,
      ['#ffd43b', '#1b6ef3', '#74c0fc', '#ffffff', '#20c997'],
    );
    return true;
  }

  if (shotName === 'end') {
    state.phase = 'fulltime';
    state.clock = 0;
    state.score = { home: 3, away: 1 };
    state.elapsed = 120.5;
    state.crowdExcitement = 0.85;
    state.stats = {
      homeShots: 9,
      awayShots: 5,
      homePasses: 18,
      awayPasses: 12,
      homePossTime: 69,
      awayPossTime: 51,
    };

    setPlayerPose(state.players, 'home_0', 210, 369, 0, 92, 0.1);
    setPlayerPose(state.players, 'home_1', 350, 310, 0.2, 74, 0.5);
    setPlayerPose(state.players, 'home_2', 410, 210, 0.4, 68, 1.0);
    setPlayerPose(state.players, 'home_3', 420, 520, -0.3, 71, 0.9);
    setPlayerPose(state.players, 'home_4', 540, 448, 0.1, 64, 0.4);

    setPlayerPose(state.players, 'away_0', 1090, 369, Math.PI, 88, 0.2);
    setPlayerPose(state.players, 'away_1', 940, 330, Math.PI, 63, 0.5);
    setPlayerPose(state.players, 'away_2', 880, 218, Math.PI, 60, 0.7);
    setPlayerPose(state.players, 'away_3', 870, 515, Math.PI, 58, 0.8);
    setPlayerPose(state.players, 'away_4', 735, 448, Math.PI, 62, 0.6);

    state.ball.x = PITCH.centerX;
    state.ball.y = 448;
    state.ball.z = 0;
    state.particles = [
      ...makeConfetti(280, 260, 42, seed + 401, ['#ffd43b', '#1b6ef3', '#ffffff', '#38d9a9']),
      ...makeConfetti(1000, 260, 42, seed + 402, ['#ffd43b', '#1b6ef3', '#ffffff', '#38d9a9']),
    ];
    return true;
  }

  return false;
}
