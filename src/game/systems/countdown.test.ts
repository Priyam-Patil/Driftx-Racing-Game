import { describe, expect, it } from 'vitest';
import { countdownLabel } from './countdown';

describe('race countdown', () => {
  it('shows three, two, one, go, then enables driving', () => {
    expect(countdownLabel(0)).toBe('3');
    expect(countdownLabel(1)).toBe('2');
    expect(countdownLabel(2)).toBe('1');
    expect(countdownLabel(3.1)).toBe('GO');
    expect(countdownLabel(3.5)).toBe('DRIVE');
  });
});
