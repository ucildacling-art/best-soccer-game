import { GOAL, PHYSICS, PITCH } from './config.js';

export function createBall(x = PITCH.centerX, y = PITCH.centerY) {
  return {
    x,
    y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    radius: PHYSICS.ballRadius,
    lastTouchTeam: null,
    lastTouchNumber: null,
    trail: [],
  };
}

function resolvePostCollision(ball, postX, postY) {
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const minDist = ball.radius + GOAL.postRadius;
  const dist = Math.hypot(dx, dy);
  if (dist >= minDist || dist === 0) return false;
  if (ball.z > GOAL.crossbarHeight + ball.radius) return false;

  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = postX + nx * minDist;
  ball.y = postY + ny * minDist;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= (1 + PHYSICS.wallRestitution) * vn * nx;
    ball.vy -= (1 + PHYSICS.wallRestitution) * vn * ny;
    return true;
  }
  return false;
}

export function stepBallPhysics(ball, dt, pitch = PITCH) {
  const stepDt = Math.min(dt, 0.05);
  const events = { bouncedTurf: false, hitPost: false, hitWall: false };

  ball.x += ball.vx * stepDt;
  ball.y += ball.vy * stepDt;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= PHYSICS.gravity * stepDt;
    ball.z += ball.vz * stepDt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 45) {
        ball.vz = -ball.vz * PHYSICS.bounceRestitution;
        events.bouncedTurf = true;
      } else {
        ball.vz = 0;
      }
    }
  }

  const dragRate = ball.z > 1 ? PHYSICS.airDrag : PHYSICS.groundFriction;
  const decay = Math.exp(-dragRate * stepDt);
  ball.vx *= decay;
  ball.vy *= decay;

  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 4 && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spin += (speed * stepDt) / Math.max(1, ball.radius);

  const posts = [
    [pitch.left, pitch.goalTop],
    [pitch.left, pitch.goalBottom],
    [pitch.right, pitch.goalTop],
    [pitch.right, pitch.goalBottom],
  ];
  for (const [px, py] of posts) {
    if (resolvePostCollision(ball, px, py)) {
      events.hitPost = true;
    }
  }

  // Top & bottom touchlines
  if (ball.y - ball.radius < pitch.top) {
    ball.y = pitch.top + ball.radius;
    if (ball.vy < 0) {
      ball.vy = -ball.vy * PHYSICS.wallRestitution;
      events.hitWall = true;
    }
  } else if (ball.y + ball.radius > pitch.bottom) {
    ball.y = pitch.bottom - ball.radius;
    if (ball.vy > 0) {
      ball.vy = -ball.vy * PHYSICS.wallRestitution;
      events.hitWall = true;
    }
  }

  const inGoalMouthY =
    ball.y > pitch.goalTop + ball.radius * 0.4 &&
    ball.y < pitch.goalBottom - ball.radius * 0.4;
  const underCrossbar = ball.z < GOAL.crossbarHeight;

  // Left endline / goal cage
  if (ball.x - ball.radius < pitch.left) {
    if (inGoalMouthY && underCrossbar) {
      const backNet = pitch.left - pitch.goalDepth + ball.radius;
      if (ball.x < backNet) {
        ball.x = backNet;
        ball.vx = Math.abs(ball.vx) * PHYSICS.netDamping;
        ball.vy *= 0.5;
      }
      if (ball.y - ball.radius < pitch.goalTop + 2) {
        ball.y = pitch.goalTop + 2 + ball.radius;
        ball.vy = Math.abs(ball.vy) * PHYSICS.netDamping;
      } else if (ball.y + ball.radius > pitch.goalBottom - 2) {
        ball.y = pitch.goalBottom - 2 - ball.radius;
        ball.vy = -Math.abs(ball.vy) * PHYSICS.netDamping;
      }
    } else {
      ball.x = pitch.left + ball.radius;
      if (ball.vx < 0) {
        ball.vx = -ball.vx * PHYSICS.wallRestitution;
        events.hitWall = true;
      }
    }
  }

  // Right endline / goal cage
  if (ball.x + ball.radius > pitch.right) {
    if (inGoalMouthY && underCrossbar) {
      const backNet = pitch.right + pitch.goalDepth - ball.radius;
      if (ball.x > backNet) {
        ball.x = backNet;
        ball.vx = -Math.abs(ball.vx) * PHYSICS.netDamping;
        ball.vy *= 0.5;
      }
      if (ball.y - ball.radius < pitch.goalTop + 2) {
        ball.y = pitch.goalTop + 2 + ball.radius;
        ball.vy = Math.abs(ball.vy) * PHYSICS.netDamping;
      } else if (ball.y + ball.radius > pitch.goalBottom - 2) {
        ball.y = pitch.goalBottom - 2 - ball.radius;
        ball.vy = -Math.abs(ball.vy) * PHYSICS.netDamping;
      }
    } else {
      ball.x = pitch.right - ball.radius;
      if (ball.vx > 0) {
        ball.vx = -ball.vx * PHYSICS.wallRestitution;
        events.hitWall = true;
      }
    }
  }

  if (speed > 260) {
    ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
    if (ball.trail.length > 10) ball.trail.length = 10;
  } else if (ball.trail.length > 0) {
    ball.trail.pop();
  }

  return events;
}

export function detectGoal(ball, pitch = PITCH) {
  const withinPosts =
    ball.y > pitch.goalTop + ball.radius * 0.25 &&
    ball.y < pitch.goalBottom - ball.radius * 0.25;
  if (!withinPosts || ball.z >= GOAL.crossbarHeight) {
    return null;
  }
  if (ball.x > pitch.right + ball.radius * 0.4) {
    return 'home';
  }
  if (ball.x < pitch.left - ball.radius * 0.4) {
    return 'away';
  }
  return null;
}

export function applyKick(ball, dirX, dirY, powerRatio, team, playerNumber) {
  const clamped = Math.max(0, Math.min(1, powerRatio));
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const speed = PHYSICS.minShotSpeed + (PHYSICS.maxShotSpeed - PHYSICS.minShotSpeed) * clamped;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = PHYSICS.minShotLoft + (PHYSICS.maxShotLoft - PHYSICS.minShotLoft) * clamped;
  ball.lastTouchTeam = team;
  ball.lastTouchNumber = playerNumber;
}

export function applyPass(ball, dirX, dirY, distance, team, playerNumber) {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const ratio = Math.max(0, Math.min(1, distance / 460));
  const speed = PHYSICS.passMinSpeed + (PHYSICS.passMaxSpeed - PHYSICS.passMinSpeed) * ratio;
  ball.vx = nx * speed;
  ball.vy = ny * speed;
  ball.vz = 28 + 38 * ratio;
  ball.lastTouchTeam = team;
  ball.lastTouchNumber = playerNumber;
}

export function resolvePlayerBallInteraction(player, ball, dt) {
  if (player.kickCooldown > 0) {
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    return false;
  }
  if (ball.z > 32) return false;

  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const minDist = player.radius + ball.radius;
  const dist = Math.hypot(dx, dy);
  if (dist > minDist) return false;

  const nx = dist > 0.001 ? dx / dist : Math.cos(player.facing);
  const ny = dist > 0.001 ? dy / dist : Math.sin(player.facing);
  ball.x = player.x + nx * (minDist + 1);
  ball.y = player.y + ny * (minDist + 1);

  const playerSpeed = Math.hypot(player.vx, player.vy);
  const carryX = player.vx * 1.18 + Math.cos(player.facing) * 62;
  const carryY = player.vy * 1.18 + Math.sin(player.facing) * 62;

  if (playerSpeed > 18) {
    ball.vx = carryX;
    ball.vy = carryY;
  } else {
    ball.vx = nx * 85;
    ball.vy = ny * 85;
  }
  ball.vz = Math.max(ball.vz * 0.35, 0);
  ball.lastTouchTeam = player.team;
  ball.lastTouchNumber = player.number;
  return true;
}

export function resolvePlayerSeparation(players, pitch = PITCH) {
  const minDist = PHYSICS.playerRadius * 2;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < minDist) {
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
      }
    }
  }

  for (const p of players) {
    p.x = Math.max(pitch.left - 12, Math.min(pitch.right + 12, p.x));
    p.y = Math.max(pitch.top + p.radius, Math.min(pitch.bottom - p.radius, p.y));
  }
}

export function stepMatchClock(remainingSeconds, dt) {
  const next = Math.max(0, remainingSeconds - Math.max(0, dt));
  return {
    remaining: next,
    ended: next <= 0,
  };
}
