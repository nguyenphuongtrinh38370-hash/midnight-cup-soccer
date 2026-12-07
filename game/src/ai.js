// ai.js — the brains on the pitch.
// Every player the human does not control gets a target from here each frame:
// press the carrier, hold a shape, make a run, or guard the goal. The carrier's
// own choices — when to shoot, when to pass — live here too, for both teams'
// AI carriers. Nothing here draws or plays sound; it only picks targets.

import { AI, BALL, PITCH, PLAYER, TEAMS } from './config.js';
import { angleTo, clamp, distance, pick } from './random.js';

function goalCenter(teamKey) {
  const home = teamKey === 'home';
  return {
    x: home ? PITCH.x + PITCH.w : PITCH.x,
    y: PITCH.y + PITCH.h / 2,
  };
}

function ownGoalCenter(teamKey) {
  return goalCenter(teamKey === 'home' ? 'away' : 'home');
}

function attackDirection(teamKey) {
  return teamKey === 'home' ? 1 : -1;
}

// Where this player stands when his team has the ball: push up, spread out,
// and lead the ball so a pass finds him in stride.
export function supportSpot(world, player) {
  const ball = world.ball;
  const dir = attackDirection(player.team.key);
  const lead = AI.supportLead;
  let x = ball.x + dir * lead * (player.role === 'striker' ? 1.5 : 0.7);
  let y = ball.y;
  if (player.role === 'winger') {
    y = ball.y < PITCH.y + PITCH.h / 2
      ? PITCH.y + PITCH.h * 0.16
      : PITCH.y + PITCH.h * 0.84;
    x = ball.x + dir * lead * 0.9;
  }
  if (player.role === 'defender') {
    x = ball.x - dir * lead * 1.1;
    y = PITCH.y + PITCH.h * (player.number === 2 ? 0.28 : 0.72);
  }
  if (player.role === 'midfield') {
    x = ball.x + dir * lead * 0.35;
  }
  return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(y, PITCH.y + 24, PITCH.y + PITCH.h - 24) };
}

// Where this player stands when the other team has the ball: between the ball
// and his own goal, goal-side, so the carrier has to beat him to get through.
export function defensiveSpot(world, player) {
  const ball = world.ball;
  const own = ownGoalCenter(player.team.key);
  const t = player.role === 'defender' ? 0.3 : player.role === 'midfield' ? 0.45 : 0.55;
  const x = ball.x + (own.x - ball.x) * t;
  const y = ball.y + (own.y - ball.y) * t;
  const spread = player.number % 2 === 0 ? -46 : 46;
  return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(y + spread, PITCH.y + 24, PITCH.y + PITCH.h - 24) };
}

// The keeper lives on his line, shuffling with the ball, and sprints to cut
// down a shot. Returns the target point for this frame.
export function keeperSpot(world, player) {
  const ball = world.ball;
  const own = ownGoalCenter(player.team.key);
  const band = PITCH.goalHalfWidth * AI.keeperBand;
  const y = clamp(ball.y, own.y - band, own.y + band);
  let x = own.x + (player.team.key === 'home' ? 26 : -26);
  // A fast ball heading for the net: charge the intercept point.
  const speed = Math.hypot(ball.vx, ball.vy);
  const towardsGoal = player.team.key === 'home' ? ball.vx < 0 : ball.vx > 0;
  if (speed > 520 && towardsGoal && ball.lastTouch && ball.lastTouch.team.key !== player.team.key) {
    const timeToLine = Math.abs((own.x - ball.x) / (ball.vx || 1));
    const interceptY = ball.y + ball.vy * Math.min(timeToLine, 0.6);
    return { x: own.x + (player.team.key === 'home' ? 44 : -44), y: clamp(interceptY, own.y - PITCH.goalHalfWidth, own.y + PITCH.goalHalfWidth) };
  }
  return { x, y };
}

// Pick the two closest outfielders to press the carrier; the rest hold shape.
function pressingPair(world, teamKey) {
  const carrier = world.ball.owner;
  if (!carrier) return [];
  const candidates = world.players
    .filter((p) => p.team.key === teamKey && p.role !== 'keeper' && p !== world.controlled)
    .map((p) => ({ p, d: distance(p.x, p.y, carrier.x, carrier.y) }))
    .sort((a, b) => a.d - b.d);
  return candidates.slice(0, 2).map((c) => c.p);
}

// One frame of thinking for a player the human does not control.
export function planPlayer(world, player, dt) {
  player.rethink -= dt;
  if (player.rethink > 0) return;
  player.rethink = AI.rethinkEvery * (0.7 + world.rng() * 0.6);

  const ball = world.ball;
  const myTeam = player.team.key;
  const carrier = ball.owner;
  const weHaveIt = carrier && carrier.team.key === myTeam;
  const theyHaveIt = carrier && carrier.team.key !== myTeam;

  if (player.role === 'keeper') {
    const spot = keeperSpot(world, player);
    player.targetX = spot.x;
    player.targetY = spot.y;
    return;
  }

  if (!carrier) {
    // Loose ball: the closest man on each side chases it, the rest hold shape.
    const nearest = world.players
      .filter((p) => p.team.key === myTeam && p.role !== 'keeper')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))[0];
    if (nearest === player) {
      player.targetX = ball.x;
      player.targetY = ball.y;
    } else {
      const spot = theyHaveIt ? defensiveSpot(world, player) : supportSpot(world, player);
      player.targetX = spot.x;
      player.targetY = spot.y;
    }
    return;
  }

  if (weHaveIt) {
    if (carrier === player) return; // The carrier drives himself below.
    const spot = supportSpot(world, player);
    player.targetX = spot.x;
    player.targetY = spot.y;
    return;
  }

  // They have it: press in pairs, the rest stay goal-side.
  const pressers = pressingPair(world, myTeam);
  if (pressers.includes(player)) {
    // Aim a step ahead of the carrier, to cut off the dribble.
    player.targetX = carrier.x + carrier.vx * 0.12;
    player.targetY = carrier.y + carrier.vy * 0.12;
  } else {
    const spot = defensiveSpot(world, player);
    player.targetX = spot.x;
    player.targetY = spot.y;
  }
}

// The AI carrier's choice, called when the ball is at his feet.
// Returns { kind: 'shoot', angle, power } | { kind: 'pass', to } | null
// (null means keep dribbling). Shooting and passing are the fun of the game,
// so the AI weighs them the way a striker would: range, angle, and whether a
// teammate is in a better spot.
export function carrierDecision(world, carrier) {
  const ball = world.ball;
  const target = goalCenter(carrier.team.key);
  const distToGoal = distance(ball.x, ball.y, target.x, target.y);
  const rng = world.rng;

  // A defender breathing down his neck: get rid of it, now.
  const nearestFoe = world.players
    .filter((p) => p.team.key !== carrier.team.key && p.role !== 'keeper')
    .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y))[0];
  const pressure = nearestFoe ? distance(nearestFoe.x, nearestFoe.y, ball.x, ball.y) : 999;

  if (distToGoal < AI.shootRange && pressure > 40) {
    const angle = angleTo(ball.x, ball.y, target.x, target.y + (rng() - 0.5) * 60);
    const power = clamp(1 - distToGoal / (AI.shootRange * 1.6), 0.45, 1);
    return { kind: 'shoot', angle, power };
  }
  if (pressure < 46) {
    const mate = bestPassTarget(world, carrier);
    if (mate) return { kind: 'pass', to: mate };
  }

  // Otherwise dribble: towards goal, veering away from the nearest defender.
  let angle = angleTo(ball.x, ball.y, target.x, target.y);
  if (nearestFoe && pressure < 120) {
    const away = angleTo(nearestFoe.x, nearestFoe.y, ball.x, ball.y);
    angle += (away - angle) * 0.35;
  }
  return { kind: 'dribble', angle };
}

// The teammate in the most space, furthest up the pitch, wins the pass.
export function bestPassTarget(world, carrier) {
  const dir = attackDirection(carrier.team.key);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team.key !== carrier.team.key || mate === carrier || mate.role === 'keeper') continue;
    const forward = (mate.x - carrier.x) * dir;
    if (forward < -30) continue; // No backwards passes unless desperate.
    const nearestFoe = Math.min(...world.players
      .filter((p) => p.team.key !== carrier.team.key)
      .map((p) => distance(mate.x, mate.y, p.x, p.y)));
    const score = forward * 0.7 + nearestFoe * 1.4 + (mate.role === 'striker' ? 60 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Where the AI carrier dribbles when he keeps the ball.
export function carrierTarget(world, carrier, decision) {
  const target = goalCenter(carrier.team.key);
  const step = 120;
  return {
    x: carrier.x + Math.cos(decision.angle) * step,
    y: carrier.y + Math.sin(decision.angle) * step,
  };
}

// A human pass wants the same logic: the best teammate in space, in the
// direction the player is facing (or the nearest one if none is ahead).
export function humanPassTarget(world, passer, faceAngle) {
  const dir = Math.cos(faceAngle);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team.key !== passer.team.key || mate === passer || mate.role === 'keeper') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    const facing = (dx * Math.cos(faceAngle) + dy * Math.sin(faceAngle)) / (dist || 1);
    if (facing < -0.2) continue;
    const nearestFoe = Math.min(...world.players
      .filter((p) => p.team.key !== passer.team.key)
      .map((p) => distance(mate.x, mate.y, p.x, p.y)));
    const score = facing * 200 - dist * 0.25 + nearestFoe;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (best) return best;
  return bestPassTarget(world, passer);
}

export { BALL, PLAYER, TEAMS };
