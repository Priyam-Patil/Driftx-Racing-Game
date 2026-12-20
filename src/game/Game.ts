import Phaser from 'phaser';
import { MainScene } from './scenes/MainScene';

export class Game {
  constructor(parent: string) {
    new Phaser.Game({
      type: Phaser.CANVAS,
      parent,
      backgroundColor: '#0b1420',
      width: 900,
      height: 600,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 900,
        height: 600,
      },
      scene: [MainScene],
      audio: { noAudio: true },
      render: { antialias: true, pixelArt: false, roundPixels: true },
      fps: { target: 60, forceSetTimeOut: false },
    });
  }
}
