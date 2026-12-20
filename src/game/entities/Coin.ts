import Phaser from 'phaser';

let nextId = 0;
export class Coin extends Phaser.GameObjects.Container {
  readonly id = `coin-${nextId++}`;
  private readonly glow: Phaser.GameObjects.Arc;
  private readonly disk: Phaser.GameObjects.Ellipse;
  private phase = Math.random() * Math.PI * 2;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    scene.add.existing(this);
    this.glow = scene.add.circle(0, 0, 19, 0xffb64a, 0.13);
    this.disk = scene.add.ellipse(0, 0, 17, 22, 0xf6a93e, 1).setStrokeStyle(2, 0xffdf7e);
    const mark = scene.add
      .text(0, 0, 'D', {
        fontFamily: 'Arial',
        fontSize: '12px',
        color: '#754315',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.add([this.glow, this.disk, mark]);
  }

  updateCoin(time: number, dt: number): void {
    this.phase += dt * 4;
    this.rotation = Math.sin(this.phase) * 0.16;
    this.disk.scaleX = 0.55 + (Math.sin(this.phase * 1.4) + 1) * 0.22;
    this.glow.alpha = 0.1 + (Math.sin(time * 0.004 + this.phase) + 1) * 0.08;
  }
}
