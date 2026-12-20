import Phaser from 'phaser';

export class Vehicle extends Phaser.GameObjects.Container {
  cruise = 0;
  private drift = 0;
  constructor(scene: Phaser.Scene, x: number, y: number, kind: 'player' | 'traffic') {
    super(scene, x, y);
    scene.add.existing(this);
    const player = kind === 'player';
    const color = player
      ? 0x07c9df
      : Phaser.Utils.Array.GetRandom([0xf16d38, 0xf5f7fa, 0x9e65d9, 0xd7e26a]);
    const shadow = scene.add.ellipse(3, 8, 48, 82, 0x000000, 0.35);
    const body = scene.add.graphics();
    body.fillStyle(color, 1);
    body.fillRoundedRect(-21, -38, 42, 76, 13);
    body.fillStyle(player ? 0x087d9b : 0x283747, 1);
    body.fillRoundedRect(-15, -24, 30, 23, 6);
    body.fillStyle(0x102230, 0.95);
    body.fillRoundedRect(-14, 5, 28, 18, 5);
    body.fillStyle(0xdffbff, 0.95);
    body.fillRoundedRect(-17, -33, 8, 3, 1);
    body.fillRoundedRect(9, -33, 8, 3, 1);
    body.fillStyle(0xffad65, 1);
    body.fillRoundedRect(-17, 31, 8, 3, 1);
    body.fillRoundedRect(9, 31, 8, 3, 1);
    if (player) {
      body.lineStyle(1, 0xa3f7ff, 0.6);
      body.strokeRoundedRect(-21, -38, 42, 76, 13);
    }
    this.add([shadow, body]);
  }
  drive(steer: number, speed: number, dt: number): void {
    this.drift = Phaser.Math.Linear(this.drift, steer, Math.min(1, dt * 7));
    this.x += steer * (210 + speed * 0.18) * dt;
    this.x = Phaser.Math.Clamp(this.x, 180, 720);
    this.rotation = Phaser.Math.DegToRad(this.drift * 11);
  }
}
