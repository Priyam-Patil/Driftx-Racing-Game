export interface RoadLayout {
  left: number;
  right: number;
  width: number;
  laneCount: 5;
  laneWidth: number;
}

export function roadLayoutForWidth(viewWidth: number): RoadLayout {
  const width = Math.min(540, Math.max(270, viewWidth * 0.84));
  const laneWidth = width / 5;
  const left = (viewWidth - width) / 2;
  return { left, right: left + width, width, laneCount: 5, laneWidth };
}

export function laneCentersForWidth(viewWidth: number): number[] {
  const road = roadLayoutForWidth(viewWidth);
  return Array.from(
    { length: road.laneCount },
    (_, index) => road.left + road.laneWidth * (index + 0.5),
  );
}

export interface TrafficLaneOccupant {
  lane: number;
  y: number;
}

export function canSpawnTrafficInLane(
  lane: number,
  traffic: readonly TrafficLaneOccupant[],
  spawnY = -100,
): boolean {
  if (lane < 0 || lane >= 5) return false;
  if (traffic.some((car) => car.lane === lane && Math.abs(car.y - spawnY) < 310)) return false;

  const nearbyLanes = traffic
    .filter((car) => Math.abs(car.y - spawnY) < 230)
    .map((car) => car.lane);
  const leftBlocked = lane > 0 && nearbyLanes.includes(lane - 1);
  const rightBlocked = lane < 4 && nearbyLanes.includes(lane + 1);
  return !(leftBlocked && rightBlocked);
}
