// input.js — keyboard and mouse, read as one state.
// The game asks this object what is held right now; it never reads events itself.
// A press is "held since last frame", so taps (shoot, pass) fire exactly once.

import { CONTROLS } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.mouseHeld = false;
    this.mousePressed = false;
    this.scale = { x: 1, y: 1 };

    window.addEventListener('keydown', (event) => {
      if (this.isGameKey(event.code)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.code);
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouseHeld = false;
    });

    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * this.scale.x;
      this.mouse.y = (event.clientY - rect.top) * this.scale.y;
      this.mouse.inside = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      this.mousePressed = true;
      this.mouseHeld = true;
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * this.scale.x;
      this.mouse.y = (event.clientY - rect.top) * this.scale.y;
      this.mouse.inside = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouseHeld = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  isGameKey(code) {
    return Object.values(CONTROLS).flat().includes(code);
  }

  // Tell the input how the canvas maps to the game's 1280x720 space.
  setScale(canvasWidth, canvasHeight, gameWidth, gameHeight) {
    this.scale.x = gameWidth / canvasWidth;
    this.scale.y = gameHeight / canvasHeight;
  }

  down(action) {
    return CONTROLS[action].some((code) => this.held.has(code));
  }

  hit(action) {
    return CONTROLS[action].some((code) => this.pressed.has(code));
  }

  // The movement stick: -1..1 on each axis, diagonals normalized.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('left')) x -= 1;
    if (this.down('right')) x += 1;
    if (this.down('up')) y -= 1;
    if (this.down('down')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  // Call once per frame, after the game has read the presses.
  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
  }
}
