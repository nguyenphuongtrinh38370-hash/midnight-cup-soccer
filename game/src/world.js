// world.js — the match itself.
// One object holds the whole state (phase, clock, score, players, ball, crowd,
// confetti) and one update() steps it. The renderer only reads; the AI only
// picks targets; the input only arrives here. A match that can end lives here:
// the clock runs out, a team hits the mercy mark, or golden goal settles a draw.

import { AI, BALL, GAME, FORMATION, PITCH, PLAYER, TEAMS } from './config.js';
import {
  bestPassTarget,
  carrierDecision,
  carrierTarget,
  humanPassTarget,
  planPlayer,
} from './ai.js';
import { angleTo, clamp, distance, mulberry32, pick } from './random.js';
import {
  makeBall,
  makePlayer,
  nearestPlayer,
  separatePlayers,
  stepBall,
  stepPlayer,
  strikeBall,
} from './physics.js';

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, '0')}`;
}

function formationSpot(teamKey, slot) {
  const x = teamKey === 'home' ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + x * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}

export function createWorld(seed = 20261208) {
  const world = {
    rng: mulberry32(seed),
    phase: 'title', // title | countdown | play | goal | fulltime
    phaseTime: 0,
    countdown: 0,
    clock: GAME.matchSeconds,
    overtime: false,
    score: { home: 0, away: 0 },
    players: [],
    ball: makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2),
    controlled: null,
    possession: 'loose',
    possessionTime: { home: 0, away: 0 },
    stats: {
      shots: { home: 0, away: 0 },
      onTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
    },
    shotCharge: 0,
    charging: false,
    aimAngle: 0,
    banner: null,
    goalFlash: 0,
    crowd: 0.12,
    confetti: [],
    switchTimer: 0,
    aiTimer: 0,
    sounds: null,
    lastScorer: null,
    result: null,
    startedAt: 0,
  };
  for (const teamKey of ['home', 'away']) {
    FORMATION.forEach((slot, i) => {
      const player = makePlayer(TEAMS[teamKey], slot, i);
      const spot = formationSpot(teamKey, slot);
      player.x = spot.x;
      player.y = spot.y;
      player.targetX = spot.x;
      player.targetY = spot.y;
      world.players.push(player);
    });
  }
  return world;
}

export function attachSounds(world, sounds) {
  world.sounds = sounds;
}

// Put everyone on their kickoff spots and hand the ball to the kicking team's
// striker, standing over the centre spot.
export function resetKickoff(world, kickoffTeamKey) {
  for (const player of world.players) {
    const slot = FORMATION[player.index];
    const spot = formationSpot(player.team.key, slot);
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.min(100, player.stamina + 25);
    player.tackleTimer = 0;
    player.targetX = spot.x;
    player.targetY = spot.y;
    player.hasBall = false;
  }
  const striker = world.players.find(
    (p) => p.team.key === kickoffTeamKey && p.role === 'striker',
  );
  striker.x = PITCH.x + PITCH.w / 2 + (kickoffTeamKey === 'home' ? -26 : 26);
  striker.y = PITCH.y + PITCH.h / 2;
  striker.facing = kickoffTeamKey === 'home' ? 0 : Math.PI;
  world.ball = makeBall(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  world.ball.owner = striker;
  world.ball.lastTouch = striker;
  striker.hasBall = true;
  world.possession = kickoffTeamKey;
  world.controlled = world.players.find((p) => p.team.key === 'home' && p.role === 'midfield');
  if (kickoffTeamKey === 'home') world.controlled = striker;
  world.shotCharge = 0;
  world.charging = false;
  world.switchTimer = 0;
  world.aiTimer = 0;
}

export function startMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = GAME.matchSeconds;
  world.overtime = false;
  world.stats = {
    shots: { home: 0, away: 0 },
    onTarget: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
  };
  world.possessionTime = { home: 0, away: 0 };
  world.confetti = [];
  world.crowd = 0.12;
  world.result = null;
  world.lastScorer = null;
  resetKickoff(world, 'home');
  world.phase = 'countdown';
  world.phaseTime = 0;
  world.countdown = 1.65;
  setBanner(world, 'KICK OFF', 'Ember Foxes to start', 1.65);
  world.sounds?.blip();
}

function setBanner(world, text, sub, seconds) {
  world.banner = { text, sub: sub || '', until: seconds };
}

function burstConfetti(world, x, y, attackRight) {
  const colors = ['#ff7a1a', '#ffd23e', '#ffffff', '#2fb7e8', '#ff4d6d'];
  for (let i = 0; i < 160; i++) {
    const angle = world.rng() * Math.PI * 2;
    const speed = 120 + world.rng() * 380;
    world.confetti.push({
      x, y,
      vx: Math.cos(angle) * speed + (attackRight ? 120 : -120),
      vy: Math.sin(angle) * speed - 120,
      color: pick(world.rng, colors),
      size: 3 + world.rng() * 5,
      life: 1.6 + world.rng() * 1.2,
      spin: (world.rng() - 0.5) * 12,
    });
  }
}

function onGoal(world, scoringTeamKey) {
  const scorer = world.ball.lastTouch;
  world.score[scoringTeamKey] += 1;
  world.lastScorer = scorer;
  world.phase = 'goal';
  world.phaseTime = 0;
  world.goalFlash = 1;
  world.crowd = 1;
  const homeScored = scoringTeamKey === 'home';
  const mouthX = homeScored ? PITCH.x + PITCH.w : PITCH.x;
  burstConfetti(world, mouthX, PITCH.y + PITCH.h / 2, homeScored);
  const name = scorer ? `#${scorer.number} ${scorer.team.name}` : TEAMS[scoringTeamKey].name;
  setBanner(world, 'GOAL!', `${name} — ${world.score.home} : ${world.score.away}`, 2.8);
  world.sounds?.goalHorn();
  world.sounds?.whistle(2);
  if (world.score[scoringTeamKey] >= GAME.mercyGoals) {
    world.result = 'mercy';
  }
}

function endMatch(world, reason) {
  world.phase = 'fulltime';
  world.phaseTime = 0;
  world.result = reason;
  world.banner = null;
  world.sounds?.whistle(reason === 'draw' ? 3 : 3);
  world.sounds?.crowdSwell(0.3, 1);
  if (world.ball.owner) {
    world.ball.owner.hasBall = false;
    world.ball.owner = null;
  }
}

function checkClock(world) {
  if (world.clock > 0) return;
  if (!world.overtime && world.score.home === world.score.away) {
    world.overtime = true;
    world.clock = GAME.goldenGoalSeconds;
    setBanner(world, 'GOLDEN GOAL', 'Next goal wins the Midnight Cup', 3);
    world.sounds?.whistle(1);
    return;
  }
  if (world.score.home === world.score.away) {
    endMatch(world, 'draw');
  } else {
    endMatch(world, 'time');
  }
}

// Give the ball to a player: glue it to his feet and mark possession.
function giveBall(world, player) {
  if (world.ball.owner) world.ball.owner.hasBall = false;
  world.ball.owner = player;
  world.ball.lastTouch = player;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.height = 0;
  world.ball.heightVelocity = 0;
  player.hasBall = true;
  world.possession = player.team.key;
  if (player.team.key === 'home') world.controlled = player;
}

function releaseBall(world, angle, power, rising) {
  const owner = world.ball.owner;
  if (!owner) return;
  owner.hasBall = false;
  world.ball.owner = null;
  strikeBall(world.ball, owner.x, owner.y, angle, power, rising);
  world.ball.lastTouch = owner;
  world.possession = 'loose';
}

function shoot(world, player, angle, power) {
  const teamKey = player.team.key;
  world.stats.shots[teamKey] += 1;
  const target = teamKey === 'home'
    ? { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 }
    : { x: PITCH.x, y: PITCH.y + PITCH.h / 2 };
  const mouthHalf = PITCH.goalHalfWidth;
  const aimY = target.y + Math.sin(angle) * 200;
  if (Math.abs(aimY - target.y) < mouthHalf + 30) world.stats.onTarget[teamKey] += 1;
  releaseBall(world, angle, power, true);
  world.sounds?.kick(power);
  world.crowd = Math.min(1, world.crowd + 0.25);
}

function passBall(world, passer, receiver) {
  const angle = angleTo(passer.x, passer.y, receiver.x + receiver.vx * 0.2, receiver.y + receiver.vy * 0.2);
  const dist = distance(passer.x, passer.y, receiver.x, receiver.y);
  const power = clamp(dist / 700, 0.15, 0.75);
  world.stats.passes[passer.team.key] += 1;
  releaseBall(world, angle, power, false);
  world.sounds?.kick(0.35);
  // The pass is addressed to this man: he will trap it when it arrives.
  world.ball.intended = receiver;
}

// A defender's boot on the ball: most tackles win it cleanly, the rest poke
// it loose for anyone to chase.
function tryTackle(world, defender, carrier) {
  if (defender.tackleTimer > 0) return;
  defender.tackleTimer = PLAYER.tackleCooldown;
  const roll = world.rng();
  if (roll < 0.72) {
    giveBall(world, defender);
    world.sounds?.kick(0.25);
  } else {
    const angle = world.rng() * Math.PI * 2;
    releaseBall(world, angle, 0.22, false);
  }
}

function updatePossession(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + Math.cos(owner.facing) * 20;
    ball.y = owner.y + Math.sin(owner.facing) * 20;
    ball.vx = 0;
    ball.vy = 0;
    world.possessionTime[owner.team.key] += dt;

    // A carried ball can still cross the line — a keeper backing into his own
    // net with it is an own goal, like any other crossing.
    const inMouth = ball.y > PITCH.y + PITCH.h / 2 - PITCH.goalHalfWidth
      && ball.y < PITCH.y + PITCH.h / 2 + PITCH.goalHalfWidth;
    if (inMouth && ball.x - BALL.radius <= PITCH.x - PITCH.goalDepth) {
      onGoal(world, 'away');
      return;
    }
    if (inMouth && ball.x + BALL.radius >= PITCH.x + PITCH.w + PITCH.goalDepth) {
      onGoal(world, 'home');
      return;
    }

    // The carrier can be tackled: anyone close enough, on a cooldown, tries.
    // One tackle settles it for this frame — without the break below, a steal
    // could be stolen straight back by the next man in the same step.
    for (const other of world.players) {
      if (other === owner || other.team.key === owner.team.key) continue;
      if (distance(other.x, other.y, owner.x, owner.y) < PLAYER.tackleRadius) {
        tryTackle(world, other, owner);
        if (ball.owner !== owner) break;
      }
    }
    return;
  }

  // Free ball: posts, goal mouths, traps, saves and deflections.
  const event = stepBall(ball, dt);
  if (event === 'goal-home') {
    onGoal(world, 'home');
    return;
  }
  if (event === 'goal-away') {
    onGoal(world, 'away');
    return;
  }
  if (event === 'post') world.sounds?.post();

  const speed = Math.hypot(ball.vx, ball.vy);
  for (const player of world.players) {
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d > PLAYER.controlRadius + BALL.radius) continue;
    if (ball.height > 0.45) continue; // Too high to trap: it sails over.
    if (speed < 320) {
      giveBall(world, player);
      return;
    }
    // A fast ball: the keeper may catch it, anyone else just deflects it.
    if (player.role === 'keeper') {
      const headingToGoal = player.team.key === 'home' ? ball.vx < 0 : ball.vx > 0;
      if (headingToGoal && world.rng() < 0.82) {
        giveBall(world, player);
        world.sounds?.kick(0.3);
        return;
      }
    }
    ball.vx *= -0.35;
    ball.vy *= 0.55;
    ball.vx += (world.rng() - 0.5) * 120;
    ball.vy += (world.rng() - 0.5) * 120;
    world.sounds?.kick(0.2);
    return;
  }
}

function updateHuman(world, input, dt) {
  const me = world.controlled;
  if (!me) return;
  const move = input.moveVector();
  const sprint = input.down('sprint');
  const charging = input.down('shoot') && me.hasBall;

  if (charging) {
    world.charging = true;
    world.shotCharge = Math.min(1, world.shotCharge + dt / 0.9);
  } else if (world.charging) {
    // Released the shot button: fire towards where he is running, or facing.
    const angle = move.x !== 0 || move.y !== 0
      ? Math.atan2(move.y, move.x)
      : me.facing;
    shoot(world, me, angle, 0.35 + world.shotCharge * 0.65);
    world.charging = false;
    world.shotCharge = 0;
  }

  // Mouse click shoots at the cursor, no charge needed.
  if (input.mousePressed && me.hasBall && input.mouse.inside) {
    const angle = angleTo(me.x, me.y, input.mouse.x, input.mouse.y);
    shoot(world, me, angle, 0.8);
    world.charging = false;
    world.shotCharge = 0;
  }

  if (input.hit('pass') && me.hasBall) {
    const faceAngle = move.x !== 0 || move.y !== 0 ? Math.atan2(move.y, move.x) : me.facing;
    const target = humanPassTarget(world, me, faceAngle);
    if (target) passBall(world, me, target);
  }

  const slow = world.charging ? 0.42 : 1;
  const tx = me.x + move.x * 120 * slow;
  const ty = me.y + move.y * 120 * slow;
  stepPlayer(me, tx, ty, dt, sprint && !world.charging);
  if (move.x !== 0 || move.y !== 0) {
    me.facing = Math.atan2(move.y, move.x);
    world.aimAngle = me.facing;
  }
}

function updateAI(world, dt) {
  world.aiTimer -= dt;
  const carrier = world.ball.owner;
  for (const player of world.players) {
    if (player === world.controlled) continue;
    if (player === carrier) continue;
    planPlayer(world, player, dt);
    stepPlayer(player, player.targetX, player.targetY, dt, false);
  }

  if (world.aiTimer > 0 || !carrier || carrier.team.key === 'home') return;
  world.aiTimer = 0.25;

  // A keeper with the ball plays it out to a defender, quickly.
  if (carrier.role === 'keeper') {
    const mate = bestPassTarget(world, carrier);
    if (mate) passBall(world, carrier, mate);
    return;
  }
  const decision = carrierDecision(world, carrier);
  if (decision.kind === 'shoot') {
    shoot(world, carrier, decision.angle, decision.power);
  } else if (decision.kind === 'pass') {
    passBall(world, carrier, decision.to);
  } else {
    const spot = carrierTarget(world, carrier, decision);
    carrier.targetX = spot.x;
    carrier.targetY = spot.y;
    stepPlayer(carrier, spot.x, spot.y, dt, false);
  }
}

function updateSwitching(world, dt) {
  const ball = world.ball;
  if (ball.owner && ball.owner.team.key === 'home') return;
  world.switchTimer -= dt;
  if (world.switchTimer > 0) return;
  world.switchTimer = 0.4;
  const nearest = nearestPlayer(
    world.players.filter((p) => p.team.key === 'home' && p.role !== 'keeper'),
    ball.x, ball.y,
  );
  if (nearest) world.controlled = nearest;
}

function updateCrowd(world, dt) {
  world.crowd = Math.max(0.12, world.crowd - dt * 0.08);
  if (world.goalFlash > 0) world.goalFlash = Math.max(0, world.goalFlash - dt * 0.8);
  for (const piece of world.confetti) {
    piece.life -= dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.vy += 500 * dt;
    piece.vx *= 0.99;
  }
  world.confetti = world.confetti.filter((p) => p.life > 0);
}

export function update(world, input, dt) {
  world.phaseTime += dt;
  if (world.banner) {
    world.banner.until -= dt;
    if (world.banner.until <= 0) world.banner = null;
  }
  updateCrowd(world, dt);

  if (world.phase === 'title') {
    // The title screen idles: players hold a kickoff shape behind the menu.
    if (world.phaseTime > 0.1 && world.ball.owner === null && world.players.length > 0) {
      resetKickoff(world, 'home');
    }
    if (input.hit('start')) startMatch(world);
    return;
  }

  if (world.phase === 'countdown') {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.phase = 'play';
      world.phaseTime = 0;
    }
    return;
  }

  if (world.phase === 'goal') {
    // The ball stays where it finished — inside the net — while the crowd,
    // the confetti and the banner carry the celebration. Stepping it here
    // would score the same goal again, every frame.
    if (world.phaseTime >= 2.8) {
      if (world.result === 'mercy') {
        endMatch(world, 'mercy');
        return;
      }
      if (world.overtime) {
        endMatch(world, 'golden');
        return;
      }
      resetKickoff(world, world.score.home > world.score.away ? 'away' : 'home');
      world.phase = 'countdown';
      world.phaseTime = 0;
      world.countdown = 1.0;
      setBanner(world, 'KICK OFF', '', 1.0);
    }
    return;
  }

  if (world.phase === 'fulltime') return;

  // Playing.
  world.clock -= dt;
  checkClock(world);
  if (world.phase !== 'play') return;

  updateHuman(world, input, dt);
  updateAI(world, dt);
  updatePossession(world, dt);
  updateSwitching(world, dt);
  separatePlayers(world.players);
  if (world.phase === 'play' && world.overtime && world.score.home !== world.score.away) {
    endMatch(world, 'golden');
  }
}

// ---- Screenshot scenes -------------------------------------------------
// The same match, jumped to a moment: used by the maker's screenshot script so
// every picture is a real render of this code. The scenes are reachable in the
// shipped game too, with ?scene=play (and friends) in the address bar.

function scatterForPlay(world) {
  // A mid-match snapshot: the home striker has the ball at his feet near
  // halfway, the Wolves are pressing, the Foxes are making runs.
  resetKickoff(world, 'home');
  const ball = world.ball;
  const striker = world.players.find((p) => p.team.key === 'home' && p.role === 'striker');
  striker.x = PITCH.x + PITCH.w * 0.58;
  striker.y = PITCH.y + PITCH.h * 0.46;
  striker.facing = 0;
  ball.owner = striker;
  ball.lastTouch = striker;
  striker.hasBall = true;
  ball.x = striker.x + 20;
  ball.y = striker.y;
  ball.vx = 0;
  ball.vy = 0;
  const winger = world.players.find((p) => p.team.key === 'home' && p.role === 'winger');
  winger.x = PITCH.x + PITCH.w * 0.78;
  winger.y = PITCH.y + PITCH.h * 0.2;
  const mid = world.players.find((p) => p.team.key === 'home' && p.role === 'midfield');
  mid.x = PITCH.x + PITCH.w * 0.42;
  mid.y = PITCH.y + PITCH.h * 0.62;
  const foe = world.players.find((p) => p.team.key === 'away' && p.role === 'midfield');
  foe.x = ball.x + 70;
  foe.y = ball.y - 30;
  const foeBack = world.players.find((p) => p.team.key === 'away' && p.role === 'defender' && p.number === 2);
  foeBack.x = PITCH.x + PITCH.w * 0.82;
  foeBack.y = PITCH.y + PITCH.h * 0.34;
  world.controlled = striker;
  world.possession = 'home';
}

export function applyScene(world, scene) {
  if (scene === 'play') {
    startMatch(world);
    world.phase = 'play';
    world.phaseTime = 0;
    world.clock = 142;
    world.score = { home: 1, away: 0 };
    world.banner = null;
    scatterForPlay(world);
    return;
  }
  if (scene === 'goal') {
    startMatch(world);
    world.phase = 'goal';
    world.phaseTime = 0;
    world.clock = 83;
    world.score = { home: 2, away: 1 };
    world.crowd = 1;
    world.goalFlash = 0.8;
    world.stats.shots = { home: 6, away: 4 };
    world.stats.onTarget = { home: 4, away: 2 };
    world.stats.passes = { home: 21, away: 17 };
    setBanner(world, 'GOAL!', '#9 Ember Foxes — 2 : 1', 2.8);
    burstConfetti(world, PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2, true);
    const striker = world.players.find((p) => p.team.key === 'home' && p.role === 'striker');
    striker.x = PITCH.x + PITCH.w * 0.8;
    striker.y = PITCH.y + PITCH.h * 0.42;
    world.ball.x = PITCH.x + PITCH.w - 10;
    world.ball.y = PITCH.y + PITCH.h / 2;
    world.ball.owner = null;
    return;
  }
  if (scene === 'fulltime') {
    startMatch(world);
    world.phase = 'fulltime';
    world.phaseTime = 0.5;
    world.banner = null;
    world.clock = 0;
    world.score = { home: 3, away: 2 };
    world.result = 'time';
    world.stats.shots = { home: 11, away: 8 };
    world.stats.onTarget = { home: 7, away: 5 };
    world.stats.passes = { home: 46, away: 39 };
    world.possessionTime = { home: 98, away: 82 };
    if (world.ball.owner) {
      world.ball.owner.hasBall = false;
      world.ball.owner = null;
    }
    world.ball.x = PITCH.x + PITCH.w / 2;
    world.ball.y = PITCH.y + PITCH.h / 2;
    return;
  }
  // 'title' and anything unknown: leave the title screen as it is.
}
