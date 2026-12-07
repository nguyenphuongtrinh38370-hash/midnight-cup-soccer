// main.js — the boot and the loop.
// Wires the canvas, the input, the sound bank, the world and the renderer
// together and runs the frame: read input, step the match, draw it, forget the
// presses. Nothing game-specific lives here beyond the wiring and the keys
// that belong to the whole app (pause, restart, mute).

import { GAME } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer } from './render.js';
import { applyScene, createWorld, attachSounds, startMatch, update } from './world.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const scene = params.get('scene') || 'title';
const startMuted = params.get('mute') === '1';

const sounds = new SoundBank();
if (startMuted) sounds.setMuted(true);
const world = createWorld(20261208);
attachSounds(world, sounds);
world.paused = false;

const input = new Input(canvas);
const renderer = new Renderer();

function fitCanvas() {
  const scale = Math.min(
    window.innerWidth / GAME.width,
    window.innerHeight / GAME.height,
  );
  const cssWidth = Math.floor(GAME.width * scale);
  const cssHeight = Math.floor(GAME.height * scale);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  // Backing store: crisp on hidpi screens, capped so it stays cheap.
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = GAME.width * dpr;
  canvas.height = GAME.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  input.setScale(cssWidth, cssHeight, GAME.width, GAME.height);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// The screenshot scenes jump the match to a moment; the title stays the title.
if (scene !== 'title') applyScene(world, scene);

function announce() {
  const phase = world.phase;
  if (phase === 'title') {
    statusLine.textContent = 'Midnight Cup. Ember Foxes against Glacier Wolves. Press Enter to kick off.';
  } else if (phase === 'fulltime') {
    statusLine.textContent = `Full time. Ember Foxes ${world.score.home}, Glacier Wolves ${world.score.away}. Press R to play again.`;
  } else {
    statusLine.textContent = `Ember Foxes ${world.score.home}, Glacier Wolves ${world.score.away}.`;
  }
}
window.setInterval(announce, 1000);

let last = performance.now();
let announcedPhase = '';

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // App-level keys: they work on every screen, even while paused.
  if (input.hit('pause') && (world.phase === 'play' || world.paused)) {
    world.paused = !world.paused;
    sounds.blip();
  }
  if (input.hit('restart')) {
    world.paused = false;
    startMatch(world);
  }
  if (input.hit('mute')) {
    sounds.unlock();
    sounds.setMuted(!sounds.muted);
  }
  if (input.hit('start') || input.mousePressed) sounds.unlock();

  if (!world.paused) update(world, input, dt);
  if (world.phase !== announcedPhase) {
    announcedPhase = world.phase;
    announce();
  }

  renderer.draw(ctx, world, input);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
