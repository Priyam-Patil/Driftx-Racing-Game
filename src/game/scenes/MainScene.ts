import Phaser from 'phaser';
import { audio } from '../audio/SoundManager';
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
import { countdownLabel } from '../systems/countdown';
import { InputState, type ControlAction } from '../systems/inputState';
import { motion, shouldAccelerate } from '../systems/motionControls';
import { Road } from '../world/Road';
import {
  canSpawnTrafficInLane,
  laneCentersForWidth,
  roadLayoutForWidth,
} from '../world/roadLayout';

type Mode = 'menu' | 'countdown' | 'playing' | 'paused' | 'over';
const TRAFFIC_KINDS: VehicleKind[] = ['sedan', 'sport', 'suv', 'truck'];

export class MainScene extends Phaser.Scene {
  private road!: Road;
  private player!: Vehicle;
  private traffic: Vehicle[] = [];
  private trafficPool: Vehicle[] = [];
  private coins: Coin[] = [];
  private collected = new Set<string>();
  private readonly inputState = new InputState();
  private readonly touchHandlers: Array<() => void> = [];
  private readonly touchActions = new Map<number, ControlAction>();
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
  private soundButton!: Phaser.GameObjects.Text;
  private countdownText!: Phaser.GameObjects.Text;
  private countdownElapsed = 0;
  private countdownWasPaused = false;
  private lastCueAt = 0;
  private wasBoosting = false;
  private compactHud = false;
  private readonly touchControls = document.querySelector<HTMLElement>('.touch-controls');
  private readonly mobilePauseButton = document.querySelector<HTMLButtonElement>('#game-pause');
  private overlaySoundListener?: (event: Event) => void;

  private readonly onSoundChange = (event: Event): void => {
    const enabled = (event as CustomEvent<{ enabled: boolean }>).detail.enabled;
    if (this.soundButton?.active) this.soundButton.setText(enabled ? '◖))' : '◖×');
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.autoPause();
  };

  private readonly onWindowBlur = (): void => this.autoPause();
  private readonly onOpenSettings = (): void => {
    if (this.mode === 'playing' || this.mode === 'countdown') this.pause();
  };
  private readonly onViewportChange = (): void => {
    this.setTouchControlsVisible(this.mode === 'playing');
    this.layoutViewport();
  };

  private readonly onPauseKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (
      event.code === 'Enter' &&
      this.mode === 'menu' &&
      document.activeElement === this.game.canvas
    ) {
      event.preventDefault();
      this.start();
    } else if (event.code === 'Enter' && this.mode === 'paused') {
      event.preventDefault();
      this.resume();
    } else if (event.code === 'Enter' && this.mode === 'over') {
      event.preventDefault();
      this.start();
    } else if (event.code === 'KeyR' && (this.mode === 'paused' || this.mode === 'over')) {
      event.preventDefault();
      this.start();
    } else if (event.code === 'KeyM' && (this.mode === 'paused' || this.mode === 'over')) {
      event.preventDefault();
      this.showMenu();
    } else if (event.code === 'Escape' && (this.mode === 'playing' || this.mode === 'countdown')) {
      event.preventDefault();
      this.pause();
    } else if (event.code === 'Escape' && this.mode === 'paused') {
      event.preventDefault();
      this.resume();
    }
  };

  constructor() {
    super('main');
  }

  create(): void {
    this.compactHud = this.isCompactLayout();
    this.game.canvas.setAttribute('tabindex', '0');
    this.game.canvas.setAttribute(
      'aria-label',
      'DriftX racing game. Focus this game and press Enter to start or resume.',
    );
    this.stats = loadStats();
    this.road = new Road(this);
    const width = this.scale.width;
    const height = this.scale.height;
    const lanes = this.lanes();
    this.player = new Vehicle(this, lanes[2], height * 0.78, 'player');
    this.player.setVisible(false);
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE') as Record<
      string,
      Phaser.Input.Keyboard.Key
    >;
    this.input.keyboard!.addCapture(['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE']);
    this.hud = this.add
      .text(20, 16, '', {
        fontFamily: 'Arial',
        fontSize: this.hudFontSize(),
        color: '#eff8ff',
        fontStyle: 'bold',
        lineSpacing: this.compactHud ? 6 : 5,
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
      .text(width / 2, 88, '', {
        fontFamily: 'Arial',
        fontSize: this.compactHud ? '23px' : '15px',
        color: '#ffbf68',
        fontStyle: 'bold',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
    this.pauseButton = this.add
      .text(width - 42, 17, 'Ⅱ', {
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
      audio.play('click');
      if (this.mode === 'playing' || this.mode === 'countdown') this.pause();
    });
    this.shade = this.add
      .rectangle(width / 2, height / 2, width, height, 0x050b12, 0.76)
      .setDepth(20)
      .setVisible(false);
    this.overlay = this.add
      .container(width / 2, height / 2)
      .setDepth(21)
      .setVisible(false);
    this.countdownText = this.add
      .text(width / 2, height / 2, '3', {
        fontFamily: 'Arial',
        fontSize: '92px',
        color: '#f1f5f9',
        fontStyle: 'bold',
        stroke: '#101827',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
    this.soundButton = this.add
      .text(width - 70, 17, audio.isEnabled() ? '◖))' : '◖×', {
        fontFamily: 'Arial',
        fontSize: '15px',
        color: '#dceaf2',
        backgroundColor: '#263646',
        padding: { left: 8, right: 8, top: 8, bottom: 8 },
      })
      .setOrigin(1, 0)
      .setDepth(9)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    this.soundButton.on('pointerdown', () => audio.toggle());
    this.bindTouchControls();
    window.addEventListener('driftx:soundchange', this.onSoundChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('keydown', this.onPauseKeyDown);
    window.addEventListener('driftx:opensettings', this.onOpenSettings);
    this.scale.on('resize', this.onViewportChange);
    this.events.once('shutdown', () => {
      this.input.keyboard?.removeAllKeys(true);
      window.removeEventListener('driftx:soundchange', this.onSoundChange);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      window.removeEventListener('blur', this.onWindowBlur);
      window.removeEventListener('keydown', this.onPauseKeyDown);
      window.removeEventListener('driftx:opensettings', this.onOpenSettings);
      motion.setActive(false);
      this.scale.off('resize', this.onViewportChange);
      if (this.overlaySoundListener)
        window.removeEventListener('driftx:soundchange', this.overlaySoundListener);
      for (const cleanup of this.touchHandlers) cleanup();
    });
    this.showMenu();
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.04);
    if (this.mode === 'countdown') {
      this.updateCountdown(dt);
      return;
    }
    if (this.mode !== 'playing') return;
    const controls = this.inputState.combine({
      left: this.keys.A.isDown || this.keys.LEFT.isDown,
      right: this.keys.D.isDown || this.keys.RIGHT.isDown,
      accelerate: this.keys.W.isDown || this.keys.UP.isDown,
      brake: this.keys.S.isDown || this.keys.DOWN.isDown,
      nitro: this.keys.SPACE.isDown,
    });
    const mobileControls =
      window.innerWidth <= 700 || window.matchMedia('(pointer: coarse)').matches;
    const accelerate = shouldAccelerate(
      controls.accelerate,
      mobileControls && motion.preferences.autoAccelerate,
      controls.brake,
    );
    const braking = controls.brake;
    const boostPressed = controls.nitro && this.run.nitro > 0;
    if (boostPressed && !this.wasBoosting) audio.play('nitro');
    this.wasBoosting = boostPressed;
    this.run.nitro = updateNitro(this.run.nitro, boostPressed, dt);
    this.speed = stepSpeed(this.speed, accelerate, braking, boostPressed, this.run.distance, dt);
    const difficulty = difficultyAt(this.run.distance);
    audio.setEngineRunning(true, this.speed);
    if (time - this.lastCueAt > 420) {
      if (accelerate) {
        audio.play('accelerate', this.speed);
        this.lastCueAt = time;
      } else if (braking) {
        audio.play('brake');
        this.lastCueAt = time;
      } else if ((controls.left || controls.right) && this.speed > 190) {
        audio.play('drift');
        this.lastCueAt = time;
      }
    }
    this.player.setBoosting(boostPressed);
    this.drawSpeedLines(time, boostPressed);
    const steer = Phaser.Math.Clamp(
      Number(controls.right) - Number(controls.left) + motion.steer(dt),
      -1,
      1,
    );
    this.player.drive(steer, this.speed, dt);
    const road = roadLayoutForWidth(this.scale.width);
    if (
      this.player.x - this.player.widthSize / 2 < road.left ||
      this.player.x + this.player.widthSize / 2 > road.right
    ) {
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
    this.setImmersiveMode(true);
    void audio.unlock();
    this.mode = 'countdown';
    motion.setActive(false);
    this.run = createRun();
    this.speed = 180;
    this.spawnAt = 0.7;
    this.coinSpawnAt = 1.8;
    this.collected.clear();
    this.speedLines.clear();
    this.resetControls();
    this.countdownElapsed = 0;
    this.countdownWasPaused = false;
    this.countdownText.setText('3').setAlpha(1).setScale(1).setVisible(true);
    audio.play('countdown');
    this.traffic.forEach((car) => {
      car.setVisible(false);
      car.setActive(false);
    });
    this.traffic = [];
    this.coins.forEach((coin) => coin.destroy());
    this.coins = [];
    this.player.setBoosting(false);
    this.player
      .setPosition(this.lanes()[2], this.scale.height * 0.78)
      .setVisible(true)
      .setRotation(0);
    this.road.reset();
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    this.hud.setVisible(true);
    this.nitroBar.setVisible(true);
    this.nitroLabel.setVisible(true);
    this.soundButton.setVisible(!this.isImmersiveMode());
    this.setTouchControlsVisible(false);
    this.comboText.setVisible(false);
    this.setSession('GET READY');
    this.updateHud();
  }

  private updateCountdown(dt: number): void {
    const previous = countdownLabel(this.countdownElapsed);
    this.countdownElapsed += dt;
    const current = countdownLabel(this.countdownElapsed);
    if (current === previous) return;
    if (current === 'DRIVE') {
      this.mode = 'playing';
      motion.setActive(true);
      this.countdownText.setVisible(false);
      this.setTouchControlsVisible(true);
      this.setSession('IN DRIVE');
      audio.play('start');
      audio.setEngineRunning(true, this.speed);
      return;
    }
    this.countdownText.setText(current).setAlpha(0).setScale(0.7).setVisible(true);
    this.tweens.add({
      targets: this.countdownText,
      alpha: 1,
      scale: 1,
      duration: 180,
      ease: 'Back.Out',
    });
    if (current === 'GO') audio.play('start');
    else audio.play('countdown');
  }

  private spawnTraffic(): void {
    const lanes = this.lanes();
    const laneOrder = Phaser.Utils.Array.Shuffle(lanes.map((x, lane) => ({ x, lane })));
    const occupied = this.traffic
      .filter((car) => car.active)
      .map((car) => ({ lane: this.nearestLane(car.x), y: car.y }));
    const open = laneOrder.filter(({ lane }) => canSpawnTrafficInLane(lane, occupied));
    const laneChoice = open.find(
      ({ lane }) => !(this.run.distance < 150 && lane === Math.floor(lanes.length / 2)),
    );
    if (!laneChoice) return;
    const { x } = laneChoice;
    const kind = Phaser.Utils.Array.GetRandom(TRAFFIC_KINDS);
    let car = this.trafficPool.find((candidate) => !candidate.active && candidate.kind === kind);
    if (!car) {
      car = new Vehicle(this, x, -100, kind);
      this.trafficPool.push(car);
    } else {
      car.setPosition(x, -100).setVisible(true).setActive(true);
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
      if (car.y > this.scale.height + 80) {
        car.setVisible(false).setActive(false);
        this.traffic = this.traffic.filter((item) => item !== car);
      }
    }
  }

  private spawnCoin(): void {
    const lanes = Phaser.Utils.Array.Shuffle(this.lanes());
    const lane = lanes.find(
      (x) => !this.traffic.some((car) => car.active && car.x === x && car.y > -250 && car.y < 320),
    );
    if (lane === undefined || this.coins.length >= 8) return;
    this.coins.push(new Coin(this, lane, -50));
  }

  private nearestLane(x: number): number {
    const lanes = this.lanes();
    return lanes.reduce(
      (best, center, index) => (Math.abs(center - x) < Math.abs(lanes[best] - x) ? index : best),
      0,
    );
  }

  private updateCoins(time: number, dt: number): void {
    for (const coin of [...this.coins]) {
      coin.y += this.speed * 0.68 * dt;
      coin.updateCoin(time, dt);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, coin.x, coin.y) < 42) {
        if (collectCoin(this.run, coin.id, this.collected)) {
          this.stats = { ...this.stats, totalCoins: this.stats.totalCoins + 1 };
          saveStats(this.stats);
          audio.play('coin');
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
      } else if (coin.y > this.scale.height + 60) {
        coin.destroy();
        this.coins = this.coins.filter((item) => item !== coin);
      }
    }
  }

  private nearMiss(): void {
    const points = recordNearMiss(this.run);
    audio.play('nearMiss');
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
    this.resetControls();
    audio.setEngineRunning(false);
    audio.play('collision');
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
    motion.setActive(false);
    if (this.mode !== 'playing' && this.mode !== 'countdown') return;
    this.countdownWasPaused = this.mode === 'countdown';
    this.mode = 'paused';
    this.countdownText.setVisible(false);
    this.resetControls();
    this.player.setBoosting(false);
    this.speedLines.clear();
    audio.setEngineRunning(false);
    this.soundButton.setVisible(false);
    this.setTouchControlsVisible(false);
    this.showCard(
      'PAUSED',
      'YOUR RUN IS ON HOLD.',
      'RESUME DRIVE',
      () => this.resume(),
      true,
      () => this.start(),
    );
    this.setSession('PAUSED');
  }

  private resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = this.countdownWasPaused ? 'countdown' : 'playing';
    motion.setActive(!this.countdownWasPaused);
    this.overlay.setVisible(false);
    this.shade.setVisible(false);
    this.soundButton.setVisible(!this.countdownWasPaused && !this.isImmersiveMode());
    this.setTouchControlsVisible(!this.countdownWasPaused);
    this.game.canvas.focus({ preventScroll: true });
    if (!this.countdownWasPaused) {
      this.setSession('IN DRIVE');
      audio.setEngineRunning(true, this.speed);
    } else {
      this.countdownText.setVisible(true);
      this.setSession('GET READY');
    }
  }

  private showMenu(): void {
    this.mode = 'menu';
    motion.setActive(false);
    this.setImmersiveMode(false);
    this.resetControls();
    audio.setEngineRunning(false);
    this.countdownText.setVisible(false);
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
    this.soundButton.setVisible(false);
    this.setTouchControlsVisible(false);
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
    motion.setActive(false);
    const details = `SCORE ${score.toLocaleString()}  ·  BEST ${this.stats.highScore.toLocaleString()}\nDISTANCE ${(this.run.distance / 1000).toFixed(2)} KM  ·  COINS ${this.run.coins}\nNEAR MISSES ${this.run.nearMisses}  ·  BEST COMBO ×${this.run.bestCombo}${newBest ? '\nNEW HIGH SCORE' : ''}`;
    this.hud.setVisible(false);
    this.nitroBar.setVisible(false);
    this.nitroLabel.setVisible(false);
    this.comboText.setVisible(false);
    this.soundButton.setVisible(false);
    this.setTouchControlsVisible(false);
    audio.play('gameOver');
    if (newBest) audio.play('highScore');
    this.showCard('RUN ENDED', details, 'PLAY AGAIN', () => this.start(), true);
  }

  private showCard(
    title: string,
    subtitle: string,
    label: string,
    action: () => void,
    includeMenu: boolean,
    restartAction?: () => void,
  ): void {
    if (this.overlaySoundListener)
      window.removeEventListener('driftx:soundchange', this.overlaySoundListener);
    this.overlay.removeAll(true);
    this.shade.setVisible(true);
    this.overlay.setVisible(true);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.overlay.setAlpha(0.25).setScale(0.98);
      this.tweens.add({
        targets: this.overlay,
        alpha: 1,
        scale: 1,
        duration: 180,
        ease: 'Sine.Out',
      });
    }
    const mobile = this.isCompactLayout();
    const narrow = this.scale.width < 600;
    const titleText = this.add
      .text(0, mobile ? -this.scale.height * 0.2 : -112, title, {
        fontFamily: 'Arial',
        fontSize: mobile
          ? title === 'DRIFTX'
            ? '66px'
            : '52px'
          : title === 'DRIFTX'
            ? '48px'
            : '36px',
        color: '#f3f8fc',
        fontStyle: 'bold',
        letterSpacing: 3,
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(0, mobile ? -this.scale.height * 0.08 : -43, subtitle, {
        fontFamily: 'Arial',
        fontSize: mobile ? `${Math.min(20, Math.max(13, this.scale.width * 0.042))}px` : '13px',
        color: '#a9bdcc',
        align: 'center',
        lineSpacing: 9,
        letterSpacing: 0.5,
      })
      .setOrigin(0.5);
    const stacked = mobile && narrow && includeMenu;
    const y =
      title === 'DRIFTX' ? 36 : stacked ? (restartAction ? -20 : 0) : restartAction ? 50 : 72;
    const buttonX = mobile
      ? stacked
        ? 0
        : restartAction
          ? -106
          : includeMenu
            ? -72
            : 0
      : restartAction
        ? -154
        : includeMenu
          ? -100
          : 0;
    const buttonWidth = mobile
      ? Math.min(this.scale.width * 0.8, restartAction ? 190 : includeMenu ? 220 : 300)
      : restartAction
        ? 136
        : includeMenu
          ? 174
          : 190;
    const buttonHeight = mobile ? 62 : 44;
    const button = this.add
      .rectangle(buttonX, y, buttonWidth, buttonHeight, 0x06c5da)
      .setInteractive({ useHandCursor: true });
    const buttonText = this.add
      .text(buttonX, y, label, {
        fontFamily: 'Arial',
        fontSize: mobile ? '20px' : '12px',
        color: '#06121d',
        fontStyle: 'bold',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    button.on('pointerover', () => button.setFillStyle(0x71efff));
    button.on('pointerout', () => button.setFillStyle(0x06c5da));
    button.on('pointerdown', () => {
      audio.play('click');
      action();
    });
    this.overlay.add([titleText, sub, button, buttonText]);
    if (restartAction) {
      const restartY = stacked ? y + 76 : y;
      const restartX = stacked ? 0 : 0;
      const restart = this.add
        .rectangle(
          restartX,
          restartY,
          mobile ? Math.min(this.scale.width * 0.8, 190) : 136,
          buttonHeight,
          0x27384a,
        )
        .setStrokeStyle(1, 0x4b6579)
        .setInteractive({ useHandCursor: true });
      const restartText = this.add
        .text(restartX, restartY, 'RESTART', {
          fontFamily: 'Arial',
          fontSize: mobile ? '18px' : '12px',
          color: '#e2edf3',
          fontStyle: 'bold',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      restart.on('pointerdown', () => {
        audio.play('click');
        restartAction();
      });
      this.overlay.add([restart, restartText]);
    }
    if (includeMenu) {
      const menuX = mobile ? (stacked ? 0 : restartAction ? 106 : 72) : restartAction ? 154 : 100;
      const menuY = stacked ? y + (restartAction ? 152 : 76) : y;
      const menuWidth = mobile
        ? Math.min(this.scale.width * 0.8, restartAction ? 190 : 220)
        : restartAction
          ? 136
          : 174;
      const back = this.add
        .rectangle(menuX, menuY, menuWidth, buttonHeight, 0x253544)
        .setStrokeStyle(1, 0x526574)
        .setInteractive({ useHandCursor: true });
      const backText = this.add
        .text(menuX, menuY, 'MAIN MENU', {
          fontFamily: 'Arial',
          fontSize: mobile ? '18px' : '12px',
          color: '#dce7ee',
          fontStyle: 'bold',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      back.on('pointerover', () => back.setFillStyle(0x344a5d));
      back.on('pointerout', () => back.setFillStyle(0x253544));
      back.on('pointerdown', () => {
        audio.play('click');
        this.showMenu();
      });
      this.overlay.add([back, backText]);
    }
    if ((title === 'PAUSED' || title === 'RUN ENDED') && !this.isImmersiveMode()) {
      const sound = this.add
        .text(0, restartAction ? 112 : 132, audio.isEnabled() ? '◖))  SOUND ON' : '◖×  SOUND OFF', {
          fontFamily: 'Arial',
          fontSize: mobile ? '18px' : '11px',
          color: '#c6d8e4',
          backgroundColor: '#1e293b',
          padding: { left: 10, right: 10, top: 7, bottom: 7 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      sound.on('pointerdown', () => audio.toggle());
      this.overlaySoundListener = (event: Event): void => {
        const enabled = (event as CustomEvent<{ enabled: boolean }>).detail.enabled;
        sound.setText(enabled ? '◖))  SOUND ON' : '◖×  SOUND OFF');
      };
      window.addEventListener('driftx:soundchange', this.overlaySoundListener);
      this.overlay.add(sound);
    }
    if (title === 'DRIFTX') {
      const hint = this.add
        .text(
          0,
          mobile ? 110 : 104,
          'A / ←  D / → STEER     W / ↑ GO     S / ↓ BRAKE     SPACE NITRO     ESC PAUSE',
          {
            fontFamily: 'Arial',
            fontSize: mobile ? '15px' : '10px',
            color: '#d5e2ec',
            letterSpacing: 0.4,
          },
        )
        .setOrigin(0.5);
      this.overlay.add(hint);
    }
  }

  private updateHud(): void {
    const score = scoreFor(this.run);
    const mobile = this.isCompactLayout();
    if (mobile !== this.compactHud) {
      this.compactHud = mobile;
      this.hud.setFontSize(this.hudFontSize()).setLineSpacing(mobile ? 4 : 5);
      this.comboText.setFontSize(mobile ? 18 : 15);
    }
    this.hud.setPosition(12, 12);
    this.comboText.setPosition(this.scale.width / 2, mobile ? 112 : 88);
    this.hud.setText(
      mobile
        ? [
            `SPEED ${Math.round(this.speed / 3.6)} KM/H`,
            `SCORE ${score.toLocaleString()}  BEST ${Math.max(this.stats.highScore, score).toLocaleString()}`,
            `DIST ${(this.run.distance / 1000).toFixed(2)} KM`,
            `COINS ${this.run.coins}  TOTAL ${this.stats.totalCoins}`,
          ].join('\n')
        : `SPEED ${Math.round(this.speed / 3.6)} KM/H       SCORE ${score.toLocaleString()}       BEST ${Math.max(this.stats.highScore, score).toLocaleString()}\nDISTANCE ${(this.run.distance / 1000).toFixed(2)} KM       COINS ${this.run.coins}       TOTAL ${this.stats.totalCoins}`,
    );
    const fontSize = this.hudFontSize();
    const barWidth = mobile ? Math.min(190, this.scale.width * 0.55) : 150;
    const barX = 14;
    const barY = mobile ? fontSize * 4 + 12 : 58;
    const barHeight = mobile ? 10 : 8;
    this.nitroBar
      .clear()
      .fillStyle(0x263b4d, 0.9)
      .fillRoundedRect(barX, barY, barWidth, barHeight, 4)
      .fillStyle(0x09cfe1, 1)
      .fillRoundedRect(barX, barY, barWidth * this.run.nitro, barHeight, 4);
    this.nitroBar
      .lineStyle(1, 0x8feff5, 0.55)
      .strokeRoundedRect(barX, barY, barWidth, barHeight, 4);
    this.nitroLabel
      .setPosition(barX + barWidth + 8, barY - 3)
      .setFontSize(mobile ? Math.max(10, fontSize * 0.7) : 9);
    this.comboText.setVisible(this.run.combo > 0);
  }

  private drawSpeedLines(time: number, active: boolean): void {
    this.speedLines.clear();
    if (!active) return;
    this.speedLines.lineStyle(2, 0x78efff, 0.38);
    for (let i = 0; i < 12; i += 1) {
      const y = (time * (0.45 + i * 0.012) + i * 61) % this.scale.height;
      const side = i % 2 === 0 ? 1 : -1;
      const road = roadLayoutForWidth(this.scale.width);
      const x = side > 0 ? road.left - 16 - (i % 3) * 10 : road.right + 16 + (i % 3) * 10;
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

  private bindTouchControls(): void {
    const touchStart = (event: TouchEvent): void => {
      if (this.mode !== 'playing') return;
      let handled = false;
      for (const touch of Array.from(event.changedTouches)) {
        const target = document
          .elementFromPoint(touch.clientX, touch.clientY)
          ?.closest<HTMLButtonElement>('.touch-control[data-control]');
        const action = target?.dataset.control as ControlAction | undefined;
        if (!target || !action) continue;
        handled = true;
        const key = `touch-${touch.identifier}`;
        this.touchActions.set(touch.identifier, action);
        this.inputState.press(action, key);
        target.classList.add('is-pressed');
      }
      if (handled) event.preventDefault();
    };
    const touchRelease = (event: TouchEvent): void => {
      for (const touch of Array.from(event.changedTouches)) {
        const action = this.touchActions.get(touch.identifier);
        this.touchActions.delete(touch.identifier);
        this.inputState.release(`touch-${touch.identifier}`);
        if (!action) continue;
        const button = document.querySelector<HTMLButtonElement>(`[data-control="${action}"]`);
        button?.classList.toggle('is-pressed', this.inputState.isPressed(action));
      }
    };
    document.addEventListener('touchstart', touchStart, { capture: true, passive: false });
    document.addEventListener('touchend', touchRelease, { capture: true });
    document.addEventListener('touchcancel', touchRelease, { capture: true });
    this.touchHandlers.push(() => {
      document.removeEventListener('touchstart', touchStart, true);
      document.removeEventListener('touchend', touchRelease, true);
      document.removeEventListener('touchcancel', touchRelease, true);
    });
    if (this.mobilePauseButton) {
      const pause = (): void => {
        if (this.mode !== 'playing') return;
        audio.play('click');
        this.pause();
      };
      this.mobilePauseButton.addEventListener('click', pause);
      this.touchHandlers.push(() => this.mobilePauseButton?.removeEventListener('click', pause));
    }
    document
      .querySelectorAll<HTMLButtonElement>('.touch-control[data-control]')
      .forEach((button) => {
        const action = button.dataset.control as ControlAction;
        const down = (event: PointerEvent): void => {
          if (this.mode !== 'playing' || !action) return;
          event.preventDefault();
          this.inputState.press(action, event.pointerId);
          button.classList.add('is-pressed');
          try {
            button.setPointerCapture(event.pointerId);
          } catch {
            // Embedded browsers may not support pointer capture.
          }
        };
        const release = (event: PointerEvent): void => {
          this.inputState.release(event.pointerId);
          button.classList.toggle('is-pressed', this.inputState.isPressed(action));
        };
        button.addEventListener('pointerdown', down, { passive: false });
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('lostpointercapture', release);
        this.touchHandlers.push(() => {
          button.removeEventListener('pointerdown', down);
          button.removeEventListener('pointerup', release);
          button.removeEventListener('pointercancel', release);
          button.removeEventListener('lostpointercapture', release);
        });
      });
  }

  private resetControls(): void {
    this.inputState.reset();
    this.touchActions.clear();
    Object.values(this.keys ?? {}).forEach((key) => key.reset());
    document
      .querySelectorAll('.touch-control.is-pressed')
      .forEach((button) => button.classList.remove('is-pressed'));
  }

  private autoPause(): void {
    this.resetControls();
    if (this.mode === 'playing' || this.mode === 'countdown') this.pause();
  }

  private setSession(value: string): void {
    const label = document.querySelector('#session-label');
    if (label) label.textContent = value;
  }

  private setTouchControlsVisible(visible: boolean): void {
    const touchLayout = window.innerWidth <= 700 || window.matchMedia('(pointer: coarse)').matches;
    if (this.touchControls) this.touchControls.hidden = !visible || !touchLayout;
    if (this.mobilePauseButton) this.mobilePauseButton.hidden = !visible;
    this.pauseButton?.setVisible(visible && !touchLayout && !this.isImmersiveMode());
  }

  private isImmersiveMode(): boolean {
    return document.documentElement.classList.contains('game-immersive');
  }

  private setImmersiveMode(immersive: boolean): void {
    const app = document.querySelector<HTMLElement>('#app');
    if (!app) return;
    document.documentElement.classList.toggle('game-immersive', immersive);
    if (immersive) {
      this.soundButton?.setVisible(false);
      if (document.fullscreenElement !== app && app.requestFullscreen) {
        void app.requestFullscreen().catch(() => {
          // Fullscreen may be unavailable or denied; the fixed viewport layout remains active.
        });
      }
    } else if (document.fullscreenElement === app && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => undefined);
    }
  }

  private isCompactLayout(): boolean {
    return (
      window.innerWidth <= 700 ||
      window.innerHeight <= 520 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  }

  private lanes(): number[] {
    return laneCentersForWidth(this.scale.width);
  }

  private hudFontSize(): number {
    return this.isCompactLayout() ? Math.min(20, Math.max(13, this.scale.width * 0.045)) : 13;
  }

  private layoutViewport(): void {
    if (!this.shade?.active) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.shade.setPosition(width / 2, height / 2).setSize(width, height);
    this.overlay.setPosition(width / 2, height / 2);
    this.countdownText.setPosition(width / 2, height / 2);
    this.pauseButton.setPosition(width - 42, 17);
    this.soundButton.setPosition(width - 70, 17);
    this.comboText.setPosition(width / 2, this.isCompactLayout() ? 112 : 88);
    if (this.player?.active) {
      this.player.x = this.lanes()[2];
      this.player.y = height * 0.78;
    }
    this.road?.reset();
    if (this.hud?.active) this.updateHud();
    if (this.mode === 'menu') this.showMenu();
  }
}
