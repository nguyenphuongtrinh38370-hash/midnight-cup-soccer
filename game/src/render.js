// render.js — everything the eye sees, drawn on one canvas.
// Night match under floodlights: striped pitch, marked areas, two goals with
// nets, a crowd that jumps when the game excites it, and a scoreboard that
// never leaves the top of the screen. The renderer only reads the world; it
// never changes it.

import { GAME, PITCH, TEAMS } from './config.js';
import { formatClock } from './world.js';
import { clamp, mulberry32, range } from './random.js';

const KEEPER_SHIRT = { home: '#ffd23e', away: '#ff4d6d' };
const CROWD_COLORS = ['#f4d35e', '#ee964b', '#f95738', '#7bd389', '#8ecae6', '#f7f7f7', '#c77dff', '#ff8fa3'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor() {
    this.time = 0;
    this.crowd = [];
    const rng = mulberry32(777);
    // The stands: rows of dots above and below the pitch, and thin strips at
    // the sides. Each dot keeps its seat and its own jumping phase.
    for (let i = 0; i < 520; i++) {
      this.crowd.push({
        x: range(rng, 16, GAME.width - 16),
        y: range(rng, 8, PITCH.y - 16),
        color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
        phase: rng() * Math.PI * 2,
        size: 2.4 + rng() * 2.2,
      });
    }
    for (let i = 0; i < 260; i++) {
      this.crowd.push({
        x: range(rng, 16, GAME.width - 16),
        y: range(rng, PITCH.y + PITCH.h + 14, GAME.height - 10),
        color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
        phase: rng() * Math.PI * 2,
        size: 2.4 + rng() * 2.2,
      });
    }
  }

  draw(ctx, world, input) {
    this.time += 1 / 60;
    this.drawStands(ctx, world);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawBall(ctx, world);
    this.drawPlayers(ctx, world);
    this.drawConfetti(ctx, world);
    this.drawScoreboard(ctx, world);
    this.drawBanner(ctx, world);
    if (world.phase === 'title') this.drawTitle(ctx, world);
    if (world.phase === 'countdown') this.drawCountdown(ctx, world);
    if (world.phase === 'fulltime') this.drawFullTime(ctx, world);
    if (world.paused) this.drawPaused(ctx);
    if (world.charging) this.drawChargeMeter(ctx, world);
  }

  drawStands(ctx, world) {
    // The bowl: dark stands, a running track line, and the crowd dots.
    ctx.fillStyle = '#101623';
    ctx.fillRect(0, 0, GAME.width, GAME.height);
    const jump = world.crowd;
    for (const dot of this.crowd) {
      const lift = jump > 0.3
        ? Math.abs(Math.sin(this.time * 9 + dot.phase)) * jump * 7
        : Math.sin(this.time * 2 + dot.phase) * 0.8;
      ctx.fillStyle = dot.color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - lift, dot.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floodlight glow: soft radial light over the pitch.
    const glow = ctx.createRadialGradient(
      GAME.width / 2, GAME.height / 2, 120,
      GAME.width / 2, GAME.height / 2, 720,
    );
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.10)');
    glow.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, GAME.width, GAME.height);
  }

  drawPitch(ctx) {
    const { x, y, w, h } = PITCH;
    // Mowed stripes, alternating down the length.
    const stripes = 11;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e57' : '#2a8a4c';
      ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = PITCH.lineWidth;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const bx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(
        side === 0 ? x : x + w - 150, y + h / 2 - 132, 150, 264,
      );
      ctx.strokeRect(
        side === 0 ? x : x + w - 62, y + h / 2 - 78, 62, 156,
      );
      ctx.beginPath();
      ctx.arc(bx + dir * 150, y + h / 2, 62, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(bx + dir * 104, y + h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(bx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawGoals(ctx) {
    const { x, y, w, h, goalDepth, goalHalfWidth } = PITCH;
    const cy = y + h / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? x - goalDepth : x + w;
      // The net: white mesh on a dark frame.
      ctx.fillStyle = 'rgba(10, 16, 28, 0.55)';
      ctx.fillRect(gx, cy - goalHalfWidth, goalDepth, goalHalfWidth * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 6; i++) {
        const ny = cy - goalHalfWidth + (goalHalfWidth * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(gx, ny);
        ctx.lineTo(gx + goalDepth, ny);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i++) {
        const nx = gx + (goalDepth * i) / 4;
        ctx.beginPath();
        ctx.moveTo(nx, cy - goalHalfWidth);
        ctx.lineTo(nx, cy + goalHalfWidth);
        ctx.stroke();
      }
      // The posts and crossbar: thick white, so the mouth reads at a glance.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - goalHalfWidth);
      ctx.lineTo(gx + goalDepth, cy - goalHalfWidth);
      ctx.lineTo(gx + goalDepth, cy + goalHalfWidth);
      ctx.lineTo(gx, cy + goalHalfWidth);
      ctx.stroke();
    }
  }

  drawBall(ctx, world) {
    const ball = world.ball;
    // Motion trail: a fading line where the ball has been.
    if (ball.trail.length > 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ball.trail[0].x, ball.trail[0].y);
      for (const point of ball.trail) ctx.lineTo(point.x, point.y);
      ctx.stroke();
    }
    // Ground shadow, shrinking as the ball rises.
    const lift = ball.height * 26;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 11 - Math.min(6, lift * 0.2), 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself: white with black patches, so it reads at speed.
    const by = ball.y - lift;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1a1d24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1a1d24';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 6, by - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + 6, by - 4, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x, by + 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlayers(ctx, world) {
    for (const player of world.players) {
      const controlled = player === world.controlled && world.phase === 'play';
      // Shadow.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(player.x, player.y + 12, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // The controlled man's ring: gold, so you always find your boots.
      if (controlled) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(player.x, player.y - 30);
        ctx.lineTo(player.x - 6, player.y - 40);
        ctx.lineTo(player.x + 6, player.y - 40);
        ctx.closePath();
        ctx.fill();
      }
      const shirt = player.role === 'keeper' ? KEEPER_SHIRT[player.team.key] : player.team.shirt;
      const dark = player.role === 'keeper' ? '#7a5b00' : player.team.shirtDark;
      // Body: shirt circle, darker trim, number in white.
      ctx.fillStyle = shirt;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Facing tick: a short white nose in the running direction.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(player.x + Math.cos(player.facing) * 9, player.y + Math.sin(player.facing) * 9);
      ctx.lineTo(player.x + Math.cos(player.facing) * 16, player.y + Math.sin(player.facing) * 16);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.number), player.x, player.y + 0.5);
      // Sprint puffs: little grass kicks when a man is running hard.
      if (player.sprinting && player.speed > 300) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(player.x - Math.cos(player.facing) * 18, player.y - Math.sin(player.facing) * 18, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Stamina bar under the controlled man, green to red.
    if (world.controlled && world.phase === 'play') {
      const me = world.controlled;
      const w = 44;
      const ratio = clamp(me.stamina / 100, 0, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      roundRect(ctx, me.x - w / 2, me.y + 24, w, 6, 3);
      ctx.fill();
      ctx.fillStyle = ratio > 0.5 ? '#7bd389' : ratio > 0.2 ? '#f4d35e' : '#f95738';
      roundRect(ctx, me.x - w / 2, me.y + 24, w * ratio, 6, 3);
      ctx.fill();
    }
  }

  drawConfetti(ctx, world) {
    for (const piece of world.confetti) {
      ctx.save();
      ctx.globalAlpha = clamp(piece.life, 0, 1);
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.spin * piece.life);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawScoreboard(ctx, world) {
    const cx = GAME.width / 2;
    const w = 430;
    const h = 52;
    const x = cx - w / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('FOX', x + 52, y + 20);
    ctx.fillText('WOL', x + w - 52, y + 20);
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${world.score.home}  :  ${world.score.away}`, cx, y + 20);
    // Kit dots: a flash of each shirt beside its name.
    ctx.fillStyle = TEAMS.home.shirt;
    ctx.beginPath();
    ctx.arc(x + 92, y + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = TEAMS.away.shirt;
    ctx.beginPath();
    ctx.arc(x + w - 92, y + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    // The clock and the period, under the score.
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = world.overtime ? '#ffd23e' : '#c9d4e6';
    const period = world.overtime ? 'GOLDEN GOAL' : world.phase === 'fulltime' ? 'FULL TIME' : 'MIDNIGHT CUP';
    ctx.fillText(`${formatClock(world.clock)}   ·   ${period}`, cx, y + 42);
    // Goal flash: a white blink over the whole screen when the net ripples.
    if (world.goalFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${world.goalFlash * 0.25})`;
      ctx.fillRect(0, 0, GAME.width, GAME.height);
    }
  }

  drawBanner(ctx, world) {
    const banner = world.banner;
    if (!banner) return;
    const cx = GAME.width / 2;
    const cy = 300;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText(banner.text, cx, cy);
    ctx.shadowBlur = 0;
    if (banner.sub) {
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(banner.sub, cx, cy + 62);
    }
    ctx.restore();
  }

  drawCountdown(ctx, world) {
    const n = Math.ceil(world.countdown / 0.55);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.font = '900 120px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 24;
    // Below the banner, never on top of it: the KICK OFF text sits at y 300.
    ctx.fillText(String(Math.max(1, n)), GAME.width / 2, 460);
    ctx.restore();
  }

  drawChargeMeter(ctx, world) {
    const me = world.controlled;
    if (!me) return;
    const w = 150;
    const h = 12;
    const x = me.x - w / 2;
    const y = me.y - 52;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    roundRect(ctx, x, y, w, h, 6);
    ctx.fill();
    const ratio = clamp(world.shotCharge, 0, 1);
    ctx.fillStyle = ratio < 0.5 ? '#7bd389' : ratio < 0.85 ? '#f4d35e' : '#f95738';
    roundRect(ctx, x, y, w * ratio, h, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', me.x, y - 10);
    // Aim arrow: where the shot will go if released now.
    const angle = world.aimAngle;
    ctx.strokeStyle = 'rgba(255, 210, 62, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(me.x + Math.cos(angle) * 22, me.y + Math.sin(angle) * 22);
    ctx.lineTo(me.x + Math.cos(angle) * (22 + 26 + ratio * 44), me.y + Math.sin(angle) * (22 + 26 + ratio * 44));
    ctx.stroke();
  }

  drawTitle(ctx) {
    ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
    ctx.fillRect(0, 0, GAME.width, GAME.height);
    const cx = GAME.width / 2;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23e';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('—  A FIVE-A-SIDE ARCADE MATCH  —', cx, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(255, 122, 26, 0.55)';
    ctx.shadowBlur = 34;
    ctx.fillText('MIDNIGHT CUP', cx, 248);
    ctx.shadowBlur = 0;
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffb37a';
    ctx.fillText('Ember Foxes', cx - 190, 316);
    ctx.fillStyle = '#9fd8f2';
    ctx.fillText('Glacier Wolves', cx + 190, 316);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText('VS', cx, 316);
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillStyle = '#d7e0ee';
    const lines = [
      'Move  —  WASD or Arrow Keys',
      'Shoot  —  hold SPACE to charge, release to fire  ·  or click the mouse to shoot at the cursor',
      'Pass  —  X          Sprint  —  hold SHIFT (drains stamina)',
      'Pause  —  P          Restart  —  R          Mute  —  M',
      '',
      'Three minutes, first to five wins early. Tied at the whistle? Golden goal.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, 380 + i * 30));
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press ENTER to kick off', cx, 600);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawFullTime(ctx, world) {
    ctx.fillStyle = 'rgba(6, 10, 20, 0.66)';
    ctx.fillRect(0, 0, GAME.width, GAME.height);
    const cx = GAME.width / 2;
    const panelW = 560;
    const panelH = 380;
    const px = cx - panelW / 2;
    const py = 150;
    ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
    roundRect(ctx, px, py, panelW, panelH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, px, py, panelW, panelH, 16);
    ctx.stroke();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const homeWon = world.score.home > world.score.away;
    const drawn = world.score.home === world.score.away;
    ctx.fillStyle = drawn ? '#f4d35e' : '#ffffff';
    ctx.font = '900 40px system-ui, sans-serif';
    const headline = drawn
      ? 'IT ENDS LEVEL'
      : homeWon ? 'EMBER FOXES WIN!' : 'GLACIER WOLVES WIN';
    ctx.fillText(headline, cx, py + 52);
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(`${world.score.home}  :  ${world.score.away}`, cx, py + 104);
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = '#9fb0c8';
    const reason = world.result === 'mercy'
      ? 'Five goals — the mercy rule ends it early.'
      : world.result === 'golden'
        ? 'Settled by a golden goal in extra time.'
        : world.result === 'draw'
          ? 'Nobody breaks the deadlock, not even golden goal.'
          : 'The full-time whistle blows on three minutes.';
    ctx.fillText(reason, cx, py + 140);
    const stats = world.stats;
    const totalPoss = world.possessionTime.home + world.possessionTime.away || 1;
    const homePoss = Math.round((world.possessionTime.home / totalPoss) * 100);
    const rows = [
      ['Shots', stats.shots.home, stats.shots.away],
      ['On target', stats.onTarget.home, stats.onTarget.away],
      ['Passes', stats.passes.home, stats.passes.away],
      ['Possession', `${homePoss}%`, `${100 - homePoss}%`],
    ];
    ctx.font = '600 19px system-ui, sans-serif';
    rows.forEach(([label, a, b], i) => {
      const y = py + 190 + i * 36;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(a), cx - 170, y);
      ctx.fillText(String(b), cx + 170, y);
      ctx.fillStyle = '#9fb0c8';
      ctx.font = '500 17px system-ui, sans-serif';
      ctx.fillText(label, cx, y);
      ctx.font = '600 19px system-ui, sans-serif';
    });
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const pulse = 0.75 + Math.sin(this.time * 4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press R to play again', cx, py + 342);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(6, 10, 20, 0.6)';
    ctx.fillRect(0, 0, GAME.width, GAME.height);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText('PAUSED', GAME.width / 2, GAME.height / 2 - 10);
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillStyle = '#d7e0ee';
    ctx.fillText('Press P to resume', GAME.width / 2, GAME.height / 2 + 44);
    ctx.restore();
  }
}
