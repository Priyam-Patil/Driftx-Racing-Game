# DriftX

**Drive. Dodge. Drift. Dominate.**

DriftX is a browser based, top down highway racing game built with TypeScript, Phaser, and Vite. Dodge procedural traffic, collect coins, earn near miss combos, and use nitro to extend your run.

## Features

- Three lane scrolling highway with procedural cars, roadside detail, and collision effects.
- Responsive steering, acceleration, braking, drift, and rechargeable nitro.
- Safe traffic and coin spawning, near miss scoring, combos, and progressive difficulty.
- Countdown, pause, automatic pause on tab hiding, restart, and game over screens.
- Keyboard and multi touch driving controls.
- Synthesized Web Audio effects with a persistent sound preference.
- Local statistics for high score, distance, coins, completed races, and best combo.

## Controls

| Action         | Desktop                    | Touch                     |
| -------------- | -------------------------- | ------------------------- |
| Steer          | A / D or ← / →             | Left / right buttons      |
| Accelerate     | W or ↑                     | GO                        |
| Brake          | S or ↓                     | BRAKE                     |
| Nitro          | Space                      | NITRO                     |
| Start / replay | Focus the game, then Enter | Start button              |
| Pause / resume | Esc or pause button        | Pause button, then Resume |

Collect coins for 100 points each. Passing close to traffic awards a near-miss bonus; consecutive passes within four seconds increase the combo. Traffic density and speed increase with distance. Sound can be toggled in the header and is saved in this browser.

## Run locally

Requirements: Node.js 20 or newer and npm.

```sh
npm ci
npm run dev
```

Vite prints the local development URL when the server starts.

## Commands

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run preview
```

The production output is written to `dist/`. Vercel can deploy it with the Vite preset, `npm ci`, `npm run build`, and `dist` as the output directory. No environment variables, backend, or external services are required.

## Project layout

```text
src/
  game/
    audio/       Web Audio effects and engine sound
    config/      Gameplay constants
    entities/    Player, traffic, and coin graphics
    scenes/      Phaser game flow and HUD
    storage/     Sound preference and local statistics
    systems/     Scoring, input, countdown, and tests
    world/       Road and roadside environment
  main.ts        Browser entry point
  style.css      Responsive interface and touch controls
public/
  driftx.svg     Original DriftX favicon
```

## Verification notes

The automated suite covers core scoring, nitro, difficulty, persistence, countdown, sound preference, and shared input logic. Browser and device performance depend on the local browser and hardware; no fixed frame rate is promised.

## Links

- Source repository: [Priyam-Patil/Driftx-Racing-Game](https://github.com/Priyam-Patil/Driftx-Racing-Game)
- Live demo: not deployed yet.
