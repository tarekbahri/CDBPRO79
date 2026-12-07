export const BACKGROUND_MUSIC_SRC = '/music.mp3';
export const BACKGROUND_MUSIC_VOLUME = 0.4;
export const BGM_MUTED_STORAGE_KEY = 'cdbpro_bgm_muted_v1';
export const BGM_UNLOCK_EVENT = 'cdbpro:bgm-unlock';

export type BackgroundMusicUiState = 'idle' | 'playing' | 'muted';

export interface AutoStartCheckInput {
  isMuted: boolean;
  isPlaying: boolean;
  isTargetInsideToggle: boolean;
}

export function clampBackgroundVolume(value: number): number {
  if (!Number.isFinite(value)) return BACKGROUND_MUSIC_VOLUME;
  return Number(Math.max(0, Math.min(1, value)).toFixed(2));
}

export function shouldAutoStartBackgroundMusic(input: AutoStartCheckInput): boolean {
  if (input.isMuted) return false;
  if (input.isPlaying) return false;
  if (input.isTargetInsideToggle) return false;
  return true;
}

export function resolveBackgroundMusicUiState(input: {
  isMuted: boolean;
  isPlaying: boolean;
}): BackgroundMusicUiState {
  if (input.isMuted) return 'muted';
  if (input.isPlaying) return 'playing';
  return 'idle';
}

export function loadBgmMutedPreference(storage?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return false;
    return store.getItem(BGM_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveBgmMutedPreference(
  muted: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    store.setItem(BGM_MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota or restricted iframe errors
  }
}

/**
 * Dispatches an in-gesture signal asking the root BackgroundMusicPlayer
 * to begin playing if the user has not muted background audio.
 */
export function triggerBackgroundMusicUnlock(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BGM_UNLOCK_EVENT));
}
