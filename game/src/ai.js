import { PHYSICS, PITCH } from './config.js';
import { applyKick, applyPass } from './physics.js';

function moveToward(player, targetX, targetY, speedMultiplier, sprint, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 4) {
    player.vx *= 0.6;
    player.vy *= 0.6;
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRegenRate * dt);
    return;
  }

  const canSprint = sprint && player.stamina > 12;
  const baseSpeed = canSprint ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
  const speed = baseSpeed * speedMultiplier;

  if (canSprint) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainRate * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRegenRate * dt);
  }

  const nx = dx / dist;
  const ny = dy / dist;
  player.vx = nx * speed;
  player.vy = ny * speed;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.facing = Math.atan2(ny, nx);
  player.stridePhase += (speed * dt) / 26;
}

export function selectActivePlayer(homePlayers, ball, currentActiveId, switchLock) {
  if (switchLock > 0 && currentActiveId) {
    const locked = homePlayers.find((p) => p.id === currentActiveId);
    if (locked) return locked;
  }

  const gk = homePlayers.find((p) => p.role === 'gk');
  if (gk && Math.hypot(ball.x - gk.x, ball.y - gk.y) < gk.radius + ball.radius + 10) {
    return gk;
  }

  const outfield = homePlayers.filter((p) => p.role !== 'gk');
  let best = outfield[0] ?? homePlayers[0];
  let bestScore = Infinity;
  for (const p of outfield) {
    const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
    const hysteresis = p.id === currentActiveId ? -24 : 0;
    const score = dist + hysteresis;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function chooseBestPassTarget(passer, teammates, opponents, aimX, aimY) {
  const candidates = teammates.filter((p) => p.id !== passer.id);
  if (candidates.length === 0) return null;

  const aimLen = Math.hypot(aimX, aimY) || 1;
  const ax = aimX / aimLen;
  const ay = aimY / aimLen;

  let bestTarget = null;
  let bestScore = -Infinity;

  for (const mate of candidates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 20) continue;

    const dirDot = (dx / dist) * ax + (dy / dist) * ay;
    const forwardBonus = passer.team === 'home' ? (mate.x - passer.x) * 0.004 : (passer.x - mate.x) * 0.004;

    let minOppDist = 250;
    for (const opp of opponents) {
      const od = Math.hypot(opp.x - mate.x, opp.y - mate.y);
      if (od < minOppDist) minOppDist = od;
    }

    const openness = Math.min(1.4, minOppDist / 90);
    const distScore = 1 - Math.abs(dist - 220) / 700;
    const rolePenalty = mate.role === 'gk' ? -0.45 : 0;
    const score = dirDot * 1.45 + openness * 0.9 + forwardBonus + distScore + rolePenalty;

    if (score > bestScore) {
      bestScore = score;
      bestTarget = mate;
    }
  }

  return bestTarget;
}

export function computeFormationTarget(player, ball, possessionTeam) {
  const attackSign = player.team === 'home' ? 1 : -1;
  const ballOffsetX = (ball.x - PITCH.centerX) * 0.36;
  const ballOffsetY = (ball.y - PITCH.centerY) * 0.24;
  const pushBias = possessionTeam === player.team ? 72 * attackSign : -45 * attackSign;

  let tx = player.anchorX + ballOffsetX + pushBias;
  let ty = player.anchorY + ballOffsetY;

  if (player.role === 'def') {
    tx = player.anchorX + ballOffsetX * 0.72 + (possessionTeam === player.team ? 32 * attackSign : -25 * attackSign);
  } else if (player.role === 'striker') {
    tx = player.anchorX + ballOffsetX * 0.9 + (possessionTeam === player.team ? 95 * attackSign : 15 * attackSign);
  }

  tx = Math.max(PITCH.left + 60, Math.min(PITCH.right - 60, tx));
  ty = Math.max(PITCH.top + 38, Math.min(PITCH.bottom - 38, ty));
  return { x: tx, y: ty };
}

export function updateGoalkeeperAI(gk, ball, teammates, opponents, dt, rng, onKick) {
  const isHome = gk.team === 'home';
  const goalX = isHome ? PITCH.left + 26 : PITCH.right - 26;
  const attackDir = isHome ? 1 : -1;

  const distToBall = Math.hypot(ball.x - gk.x, ball.y - gk.y);
  const ballComingTowardGoal = isHome ? ball.vx < -140 : ball.vx > 140;
  const ballThreat = isHome ? ball.x < PITCH.left + 260 : ball.x > PITCH.right - 260;

  let targetX = goalX + attackDir * (ballThreat ? 22 : 4);
  let targetY = Math.max(PITCH.goalTop + 18, Math.min(PITCH.goalBottom - 18, ball.y));

  if (ballComingTowardGoal && Math.abs(ball.x - gk.x) < 280) {
    const timeToLine = Math.abs((gk.x - ball.x) / (ball.vx || 1));
    const predictedY = ball.y + ball.vy * Math.min(0.45, timeToLine);
    targetY = Math.max(PITCH.goalTop + 14, Math.min(PITCH.goalBottom - 14, predictedY));
  } else if (distToBall < 95 && ballThreat) {
    targetX = ball.x;
    targetY = ball.y;
  }

  moveToward(gk, targetX, targetY, 0.96, ballComingTowardGoal, dt);

  if (distToBall < gk.radius + ball.radius + 9 && gk.kickCooldown <= 0 && ball.z < 36) {
    const mate = chooseBestPassTarget(gk, teammates, opponents, attackDir, 0);
    if (mate) {
      const dx = mate.x - gk.x;
      const dy = mate.y - gk.y + rng.range(-18, 18);
      applyPass(ball, dx, dy, Math.hypot(dx, dy), gk.team, gk.number);
    } else {
      applyKick(ball, attackDir, rng.range(-0.3, 0.3), 0.72, gk.team, gk.number);
    }
    gk.kickCooldown = 0.45;
    onKick?.('pass', 0.5);
  }
}

export function updateTeamAI(state, dt, rng, onKick) {
  const { players, ball, activePlayerId, possessionTeam } = state;
  const homePlayers = players.filter((p) => p.team === 'home');
  const awayPlayers = players.filter((p) => p.team === 'away');

  // Identify closest non-GK presser on Bara FC
  const awayOutfield = awayPlayers.filter((p) => p.role !== 'gk');
  let primaryPresser = awayOutfield[0];
  let minAwayDist = Infinity;
  for (const p of awayOutfield) {
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < minAwayDist) {
      minAwayDist = d;
      primaryPresser = p;
    }
  }

  for (const p of homePlayers) {
    if (p.id === activePlayerId) continue;
    if (p.role === 'gk') {
      updateGoalkeeperAI(p, ball, homePlayers, awayPlayers, dt, rng, onKick);
      continue;
    }
    const target = computeFormationTarget(p, ball, possessionTeam);
    const shouldSprint = Math.hypot(target.x - p.x, target.y - p.y) > 130 && p.stamina > 45;
    moveToward(p, target.x, target.y, 0.88, shouldSprint, dt);
  }

  for (const p of awayPlayers) {
    if (p.role === 'gk') {
      updateGoalkeeperAI(p, ball, awayPlayers, homePlayers, dt, rng, onKick);
      continue;
    }

    const distToBall = Math.hypot(p.x - ball.x, p.y - ball.y);
    const hasBall = distToBall < p.radius + ball.radius + 10 && ball.z < 28 && p.kickCooldown <= 0;

    if (hasBall) {
      const distToHomeGoal = Math.hypot(PITCH.left - p.x, PITCH.centerY - p.y);
      if (distToHomeGoal < 305) {
        const aimY = rng.range(PITCH.goalTop + 20, PITCH.goalBottom - 20);
        const dx = PITCH.left - 8 - p.x;
        const dy = aimY - p.y;
        applyKick(ball, dx, dy, rng.range(0.55, 0.92), 'away', p.number);
        p.kickCooldown = 0.85;
        state.stats.awayShots += 1;
        onKick?.('shot', 0.78);
        continue;
      }

      // Check if pressured closely by Kilat player -> pass to open teammate
      const pressured = homePlayers.some((h) => Math.hypot(h.x - p.x, h.y - p.y) < 62);
      if (pressured && rng.chance(0.18)) {
        const mate = chooseBestPassTarget(p, awayPlayers, homePlayers, -1, 0);
        if (mate && mate.x < p.x + 25) {
          const dx = mate.x - p.x;
          const dy = mate.y - p.y;
          applyPass(ball, dx, dy, Math.hypot(dx, dy), 'away', p.number);
          p.kickCooldown = 0.45;
          state.stats.awayPasses += 1;
          onKick?.('pass', 0.45);
          continue;
        }
      }

      // Dribble toward Kilat goal
      const goalAimY = PITCH.centerY + Math.sin(state.elapsed * 1.3 + p.number) * 65;
      moveToward(p, PITCH.left + 90, goalAimY, 0.92, p.stamina > 35, dt);
    } else if (p === primaryPresser) {
      const chaseSprint = distToBall > 70 && p.stamina > 28;
      moveToward(p, ball.x, ball.y, 0.93, chaseSprint, dt);
    } else {
      const target = computeFormationTarget(p, ball, possessionTeam);
      const sprint = Math.hypot(target.x - p.x, target.y - p.y) > 150 && p.stamina > 50;
      moveToward(p, target.x, target.y, 0.85, sprint, dt);
    }
  }
}
