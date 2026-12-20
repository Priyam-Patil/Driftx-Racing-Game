export const SOUND_STORAGE_KEY = 'driftx.sound.enabled.v1';

export function getSoundEnabled(storage?: Pick<Storage, 'getItem'>): boolean {
  try {
    return (storage ?? globalThis.localStorage).getItem(SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function storeSoundEnabled(enabled: boolean, storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? globalThis.localStorage).setItem(SOUND_STORAGE_KEY, String(enabled));
  } catch {
    // Sound still works for the current session if storage is blocked.
  }
}
