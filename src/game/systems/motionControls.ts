export type SteeringMode = 'buttons' | 'tilt';
export interface MotionPreferences {
  mode: SteeringMode;
  sensitivity: number;
  autoAccelerate: boolean;
}
const KEY = 'driftx.motion.v1';
const DEFAULTS: MotionPreferences = { mode: 'buttons', sensitivity: 1, autoAccelerate: false };

export function loadMotionPreferences(storage?: Pick<Storage, 'getItem'>): MotionPreferences {
  try {
    const source = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const value = JSON.parse(source?.getItem(KEY) ?? 'null') as Partial<MotionPreferences> | null;
    return {
      mode: value?.mode === 'tilt' ? 'tilt' : 'buttons',
      sensitivity:
        typeof value?.sensitivity === 'number' && Number.isFinite(value.sensitivity)
          ? Math.min(2, Math.max(0.5, value.sensitivity))
          : 1,
      autoAccelerate: value?.autoAccelerate === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function tiltAxis(beta: number, gamma: number, angle: number): number {
  const orientation = ((angle % 360) + 360) % 360;
  return orientation === 90
    ? beta
    : orientation === 270
      ? -beta
      : orientation === 180
        ? -gamma
        : gamma;
}

export function tiltSteer(axis: number, neutral: number, sensitivity: number): number {
  const delta = (axis - neutral) * sensitivity;
  if (Math.abs(delta) < 3) return 0;
  return Math.max(-1, Math.min(1, (Math.abs(delta) - 3) / 19)) * Math.sign(delta);
}

export function shouldAccelerate(manual: boolean, automatic: boolean, braking: boolean): boolean {
  return !braking && (manual || automatic);
}

export class MotionControls {
  preferences = loadMotionPreferences();
  message = '';
  private neutral: number | null = null;
  private axis: number | null = null;
  private smooth = 0;
  private lastSampleAt = 0;
  private active = false;
  private permitted = false;
  private listening = false;
  private firstSample?: (valid: boolean) => void;

  private readonly onOrientation = (event: DeviceOrientationEvent): void => {
    if (event.beta === null || event.gamma === null) return;
    const axis = tiltAxis(event.beta, event.gamma, screen.orientation?.angle ?? 0);
    if (!Number.isFinite(axis)) return;
    this.axis = axis;
    this.lastSampleAt = Date.now();
    if (this.neutral === null) this.neutral = axis;
    this.firstSample?.(true);
  };

  async selectTilt(): Promise<boolean> {
    if (!('DeviceOrientationEvent' in window))
      return this.fallback(
        'Motion steering is unavailable on this device. Button Steering is ready.',
      );
    const orientation = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<string>;
    };
    try {
      if (orientation.requestPermission && (await orientation.requestPermission()) !== 'granted')
        return this.fallback('Motion access was denied. Button Steering is ready.');
      this.axis = null;
      this.neutral = null;
      this.permitted = true;
      this.listen();
      const valid = await new Promise<boolean>((resolve) => {
        if (this.axis !== null) return resolve(true);
        const timeout = window.setTimeout(() => {
          this.firstSample = undefined;
          resolve(false);
        }, 1800);
        this.firstSample = (received) => {
          window.clearTimeout(timeout);
          this.firstSample = undefined;
          resolve(received);
        };
      });
      if (!valid) return this.fallback('No motion data arrived. Button Steering is ready.');
      this.preferences.mode = 'tilt';
      this.neutral = this.axis;
      this.message = 'Tilt Steering ready. Hold your phone comfortably and recalibrate anytime.';
      this.save();
      this.sync();
      if (!this.active) this.unlisten();
      return true;
    } catch {
      return this.fallback('Motion access was unavailable. Button Steering is ready.');
    }
  }

  selectButtons(): void {
    this.preferences.mode = 'buttons';
    this.smooth = 0;
    this.unlisten();
    this.message = '';
    this.save();
    this.sync();
  }
  setActive(active: boolean): void {
    this.active = active;
    if (active && this.preferences.mode === 'tilt' && !this.permitted)
      this.fallback('Enable Tilt Steering in Driving settings to allow motion access.');
    if (active && this.preferences.mode === 'tilt' && this.permitted) {
      this.lastSampleAt = Date.now();
      this.listen();
    } else this.unlisten();
    this.smooth = 0;
  }
  setSensitivity(value: number): void {
    this.preferences.sensitivity = Math.min(2, Math.max(0.5, value));
    this.save();
    this.sync();
  }
  setAutoAccelerate(enabled: boolean): void {
    this.preferences.autoAccelerate = enabled;
    this.save();
    this.sync();
  }
  recalibrate(): void {
    if (this.axis !== null) {
      this.neutral = this.axis;
      this.smooth = 0;
      this.message = 'Neutral position updated.';
    } else this.message = 'Move your phone gently, then try recalibrating.';
    this.sync();
  }
  steer(dt: number): number {
    if (this.active && this.preferences.mode === 'tilt' && Date.now() - this.lastSampleAt > 1800)
      this.fallback('Motion data stopped. Button Steering is ready.');
    const target =
      this.active && this.preferences.mode === 'tilt' && this.axis !== null && this.neutral !== null
        ? tiltSteer(this.axis, this.neutral, this.preferences.sensitivity)
        : 0;
    this.smooth += (target - this.smooth) * Math.min(1, dt * 10);
    return this.smooth;
  }
  private listen(): void {
    if (!this.listening) {
      window.addEventListener('deviceorientation', this.onOrientation);
      this.listening = true;
    }
  }
  private unlisten(): void {
    if (this.listening) {
      window.removeEventListener('deviceorientation', this.onOrientation);
      this.listening = false;
    }
  }
  private fallback(message: string): false {
    this.preferences.mode = 'buttons';
    this.message = message;
    this.unlisten();
    this.save();
    this.sync();
    return false;
  }
  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.preferences));
    } catch {
      /* Storage may be unavailable. */
    }
  }
  private sync(): void {
    window.dispatchEvent(new Event('driftx:controlchange'));
  }
}

export const motion = new MotionControls();
