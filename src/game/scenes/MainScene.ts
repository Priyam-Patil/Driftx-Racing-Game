import Phaser from 'phaser';
import { Road } from '../world/Road';
import { Vehicle } from '../entities/Vehicle';

type Mode = 'menu' | 'playing' | 'paused' | 'over';
export class MainScene extends Phaser.Scene {
  private road!: Road;
  private player!: Vehicle;
  private traffic!: Vehicle[];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private mode: Mode = 'menu';
  private speed = 0;
  private distance = 0;
  private spawnAt = 0;
  private hud!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Container;
  private shade!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('main');
  }
  create(): void {
    this.road = new Road(this);
    this.player = new Vehicle(this, 450, 470, 'player');
    this.traffic = [];
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,ESC') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.addCapture(['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE']);
    this.hud = this.add
      .text(24, 20, '', {
        fontFamily: 'Arial',
        fontSize: '14px',
        color: '#eff8ff',
        fontStyle: 'bold',
      })
      .setDepth(8);
    this.shade = this.add
      .rectangle(450, 300, 900, 600, 0x050b12, 0.74)
      .setDepth(20)
      .setVisible(false);
    this.overlay = this.add.container(450, 300).setDepth(21).setVisible(false);
    this.events.once('shutdown', () => {
      this.input.keyboard?.removeAllKeys(true);
    });
    this.showMenu();
  }
  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.04);
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
    }
    if (this.mode !== 'playing') return;
    const accelerate = this.keys.W.isDown || this.keys.UP.isDown;
    const brake = this.keys.S.isDown || this.keys.DOWN.isDown;
    this.speed = Phaser.Math.Clamp(
      this.speed + (accelerate ? 100 : -38) * dt - (brake ? 135 * dt : 0),
      90,
      360,
    );
    this.distance += (this.speed * dt) / 60;
    const steer =
      Number(this.keys.D.isDown || this.keys.RIGHT.isDown) -
      Number(this.keys.A.isDown || this.keys.LEFT.isDown);
    this.player.drive(steer, this.speed, dt);
    if (this.player.x < 185 || this.player.x > 715) {
      this.crash();
      return;
    }
    this.road.update(this.speed, dt);
    for (const car of this.traffic) {
      car.y += (this.speed * 0.68 + car.cruise) * dt;
      if (car.y > 680) {
        car.destroy();
        this.traffic = this.traffic.filter((v) => v !== car);
      }
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, car.x, car.y) < 52) {
        this.crash();
        return;
      }
    }
    this.spawnAt -= dt;
    if (this.spawnAt <= 0) {
      this.spawnTraffic();
      this.spawnAt = Phaser.Math.FloatBetween(1.3, 2.1);
    }
    this.hud.setText(
      `SPEED  ${Math.round(this.speed / 3.6)} KM/H     DISTANCE  ${(this.distance / 10).toFixed(1)} KM`,
    );
  }
  private start(): void {
    this.mode = 'playing';
    this.speed = 180;
    this.distance = 0;
    this.spawnAt = 0.8;
    this.traffic.forEach((car) => car.destroy());
    this.traffic = [];
    this.player.setPosition(450, 470).setVisible(true).setRotation(0);
    this.road.reset();
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    this.hud.setVisible(true);
    document.querySelector('#session-label')!.textContent = 'IN DRIVE';
  }
  private spawnTraffic(): void {
    const lanes = [330, 450, 570];
    const lane = Phaser.Utils.Array.GetRandom(lanes);
    if (this.traffic.some((car) => Math.abs(car.x - lane) < 5 && car.y < 220)) return;
    const car = new Vehicle(this, lane, -70, 'traffic');
    car.cruise = Phaser.Math.Between(35, 110);
    this.traffic.push(car);
  }
  private crash(): void {
    this.mode = 'over';
    this.player.setVisible(false);
    this.showCard(
      'RUN ENDED',
      `DISTANCE  ${(this.distance / 10).toFixed(1)} KM`,
      'DRIVE AGAIN',
      () => this.start(),
      true,
    );
    document.querySelector('#session-label')!.textContent = 'SESSION ENDED';
  }
  private pause(): void {
    this.mode = 'paused';
    this.showCard('PAUSED', 'CATCH YOUR BREATH.', 'RESUME DRIVE', () => this.resume(), true);
    document.querySelector('#session-label')!.textContent = 'PAUSED';
  }
  private resume(): void {
    this.mode = 'playing';
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    document.querySelector('#session-label')!.textContent = 'IN DRIVE';
  }
  private showMenu(): void {
    this.mode = 'menu';
    this.hud.setVisible(false);
    this.player.setVisible(false);
    this.showCard(
      'DRIFTX',
      'DRIVE. DODGE. DRIFT. DOMINATE.',
      'START YOUR RUN',
      () => this.start(),
      false,
    );
  }
  private showCard(
    title: string,
    subtitle: string,
    label: string,
    action: () => void,
    menu: boolean,
  ): void {
    this.overlay.removeAll(true);
    this.shade.setVisible(true);
    this.overlay.setVisible(true);
    const titleText = this.add
      .text(0, -86, title, {
        fontFamily: 'Arial',
        fontSize: title === 'DRIFTX' ? '48px' : '38px',
        color: '#f3f8fc',
        fontStyle: 'bold',
        letterSpacing: 3,
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(0, -32, subtitle, {
        fontFamily: 'Arial',
        fontSize: '12px',
        color: '#9bb0c3',
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);
    const buttonX = menu ? -101 : 0;
    const button = this.add
      .rectangle(buttonX, 35, menu ? 174 : 190, 44, 0x06c5da)
      .setInteractive({ useHandCursor: true });
    const buttonText = this.add
      .text(buttonX, 35, label, {
        fontFamily: 'Arial',
        fontSize: '12px',
        color: '#06121d',
        fontStyle: 'bold',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    button.on('pointerover', () => button.setFillStyle(0x71efff));
    button.on('pointerout', () => button.setFillStyle(0x06c5da));
    button.on('pointerdown', action);
    this.overlay.add([titleText, sub, button, buttonText]);
    if (menu) {
      const back = this.add
        .rectangle(101, 35, 174, 44, 0x253544)
        .setStrokeStyle(1, 0x526574)
        .setInteractive({ useHandCursor: true });
      const backText = this.add
        .text(101, 35, 'MAIN MENU', {
          fontFamily: 'Arial',
          fontSize: '12px',
          color: '#dce7ee',
          fontStyle: 'bold',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      back.on('pointerover', () => back.setFillStyle(0x344a5d));
      back.on('pointerout', () => back.setFillStyle(0x253544));
      back.on('pointerdown', () => this.showMenu());
      this.overlay.add([back, backText]);
      const controls = this.add
        .text(0, 105, '←  →   STEER     ↑   ACCELERATE     ↓   BRAKE     ESC   PAUSE', {
          fontFamily: 'Arial',
          fontSize: '10px',
          color: '#d5e2ec',
          letterSpacing: 0.4,
        })
        .setOrigin(0.5);
      this.overlay.add(controls);
    }
  }
}
