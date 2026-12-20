import { describe, expect, it } from 'vitest';
import { canSpawnTrafficInLane, laneCentersForWidth, roadLayoutForWidth } from './roadLayout';

describe('five-lane road layout', () => {
  it('defines five evenly spaced single-car lanes within a narrower road', () => {
    const layout = roadLayoutForWidth(900);
    const lanes = laneCentersForWidth(900);
    expect(lanes).toHaveLength(5);
    expect(lanes).toEqual([234, 342, 450, 558, 666]);
    expect(lanes.every((center) => center - layout.left >= layout.laneWidth / 2)).toBe(true);
    expect(layout.width).toBeLessThan(570);
    expect(layout.laneWidth).toBeGreaterThan(42);
    expect(layout.laneWidth).toBeLessThan(110);
    const widestVehicle = layout.laneWidth * (42 / 64);
    expect(layout.laneWidth).toBeLessThan(widestVehicle * 2);
    expect(laneCentersForWidth(320)).toHaveLength(5);
  });

  it('enforces safe same-lane spacing while preserving neighboring escape lanes', () => {
    expect(canSpawnTrafficInLane(2, [{ lane: 2, y: 160 }])).toBe(false);
    expect(canSpawnTrafficInLane(2, [{ lane: 1, y: -100 }])).toBe(true);
    expect(
      canSpawnTrafficInLane(2, [
        { lane: 1, y: -100 },
        { lane: 3, y: -80 },
      ]),
    ).toBe(false);
    expect(canSpawnTrafficInLane(5, [])).toBe(false);
  });
});
