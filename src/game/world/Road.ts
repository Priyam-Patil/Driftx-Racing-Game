import Phaser from 'phaser';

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
    g.clear();
    g.fillStyle(0x12251f).fillRect(0, 0, 900, 600);
    for (let y = -70; y < 670; y += 92) {
      const yy = (y + this.offset * 0.45) % 670;
      g.fillStyle(0x244238, 0.7).fillCircle(74 + Math.sin(y) * 20, yy, 12);
      g.fillCircle(820 + Math.cos(y) * 24, yy + 38, 16);
      g.fillStyle(0xe8a650, 0.75).fillRect(120, yy + 24, 3, 13);
      g.fillRect(775, yy + 52, 3, 13);
    }
    g.fillStyle(0x1b2531).fillRect(165, 0, 570, 600);
    g.fillStyle(0x252f3b).fillRect(177, 0, 546, 600);
    g.fillStyle(0xe7a653, 0.8).fillRect(165, 0, 4, 600);
    g.fillRect(731, 0, 4, 600);
    g.fillStyle(0x73808b, 0.7).fillRect(185, 0, 2, 600);
    g.fillRect(713, 0, 2, 600);
    for (const x of [370, 530])
      for (let y = -84; y < 650; y += 84)
        g.fillStyle(0xd6dde1, 0.58).fillRect(x, (y + this.offset) % 650, 3, 38);
    g.fillStyle(0x33404d, 0.32).fillRect(190, 0, 4, 600);
    g.fillRect(706, 0, 4, 600);
  }
}
