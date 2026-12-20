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
});
