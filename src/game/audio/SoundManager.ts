import { getSoundEnabled, storeSoundEnabled } from '../storage/soundPreference';

export type SoundEffect =
  | 'click'
  | 'countdown'
  | 'start'
  | 'accelerate'
  | 'brake'
  | 'drift'
  | 'nitro'
  | 'coin'
  | 'nearMiss'
  | 'collision'
  | 'gameOver'
  | 'highScore';

const NOTES: Record<SoundEffect, [number, number, OscillatorType, number]> = {
  click: [520, 0.045, 'sine', 0.028],
  countdown: [390, 0.11, 'triangle', 0.045],
  start: [660, 0.26, 'sawtooth', 0.045],
  accelerate: [170, 0.075, 'triangle', 0.018],
  brake: [115, 0.09, 'sine', 0.022],
  drift: [245, 0.12, 'triangle', 0.015],
  nitro: [740, 0.2, 'sawtooth', 0.035],
  coin: [880, 0.14, 'sine', 0.045],
  nearMiss: [560, 0.2, 'triangle', 0.038],
  collision: [82, 0.3, 'sawtooth', 0.06],
  gameOver: [196, 0.42, 'triangle', 0.035],
  highScore: [784, 0.38, 'sine', 0.04],
};

class SoundManager {
  private context?: AudioContext;
  private master?: GainNode;
  private engine?: OscillatorNode;
  private engineGain?: GainNode;
  private engineRunning = false;
  private enabled = getSoundEnabled();

  isEnabled(): boolean {
    return this.enabled;
  }

  async unlock(): Promise<void> {
    if (!this.context && typeof window !== 'undefined' && 'AudioContext' in window) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? 0.75 : 0;
      this.master.connect(this.context.destination);
    }
    if (this.context?.state === 'suspended') await this.context.resume();
    if (this.engineRunning) this.ensureEngine();
  }

  toggle(): void {
    this.setEnabled(!this.enabled);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    storeSoundEnabled(enabled);
    if (this.context && this.master) {
      this.master.gain.cancelScheduledValues(this.context.currentTime);
      this.master.gain.setTargetAtTime(enabled ? 0.75 : 0, this.context.currentTime, 0.015);
    }
    if (enabled) void this.unlock();
    window.dispatchEvent(new CustomEvent('driftx:soundchange', { detail: { enabled } }));
  }

  play(effect: SoundEffect, speed = 0): void {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      if (!this.context || !this.master || !this.enabled) return;
      const [baseFrequency, duration, wave, volume] = NOTES[effect];
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(
        baseFrequency + (effect === 'accelerate' ? speed * 0.18 : 0),
        this.context.currentTime,
      );
      gain.gain.setValueAtTime(0.0001, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume, this.context.currentTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + duration);
      oscillator.connect(gain).connect(this.master);
      oscillator.start();
      oscillator.stop(this.context.currentTime + duration + 0.02);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      if (effect === 'start') this.playSecondNote();
    });
  }

  setEngineRunning(running: boolean, speed = 0): void {
    this.engineRunning = running;
    if (!running) {
      this.engine?.stop();
      this.engine?.disconnect();
      this.engineGain?.disconnect();
      this.engine = undefined;
      this.engineGain = undefined;
      return;
    }
    if (this.enabled && !this.engine) void this.unlock();
    if (this.engine && this.context)
      this.engine.frequency.setTargetAtTime(48 + speed * 0.42, this.context.currentTime, 0.08);
  }

  private ensureEngine(): void {
    if (!this.context || !this.master || this.engine) return;
    this.engine = this.context.createOscillator();
    this.engineGain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 470;
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 110;
    this.engineGain.gain.value = 0.012;
    this.engine.connect(filter).connect(this.engineGain).connect(this.master);
    this.engine.start();
  }

  private playSecondNote(): void {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 990;
    gain.gain.setValueAtTime(0.0001, this.context.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.028, this.context.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.context.currentTime + 0.34);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(this.context.currentTime + 0.08);
    oscillator.stop(this.context.currentTime + 0.36);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
}

export const audio = new SoundManager();
