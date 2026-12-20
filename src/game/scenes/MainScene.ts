import Phaser from 'phaser';
import { Coin } from '../entities/Coin';
import { Vehicle, type VehicleKind } from '../entities/Vehicle';
import { GAME } from '../config/constants';
import {
  createRun,
  collectCoin,
  difficultyAt,
  recordNearMiss,
  scoreFor,
  stepSpeed,
  tickCombo,
  updateNitro,
  type RunState,
} from '../systems/gameplay';
import { completeRace, loadStats, saveStats, type PersistentStats } from '../storage/stats';
import { Road } from '../world/Road';

type Mode = 'menu' | 'playing' | 'paused' | 'over';
const LANES = [270, 450, 630];
const TRAFFIC_KINDS: VehicleKind[] = ['sedan', 'sport', 'suv', 'truck'];

export class MainScene extends Phaser.Scene {
  private road!: Road;
  private player!: Vehicle;
  private traffic: Vehicle[] = [];
  private trafficPool: Vehicle[] = [];
  private coins: Coin[] = [];
  private collected = new Set<string>();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private mode: Mode = 'menu';
  private run: RunState = createRun();
  private stats: PersistentStats = {
    highScore: 0,
    longestDistance: 0,
    totalCoins: 0,
    racesCompleted: 0,
    bestNearMissCombo: 0,
  };
  private speed = 0;
  private spawnAt = 0;
  private coinSpawnAt = 0;
  private hud!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private nitroBar!: Phaser.GameObjects.Graphics;
  private speedLines!: Phaser.GameObjects.Graphics;
  private nitroLabel!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Container;
  private shade!: Phaser.GameObjects.Rectangle;
  private pauseButton!: Phaser.GameObjects.Text;

  constructor() {
    super('main');
  }

  create(): void {
    this.game.canvas.setAttribute('tabindex', '0');
    this.stats = loadStats();
    this.road = new Road(this);
    this.player = new Vehicle(this, 450, 470, 'player');
    this.player.setVisible(false);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,ESC') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.addCapture(['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE']);
    this.hud = this.add
      .text(20, 16, '', {
        fontFamily: 'Arial',
        fontSize: '13px',
        color: '#eff8ff',
        fontStyle: 'bold',
        lineSpacing: 5,
      })
      .setDepth(8)
      .setVisible(false);
    this.nitroBar = this.add.graphics().setDepth(9).setVisible(false);
    this.speedLines = this.add.graphics().setDepth(7);
    this.nitroLabel = this.add
      .text(179, 58, 'NITRO', {
        fontFamily: 'Arial',
        fontSize: '9px',
        color: '#8ceef4',
        fontStyle: 'bold',
        letterSpacing: 1,
      })
      .setDepth(9)
      .setVisible(false);
    this.comboText = this.add
      .text(450, 88, '', {
        fontFamily: 'Arial',
        fontSize: '15px',
        color: '#ffbf68',
        fontStyle: 'bold',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
    this.pauseButton = this.add
      .text(858, 17, 'Ⅱ', {
        fontFamily: 'Arial',
        fontSize: '20px',
        color: '#e5f2f7',
        backgroundColor: '#263646',
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
      })
      .setOrigin(1, 0)
      .setDepth(9)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.pauseButton.on('pointerdown', () => {
      if (this.mode === 'playing') this.pause();
    });
    this.shade = this.add
      .rectangle(450, 300, 900, 600, 0x050b12, 0.76)
      .setDepth(20)
      .setVisible(false);
    this.overlay = this.add.container(450, 300).setDepth(21).setVisible(false);
    this.events.once('shutdown', () => {
      this.input.keyboard?.removeAllKeys(true);
    });
    this.showMenu();
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.04);
    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
    }
    if (this.mode !== 'playing') return;
    const accelerate = this.keys.W.isDown || this.keys.UP.isDown;
    const braking = this.keys.S.isDown || this.keys.DOWN.isDown;
    const boostPressed = this.keys.SPACE.isDown && this.run.nitro > 0;
    this.run.nitro = updateNitro(this.run.nitro, boostPressed, dt);
    this.speed = stepSpeed(this.speed, accelerate, braking, boostPressed, this.run.distance, dt);
    const difficulty = difficultyAt(this.run.distance);
    this.player.setBoosting(boostPressed);
    this.drawSpeedLines(time, boostPressed);
    const steer =
      Number(this.keys.D.isDown || this.keys.RIGHT.isDown) -
      Number(this.keys.A.isDown || this.keys.LEFT.isDown);
    this.player.drive(steer, this.speed, dt);
    if (this.player.x < 185 || this.player.x > 715) {
      this.crash();
      return;
    }
    this.run.distance += this.speed * dt * 0.15;
    tickCombo(this.run, dt);
    this.road.update(this.speed, dt);
    this.updateTraffic(time, dt);
    this.updateCoins(time, dt);
    this.spawnAt -= dt;
    if (this.spawnAt <= 0) {
      this.spawnTraffic();
      this.spawnAt = difficulty.trafficInterval * Phaser.Math.FloatBetween(0.88, 1.12);
    }
    this.coinSpawnAt -= dt;
    if (this.coinSpawnAt <= 0) {
      this.spawnCoin();
      this.coinSpawnAt = Phaser.Math.FloatBetween(3.2, 4.4);
    }
    this.updateHud();
  }

  private start(): void {
    this.game.canvas.focus({ preventScroll: true });
    this.mode = 'playing';
    this.run = createRun();
    this.speed = 180;
    this.spawnAt = 0.7;
    this.coinSpawnAt = 1.8;
    this.collected.clear();
    this.speedLines.clear();
    this.traffic.forEach((car) => {
      car.setVisible(false);
      car.setActive(false);
    });
    this.traffic = [];
    this.coins.forEach((coin) => coin.destroy());
    this.coins = [];
    this.player.setBoosting(false);
    this.player.setPosition(450, 470).setVisible(true).setRotation(0);
    this.road.reset();
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    this.hud.setVisible(true);
    this.nitroBar.setVisible(true);
    this.nitroLabel.setVisible(true);
    this.pauseButton.setVisible(true);
    this.comboText.setVisible(false);
    this.updateHud();
    this.setSession('IN DRIVE');
  }

  private spawnTraffic(): void {
    const laneOrder = Phaser.Utils.Array.Shuffle([...LANES]);
    const lane = laneOrder.find(
      (x) =>
        !(this.run.distance < 150 && x === 450) &&
        !this.traffic.some((car) => car.active && car.x === x && car.y < 180),
    );
    if (lane === undefined) return;
    const kind = Phaser.Utils.Array.GetRandom(TRAFFIC_KINDS);
    let car = this.trafficPool.find((candidate) => !candidate.active && candidate.kind === kind);
    if (!car) {
      car = new Vehicle(this, lane, -100, kind);
      this.trafficPool.push(car);
    } else {
      car.setPosition(lane, -100).setVisible(true).setActive(true);
      car.passed = false;
    }
    const trafficFloor = difficultyAt(this.run.distance).trafficSpeed;
    car.cruise = Phaser.Math.Between(
      trafficFloor,
      Math.min(GAME.trafficMaxCruise, trafficFloor + 25),
    );
    this.traffic.push(car);
  }

  private updateTraffic(_time: number, dt: number): void {
    for (const car of [...this.traffic]) {
      car.y += (this.speed * 0.68 + car.cruise) * dt;
      const dx = Math.abs(this.player.x - car.x);
      const dy = Math.abs(this.player.y - car.y);
      const overlapX = dx < (this.player.widthSize + car.widthSize) * 0.48;
      const overlapY = dy < (this.player.heightSize + car.heightSize) * 0.47;
      if (overlapX && overlapY) {
        this.crash();
        return;
      }
      if (!car.passed && car.y > this.player.y + 42) {
        car.passed = true;
        if (dx < GAME.nearMissRadius && !overlapX) this.nearMiss();
      }
      if (car.y > 680) {
        car.setVisible(false).setActive(false);
        this.traffic = this.traffic.filter((item) => item !== car);
      }
    }
  }

  private spawnCoin(): void {
    const lanes = Phaser.Utils.Array.Shuffle([...LANES]);
    const lane = lanes.find(
      (x) => !this.traffic.some((car) => car.active && car.x === x && car.y > -220 && car.y < 320),
    );
    if (lane === undefined || this.coins.length >= 8) return;
    this.coins.push(new Coin(this, lane, -50));
  }

  private updateCoins(time: number, dt: number): void {
    for (const coin of [...this.coins]) {
      coin.y += this.speed * 0.68 * dt;
      coin.updateCoin(time, dt);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, coin.x, coin.y) < 42) {
        if (collectCoin(this.run, coin.id, this.collected)) {
          this.stats = { ...this.stats, totalCoins: this.stats.totalCoins + 1 };
          saveStats(this.stats);
          this.floatNotice(coin.x, coin.y, '+100 COINS', '#ffca69');
          this.tweens.add({
            targets: coin,
            scale: 1.8,
            alpha: 0,
            duration: 220,
            onComplete: () => coin.destroy(),
          });
        }
        this.coins = this.coins.filter((item) => item !== coin);
      } else if (coin.y > 660) {
        coin.destroy();
        this.coins = this.coins.filter((item) => item !== coin);
      }
    }
  }

  private nearMiss(): void {
    const points = recordNearMiss(this.run);
    this.comboText
      .setText(`NEAR MISS  +${points}  ×${this.run.combo}`)
      .setAlpha(1)
      .setVisible(true);
    this.tweens.killTweensOf(this.comboText);
    this.tweens.add({
      targets: this.comboText,
      alpha: 0,
      delay: 900,
      duration: 400,
      onComplete: () => {
        if (!this.run.combo) this.comboText.setVisible(false);
      },
    });
  }

  private crash(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'over';
    this.player.setVisible(false).setBoosting(false);
    this.speedLines.clear();
    this.cameras.main.shake(160, 0.006);
    for (let i = 0; i < 10; i += 1) {
      const spark = this.add
        .circle(
          this.player.x,
          this.player.y,
          Phaser.Math.Between(2, 5),
          Phaser.Utils.Array.GetRandom([0xff784f, 0xffc369, 0x9cefff]),
          0.95,
        )
        .setDepth(15);
      this.tweens.add({
        targets: spark,
        x: spark.x + Phaser.Math.Between(-70, 70),
        y: spark.y + Phaser.Math.Between(-60, 60),
        alpha: 0,
        scale: 0.1,
        duration: 350,
        onComplete: () => spark.destroy(),
      });
    }
    const score = scoreFor(this.run);
    const oldBest = this.stats.highScore;
    this.stats = completeRace(this.stats, score, this.run.distance / 1000, 0, this.run.bestCombo);
    saveStats(this.stats);
    this.showGameOver(score, score > oldBest);
    this.setSession('SESSION ENDED');
  }

  private pause(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.player.setBoosting(false);
    this.speedLines.clear();
    this.pauseButton.setVisible(false);
    this.showCard('PAUSED', 'YOUR RUN IS ON HOLD.', 'RESUME DRIVE', () => this.resume(), true);
    this.setSession('PAUSED');
  }

  private resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    this.pauseButton.setVisible(true);
    this.game.canvas.focus({ preventScroll: true });
    this.setSession('IN DRIVE');
  }

  private showMenu(): void {
    this.mode = 'menu';
    this.player.setBoosting(false);
    this.speedLines.clear();
    this.player.setVisible(false);
    this.traffic.forEach((car) => {
      car.setActive(false).setVisible(false);
    });
    this.traffic = [];
    this.coins.forEach((coin) => coin.destroy());
    this.coins = [];
    this.hud.setVisible(false);
    this.nitroBar.setVisible(false);
    this.nitroLabel.setVisible(false);
    this.comboText.setVisible(false);
    this.pauseButton.setVisible(false);
    this.showCard(
      'DRIFTX',
      `BEST ${this.stats.highScore.toLocaleString()}   /   RACES ${this.stats.racesCompleted}   /   COINS ${this.stats.totalCoins}`,
      'START YOUR RUN',
      () => this.start(),
      false,
    );
    this.setSession('READY');
  }

  private showGameOver(score: number, newBest: boolean): void {
    const details = `SCORE ${score.toLocaleString()}  ·  BEST ${this.stats.highScore.toLocaleString()}\nDISTANCE ${(this.run.distance / 1000).toFixed(2)} KM  ·  COINS ${this.run.coins}\nNEAR MISSES ${this.run.nearMisses}  ·  BEST COMBO ×${this.run.bestCombo}${newBest ? '\nNEW HIGH SCORE' : ''}`;
    this.hud.setVisible(false);
    this.nitroBar.setVisible(false);
    this.nitroLabel.setVisible(false);
    this.comboText.setVisible(false);
    this.pauseButton.setVisible(false);
    this.showCard('RUN ENDED', details, 'PLAY AGAIN', () => this.start(), true);
  }

  private showCard(
    title: string,
    subtitle: string,
    label: string,
    action: () => void,
    includeMenu: boolean,
  ): void {
    this.overlay.removeAll(true);
    this.shade.setVisible(true);
    this.overlay.setVisible(true);
    const titleText = this.add
      .text(0, -112, title, {
        fontFamily: 'Arial',
        fontSize: title === 'DRIFTX' ? '48px' : '36px',
        color: '#f3f8fc',
        fontStyle: 'bold',
        letterSpacing: 3,
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(0, -43, subtitle, {
        fontFamily: 'Arial',
        fontSize: '13px',
        color: '#a9bdcc',
        align: 'center',
        lineSpacing: 9,
        letterSpacing: 0.5,
      })
      .setOrigin(0.5);
    const y = title === 'DRIFTX' ? 36 : 72;
    const buttonX = includeMenu ? -100 : 0;
    const button = this.add
      .rectangle(buttonX, y, includeMenu ? 174 : 190, 44, 0x06c5da)
      .setInteractive({ useHandCursor: true });
    const buttonText = this.add
      .text(buttonX, y, label, {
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
    if (includeMenu) {
      const back = this.add
        .rectangle(100, y, 174, 44, 0x253544)
        .setStrokeStyle(1, 0x526574)
        .setInteractive({ useHandCursor: true });
      const backText = this.add
        .text(100, y, 'MAIN MENU', {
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
    }
    if (title === 'DRIFTX') {
      const hint = this.add
        .text(0, 104, '← → STEER     ↑ ACCELERATE     SPACE NITRO     ESC PAUSE', {
          fontFamily: 'Arial',
          fontSize: '10px',
          color: '#d5e2ec',
          letterSpacing: 0.4,
        })
        .setOrigin(0.5);
      this.overlay.add(hint);
    }
  }

  private updateHud(): void {
    const score = scoreFor(this.run);
    this.hud.setText(
      `SPEED ${Math.round(this.speed / 3.6)} KM/H       SCORE ${score.toLocaleString()}       BEST ${Math.max(this.stats.highScore, score).toLocaleString()}\nDISTANCE ${(this.run.distance / 1000).toFixed(2)} KM       COINS ${this.run.coins}       TOTAL ${this.stats.totalCoins}`,
    );
    const x = 20;
    const y = 61;
    const w = 150;
    const h = 8;
    this.nitroBar
      .clear()
      .fillStyle(0x263b4d, 0.9)
      .fillRoundedRect(x, y, w, h, 4)
      .fillStyle(0x09cfe1, 1)
      .fillRoundedRect(x, y, w * this.run.nitro, h, 4);
    this.nitroBar.lineStyle(1, 0x8feff5, 0.55).strokeRoundedRect(x, y, w, h, 4);
    this.comboText.setVisible(this.run.combo > 0);
  }

  private drawSpeedLines(time: number, active: boolean): void {
    this.speedLines.clear();
    if (!active) return;
    this.speedLines.lineStyle(2, 0x78efff, 0.38);
    for (let i = 0; i < 12; i += 1) {
      const y = (time * (0.45 + i * 0.012) + i * 61) % 600;
      const side = i % 2 === 0 ? 1 : -1;
      const x = side > 0 ? 198 + ((i * 31) % 65) : 702 - ((i * 29) % 65);
      this.speedLines.lineBetween(x, y, x, y + 20 + (i % 4) * 8);
    }
  }

  private floatNotice(x: number, y: number, message: string, color: string): void {
    const notice = this.add
      .text(x, y, message, { fontFamily: 'Arial', fontSize: '13px', color, fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(16);
    this.tweens.add({
      targets: notice,
      y: y - 40,
      alpha: 0,
      duration: 650,
      onComplete: () => notice.destroy(),
    });
  }

  private setSession(value: string): void {
    const label = document.querySelector('#session-label');
    if (label) label.textContent = value;
  }
}
