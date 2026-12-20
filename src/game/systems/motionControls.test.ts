import { describe, expect, it } from 'vitest';
import { loadMotionPreferences, shouldAccelerate, tiltAxis, tiltSteer } from './motionControls';
import { InputState } from './inputState';

describe('motion steering', () => {
  it('maps portrait and both landscape orientations to screen-relative steering', () => {
    expect(tiltAxis(8, 12, 0)).toBe(12);
    expect(tiltAxis(8, 12, 180)).toBe(-12);
    expect(tiltAxis(8, 12, 90)).toBe(8);
    expect(tiltAxis(8, 12, 270)).toBe(-8);
  });
  it('calibrates neutral, ignores small movement, and clamps sensitivity', () => {
    expect(tiltSteer(12, 12, 1)).toBe(0);
    expect(tiltSteer(14, 12, 1)).toBe(0);
    expect(tiltSteer(2, 12, 1)).toBeLessThan(0);
    expect(tiltSteer(22, 12, 1.5)).toBeGreaterThan(tiltSteer(22, 12, 1));
    expect(tiltSteer(80, 0, 2)).toBe(1);
  });
  it('defaults safely when storage is missing or corrupt', () => {
    expect(loadMotionPreferences({ getItem: () => null })).toEqual({
      mode: 'buttons',
      sensitivity: 1,
      autoAccelerate: false,
    });
    expect(loadMotionPreferences({ getItem: () => '{broken' }).mode).toBe('buttons');
    expect(
      loadMotionPreferences({
        getItem: () => JSON.stringify({ mode: 'tilt', sensitivity: 9, autoAccelerate: true }),
      }),
    ).toEqual({ mode: 'tilt', sensitivity: 2, autoAccelerate: true });
  });
  it('lets braking override manual and automatic acceleration', () => {
    expect(shouldAccelerate(false, true, false)).toBe(true);
    expect(shouldAccelerate(true, false, false)).toBe(true);
    expect(shouldAccelerate(true, true, true)).toBe(false);
  });
  it('keeps simultaneous action-button state intact across orientation samples', () => {
    const input = new InputState();
    input.press('accelerate', 1);
    input.press('brake', 2);
    input.press('nitro', 3);
    for (let i = 0; i < 20; i += 1) {
      tiltSteer(i, 0, 0.5 + (i % 16) / 10);
      expect(
        input.combine({ left: false, right: false, accelerate: false, brake: false, nitro: false }),
      ).toMatchObject({ accelerate: true, brake: true, nitro: true });
    }
    input.release(1);
    expect(input.isPressed('accelerate')).toBe(false);
    expect(input.isPressed('brake')).toBe(true);
    expect(input.isPressed('nitro')).toBe(true);
  });
});
