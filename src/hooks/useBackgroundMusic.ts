import { useCallback, useEffect, useRef, useState } from 'react';
import type { SceneStage } from '../types/experience';

const YOUTUBE_VIDEO_ID = 'CXkjMNHOBQI';
const TARGET_VOLUME = 68; // 0..100 comfortable YouTube player volume
const FADE_IN_MS = 2800;

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (vol: number) => void;
  getVolume: () => number;
  getPlayerState: () => number;
  unMute: () => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayer }) => void;
        onStateChange?: (event: { target: YTPlayer; data: number }) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayer;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface BackgroundMusicState {
  visible: boolean;
  isPlaying: boolean;
  blockedByAutoplay: boolean;
  togglePlay: () => void;
  playerContainerId: string;
}

const YT_CONTAINER_ID = 'yt-background-player';

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  return new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) {
      resolve(window.YT);
      return;
    }

    const existingReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      existingReady?.();
      if (window.YT && window.YT.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to expose YT.Player'));
      }
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(script);
    }
  });
}

export function useBackgroundMusic(
  stage: SceneStage,
  readyToPreload = true,
): BackgroundMusicState {
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const wantPlayRef = useRef(false);
  const userPausedRef = useRef(false);
  const hasFadedInRef = useRef(false);
  const fadeRafRef = useRef(0);
  const autoplayCheckTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [blockedByAutoplay, setBlockedByAutoplay] = useState(false);

  const shouldBeActive =
    stage === 'flower_explosion' ||
    stage === 'central_heart' ||
    stage === 'heart_pop' ||
    stage === 'photo_reveal';

  const fadeInVolume = useCallback((player: YTPlayer) => {
    if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
    try {
      player.unMute();
      player.setVolume(0);
    } catch {
      // ignore
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / FADE_IN_MS);
      const eased = 1 - Math.pow(1 - t, 2.2);
      try {
        player.setVolume(Math.round(TARGET_VOLUME * eased));
      } catch {
        return;
      }
      if (t < 1) {
        fadeRafRef.current = requestAnimationFrame(tick);
      }
    };
    fadeRafRef.current = requestAnimationFrame(tick);
  }, []);

  const startPlayback = useCallback(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) return;

    try {
      player.unMute();
      player.setVolume(0);
      player.playVideo();
    } catch {
      setBlockedByAutoplay(true);
      setIsPlaying(false);
      return;
    }

    // Verify shortly after whether browser allowed unmuted playback
    if (autoplayCheckTimerRef.current !== null) {
      window.clearTimeout(autoplayCheckTimerRef.current);
    }
    autoplayCheckTimerRef.current = window.setTimeout(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const st = p.getPlayerState();
        // 1 = PLAYING, 3 = BUFFERING
        if (st !== 1 && st !== 3 && !userPausedRef.current) {
          setBlockedByAutoplay(true);
          setIsPlaying(false);
        }
      } catch {
        // ignore
      }
    }, 1100);
  }, []);

  const canPreload = readyToPreload || shouldBeActive;

  // Preload YouTube IFrame Player once eye tracking is ready so it never slows startup
  useEffect(() => {
    if (!canPreload) return undefined;
    let cancelled = false;

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled) return;
        const container = document.getElementById(YT_CONTAINER_ID);
        if (!container) return;

        playerRef.current = new YT.Player(container, {
          width: 240,
          height: 135,
          videoId: YOUTUBE_VIDEO_ID,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            loop: 1,
            playlist: YOUTUBE_VIDEO_ID,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              playerReadyRef.current = true;
              if (wantPlayRef.current && !userPausedRef.current) {
                startPlayback();
              } else {
                try {
                  target.setVolume(0);
                } catch {
                  // ignore
                }
              }
            },
            onStateChange: ({ target, data }) => {
              if (cancelled) return;
              if (data === YT.PlayerState.PLAYING) {
                setIsPlaying(true);
                setBlockedByAutoplay(false);
                if (!hasFadedInRef.current) {
                  hasFadedInRef.current = true;
                  fadeInVolume(target);
                } else {
                  try {
                    target.unMute();
                    target.setVolume(TARGET_VOLUME);
                  } catch {
                    // ignore
                  }
                }
              } else if (data === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
              } else if (data === YT.PlayerState.ENDED) {
                if (!userPausedRef.current) {
                  target.playVideo();
                }
              }
            },
            onError: () => {
              if (!cancelled) {
                setBlockedByAutoplay(true);
                setIsPlaying(false);
              }
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setBlockedByAutoplay(true);
        }
      });

    return () => {
      cancelled = true;
      if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
      if (autoplayCheckTimerRef.current !== null) {
        window.clearTimeout(autoplayCheckTimerRef.current);
      }
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      playerReadyRef.current = false;
    };
  }, [canPreload, fadeInVolume, startPlayback]);

  // Begin playback once upon entering flower_explosion (never restart across scene transitions)
  useEffect(() => {
    if (!shouldBeActive || wantPlayRef.current) return;
    wantPlayRef.current = true;
    if (playerReadyRef.current && !userPausedRef.current) {
      startPlayback();
    }
  }, [shouldBeActive, startPlayback]);

  // Seamless unlock if browser blocked webcam-triggered autoplay
  useEffect(() => {
    if (!shouldBeActive || !blockedByAutoplay) return undefined;

    const unlock = () => {
      if (!userPausedRef.current && playerReadyRef.current) {
        startPlayback();
      }
    };

    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [shouldBeActive, blockedByAutoplay, startPlayback]);

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) {
      setBlockedByAutoplay(false);
      wantPlayRef.current = true;
      return;
    }

    if (isPlaying) {
      userPausedRef.current = true;
      if (fadeRafRef.current) cancelAnimationFrame(fadeRafRef.current);
      try {
        player.pauseVideo();
      } catch {
        // ignore
      }
      setIsPlaying(false);
      setBlockedByAutoplay(false);
    } else {
      userPausedRef.current = false;
      startPlayback();
    }
  }, [isPlaying, startPlayback]);

  return {
    visible: shouldBeActive,
    isPlaying,
    blockedByAutoplay,
    togglePlay,
    playerContainerId: YT_CONTAINER_ID,
  };
}
