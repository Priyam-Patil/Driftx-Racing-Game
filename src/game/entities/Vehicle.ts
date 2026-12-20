import Phaser from 'phaser';
import { roadLayoutForWidth } from '../world/roadLayout';

export type VehicleKind = 'player' | 'sport' | 'sedan' | 'suv' | 'truck';
const COLORS = [0xf16d38, 0xf4f2e9, 0xa166d7, 0xd7e26a, 0x3e95cc];

export class Vehicle extends Phaser.GameObjects.Container {
  cruise = 0;
  passed = false;
  private readonly baseWidthSize: number;
  private readonly baseHeightSize: number;
  private readonly layoutLaneWidth: number;
  private drift = 0;
  private skidTimer = 0;
  private readonly flame?: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly kind: VehicleKind,
  ) {
    super(scene, x, y);
    scene.add.existing(this);
    const player = kind === 'player';
    const color = player ? 0x07c9df : Phaser.Utils.Array.GetRandom(COLORS);
    const wide = kind === 'suv' || kind === 'truck';
    this.layoutLaneWidth = roadLayoutForWidth(scene.scale.width).laneWidth;
    const sizeScale = this.layoutLaneWidth / 64;
    const long =
      (kind === 'truck' ? 82 : kind === 'suv' ? 74 : kind === 'sport' ? 58 : 66) * sizeScale;
    this.baseWidthSize = (wide ? 42 : 34) * sizeScale;
    this.baseHeightSize = long;
    const w = this.baseWidthSize;
    const h = this.baseHeightSize;
    const shadow = scene.add.ellipse(3, 9, w + 15, h + 14, 0x000000, 0.35);
    const body = scene.add.graphics();
    body.fillStyle(0x080d14, 1).fillRoundedRect(-w / 2 - 4, -h * 0.34, 7, h * 0.25, 2);
    body.fillRoundedRect(w / 2 - 3, -h * 0.34, 7, h * 0.25, 2);
    body.fillRoundedRect(-w / 2 - 4, h * 0.23, 7, h * 0.25, 2);
    body.fillRoundedRect(w / 2 - 3, h * 0.23, 7, h * 0.25, 2);
    body
      .fillStyle(color, 1)
      .fillRoundedRect(-w / 2, -h / 2, w, h, kind === 'sport' || player ? 13 : 8);
    body
      .fillStyle(player ? 0x087d9b : 0x283747, 1)
      .fillRoundedRect(-w * 0.34, -h * 0.31, w * 0.68, h * 0.25, 5);
    body.fillStyle(0x102230, 0.96).fillRoundedRect(-w * 0.34, h * 0.13, w * 0.68, h * 0.2, 4);
    if (kind === 'truck')
      body.fillStyle(0xc7cdd1).fillRoundedRect(-w * 0.39, h * 0.1, w * 0.78, h * 0.31, 3);
    body
      .fillStyle(0xdffbff)
      .fillRoundedRect(-w * 0.37, -h / 2 + 4, 8, 3, 1)
      .fillRoundedRect(w * 0.18, -h / 2 + 4, 8, 3, 1);
    body
      .fillStyle(0xffad65)
      .fillRoundedRect(-w * 0.37, h / 2 - 7, 8, 3, 1)
      .fillRoundedRect(w * 0.18, h / 2 - 7, 8, 3, 1);
    if (player) body.lineStyle(1, 0xa3f7ff, 0.6).strokeRoundedRect(-w / 2, -h / 2, w, h, 13);
    this.add([shadow, body]);
    if (player) {
      this.flame = scene.add.graphics();
      this.flame
        .fillStyle(0xff8a3d, 0.95)
        .fillTriangle(-9, h / 2 + 3, -4, h / 2 + 18, 0, h / 2 + 3);
      this.flame.fillStyle(0x5df2ff, 0.9).fillTriangle(1, h / 2 + 3, 5, h / 2 + 14, 10, h / 2 + 3);
      this.flame.setVisible(false);
      this.add(this.flame);
    }
  }

  drive(steer: number, speed: number, dt: number): void {
    const road = roadLayoutForWidth(this.scene.scale.width);
    this.setScale(road.laneWidth / this.layoutLaneWidth);
    this.drift = Phaser.Math.Linear(this.drift, steer, Math.min(1, dt * 7));
    this.x = Phaser.Math.Clamp(
      this.x + steer * (210 + speed * 0.18) * dt,
      road.left + this.widthSize / 2 - 4,
      road.right - this.widthSize / 2 + 4,
    );
    this.rotation = Phaser.Math.DegToRad(this.drift * 11);
    if (this.kind === 'player' && Math.abs(steer) > 0.25 && speed > 190) {
      this.skidTimer -= dt;
      if (this.skidTimer <= 0) {
        this.skidTimer = 0.14;
        for (const side of [-1, 1]) {
          const mark = this.scene.add
            .ellipse(this.x + side * 14, this.y + 26, 4, 8, 0x09131c, 0.32)
            .setDepth(-1);
          this.scene.tweens.add({
            targets: mark,
            alpha: 0,
            duration: 650,
            onComplete: () => mark.destroy(),
          });
        }
      }
    }
  }

  setBoosting(boosting: boolean): void {
    this.flame?.setVisible(boosting);
  }

  get widthSize(): number {
    return (
      (this.baseWidthSize * roadLayoutForWidth(this.scene.scale.width).laneWidth) /
      this.layoutLaneWidth
    );
  }

  get heightSize(): number {
    return (
      (this.baseHeightSize * roadLayoutForWidth(this.scene.scale.width).laneWidth) /
      this.layoutLaneWidth
    );
  }
}
