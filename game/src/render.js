import { CANVAS, MATCH_DURATIONS, PITCH, TEAMS } from './config.js';
import { createSeededRng } from './random.js';
import { formatPenaltyHudLabel } from './penalty.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getUiButtons(state) {
  const buttons = [
    { id: 'mute', x: 1126, y: 14, w: 64, h: 36, label: state.muted ? 'UNMUTE' : 'SOUND' },
    { id: 'pause', x: 1198, y: 14, w: 68, h: 36, label: state.phase === 'paused' ? 'PLAY' : 'PAUSE' },
  ];

  if (state.phase === 'menu') {
    const panelW = 520;
    const panelX = (CANVAS.width - panelW) * 0.5;
    const modeW = 224;
    const modeGap = 16;
    const modeStartX = (CANVAS.width - (modeW * 2 + modeGap)) * 0.5;

    buttons.push({
      id: 'mode_5v5',
      x: modeStartX,
      y: 178,
      w: modeW,
      h: 42,
      label: 'PERTANDINGAN 5v5',
    });
    buttons.push({
      id: 'mode_penalty',
      x: modeStartX + modeW + modeGap,
      y: 178,
      w: modeW,
      h: 42,
      label: 'ADU PENALTI',
    });

    if (state.mode !== 'penalty') {
      const durW = 118;
      const gap = 14;
      const startX = (CANVAS.width - (durW * 3 + gap * 2)) * 0.5;
      MATCH_DURATIONS.forEach((sec, idx) => {
        buttons.push({
          id: `dur_${sec}`,
          duration: sec,
          x: startX + idx * (durW + gap),
          y: 232,
          w: durW,
          h: 34,
          label: `${sec / 60} MIN`,
        });
      });
    }

    buttons.push({
      id: 'kickoff',
      x: panelX + 110,
      y: 278,
      w: panelW - 220,
      h: 44,
      label: state.mode === 'penalty' ? 'MULAI ADU PENALTI' : 'KICK OFF',
    });
  } else if (state.phase === 'paused') {
    const cx = CANVAS.width * 0.5;
    buttons.push({ id: 'resume', x: cx - 120, y: 318, w: 240, h: 46, label: 'RESUME' });
    buttons.push({ id: 'restart', x: cx - 120, y: 376, w: 240, h: 44, label: 'RESTART' });
    buttons.push({ id: 'menu', x: cx - 120, y: 432, w: 240, h: 42, label: 'MAIN MENU' });
  } else if (state.phase === 'fulltime') {
    const cx = CANVAS.width * 0.5;
    buttons.push({ id: 'playagain', x: cx - 175, y: 332, w: 170, h: 44, label: 'PLAY AGAIN' });
    buttons.push({ id: 'menu', x: cx + 10, y: 332, w: 165, h: 44, label: 'MAIN MENU' });
  }

  return buttons;
}

function buildGrassCanvas(seed) {
  const off = document.createElement('canvas');
  off.width = CANVAS.width;
  off.height = CANVAS.height;
  const octx = off.getContext('2d');
  const rng = createSeededRng(seed + 17);

  // Outer stadium apron
  const bgGrad = octx.createLinearGradient(0, 0, 0, CANVAS.height);
  bgGrad.addColorStop(0, '#09111e');
  bgGrad.addColorStop(0.5, '#0f1c2e');
  bgGrad.addColorStop(1, '#09111e');
  octx.fillStyle = bgGrad;
  octx.fillRect(0, 0, CANVAS.width, CANVAS.height);

  // Track/turf apron around pitch
  drawRoundedRect(octx, PITCH.left - 64, PITCH.top - 26, PITCH.width + 128, PITCH.height + 52, 16);
  octx.fillStyle = '#184e34';
  octx.fill();

  // Mowed pitch alternating vertical stripes
  const stripeCount = 12;
  const stripeW = PITCH.width / stripeCount;
  for (let i = 0; i < stripeCount; i += 1) {
    octx.fillStyle = i % 2 === 0 ? '#278246' : '#2f9451';
    octx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
  }

  // Subtle deterministic turf blades & texture grain
  for (let i = 0; i < 4200; i += 1) {
    const gx = rng.range(PITCH.left - 35, PITCH.right + 35);
    const gy = rng.range(PITCH.top - 16, PITCH.bottom + 16);
    const bright = rng.chance(0.5);
    octx.fillStyle = bright ? 'rgba(186, 255, 198, 0.075)' : 'rgba(8, 42, 20, 0.09)';
    octx.fillRect(gx, gy, rng.range(2, 5), rng.range(1, 2.5));
  }

  // Subtle floodlight radial vignette across pitch
  const light = octx.createRadialGradient(
    PITCH.centerX,
    PITCH.centerY,
    120,
    PITCH.centerX,
    PITCH.centerY,
    690,
  );
  light.addColorStop(0, 'rgba(255, 255, 230, 0.07)');
  light.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
  octx.fillStyle = light;
  octx.fillRect(PITCH.left - 64, PITCH.top - 26, PITCH.width + 128, PITCH.height + 52);

  return off;
}

function buildCrowd(seed) {
  const rng = createSeededRng(seed + 55);
  const spectators = [];
  const paletteHome = ['#1b6ef3', '#4dabf7', '#ffd43b', '#ffffff'];
  const paletteAway = ['#e03131', '#ff6b6b', '#ffa94d', '#ffffff'];
  const skins = ['#f3c6a5', '#d99c72', '#a66d4a', '#70442c'];

  const rows = [
    { y: 65, scale: 0.88 },
    { y: 79, scale: 0.96 },
    { y: 658, scale: 0.94 },
    { y: 672, scale: 1.02 },
  ];

  for (const row of rows) {
    for (let x = 56; x <= CANVAS.width - 56; x += 21) {
      const homeBias = x < CANVAS.width * 0.5 ? 0.72 : 0.28;
      const isHomeFan = rng.chance(homeBias);
      const colors = isHomeFan ? paletteHome : paletteAway;
      spectators.push({
        x: x + rng.range(-4, 4),
        y: row.y + rng.range(-2, 2),
        scale: row.scale,
        shirt: rng.pick(colors),
        skin: rng.pick(skins),
        phase: rng.range(0, Math.PI * 2),
        hasScarf: rng.chance(0.32),
        scarfColor: isHomeFan ? '#ffd43b' : '#ffa94d',
      });
    }
  }
  return spectators;
}

export function createRenderer(canvas, seed = 1) {
  const ctx = canvas.getContext('2d');
  const grassCanvas = buildGrassCanvas(seed);
  const crowd = buildCrowd(seed);

  function drawStandsAndBoards(state) {
    // Top & bottom terrace tiers
    ctx.fillStyle = '#111a2c';
    ctx.fillRect(0, 0, CANVAS.width, 88);
    ctx.fillRect(0, 646, CANVAS.width, CANVAS.height - 646);

    const excited = state.crowdExcitement || 0;
    const t = state.elapsed || 0;
    for (const s of crowd) {
      const bounce = Math.sin(t * (excited > 0.2 ? 14 : 3.2) + s.phase) * (1.2 + excited * 5.2);
      const sy = s.y - Math.abs(bounce);
      const r = 5.5 * s.scale;

      // Torso
      ctx.fillStyle = s.shirt;
      ctx.beginPath();
      ctx.arc(s.x, sy + 5, r * 1.15, Math.PI, 0);
      ctx.fill();

      // Head
      ctx.fillStyle = s.skin;
      ctx.beginPath();
      ctx.arc(s.x, sy - 1, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      if (s.hasScarf && excited > 0.15) {
        ctx.strokeStyle = s.scarfColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.x - 6, sy - 4);
        ctx.lineTo(s.x + Math.sin(t * 15 + s.phase) * 5, sy - 12 - excited * 3.5);
        ctx.stroke();
      }
    }

    // Perimeter LED boards drawn cleanly over apron edge
    const boards = [
      { x: 100, text: 'STRIKER KILAT', bg: '#133b85', fg: '#ffd43b' },
      { x: 370, text: 'KILAT FC', bg: '#1b6ef3', fg: '#ffffff' },
      { x: 640, text: '5v5 & ADU PENALTI', bg: '#16243d', fg: '#74c0fc' },
      { x: 910, text: 'BARA FC', bg: '#b01e1e', fg: '#ffffff' },
    ];
    for (const b of boards) {
      ctx.fillStyle = b.bg;
      ctx.fillRect(b.x, PITCH.top - 22, 268, 16);
      ctx.fillRect(b.x, PITCH.bottom + 6, 268, 16);
      ctx.fillStyle = b.fg;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x + 134, PITCH.top - 14);
      ctx.fillText(b.text, b.x + 134, PITCH.bottom + 14);
    }

    // Camera flashes during goal celebration
    if (excited > 0.25) {
      const flashRng = createSeededRng(Math.floor(t * 18) + 7);
      for (let i = 0; i < 6; i += 1) {
        const fx = flashRng.range(70, CANVAS.width - 70);
        const fy = flashRng.chance(0.5) ? flashRng.range(58, 86) : flashRng.range(640, 668);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.45 * excited})`;
        ctx.beginPath();
        ctx.arc(fx, fy, flashRng.range(3, 6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPitchLines(state) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 3;

    // Outer boundary
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, PITCH.top);
    ctx.lineTo(PITCH.centerX, PITCH.bottom);
    ctx.stroke();

    // Center circle & center spot
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty box & 6-yard box
    const penTop = PITCH.centerY - PITCH.penaltyHeight * 0.5;
    const sixTop = PITCH.centerY - PITCH.sixYardHeight * 0.5;
    ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.left, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);

    // Right penalty box & 6-yard box
    ctx.strokeRect(PITCH.right - PITCH.penaltyWidth, penTop, PITCH.penaltyWidth, PITCH.penaltyHeight);
    ctx.strokeRect(PITCH.right - PITCH.sixYardWidth, sixTop, PITCH.sixYardWidth, PITCH.sixYardHeight);

    // Penalty spots
    const leftSpotX = PITCH.left + PITCH.penaltySpotOffset;
    const rightSpotX = PITCH.right - PITCH.penaltySpotOffset;
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, 4, 0, Math.PI * 2);
    ctx.arc(rightSpotX, PITCH.centerY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, 64, -0.68, 0.68);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightSpotX, PITCH.centerY, 64, Math.PI - 0.68, Math.PI + 0.68);
    ctx.stroke();

    // Corner arcs
    const cr = 16;
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.top, cr, 0, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.top, cr, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.right, PITCH.bottom, cr, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.left, PITCH.bottom, cr, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();

    // Corner flags
    const flags = [
      [PITCH.left, PITCH.top, '#ffd43b'],
      [PITCH.left, PITCH.bottom, '#ffd43b'],
      [PITCH.right, PITCH.top, '#ff6b6b'],
      [PITCH.right, PITCH.bottom, '#ff6b6b'],
    ];
    const wave = Math.sin((state.elapsed || 0) * 6) * 2.5;
    for (const [fx, fy, col] of flags) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy - 14);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 14);
      ctx.lineTo(fx + 10, fy - 11 + wave * 0.4);
      ctx.lineTo(fx, fy - 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGoal(side, ripple) {
    const isLeft = side === 'left';
    const xLine = isLeft ? PITCH.left : PITCH.right;
    const xBack = isLeft ? PITCH.left - PITCH.goalDepth : PITCH.right + PITCH.goalDepth;
    const topY = PITCH.goalTop;
    const botY = PITCH.goalBottom;
    const bulge = ripple > 0 ? Math.sin(ripple * 24) * 7 * ripple : 0;
    const netBackX = xBack + (isLeft ? -Math.abs(bulge) : Math.abs(bulge));

    ctx.save();
    // Goal box floor shade
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(Math.min(xLine, netBackX), topY, Math.abs(netBackX - xLine), botY - topY);

    // Net mesh
    ctx.strokeStyle = 'rgba(235, 244, 255, 0.42)';
    ctx.lineWidth = 1;
    const stepsX = 5;
    for (let i = 0; i <= stepsX; i += 1) {
      const gx = xLine + ((netBackX - xLine) * i) / stepsX;
      ctx.beginPath();
      ctx.moveTo(gx, topY);
      ctx.lineTo(gx, botY);
      ctx.stroke();
    }
    for (let gy = topY; gy <= botY; gy += 13) {
      ctx.beginPath();
      ctx.moveTo(xLine, gy);
      ctx.lineTo(netBackX, gy);
      ctx.stroke();
    }

    // Outer frame & crossbar shadow
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xLine, topY);
    ctx.lineTo(netBackX, topY);
    ctx.lineTo(netBackX, botY);
    ctx.lineTo(xLine, botY);
    ctx.stroke();

    // Thick glowing posts
    for (const py of [topY, botY]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(xLine, py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Goal-line crossbar highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(xLine, topY);
    ctx.lineTo(xLine, botY);
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayer(player, isActive, isPassTarget, shotCharge) {
    const team = TEAMS[player.team];
    const isGk = player.role === 'gk';
    const primary = isGk ? team.gkPrimary : team.primary;
    const trim = isGk ? team.gkSecondary : team.secondary;

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(player.x + 2, player.y + 11, 15, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pass target reticle
    if (isPassTarget) {
      ctx.strokeStyle = '#38d9a9';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(player.x, player.y + 2, player.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active player underfoot selection ring + facing arrow + shot charge arc
    if (isActive) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y + 2, player.radius + 7, 0, Math.PI * 2);
      ctx.stroke();

      const fx = player.x + Math.cos(player.facing) * (player.radius + 13);
      const fy = player.y + 2 + Math.sin(player.facing) * (player.radius + 13);
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(player.facing) * 6, fy + Math.sin(player.facing) * 6);
      ctx.lineTo(fx + Math.cos(player.facing + 2.3) * 6, fy + Math.sin(player.facing + 2.3) * 6);
      ctx.lineTo(fx + Math.cos(player.facing - 2.3) * 6, fy + Math.sin(player.facing - 2.3) * 6);
      ctx.closePath();
      ctx.fill();

      if (shotCharge > 0.02) {
        ctx.strokeStyle = shotCharge > 0.72 ? '#ff6b6b' : '#ffd43b';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(
          player.x,
          player.y + 2,
          player.radius + 12,
          -Math.PI * 0.5,
          -Math.PI * 0.5 + Math.PI * 2 * shotCharge,
        );
        ctx.stroke();
      }
    }

    // Animated boots
    const stride = Math.sin(player.stridePhase || 0) * 4.5;
    const cosF = Math.cos(player.facing);
    const sinF = Math.sin(player.facing);
    const perpX = -sinF;
    const perpY = cosF;
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(player.x + perpX * 6 + cosF * stride, player.y + 9 + perpY * 6 + sinF * stride, 4, 0, Math.PI * 2);
    ctx.arc(player.x - perpX * 6 - cosF * stride, player.y + 9 - perpY * 6 - sinF * stride, 4, 0, Math.PI * 2);
    ctx.fill();

    // Jersey torso
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.fill();

    // Shoulder/collar stripe
    ctx.strokeStyle = trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius - 2, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();

    // Outer jersey outline for high contrast against grass
    ctx.strokeStyle = '#0b1324';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Head offset slightly above center so jersey number remains legible
    ctx.fillStyle = '#f2c19c';
    ctx.beginPath();
    ctx.arc(player.x + cosF * 2.5, player.y - 10 + sinF * 1.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = player.team === 'home' ? '#1f2937' : '#3b2416';
    ctx.beginPath();
    ctx.arc(player.x + cosF * 2.5, player.y - 12 + sinF * 1.5, 5.6, Math.PI, 0);
    ctx.fill();

    // Bold readable jersey number
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#09111e';
    ctx.strokeText(String(player.number), player.x, player.y + 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(player.number), player.x, player.y + 3);

    ctx.restore();
  }

  function drawBall(ball) {
    ctx.save();

    // Speed trail
    if (ball.trail && ball.trail.length > 1) {
      for (let i = ball.trail.length - 1; i >= 0; i -= 1) {
        const pt = ball.trail[i];
        const t = 1 - i / ball.trail.length;
        const py = pt.y - (pt.z || 0) * 0.85;
        ctx.fillStyle = `rgba(255, 212, 59, ${0.42 * t})`;
        ctx.beginPath();
        ctx.arc(pt.x, py, Math.max(3, ball.radius * 0.85 * t), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground shadow shrinks and fades as ball rises
    const heightRatio = Math.min(1, ball.z / 90);
    const shadowScale = 1 - heightRatio * 0.55;
    const shadowAlpha = 0.42 - heightRatio * 0.24;
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 7, ball.radius * 1.1 * shadowScale, ball.radius * 0.62 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Elevated visual position
    const drawY = ball.y - ball.z * 0.85;
    const r = ball.radius * (1 + Math.min(0.35, ball.z / 180));

    // White ball body + subtle shading
    const grad = ctx.createRadialGradient(drawY ? ball.x - r * 0.3 : ball.x, drawY - r * 0.3, r * 0.15, ball.x, drawY, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#f1f3f5');
    grad.addColorStop(1, '#adb5bd');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating pentagon seam patches
    ctx.save();
    ctx.beginPath();
    ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#1f2937';
    const spin = ball.spin || 0;
    for (let i = 0; i < 3; i += 1) {
      const ang = spin + (i * Math.PI * 2) / 3;
      const px = ball.x + Math.cos(ang) * r * 0.52;
      const py = drawY + Math.sin(ang) * r * 0.52;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp outer rim
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.x, drawY, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles(particles) {
    if (!particles || particles.length === 0) return;
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillRect(-p.size * 0.5, -p.size * 0.35, p.size, p.size * 0.7);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTopScoreboard(state, buttons) {
    ctx.save();
    const boardW = 540;
    const boardX = (CANVAS.width - boardW) * 0.5;
    const boardY = 10;
    const boardH = 48;

    drawRoundedRect(ctx, boardX, boardY, boardW, boardH, 10);
    ctx.fillStyle = 'rgba(10, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Kilat FC badge block
    drawRoundedRect(ctx, boardX + 6, boardY + 6, 174, boardH - 12, 7);
    ctx.fillStyle = '#1b6ef3';
    ctx.fill();
    ctx.fillStyle = '#ffd43b';
    ctx.fillRect(boardX + 6, boardY + 6, 7, boardH - 12);

    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KILAT FC', boardX + 20, boardY + boardH * 0.5);

    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(state.score.home), boardX + 170, boardY + boardH * 0.5 + 1);

    // Clock center block
    drawRoundedRect(ctx, boardX + 190, boardY + 5, 160, boardH - 10, 7);
    ctx.fillStyle = '#070c16';
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '900 24px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = state.clock <= 10 && state.phase === 'playing' ? '#ff8787' : '#ffd43b';
    ctx.fillText(formatClock(state.clock), CANVAS.width * 0.5, boardY + 23);

    ctx.font = '700 9px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    const phaseLabel =
      state.phase === 'menu'
        ? 'PRE-MATCH'
        : state.phase === 'fulltime'
          ? state.mode === 'penalty'
            ? 'PENALTY FULL TIME'
            : 'FULL TIME'
          : state.phase === 'goal'
            ? 'GOAL!'
            : state.phase === 'paused'
              ? 'PAUSED'
              : state.mode === 'penalty'
                ? state.penalty?.suddenDeath
                  ? 'SUDDEN DEATH'
                  : 'ADU PENALTI'
                : 'LIVE 5v5';
    ctx.fillText(phaseLabel, CANVAS.width * 0.5, boardY + 39);

    // Bara FC badge block
    drawRoundedRect(ctx, boardX + boardW - 180, boardY + 6, 174, boardH - 12, 7);
    ctx.fillStyle = '#e03131';
    ctx.fill();
    ctx.fillStyle = '#ffa94d';
    ctx.fillRect(boardX + boardW - 13, boardY + 6, 7, boardH - 12);

    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(state.score.away), boardX + boardW - 170, boardY + boardH * 0.5 + 1);

    ctx.font = '800 17px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('BARA FC', boardX + boardW - 20, boardY + boardH * 0.5);

    // Top-right Mute & Pause buttons
    for (const btn of buttons) {
      if (btn.id !== 'mute' && btn.id !== 'pause') continue;
      drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.fillStyle = 'rgba(13, 22, 38, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
    }
    ctx.restore();
  }

  function drawBottomHud(state) {
    const active = state.players.find((p) => p.id === state.activePlayerId);
    if (!active) return;

    ctx.save();
    const hudW = 860;
    const hudH = 34;
    const hudX = (CANVAS.width - hudW) * 0.5;
    const hudY = CANVAS.height - 38;

    drawRoundedRect(ctx, hudX, hudY, hudW, hudH, 9);
    ctx.fillStyle = 'rgba(10, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const isPenalty = state.mode === 'penalty' && state.penalty;
    const isHomeTurn = state.penalty?.turn === 'home';

    // Active player label
    ctx.fillStyle = '#4dabf7';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const activeLabel = isPenalty
      ? isHomeTurn
        ? `PENENDANG #${active.number}`
        : `KIPER #${active.number}`
      : `ACTIVE #${active.number}`;
    ctx.fillText(activeLabel, hudX + 14, hudY + 17);

    // Stamina gauge
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('STAMINA', hudX + 136, hudY + 17);
    drawRoundedRect(ctx, hudX + 196, hudY + 11, 110, 12, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    const stamRatio = Math.max(0, Math.min(1, active.stamina / 100));
    if (stamRatio > 0.01) {
      drawRoundedRect(ctx, hudX + 196, hudY + 11, 110 * stamRatio, 12, 5);
      ctx.fillStyle = stamRatio > 0.35 ? '#20c997' : '#ff922b';
      ctx.fill();
    }

    // Power gauge
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('POWER', hudX + 322, hudY + 17);
    drawRoundedRect(ctx, hudX + 370, hudY + 11, 110, 12, 5);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    const charge = Math.max(0, Math.min(1, state.shotCharge || 0));
    if (charge > 0.01) {
      drawRoundedRect(ctx, hudX + 370, hudY + 11, 110 * charge, 12, 5);
      ctx.fillStyle = charge > 0.72 ? '#ff6b6b' : '#ffd43b';
      ctx.fill();
    }

    // Controls summary (strictly right of POWER bar with clear gap)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    const controlsText = isPenalty
      ? isHomeTurn
        ? 'Panah/Mouse Arah  ·  Tahan SPACE Tendang  ·  P Pause'
        : 'Panah/Mouse Gerakkan Kiper  ·  P Pause'
      : 'WASD Move  ·  X Pass  ·  SPACE Shoot  ·  SHIFT Sprint';
    ctx.fillText(controlsText, hudX + hudW - 14, hudY + 17);

    ctx.restore();
  }

  function drawKickDots(history, regularKicks, startX, y, alignRight = false) {
    const count = Math.max(regularKicks, history.length);
    const step = 18;
    for (let i = 0; i < count; i += 1) {
      const idx = alignRight ? count - 1 - i : i;
      const cx = alignRight ? startX - idx * step : startX + i * step;
      const outcome = history[i];
      ctx.beginPath();
      ctx.arc(cx, y, 6.5, 0, Math.PI * 2);
      if (outcome === 'goal') {
        ctx.fillStyle = '#20c997';
        ctx.fill();
        ctx.strokeStyle = '#d3f9d8';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (outcome === 'save' || outcome === 'miss') {
        ctx.fillStyle = '#e03131';
        ctx.fill();
        ctx.strokeStyle = '#ffc9c9';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawPenaltyTallyBar(state) {
    const penalty = state.penalty;
    if (!penalty || state.mode !== 'penalty' || state.phase === 'menu') return;

    ctx.save();
    const barW = 640;
    const barH = 30;
    const barX = (CANVAS.width - barW) * 0.5;
    const barY = 60;

    drawRoundedRect(ctx, barX, barY, barW, barH, 8);
    ctx.fillStyle = 'rgba(10, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawKickDots(penalty.history.home, penalty.regularKicks, barX + 22, barY + barH * 0.5, false);
    drawKickDots(penalty.history.away, penalty.regularKicks, barX + barW - 22, barY + barH * 0.5, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.fillText(formatPenaltyHudLabel(penalty), CANVAS.width * 0.5, barY + barH * 0.5 + 0.5);
    ctx.restore();
  }

  function drawPenaltyFieldOverlay(state) {
    const penalty = state.penalty;
    if (!penalty) return;

    if (penalty.phase === 'aiming') {
      ctx.save();
      if (penalty.turn === 'home') {
        // Aim guide line and target reticle on right goal line
        ctx.strokeStyle = 'rgba(255, 212, 59, 0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(state.ball.x, state.ball.y);
        ctx.lineTo(PITCH.right, penalty.aimY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(PITCH.right, penalty.aimY, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 212, 59, 0.35)';
        ctx.fill();
      } else {
        const kicker = state.players.find((p) => p.id === penalty.kickerId);
        if (kicker) {
          const progress = Math.max(0, Math.min(1, 1 - penalty.aiWindup / 1.1));
          drawRoundedRect(ctx, kicker.x - 22, kicker.y - 30, 44, 6, 3);
          ctx.fillStyle = '#1e293b';
          ctx.fill();
          drawRoundedRect(ctx, kicker.x - 22, kicker.y - 30, 44 * progress, 6, 3);
          ctx.fillStyle = '#ffa94d';
          ctx.fill();
        }
      }

      const pillW = 460;
      const pillH = 30;
      const pillX = (CANVAS.width - pillW) * 0.5;
      const pillY = 122;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
      ctx.fillStyle = 'rgba(9, 16, 30, 0.88)';
      ctx.fill();
      ctx.strokeStyle = penalty.turn === 'home' ? '#4dabf7' : '#ffa94d';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      const prompt =
        penalty.turn === 'home'
          ? 'GILIRAN KILAT FC — ARAH (PANAH/MOUSE) & TAHAN SPASI'
          : 'GILIRAN BARA FC — GERAKKAN KIPER (PANAH/MOUSE)';
      ctx.fillText(prompt, CANVAS.width * 0.5, pillY + pillH * 0.5);
      ctx.restore();
      return;
    }

    if (penalty.phase === 'result' || penalty.phase === 'finished') {
      if (penalty.lastOutcome === 'goal') {
        drawGoalBanner(state);
      } else if (penalty.lastOutcome === 'save' || penalty.lastOutcome === 'miss') {
        ctx.save();
        const isSave = penalty.lastOutcome === 'save';
        const bannerW = 460;
        const bannerH = 78;
        const bx = (CANVAS.width - bannerW) * 0.5;
        const by = 128;

        drawRoundedRect(ctx, bx, by, bannerW, bannerH, 14);
        ctx.fillStyle = isSave ? 'rgba(13, 92, 72, 0.94)' : 'rgba(51, 65, 85, 0.94)';
        ctx.fill();
        ctx.strokeStyle = isSave ? '#20c997' : '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 32px system-ui, sans-serif';
        ctx.fillStyle = isSave ? '#d3f9d8' : '#ffd43b';
        ctx.fillText(isSave ? 'SAVED!' : 'MISSED!', CANVAS.width * 0.5, by + 28);

        ctx.font = '800 15px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
          isSave ? 'KIPER MENYELAMATKAN TENDANGAN!' : 'TENDANGAN MELESET!',
          CANVAS.width * 0.5,
          by + 56,
        );
        ctx.restore();
      }
    }
  }

  function drawMenuOverlay(state, buttons) {
    ctx.save();
    const w = 520;
    const h = 248;
    const x = (CANVAS.width - w) * 0.5;
    const y = 104;

    drawRoundedRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = 'rgba(9, 16, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('STRIKER KILAT', CANVAS.width * 0.5, y + 30);

    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = '#74c0fc';
    ctx.fillText('ARCADE SOCCER · KILAT FC vs BARA FC', CANVAS.width * 0.5, y + 56);

    for (const btn of buttons) {
      if (btn.id === 'mode_5v5' || btn.id === 'mode_penalty') {
        const isSelected =
          (btn.id === 'mode_5v5' && state.mode !== 'penalty') ||
          (btn.id === 'mode_penalty' && state.mode === 'penalty');
        drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 9);
        ctx.fillStyle = isSelected ? '#1b6ef3' : '#1e3358';
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#ffd43b' : '#93c5fd';
        ctx.lineWidth = isSelected ? 2.5 : 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
      } else if (btn.id.startsWith('dur_')) {
        const selected = state.selectedDuration === btn.duration;
        drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
        ctx.fillStyle = selected ? '#1b6ef3' : '#1e293b';
        ctx.fill();
        ctx.strokeStyle = selected ? '#ffd43b' : '#475569';
        ctx.lineWidth = selected ? 2.5 : 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
      } else if (btn.id === 'kickoff') {
        drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
        ctx.fillStyle = '#ffd43b';
        ctx.fill();
        ctx.fillStyle = '#09111e';
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
      }
    }

    if (state.mode === 'penalty') {
      drawRoundedRect(ctx, x + 76, 232, w - 152, 34, 8);
      ctx.fillStyle = 'rgba(27, 110, 243, 0.2)';
      ctx.fill();
      ctx.strokeStyle = '#74c0fc';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('5 TENDANGAN · SUDDEN DEATH · GILIRAN BERGANTIAN', CANVAS.width * 0.5, 249);
    }

    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const hint =
      state.mode === 'penalty'
        ? 'Arah / Kiper: Panah atau Mouse · Tendang: Tahan & Lepas SPACE'
        : 'Move: WASD / Arrows · Pass: X · Shoot: Hold SPACE · Sprint: SHIFT';
    ctx.fillText(hint, CANVAS.width * 0.5, y + 234);
    ctx.restore();
  }

  function drawGoalBanner(state) {
    ctx.save();
    const isHome = state.lastGoalTeam === 'home';
    const bannerW = 480;
    const bannerH = 82;
    const bx = (CANVAS.width - bannerW) * 0.5;
    const by = 128;

    drawRoundedRect(ctx, bx, by, bannerW, bannerH, 14);
    ctx.fillStyle = isHome ? 'rgba(17, 68, 168, 0.94)' : 'rgba(166, 26, 26, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.fillText('GOAL!', CANVAS.width * 0.5, by + 30);

    const scorerName = isHome ? 'KILAT FC' : 'BARA FC';
    const num = state.lastGoalScorer ? ` #${state.lastGoalScorer}` : '';
    const prefix = state.mode === 'penalty' ? 'ADU PENALTI · ' : '';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${prefix}${scorerName}${num} SCORES!`, CANVAS.width * 0.5, by + 60);
    ctx.restore();
  }

  function drawPauseOverlay(buttons) {
    ctx.save();
    const w = 320;
    const h = 240;
    const x = (CANVAS.width - w) * 0.5;
    const y = 250;

    drawRoundedRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = 'rgba(9, 16, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#74c0fc';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PAUSED', CANVAS.width * 0.5, y + 38);

    for (const btn of buttons) {
      if (!['resume', 'restart', 'menu'].includes(btn.id)) continue;
      drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
      ctx.fillStyle = btn.id === 'resume' ? '#1b6ef3' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = btn.id === 'resume' ? '#ffd43b' : '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
    }
    ctx.restore();
  }

  function drawFulltimeOverlay(state, buttons) {
    ctx.save();
    const w = 460;
    const h = 264;
    const x = (CANVAS.width - w) * 0.5;
    const y = 128;

    drawRoundedRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(9, 16, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ffd43b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const { home, away } = state.score;
    const isPenalty = state.mode === 'penalty' && state.penalty;
    const outcome = home > away ? 'KILAT FC WINS!' : home < away ? 'BARA FC WINS!' : 'MATCH DRAW!';
    const outcomeColor = home > away ? '#ffd43b' : home < away ? '#ff8787' : '#74c0fc';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    const headerLabel = isPenalty
      ? state.penalty.suddenDeath
        ? 'ADU PENALTI · SUDDEN DEATH'
        : 'ADU PENALTI · FULL TIME'
      : 'FULL TIME WHISTLE';
    ctx.fillText(headerLabel, CANVAS.width * 0.5, y + 26);

    ctx.font = '900 32px system-ui, sans-serif';
    ctx.fillStyle = outcomeColor;
    ctx.fillText(outcome, CANVAS.width * 0.5, y + 58);

    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${home}  -  ${away}`, CANVAS.width * 0.5, y + 104);

    if (isPenalty) {
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(
        `TENDANGAN: ${state.penalty.taken.home} - ${state.penalty.taken.away}   ·   SAVES: ${state.stats.homeSaves || 0} - ${state.stats.awaySaves || 0}`,
        CANVAS.width * 0.5,
        y + 144,
      );
      drawKickDots(state.penalty.history.home, state.penalty.regularKicks, x + 90, y + 174, false);
      drawKickDots(state.penalty.history.away, state.penalty.regularKicks, x + w - 90, y + 174, true);
    } else {
      // Match stats summary
      const totalPoss = Math.max(1, state.stats.homePossTime + state.stats.awayPossTime);
      const homePoss = Math.round((state.stats.homePossTime / totalPoss) * 100);
      const awayPoss = 100 - homePoss;

      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`SHOTS: ${state.stats.homeShots} - ${state.stats.awayShots}   ·   PASSES: ${state.stats.homePasses} - ${state.stats.awayPasses}`, CANVAS.width * 0.5, y + 148);
      ctx.fillText(`POSSESSION: ${homePoss}% - ${awayPoss}%`, CANVAS.width * 0.5, y + 172);
    }

    for (const btn of buttons) {
      if (btn.id !== 'playagain' && btn.id !== 'menu') continue;
      drawRoundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 9);
      ctx.fillStyle = btn.id === 'playagain' ? '#ffd43b' : '#1e293b';
      ctx.fill();
      ctx.strokeStyle = btn.id === 'playagain' ? '#ffffff' : '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = btn.id === 'playagain' ? '#09111e' : '#ffffff';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.fillText(btn.label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
    }
    ctx.restore();
  }

  function renderFrame(state) {
    const buttons = getUiButtons(state);
    ctx.save();

    if (state.shakeTime > 0) {
      const shakeRng = createSeededRng(Math.floor((state.elapsed || 0) * 120) + 19);
      const amp = 5 * (state.shakeTime / 0.45);
      ctx.translate(shakeRng.range(-amp, amp), shakeRng.range(-amp, amp));
    }

    ctx.drawImage(grassCanvas, 0, 0);
    drawStandsAndBoards(state);
    drawPitchLines(state);
    drawGoal('left', state.leftNetRipple || 0);
    drawGoal('right', state.rightNetRipple || 0);

    // Depth-sort players by Y for clean overlap
    const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      const isActive = p.id === state.activePlayerId && state.phase !== 'menu' && state.phase !== 'fulltime';
      const isPassTarget = p.id === state.passTargetId && state.phase === 'playing';
      drawPlayer(p, isActive, isPassTarget, isActive ? state.shotCharge : 0);
    }

    drawParticles(state.particles);
    drawBall(state.ball);

    if (state.phase === 'kickoff') {
      ctx.save();
      drawRoundedRect(ctx, CANVAS.width * 0.5 - 110, 146, 220, 44, 10);
      ctx.fillStyle = 'rgba(10, 17, 30, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KICK OFF!', CANVAS.width * 0.5, 168);
      ctx.restore();
    }

    ctx.restore();

    drawTopScoreboard(state, buttons);
    drawPenaltyTallyBar(state);
    drawBottomHud(state);

    if (state.phase === 'menu') {
      drawMenuOverlay(state, buttons);
    } else if (state.phase === 'goal') {
      drawGoalBanner(state);
    } else if (state.phase === 'penalty') {
      drawPenaltyFieldOverlay(state);
    } else if (state.phase === 'paused') {
      drawPauseOverlay(buttons);
    } else if (state.phase === 'fulltime') {
      drawFulltimeOverlay(state, buttons);
    }
  }

  return { renderFrame };
}
