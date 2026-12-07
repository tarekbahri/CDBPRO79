import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKGROUND_MUSIC_SRC,
  BACKGROUND_MUSIC_VOLUME,
  clampBackgroundVolume,
  loadBgmMutedPreference,
  resolveBackgroundMusicUiState,
  saveBgmMutedPreference,
  shouldAutoStartBackgroundMusic,
} from './backgroundMusic';

test('background music constants point directly to /music.mp3 at 0.4 volume', () => {
  assert.equal(BACKGROUND_MUSIC_SRC, '/music.mp3');
  assert.equal(BACKGROUND_MUSIC_VOLUME, 0.4);
});

test('shouldAutoStartBackgroundMusic respects mute, playing, and toggle button clicks', () => {
  assert.equal(
    shouldAutoStartBackgroundMusic({
      isMuted: false,
      isPlaying: false,
      isTargetInsideToggle: false,
    }),
    true
  );
  assert.equal(
    shouldAutoStartBackgroundMusic({
      isMuted: true,
      isPlaying: false,
      isTargetInsideToggle: false,
    }),
    false
  );
  assert.equal(
    shouldAutoStartBackgroundMusic({
      isMuted: false,
      isPlaying: true,
      isTargetInsideToggle: false,
    }),
    false
  );
  assert.equal(
    shouldAutoStartBackgroundMusic({
      isMuted: false,
      isPlaying: false,
      isTargetInsideToggle: true,
    }),
    false
  );
});

test('resolveBackgroundMusicUiState returns muted > playing > idle priority', () => {
  assert.equal(resolveBackgroundMusicUiState({ isMuted: true, isPlaying: true }), 'muted');
  assert.equal(resolveBackgroundMusicUiState({ isMuted: true, isPlaying: false }), 'muted');
  assert.equal(resolveBackgroundMusicUiState({ isMuted: false, isPlaying: true }), 'playing');
  assert.equal(resolveBackgroundMusicUiState({ isMuted: false, isPlaying: false }), 'idle');
});

test('clampBackgroundVolume guards invalid values and bounds 0..1', () => {
  assert.equal(clampBackgroundVolume(0.4), 0.4);
  assert.equal(clampBackgroundVolume(-0.2), 0);
  assert.equal(clampBackgroundVolume(2.5), 1);
  assert.equal(clampBackgroundVolume(Number.NaN), 0.4);
});

test('mute preference saves and loads safely with mock storage', () => {
  const map = new Map<string, string>();
  const store = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  assert.equal(loadBgmMutedPreference(store), false);
  saveBgmMutedPreference(true, store);
  assert.equal(loadBgmMutedPreference(store), true);
  saveBgmMutedPreference(false, store);
  assert.equal(loadBgmMutedPreference(store), false);
});
