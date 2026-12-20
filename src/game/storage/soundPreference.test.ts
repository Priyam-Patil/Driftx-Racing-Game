import { describe, expect, it } from 'vitest';
import { getSoundEnabled, SOUND_STORAGE_KEY, storeSoundEnabled } from './soundPreference';

describe('sound preference', () => {
  it('defaults on and restores a persisted mute state', () => {
    expect(getSoundEnabled({ getItem: () => null })).toBe(true);
    expect(getSoundEnabled({ getItem: () => 'false' })).toBe(false);
  });

  it('persists a choice and tolerates unavailable storage', () => {
    let saved = '';
    storeSoundEnabled(false, {
      setItem: (key, value) => {
        expect(key).toBe(SOUND_STORAGE_KEY);
        saved = value;
      },
    });
    expect(saved).toBe('false');
    expect(() =>
      storeSoundEnabled(true, {
        setItem: () => {
          throw new Error('blocked');
        },
      }),
    ).not.toThrow();
  });
});
