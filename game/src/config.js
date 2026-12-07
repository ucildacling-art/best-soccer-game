export const CANVAS = Object.freeze({
  width: 1280,
  height: 720,
});

export const PITCH = Object.freeze({
  left: 100,
  right: 1180,
  top: 114,
  bottom: 624,
  width: 1080,
  height: 510,
  centerX: 640,
  centerY: 369,
  goalTop: 293,
  goalBottom: 445,
  goalDepth: 54,
  penaltyWidth: 156,
  penaltyHeight: 290,
  sixYardWidth: 56,
  sixYardHeight: 172,
  centerRadius: 74,
  penaltySpotOffset: 112,
});

export const GOAL = Object.freeze({
  crossbarHeight: 54,
  postRadius: 6,
});

export const PHYSICS = Object.freeze({
  ballRadius: 10,
  playerRadius: 16,
  groundFriction: 1.65,
  airDrag: 0.35,
  gravity: 680,
  bounceRestitution: 0.56,
  wallRestitution: 0.78,
  netDamping: 0.25,
  walkSpeed: 215,
  sprintSpeed: 318,
  staminaDrainRate: 34,
  staminaRegenRate: 22,
  minShotSpeed: 420,
  maxShotSpeed: 860,
  minShotLoft: 75,
  maxShotLoft: 275,
  passMinSpeed: 360,
  passMaxSpeed: 660,
  maxChargeTime: 0.75,
});

export const MATCH_DURATIONS = Object.freeze([60, 120, 180]);
export const DEFAULT_MATCH_DURATION = 120;

export const TEAMS = Object.freeze({
  home: Object.freeze({
    id: 'home',
    name: 'KILAT FC',
    shortName: 'KLT',
    primary: '#1b6ef3',
    secondary: '#ffd43b',
    shorts: '#0f2e66',
    gkPrimary: '#0ca678',
    gkSecondary: '#d3f9d8',
    numbers: Object.freeze([1, 4, 7, 10, 9]),
  }),
  away: Object.freeze({
    id: 'away',
    name: 'BARA FC',
    shortName: 'BRA',
    primary: '#e03131',
    secondary: '#ffa94d',
    shorts: '#5c1111',
    gkPrimary: '#f08c00',
    gkSecondary: '#fff3bf',
    numbers: Object.freeze([1, 5, 8, 11, 9]),
  }),
});

export const FORMATIONS = Object.freeze({
  home: Object.freeze([
    { role: 'gk', x: 132, y: 369 },
    { role: 'def', x: 300, y: 369 },
    { role: 'wingTop', x: 460, y: 216 },
    { role: 'wingBot', x: 460, y: 522 },
    { role: 'striker', x: 586, y: 369 },
  ]),
  away: Object.freeze([
    { role: 'gk', x: 1148, y: 369 },
    { role: 'def', x: 980, y: 369 },
    { role: 'wingTop', x: 820, y: 216 },
    { role: 'wingBot', x: 820, y: 522 },
    { role: 'striker', x: 694, y: 369 },
  ]),
});
