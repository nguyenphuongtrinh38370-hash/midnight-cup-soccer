// physics.js — the ball and the bodies on the pitch.
// Pure motion, no decisions: a ball rolls with friction, bounces off posts and
// the boards, a player runs, turns and traps. The match code (world.js) and the
// brains (ai.js) call these and read the results back.

import { BALL, PITCH, PLAYER } from './config.js';
import { clamp, distance } from './random.js';

export function makeBall(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    // How high the ball is off the grass, 0..1: a shot rises, then lands.
    height: 0,
    heightVelocity: 0,
    // The last player who touched it, for the scoreboard's assist line.
    lastTouch: null,
    // A short trail of past positions, drawn as motion blur.
    trail: [],
  };
}

export function makePlayer(team, formation, index) {
  return {
    team,
    role: formation.role,
    number: formation.number,
    homeX: formation.x,
    homeY: formation.y,
    x: 0, y: 0,
    vx: 0, vy: 0,
    facing: team.attackRight ? 0 : Math.PI,
    speed: 0,
    stamina: 100,
    sprinting: false,
    tackleTimer: 0,
    // Where the AI wants to be right now; the controlled player ignores it.
    targetX: 0,
    targetY: 0,
    // How long until this player re-thinks (AI only).
    rethink: 0,
    hasBall: false,
    index,
  };
}

// Roll the ball one step: friction, height arc, boards, posts, goal mouths.
// Returns 'goal-home' | 'goal-away' | 'post' | null.
export function stepBall(ball, dt) {
  const pitch = PITCH;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.vx *= Math.pow(BALL.friction, dt * 60);
  ball.vy *= Math.pow(BALL.friction, dt * 60);
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // The shot's rise: gravity pulls the height back to the grass.
  if (ball.height > 0 || ball.heightVelocity > 0) {
    ball.heightVelocity -= 3.2 * dt;
    ball.height += ball.heightVelocity * dt;
    if (ball.height <= 0) {
      ball.height = 0;
      ball.heightVelocity = 0;
    }
  }

  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 7) ball.trail.shift();

  const left = pitch.x;
  const right = pitch.x + pitch.w;
  const top = pitch.y;
  const bottom = pitch.y + pitch.h;
  const goalTop = pitch.y + pitch.h / 2 - pitch.goalHalfWidth;
  const goalBottom = pitch.y + pitch.h / 2 + pitch.goalHalfWidth;
  const inMouth = ball.y > goalTop && ball.y < goalBottom;

  // Goal mouths: the ball may cross the line between the posts.
  if (inMouth) {
    if (ball.x - BALL.radius <= left - pitch.goalDepth) return 'goal-away';
    if (ball.x + BALL.radius >= right + pitch.goalDepth) return 'goal-home';
  }
  // The posts: a small bounce with a clack, handled by the caller.
  if (ball.x - BALL.radius <= left && !inMouth) {
    ball.x = left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
    return 'post';
  }
  if (ball.x + BALL.radius >= right && !inMouth) {
    ball.x = right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    return 'post';
  }
  if (ball.y - BALL.radius <= top) {
    ball.y = top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL.radius >= bottom) {
    ball.y = bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // The back of each net stops the ball softly once a goal is scored.
  if (ball.x < left - pitch.goalDepth + BALL.radius) {
    ball.x = left - pitch.goalDepth + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.2;
  }
  if (ball.x > right + pitch.goalDepth - BALL.radius) {
    ball.x = right + pitch.goalDepth - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.2;
  }
  return null;
}

// Strike the ball from a player: direction in radians, power 0..1.
// A hard shot rises off the grass; a pass stays low and true.
export function strikeBall(ball, fromX, fromY, angle, power, rising) {
  const speed = BALL.passSpeed + (BALL.shotSpeed - BALL.passSpeed) * power;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.x = fromX + Math.cos(angle) * (PLAYER.radius + BALL.radius + 2);
  ball.y = fromY + Math.sin(angle) * (PLAYER.radius + BALL.radius + 2);
  if (rising) {
    ball.heightVelocity = 0.9 + power * 1.1;
  }
  ball.trail.length = 0;
}

// Move one player towards (tx, ty) for a step, minding stamina.
// Returns the speed actually reached, for the run-cycle animation.
export function stepPlayer(player, tx, ty, dt, wantSprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  const exhausted = player.stamina < PLAYER.exhaustedBelow;
  const canSprint = wantSprint && !exhausted && dist > 4;
  let speed = PLAYER.runSpeed;
  if (canSprint) speed *= PLAYER.sprintMultiplier;
  if (exhausted) speed *= PLAYER.exhaustedMultiplier;
  player.sprinting = canSprint;

  if (dist > 2) {
    const nx = dx / dist;
    const ny = dy / dist;
    player.x += nx * speed * dt;
    player.y += ny * speed * dt;
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.speed = speed;
    const targetFacing = Math.atan2(ny, nx);
    let turn = targetFacing - player.facing;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn <= -Math.PI) turn += Math.PI * 2;
    const maxTurn = PLAYER.turnSpeed * dt;
    player.facing += clamp(turn, -maxTurn, maxTurn);
  } else {
    player.vx = 0;
    player.vy = 0;
    player.speed = 0;
  }

  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  } else if (player.speed > 0) {
    player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegen * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PLAYER.staminaRegenIdle * dt);
  }
  if (player.tackleTimer > 0) player.tackleTimer -= dt;

  // Keep bodies on the grass. Outfield players never enter the nets; a keeper
  // may step into his own goal mouth — and if he carries the ball over his
  // own line, the glued-ball check in world.js calls it an own goal.
  const pitch = PITCH;
  const margin = PLAYER.radius;
  let minX = pitch.x + margin;
  let maxX = pitch.x + pitch.w - margin;
  if (player.role === 'keeper') {
    if (player.team.key === 'home') minX = pitch.x - pitch.goalDepth + margin;
    else maxX = pitch.x + pitch.w + pitch.goalDepth - margin;
  }
  player.x = clamp(player.x, minX, maxX);
  player.y = clamp(player.y, pitch.y + margin, pitch.y + pitch.h - margin);
  return player.speed;
}

// Keep two players from standing inside each other: push them apart softly.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const d = distance(a.x, a.y, b.x, b.y);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// The player nearest a point, optionally only from one team.
export function nearestPlayer(players, x, y, teamKey = null) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (teamKey && p.team.key !== teamKey) continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}
