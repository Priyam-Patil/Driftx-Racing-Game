import { describe, expect, it } from 'vitest';
import { InputState, EMPTY_CONTROLS } from './inputState';

describe('shared touch input', () => {
  it('combines keyboard and simultaneous pointer controls', () => {
    const input = new InputState();
    input.press('left', 1);
    input.press('accelerate', 2);
    expect(input.combine({ ...EMPTY_CONTROLS, right: true })).toMatchObject({
      left: true,
      right: true,
      accelerate: true,
    });
    input.release(1);
    expect(input.combine(EMPTY_CONTROLS).left).toBe(false);
    expect(input.combine(EMPTY_CONTROLS).accelerate).toBe(true);
  });

  it('clears held touch controls on reset', () => {
    const input = new InputState();
    input.press('nitro', 4);
    input.reset();
    expect(input.combine(EMPTY_CONTROLS)).toEqual(EMPTY_CONTROLS);
  });

  it('keeps fallback touch identifiers independent from pointer capture releases', () => {
    const input = new InputState();
    input.press('accelerate', 4);
    input.press('accelerate', 'touch-4');
    input.press('nitro', 'touch-5');
    input.release(4);
    expect(input.isPressed('accelerate')).toBe(true);
    expect(input.isPressed('nitro')).toBe(true);
    input.release('touch-4');
    expect(input.isPressed('accelerate')).toBe(false);
    expect(input.isPressed('nitro')).toBe(true);
    input.release('touch-5');
    expect(input.isPressed('nitro')).toBe(false);
  });
});
