import Phaser from 'phaser';
import { roadLayoutForWidth } from './roadLayout';

export class Road {
  private graphics: Phaser.GameObjects.Graphics;
  private offset = 0;
  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(-2);
    this.draw();
  }
  update(speed: number, dt: number): void {
    this.offset = (this.offset + speed * dt) % 84;
    this.draw();
  }
  reset(): void {
    this.offset = 0;
    this.draw();
  }
  private draw(): void {
    const g = this.graphics;
    const width = this.graphics.scene.scale.width;
    const height = this.graphics.scene.scale.height;
    const road = roadLayoutForWidth(width);
    g.clear();
    g.fillStyle(0x12251f).fillRect(0, 0, width, height);
    for (let y = -70; y < height + 70; y += 92) {
      const yy = (y + this.offset * 0.45) % (height + 70);
      g.fillStyle(0x244238, 0.7).fillCircle(road.left / 2 + Math.sin(y) * 5, yy, 8);
      g.fillCircle(width - road.left / 2 + Math.cos(y) * 5, yy + 38, 10);
      g.fillStyle(0xe8a650, 0.75).fillRect(road.left / 2, yy + 24, 3, 13);
      g.fillRect(width - road.left / 2, yy + 52, 3, 13);
    }
    g.fillStyle(0x1b2531).fillRect(road.left - 8, 0, road.width + 16, height);
    g.fillStyle(0x252f3b).fillRect(road.left, 0, road.width, height);
    g.fillStyle(0xe7a653, 0.8).fillRect(road.left - 3, 0, 4, height);
    g.fillRect(road.right - 1, 0, 4, height);
    g.fillStyle(0x73808b, 0.7).fillRect(road.left + 8, 0, 2, height);
    g.fillRect(road.right - 10, 0, 2, height);
    for (let lane = 1; lane < road.laneCount; lane++) {
      const x = road.left + road.laneWidth * lane;
      for (let y = -84; y < height + 84; y += 84)
        g.fillStyle(0xd6dde1, 0.58).fillRect(x - 1.5, (y + this.offset) % (height + 168), 3, 38);
    }
    g.fillStyle(0x33404d, 0.32).fillRect(road.left + 12, 0, 4, height);
    g.fillRect(road.right - 16, 0, 4, height);
  }
}
