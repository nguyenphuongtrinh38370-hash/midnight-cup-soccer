# Midnight Cup

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nguyenphuongtrinh38370-hash/midnight-cup-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nguyenphuongtrinh38370-hash/midnight-cup-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original five-a-side arcade soccer game for the [make.fun "Make the best soccer game" bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

Under the floodlights, the Ember Foxes meet the Glacier Wolves for the
Midnight Cup. Three minutes, first to five wins early, and a draw goes to a
minute of golden goal. You play the Foxes' number 9: dribble, pass, charge a
shot, sprint on a stamina bar, and press the carrier to win the ball back.
Teammates make runs, the Wolves press in pairs, both keepers track the ball
and dive at shots — and the crowd jumps out of its seats every time the net
ripples.

## How to play

Open `game/index.html` in a desktop browser (Chrome recommended), or serve
the folder with `node serve.ts` and open http://localhost:8080. No network,
no install, no external assets — all art is drawn on canvas, all sound is
synthesized with WebAudio.

- **Move** — WASD or Arrow Keys
- **Shoot** — hold SPACE to charge, release to fire (or click the mouse to
  shoot straight at the cursor; a charged shot rises off the grass)
- **Pass** — X (finds the teammate in the most space, in the direction you face)
- **Sprint** — hold SHIFT (drains stamina; an exhausted player runs slower)
- **Pause** — P · **Restart** — R · **Mute** — M · **Kick off** — Enter

The scoreboard sits top-centre: Foxes and Wolves, the clock, and the period.
The gold ring marks the player you control; the bar under him is his stamina.
A goal brings confetti, a horn, and a roaring crowd. Full time brings the
match stats: shots, on target, passes, and possession.

## Files

- `game/index.html` — the page: one canvas, one module script
- `game/src/main.js` — boot, frame loop, pause / restart / mute
- `game/src/world.js` — the match: phases, clock, score, possession,
  tackles, golden goal, and the screenshot scenes (`?scene=play|goal|fulltime`)
- `game/src/ai.js` — pressing, marking, support runs, keeper play, and the
  carrier's shoot / pass / dribble choices
- `game/src/physics.js` — ball and player motion, shots, posts, traps, saves
- `game/src/render.js` — pitch, stands, crowd, players, ball, scoreboard,
  banners, and the title / full-time screens
- `game/src/input.js` — keyboard and mouse, read as one state
- `game/src/audio.js` — synthesized kicks, whistles, goal horn, crowd bed
- `game/src/config.js` — every tuning number and team fact, in one place
- `game/src/random.js` — a small seeded generator and helpers
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to `/output`
  and writes `/output/dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit's library, unchanged
