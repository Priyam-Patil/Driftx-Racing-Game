import { describe, expect, it } from 'vitest';
import {
  collectCoin,
  createRun,
  difficultyAt,
  recordNearMiss,
  scoreFor,
  stepSpeed,
  tickCombo,
  updateNitro,
} from './gameplay';
import { completeRace, EMPTY_STATS, loadStats, saveStats } from '../storage/stats';

describe('gameplay systems', () => {
  it('scores distance, coins, and combo-weighted near misses', () => {
    const run = createRun();
    run.distance = 500;
    run.coins = 2;
    recordNearMiss(run);
    recordNearMiss(run);
    expect(scoreFor(run)).toBe(450);
  });

  it('drains nitro while boosting, regenerates while idle, and clamps capacity', () => {
    expect(updateNitro(1, true, 1)).toBeCloseTo(0.68);
    expect(updateNitro(0.5, false, 1)).toBeCloseTo(0.67);
    expect(updateNitro(0.99, false, 1)).toBe(1);
    expect(updateNitro(0.01, true, 2)).toBe(0);
  });

  it('accelerates, brakes, boosts, and caps speed independently of frame step', () => {
    expect(stepSpeed(180, true, false, false, 0, 0.1)).toBe(190);
    expect(stepSpeed(180, false, true, false, 0, 0.1)).toBeCloseTo(162.7);
    expect(stepSpeed(235, true, false, true, 0, 0.1)).toBe(293);
    expect(stepSpeed(400, true, false, false, 0, 0.1)).toBeLessThan(400);
  });

  it('ramps difficulty gradually and applies a defined ceiling', () => {
    const easy = difficultyAt(0);
    const medium = difficultyAt(5000);
    const cap = difficultyAt(20000);
    expect(medium.trafficInterval).toBeLessThan(easy.trafficInterval);
    expect(cap).toEqual(difficultyAt(10000));
  });

  it('collects each coin once', () => {
    const run = createRun();
    const collected = new Set<string>();
    expect(collectCoin(run, 'a', collected)).toBe(true);
    expect(collectCoin(run, 'a', collected)).toBe(false);
    expect(run.coins).toBe(1);
    expect(scoreFor(run)).toBe(100);
  });

  it('increases near-miss combo then expires it', () => {
    const run = createRun();
    expect(recordNearMiss(run)).toBe(50);
    tickCombo(run, 2);
    expect(recordNearMiss(run)).toBe(100);
    tickCombo(run, 4.1);
    expect(run.combo).toBe(0);
    expect(run.bestCombo).toBe(2);
  });

  it('safely loads missing or malformed storage and tolerates unavailable writes', () => {
    expect(loadStats({ getItem: () => null })).toEqual(EMPTY_STATS);
    expect(loadStats({ getItem: () => '{broken' })).toEqual(EMPTY_STATS);
    expect(loadStats({ getItem: () => '{"highScore":9,"totalCoins":"bad"}' })).toEqual({
      ...EMPTY_STATS,
      highScore: 9,
    });
    expect(() =>
      saveStats(EMPTY_STATS, {
        setItem: () => {
          throw new Error('blocked');
        },
      }),
    ).not.toThrow();
  });

  it('persists race statistics without reducing personal records', () => {
    const saved = completeRace(
      { ...EMPTY_STATS, highScore: 500, longestDistance: 2 },
      400,
      1,
      3,
      4,
    );
    expect(saved).toEqual({
      highScore: 500,
      longestDistance: 2,
      totalCoins: 3,
      racesCompleted: 1,
      bestNearMissCombo: 4,
    });
    let value = '';
    saveStats(saved, {
      setItem: (_key, data) => {
        value = data;
      },
    });
    expect(loadStats({ getItem: () => value })).toEqual(saved);
  });

  it('starts every race with fresh temporary gameplay state', () => {
    const run = createRun();
    run.coins = 5;
    run.combo = 3;
    run.nitro = 0.1;
    const next = createRun();
    expect(next).toMatchObject({
      coins: 0,
      combo: 0,
      distance: 0,
      nearMisses: 0,
      nitro: 1,
      score: 0,
    });
  });
});
