// config.js — every tuning number and team fact for Midnight Cup, in one place.
// Nothing here knows about the canvas or the network: it is pure data the other
// modules read, so balancing the game means editing this file only.

export const GAME = {
  title: 'Midnight Cup',
  width: 1280,
  height: 720,
  // A full match lasts this long in real seconds, then the whistle blows.
  matchSeconds: 180,
  // Tied at full time? One minute of golden goal, first goal wins.
  goldenGoalSeconds: 60,
  // First to this many goals ends the match early.
  mercyGoals: 5,
};

export const PITCH = {
  // The green rectangle the ball and players live in (stands sit outside it).
  x: 90,
  y: 96,
  w: 1100,
  h: 528,
  goalDepth: 34,
  goalHalfWidth: 78,
  lineWidth: 3,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember Foxes',
    short: 'FOX',
    // Warm ember orange kit with dark trim.
    shirt: '#ff7a1a',
    shirtDark: '#c24e00',
    shorts: '#20242e',
    socks: '#ff7a1a',
    skin: ['#f2c79b', '#c98d5f', '#8a5a34', '#f7d7b0', '#6e4423'],
    attackRight: true,
  },
  away: {
    key: 'away',
    name: 'Glacier Wolves',
    short: 'WOL',
    // Ice blue kit with white trim.
    shirt: '#2fb7e8',
    shirtDark: '#0f7ea8',
    shorts: '#f4f8fb',
    socks: '#2fb7e8',
    skin: ['#f2c79b', '#c98d5f', '#8a5a34', '#f7d7b0', '#6e4423'],
    attackRight: false,
  },
};

// Five outfield players plus a keeper per side, in kickoff formation.
// x/y are fractions of the pitch; the keeper sits on his own goal line.
export const FORMATION = [
  { role: 'keeper', x: 0.03, y: 0.5, number: 1 },
  { role: 'defender', x: 0.22, y: 0.24, number: 2 },
  { role: 'defender', x: 0.22, y: 0.76, number: 3 },
  { role: 'midfield', x: 0.45, y: 0.5, number: 8 },
  { role: 'winger', x: 0.62, y: 0.22, number: 7 },
  { role: 'striker', x: 0.62, y: 0.78, number: 9 },
];

export const BALL = {
  radius: 9,
  friction: 0.985,
  // A shot keeps at least this much of its speed after the first touch of grass.
  maxSpeed: 1180,
  // How hard a pass travels before friction eats it.
  passSpeed: 640,
  // A fully charged shot.
  shotSpeed: 1080,
  // Loose balls roll to a stop below this speed.
  stopSpeed: 12,
};

export const PLAYER = {
  radius: 15,
  // Base running speed in pitch units per second.
  runSpeed: 265,
  // Sprinting multiplies run speed; stamina pays for it.
  sprintMultiplier: 1.38,
  // Stamina is 0..100. Sprint drains, everything else refills.
  staminaDrain: 34,
  staminaRegen: 15,
  staminaRegenIdle: 26,
  // Below this stamina a player cannot sprint and runs slower.
  exhaustedBelow: 18,
  exhaustedMultiplier: 0.82,
  // How close the ball must be to count as "mine" for a trap or tackle.
  controlRadius: 26,
  // A tackle steals the ball when the carrier is inside this range.
  tackleRadius: 24,
  // After a tackle (won or lost) the tackler rests this long.
  tackleCooldown: 0.9,
  // Turning towards a target turns this fast (radians per second).
  turnSpeed: 11,
};

export const AI = {
  // Opponents start pressing the carrier when he is this close.
  pressRadius: 210,
  // A defender holds this far off the carrier while jockeying.
  jockeyDistance: 52,
  // Teammates drift into space this far ahead of the ball.
  supportLead: 150,
  // The keeper stays inside this band of his goal mouth.
  keeperBand: 0.62,
  // How often the AI re-picks its plan (seconds).
  rethinkEvery: 0.45,
  // Shooting range: inside this distance the AI will try a shot.
  shootRange: 330,
};

export const CONTROLS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  shoot: ['Space'],
  pass: ['KeyX', 'KeyC'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP'],
  restart: ['KeyR'],
  start: ['Enter'],
  mute: ['KeyM'],
};

export const SOUND = {
  enabled: true,
  volume: 0.5,
};
