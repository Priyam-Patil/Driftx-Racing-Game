import { GAME } from '../config/constants';

export interface RunState {
  score: number;
  bonusScore: number;
  distance: number;
  coins: number;
  nearMisses: number;
  combo: number;
  bestCombo: number;
  comboAge: number;
  nitro: number;
}

export interface Difficulty {
  trafficInterval: number;
  trafficSpeed: number;
  speedBonus: number;
}

export function createRun(): RunState {
  return {
    score: 0,
    bonusScore: 0,
    distance: 0,
    coins: 0,
    nearMisses: 0,
    combo: 0,
    bestCombo: 0,
    comboAge: 0,
    nitro: GAME.nitroCapacity,
  };
}

export function updateNitro(energy: number, boosting: boolean, dt: number): number {
  const change =
    (boosting ? -GAME.nitroDrainPerSecond : GAME.nitroRechargePerSecond) * Math.max(0, dt);
  return Math.min(GAME.nitroCapacity, Math.max(0, energy + change));
}

export function stepSpeed(
  speed: number,
  accelerate: boolean,
  braking: boolean,
  boosting: boolean,
  distance: number,
  dt: number,
): number {
  const difficulty = difficultyAt(distance);
  const normalLimit = 235 + difficulty.speedBonus;
  const boostLimit = Math.min(GAME.maxSpeed + GAME.nitroSpeed, normalLimit + GAME.nitroSpeed);
  const releaseDrag = !boosting && speed > normalLimit ? 180 : 0;
  const change =
    (accelerate ? GAME.acceleration : -GAME.coastDeceleration) -
    (braking ? GAME.braking : 0) +
    (boosting ? 480 : 0) -
    releaseDrag;
  return Math.min(
    boosting ? boostLimit : normalLimit,
    Math.max(GAME.minSpeed, speed + change * Math.max(0, dt)),
  );
}

export function difficultyAt(distance: number): Difficulty {
  const tier = Math.min(1, Math.max(0, distance) / 10000);
  return {
    trafficInterval:
      GAME.trafficBaseInterval - tier * (GAME.trafficBaseInterval - GAME.trafficMinInterval),
    trafficSpeed: 35 + tier * 55,
    speedBonus: tier * 35,
  };
}

export function scoreFor(run: Pick<RunState, 'distance' | 'coins' | 'bonusScore'>): number {
  return Math.floor(run.distance / 5) + run.coins * GAME.coinScore + run.bonusScore;
}

export function collectCoin(run: RunState, coinId: string, collected: Set<string>): boolean {
  if (collected.has(coinId)) return false;
  collected.add(coinId);
  run.coins += 1;
  run.score += GAME.coinScore;
  return true;
}

export function recordNearMiss(run: RunState): number {
  run.combo = run.comboAge <= GAME.nearMissComboWindow ? run.combo + 1 : 1;
  run.comboAge = 0;
  run.bestCombo = Math.max(run.bestCombo, run.combo);
  run.nearMisses += 1;
  const points = GAME.nearMissScore * run.combo;
  run.bonusScore += points;
  return points;
}

export function tickCombo(run: RunState, dt: number): void {
  if (run.combo === 0) return;
  run.comboAge += Math.max(0, dt);
  if (run.comboAge > GAME.nearMissComboWindow) {
    run.combo = 0;
    run.comboAge = 0;
  }
}
