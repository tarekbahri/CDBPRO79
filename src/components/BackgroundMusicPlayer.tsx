import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  BACKGROUND_MUSIC_SRC,
  BACKGROUND_MUSIC_VOLUME,
  BGM_UNLOCK_EVENT,
  loadBgmMutedPreference,
  resolveBackgroundMusicUiState,
  saveBgmMutedPreference,
  shouldAutoStartBackgroundMusic,
} from '../audio/backgroundMusic';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import { getAppTheme, type AppThemeId } from '../theme/appTheme';

interface BackgroundMusicPlayerProps {
  appTheme: AppThemeId;
}

const BGM_LABELS: Record<
  AppLanguage,
  {
    play: string;
    mute: string;
    unmute: string;
    missingTitle: string;
  }
> = {
  en: {
    play: 'Play background music',
    mute: 'Mute background music',
    unmute: 'Unmute background music',
    missingTitle: 'Add music.mp3 to public/ folder to enable background music',
  },
  ar: {
    play: 'تشغيل موسيقى الخلفية',
    mute: 'كتم موسيقى الخلفية',
    unmute: 'إلغاء كتم موسيقى الخلفية',
    missingTitle: 'أضف ملف music.mp3 داخل مجلد public لتشغيل موسيقى الخلفية',
  },
  fr: {
    play: 'Lancer la musique de fond',
    mute: 'Couper la musique de fond',
    unmute: 'Réactiver la musique de fond',
    missingTitle: 'Ajoutez music.mp3 dans le dossier public pour activer la musique',
  },
  de: {
    play: 'Hintergrundmusik abspielen',
    mute: 'Hintergrundmusik stummschalten',
    unmute: 'Hintergrundmusik aktivieren',
    missingTitle: 'Füge music.mp3 in den Ordner public ein, um Musik zu aktivieren',
  },
};

export const BackgroundMusicPlayer: React.FC<BackgroundMusicPlayerProps> = ({ appTheme }) => {
  const { language } = useI18n();
  const labels = BGM_LABELS[language] ?? BGM_LABELS.en;
  const theme = getAppTheme(appTheme);
  const isLight = theme.isLight;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const [isMuted, setIsMuted] = useState<boolean>(() => loadBgmMutedPreference());
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [sourceUnavailable, setSourceUnavailable] = useState<boolean>(false);

  const isMutedRef = useRef<boolean>(isMuted);
  const isPlayingRef = useRef<boolean>(isPlaying);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Configure initial volume (0.4) and mute flag on mount
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = BACKGROUND_MUSIC_VOLUME;
    audio.muted = isMutedRef.current;
    audio.loop = true;

    const handlePlay = () => {
      setSourceUnavailable(false);
      setIsPlaying(true);
    };
    const handlePause = () => {
      setIsPlaying(false);
    };
    const handleCanPlay = () => {
      setSourceUnavailable(false);
    };
    const handleError = () => {
      setIsPlaying(false);
      setSourceUnavailable(true);
    };

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('canplay', handleCanPlay);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('canplay', handleCanPlay);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  const attemptStartPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || isMutedRef.current) return;

    audio.volume = BACKGROUND_MUSIC_VOLUME;
    audio.muted = false;
    audio.loop = true;

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setSourceUnavailable(false);
            setIsPlaying(true);
          })
          .catch((err: unknown) => {
            setIsPlaying(false);
            const name = err instanceof Error ? err.name : '';
            if (name === 'NotSupportedError') {
              setSourceUnavailable(true);
            }
          });
      }
    } catch {
      setIsPlaying(false);
    }
  }, []);

  // Start music automatically on first user gesture anywhere on the page,
  // or when Sign Up / Log In is submitted via triggerBackgroundMusicUnlock().
  useEffect(() => {
    const handleFirstGesture = (event: Event) => {
      const target = event.target as Node | null;
      const insideToggle = Boolean(target && buttonRef.current?.contains(target));
      if (
        !shouldAutoStartBackgroundMusic({
          isMuted: isMutedRef.current,
          isPlaying: isPlayingRef.current,
          isTargetInsideToggle: insideToggle,
        })
      ) {
        return;
      }
      attemptStartPlayback();
    };

    const handleUnlockEvent = () => {
      if (
        !shouldAutoStartBackgroundMusic({
          isMuted: isMutedRef.current,
          isPlaying: isPlayingRef.current,
          isTargetInsideToggle: false,
        })
      ) {
        return;
      }
      attemptStartPlayback();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener(BGM_UNLOCK_EVENT, handleUnlockEvent);

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('click', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
      window.removeEventListener(BGM_UNLOCK_EVENT, handleUnlockEvent);
    };
  }, [attemptStartPlayback]);

  const handleToggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlayingRef.current && !isMutedRef.current) {
      // Currently playing -> mute & pause
      isMutedRef.current = true;
      setIsMuted(true);
      saveBgmMutedPreference(true);
      audio.muted = true;
      audio.pause();
      setIsPlaying(false);
      return;
    }

    // Muted or idle -> unmute & play at 0.4 volume
    isMutedRef.current = false;
    setIsMuted(false);
    saveBgmMutedPreference(false);
    audio.muted = false;
    audio.volume = BACKGROUND_MUSIC_VOLUME;
    audio.loop = true;

    if (audio.error) {
      audio.load();
    }
    attemptStartPlayback();
  }, [attemptStartPlayback]);

  const uiState = resolveBackgroundMusicUiState({ isMuted, isPlaying });
  const isActivePlaying = uiState === 'playing';
  const ariaLabel = isActivePlaying
    ? labels.mute
    : uiState === 'muted'
    ? labels.unmute
    : labels.play;
  const titleText = sourceUnavailable ? `${ariaLabel} — ${labels.missingTitle}` : ariaLabel;

  return (
    <>
      <audio
        ref={audioRef}
        src={BACKGROUND_MUSIC_SRC}
        loop
        preload="auto"
        playsInline
        aria-hidden="true"
        data-testid="bgm-audio"
      />

      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        data-testid="bgm-toggle-btn"
        data-state={uiState}
        aria-label={ariaLabel}
        aria-pressed={isActivePlaying}
        title={titleText}
        className={`fixed z-50 w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
          isLight
            ? 'text-slate-800 hover:text-slate-950'
            : 'text-slate-200 hover:text-white'
        }`}
        style={{
          bottom: 'max(1rem, env(safe-area-inset-bottom, 0px))',
          right: 'max(1rem, env(safe-area-inset-right, 0px))',
          backgroundColor: isLight
            ? 'rgba(255, 255, 255, 0.9)'
            : 'rgba(10, 15, 24, 0.86)',
          borderColor: isActivePlaying
            ? theme.accentHex
            : isLight
            ? 'rgba(15, 23, 42, 0.16)'
            : 'rgba(255, 255, 255, 0.16)',
          boxShadow: isActivePlaying
            ? `0 6px 22px rgba(0, 0, 0, 0.38), 0 0 0 1px ${theme.accentHex}45`
            : '0 6px 20px rgba(0, 0, 0, 0.32)',
        }}
      >
        {isActivePlaying ? (
          <span
            aria-hidden="true"
            className="flex items-end justify-center gap-[3px] h-4 w-5"
          >
            <span
              className="w-[3px] h-full rounded-full origin-bottom cdbpro-eq-bar cdbpro-eq-bar-1"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span
              className="w-[3px] h-full rounded-full origin-bottom cdbpro-eq-bar cdbpro-eq-bar-2"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span
              className="w-[3px] h-full rounded-full origin-bottom cdbpro-eq-bar cdbpro-eq-bar-3"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span
              className="w-[3px] h-full rounded-full origin-bottom cdbpro-eq-bar cdbpro-eq-bar-4"
              style={{ backgroundColor: theme.accentHex }}
            />
          </span>
        ) : uiState === 'muted' ? (
          <VolumeX className="w-4.5 h-4.5 opacity-75 shrink-0" aria-hidden="true" />
        ) : (
          <Volume2
            className="w-4.5 h-4.5 shrink-0"
            style={{ color: theme.accentHex }}
            aria-hidden="true"
          />
        )}
      </button>
    </>
  );
};
