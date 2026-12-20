export interface PersistentStats {
  highScore: number;
  longestDistance: number;
  totalCoins: number;
  racesCompleted: number;
  bestNearMissCombo: number;
}

export const EMPTY_STATS: PersistentStats = {
  highScore: 0,
  longestDistance: 0,
  totalCoins: 0,
  racesCompleted: 0,
  bestNearMissCombo: 0,
};

export function loadStats(storage?: Pick<Storage, 'getItem'>): PersistentStats {
  try {
    const source = storage ?? globalThis.localStorage;
    const parsed: unknown = JSON.parse(source.getItem('driftx.stats.v1') ?? '{}');
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_STATS };
    const data = parsed as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(EMPTY_STATS).map((key) => [key, validNumber(data[key])]),
    ) as unknown as PersistentStats;
  } catch {
    return { ...EMPTY_STATS };
  }
}

export function saveStats(stats: PersistentStats, storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? globalThis.localStorage).setItem('driftx.stats.v1', JSON.stringify(stats));
  } catch {
    // Storage can be disabled or full; gameplay remains available for this session.
  }
}

export function completeRace(
  stats: PersistentStats,
  score: number,
  distance: number,
  coins: number,
  combo: number,
): PersistentStats {
  return {
    highScore: Math.max(stats.highScore, Math.floor(score)),
    longestDistance: Math.max(stats.longestDistance, distance),
    totalCoins: stats.totalCoins + coins,
    racesCompleted: stats.racesCompleted + 1,
    bestNearMissCombo: Math.max(stats.bestNearMissCombo, combo),
  };
}

function validNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}
