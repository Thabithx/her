import { useCallback, useEffect, useRef, useState } from 'react';
import type { SceneStage } from '../types/experience';
import { unlockChimeAudio } from '../utils/chimeSound';

const YOUTUBE_VIDEO_ID = 'CXkjMNHOBQI';
const TARGET_VOLUME = 100; // 0..100 volume (mobile uses hardware volume, desktop uses this)

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (vol: number) => void;
  getVolume: () => number;
  getPlayerState: () => number;
  unMute: () => void;
  mute: () => void;
  isMuted: () => boolean;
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
    _ytApiPromise?: Promise<YTNamespace>;
  }
}

export interface BackgroundMusicState {
  visible: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  blockedByAutoplay: boolean;
  togglePlay: () => void;
  unmuteAndPlay: () => void;
  playerContainerId: string;
}

const YT_CONTAINER_ID = 'yt-background-player';

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (!window._ytApiPromise) {
    window._ytApiPromise = new Promise((resolve, reject) => {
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
  return window._ytApiPromise;
}

// ── Mobile Web Audio & Media Unlock ──────────────────────────────────────────
let audioUnlocked = false;

function doUnlock() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  unlockChimeAudio();
}

if (typeof window !== 'undefined') {
  const unlockEvents = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'] as const;
  const handler = () => {
    doUnlock();
    unlockEvents.forEach((e) => window.removeEventListener(e, handler, true));
  };
  unlockEvents.forEach((e) => window.addEventListener(e, handler, { passive: true, capture: true }));
}

export function notifyAudioUnlocked() {
  doUnlock();
}
// ─────────────────────────────────────────────────────────────────────────────

export function useBackgroundMusic(
  stage: SceneStage,
  readyToPreload = true,
): BackgroundMusicState {
  const playerRef = useRef<YTPlayer | null>(null);
  const playerReadyRef = useRef(false);
  const wantPlayRef = useRef(false);
  const userPausedRef = useRef(false);
  const primedRef = useRef(false);
  const mutedFallbackRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [blockedByAutoplay, setBlockedByAutoplay] = useState(false);

  const shouldBeActive =
    stage === 'flower_explosion' ||
    stage === 'central_heart' ||
    stage === 'heart_pop' ||
    stage === 'photo_reveal';

  const unmuteAndPlay = useCallback(() => {
    doUnlock();
    userPausedRef.current = false;
    mutedFallbackRef.current = false;
    const player = playerRef.current;
    if (!player) return;

    try {
      player.unMute();
      player.setVolume(TARGET_VOLUME);
      player.playVideo();
      setIsPlaying(true);
      setIsMuted(false);
      setBlockedByAutoplay(false);
    } catch {
      // ignore
    }
  }, []);

  const startPlayback = useCallback(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) return;

    mutedFallbackRef.current = false;
    try {
      player.unMute();
      player.setVolume(TARGET_VOLUME);
      player.playVideo();
    } catch {
      setBlockedByAutoplay(true);
      setIsPlaying(false);
      return;
    }

    // Check playback status shortly after
    window.setTimeout(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const st = p.getPlayerState();
        const muted = p.isMuted();
        setIsMuted(muted);
        if (st !== 1 && st !== 3 && !userPausedRef.current) {
          // Autoplay blocked by Safari/mobile browser — pre-start muted so stream
          // buffers and any tap anywhere unmutes instantly.
          mutedFallbackRef.current = true;
          setBlockedByAutoplay(true);
          setIsPlaying(false);
          try {
            p.mute();
            p.playVideo();
          } catch {
            // ignore
          }
        } else if (!muted) {
          setIsPlaying(true);
          setBlockedByAutoplay(false);
        }
      } catch {
        // ignore
      }
    }, 650);
  }, []);

  const canPreload = readyToPreload || shouldBeActive;

  // Load YouTube IFrame Player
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
            playsinline: 1, // Crucial for iOS inline playback without fullscreen
            rel: 0,
            enablejsapi: 1,
            origin: typeof window !== 'undefined' ? window.location.origin : '',
          },
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              playerReadyRef.current = true;
              try {
                target.unMute();
                target.setVolume(TARGET_VOLUME);
              } catch {
                // ignore
              }
              if (wantPlayRef.current && !userPausedRef.current) {
                startPlayback();
              }
            },
            onStateChange: ({ target, data }) => {
              if (cancelled) return;
              if (data === YT.PlayerState.PLAYING) {
                if (mutedFallbackRef.current) {
                  // Playing muted while waiting for a user tap to unmute on Safari
                  return;
                }
                if (!wantPlayRef.current) {
                  // Still in priming phase before reveal
                  return;
                }
                try {
                  const muted = target.isMuted();
                  setIsMuted(muted);
                } catch {
                  // ignore
                }
                setIsPlaying(true);
                setBlockedByAutoplay(false);
              } else if (data === YT.PlayerState.PAUSED) {
                if (wantPlayRef.current) {
                  setIsPlaying(false);
                }
              } else if (data === YT.PlayerState.ENDED) {
                if (wantPlayRef.current && !userPausedRef.current) {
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
  }, [canPreload, startPlayback]);

  // Begin playback once upon entering flower_explosion
  useEffect(() => {
    if (!shouldBeActive || wantPlayRef.current) return;
    wantPlayRef.current = true;
    if (playerReadyRef.current && !userPausedRef.current) {
      startPlayback();
    }
  }, [shouldBeActive, startPlayback]);

  // Periodic check when active to ensure mute state remains up-to-date
  useEffect(() => {
    if (!shouldBeActive) return undefined;
    const interval = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !playerReadyRef.current) return;
      try {
        const muted = p.isMuted();
        setIsMuted(muted);
        const st = p.getPlayerState();
        if (st === 1 && !isPlaying) {
          setIsPlaying(true);
        }
      } catch {
        // ignore
      }
    }, 1500);

    return () => window.clearInterval(interval);
  }, [shouldBeActive, isPlaying]);

  // Prime YouTube player on any user tap during the eye stage so Safari allows unmuted autoplay later
  useEffect(() => {
    if (shouldBeActive) return undefined;

    const prime = () => {
      doUnlock();
      const p = playerRef.current;
      if (p && playerReadyRef.current && !primedRef.current && !wantPlayRef.current) {
        primedRef.current = true;
        try {
          p.mute();
          p.playVideo();
          window.setTimeout(() => {
            if (!wantPlayRef.current && playerRef.current) {
              try {
                playerRef.current.pauseVideo();
                playerRef.current.seekTo(0, true);
                playerRef.current.unMute();
              } catch {
                // ignore
              }
            }
          }, 160);
        } catch {
          // ignore
        }
      }
    };

    const events = ['pointerdown', 'touchstart', 'click', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, prime, { capture: true, passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, prime, true));
    };
  }, [shouldBeActive]);

  // Fallback unlock listener: on any user tap while active, ensure audio is unmuted & playing
  useEffect(() => {
    if (!shouldBeActive) return undefined;

    const unlock = () => {
      doUnlock();
      const p = playerRef.current;
      if (p && !userPausedRef.current && (blockedByAutoplay || mutedFallbackRef.current || !isPlaying)) {
        mutedFallbackRef.current = false;
        try {
          p.unMute();
          p.setVolume(TARGET_VOLUME);
          p.playVideo();
          setIsMuted(false);
          setIsPlaying(true);
          setBlockedByAutoplay(false);
        } catch {
          // ignore
        }
      }
    };

    const events = ['pointerdown', 'touchstart', 'click', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, unlock, true));
    };
  }, [shouldBeActive, blockedByAutoplay, isPlaying]);

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player || !playerReadyRef.current) {
      setBlockedByAutoplay(false);
      wantPlayRef.current = true;
      return;
    }

    // If currently muted or blocked, tapping toggle should UNMUTE and play!
    if (isMuted || blockedByAutoplay) {
      unmuteAndPlay();
      return;
    }

    if (isPlaying) {
      userPausedRef.current = true;
      try {
        player.pauseVideo();
      } catch {
        // ignore
      }
      setIsPlaying(false);
    } else {
      userPausedRef.current = false;
      unmuteAndPlay();
    }
  }, [isMuted, blockedByAutoplay, isPlaying, unmuteAndPlay]);

  return {
    visible: shouldBeActive,
    isPlaying,
    isMuted,
    blockedByAutoplay,
    togglePlay,
    unmuteAndPlay,
    playerContainerId: YT_CONTAINER_ID,
  };
}
