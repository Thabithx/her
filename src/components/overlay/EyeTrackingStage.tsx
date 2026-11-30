import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { EyeTrackingState, SceneStage } from '../../types/experience';
import { unlockChimeAudio } from '../../utils/chimeSound';

interface EyeTrackingStageProps {
  stage: SceneStage;
  eyeState: EyeTrackingState;
  videoRef: React.RefObject<HTMLVideoElement>;
  onFallbackCloseStart: () => void;
  onFallbackCloseCancel: () => void;
  onFallbackCloseComplete: () => void;
  onFallbackReopen: () => void;
  onFallbackProgress: (p: number) => void;
}

const FALLBACK_HOLD_MS = 2000;

export const EyeTrackingStage: React.FC<EyeTrackingStageProps> = ({
  stage,
  eyeState,
  videoRef,
  onFallbackCloseStart,
  onFallbackCloseCancel,
  onFallbackCloseComplete,
  onFallbackReopen,
  onFallbackProgress,
}) => {
  const isEyeStage =
    stage === 'eye_instruction' ||
    stage === 'eye_closing' ||
    stage === 'eye_opening';

  const isFallback = eyeState.status === 'fallback';
  const [holding, setHolding] = useState(false);
  const [fallbackProgress, setFallbackProgress] = useState(0);
  const completedHoldRef = useRef(false);
  const reopenedHoldRef = useRef(false);
  const fallbackAccumRef = useRef(0);
  const stageRef = useRef(stage);
  stageRef.current = stage;

  // Warm up chime AudioContext and mobile audio engine on any touch or key gesture during the eye stage
  useEffect(() => {
    if (!isEyeStage) return undefined;
    const warm = () => unlockChimeAudio();
    const events = ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, warm, { capture: true, passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, warm, true));
    };
  }, [isEyeStage]);

  // Fallback hold-to-close / release-to-open timer when webcam is unavailable
  useEffect(() => {
    if (!isFallback || !isEyeStage) {
      return undefined;
    }

    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const curStage = stageRef.current;

      if (holding && (curStage === 'eye_instruction' || curStage === 'eye_closing')) {
        fallbackAccumRef.current = Math.min(
          FALLBACK_HOLD_MS,
          fallbackAccumRef.current + dt,
        );
        const p = fallbackAccumRef.current / FALLBACK_HOLD_MS;
        setFallbackProgress(p);
        onFallbackProgress(p);
        if (fallbackAccumRef.current > 80 && curStage === 'eye_instruction') {
          onFallbackCloseStart();
        }
        if (fallbackAccumRef.current >= FALLBACK_HOLD_MS && !completedHoldRef.current) {
          completedHoldRef.current = true;
          onFallbackCloseComplete();
        }
      } else if (!holding && curStage === 'eye_closing') {
        fallbackAccumRef.current = Math.max(0, fallbackAccumRef.current - dt * 2.5);
        const p = fallbackAccumRef.current / FALLBACK_HOLD_MS;
        setFallbackProgress(p);
        onFallbackProgress(p);
        if (fallbackAccumRef.current === 0) {
          onFallbackCloseCancel();
        }
      }

      if (holding || fallbackAccumRef.current > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    if (holding || fallbackAccumRef.current > 0) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    holding,
    isFallback,
    isEyeStage,
    onFallbackCloseStart,
    onFallbackCloseCancel,
    onFallbackCloseComplete,
    onFallbackProgress,
  ]);

  // Keyboard Spacebar support for fallback mode
  useEffect(() => {
    if (!isFallback || !isEyeStage) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setHolding(true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setHolding(false);
        if (stage === 'eye_opening' && !reopenedHoldRef.current) {
          reopenedHoldRef.current = true;
          onFallbackReopen();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isFallback, isEyeStage, stage, onFallbackReopen]);

  // Ensure pointer release is caught even if cursor/finger moves off target
  useEffect(() => {
    if (!isFallback || !holding) return undefined;
    const handleGlobalUp = () => {
      setHolding(false);
      if (stage === 'eye_opening' && !reopenedHoldRef.current) {
        reopenedHoldRef.current = true;
        onFallbackReopen();
      }
    };
    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
    };
  }, [isFallback, holding, stage, onFallbackReopen]);

  const progress = isFallback ? fallbackProgress : eyeState.closeProgress;
  const ringCircumference = 2 * Math.PI * 56;
  const strokeDashoffset = ringCircumference * (1 - Math.min(1, Math.max(0, progress)));

  const headline =
    stage === 'eye_opening'
      ? 'Now... Open Your Eyes'
      : eyeState.status === 'initializing'
        ? 'Preparing Your Surprise...'
        : 'Close Your Eyes For A Few Seconds...';

  const subtext = (() => {
    if (stage === 'eye_opening') {
      return isFallback
        ? 'Release To Reveal Your Surprise'
        : 'Open Your Eyes Whenever You Are Ready';
    }
    if (eyeState.status === 'initializing') {
      return eyeState.statusMessage ?? 'Preparing Camera...';
    }
    if (isFallback) {
      return (
        eyeState.statusMessage ??
        'Press And Hold Anywhere (Or Space) For 2 Seconds'
      );
    }
    if (!eyeState.faceDetected) {
      return null;
    }
    if (eyeState.eyesClosed) {
      return 'Keep Them Closed...';
    }
    return 'Just Relax And Close Both Eyes';
  })();

  return (
    <>
      {/* Hidden video feed for MediaPipe real-time eye tracking */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        aria-hidden="true"
        style={{
          position: 'fixed',
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: 'none',
        }}
      />

      <AnimatePresence>
        {isEyeStage && (
          <motion.div
            key="eye-stage-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.9, ease: 'easeOut' } }}
            onPointerDown={() => {
              if (isFallback) {
                setHolding(true);
              }
            }}
            onPointerUp={() => {
              if (isFallback) {
                setHolding(false);
                if (stage === 'eye_opening' && !reopenedHoldRef.current) {
                  reopenedHoldRef.current = true;
                  onFallbackReopen();
                }
              }
            }}
            onPointerCancel={() => {
              if (isFallback) {
                setHolding(false);
              }
            }}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2rem',
              textAlign: 'center',
              pointerEvents: isFallback ? 'auto' : 'none',
              cursor: isFallback ? 'pointer' : 'default',
            }}
          >
            {/* Delicate glowing progress aura ring */}
            <motion.div
              animate={{
                scale:
                  stage === 'eye_opening'
                    ? [1, 1.08, 1]
                    : eyeState.eyesClosed || holding
                      ? 1.04
                      : 1,
              }}
              transition={{ duration: 1.6, repeat: stage === 'eye_opening' ? Infinity : 0 }}
              style={{
                position: 'relative',
                width: 132,
                height: 132,
                marginBottom: '2.2rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width="132"
                height="132"
                viewBox="0 0 132 132"
                style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}
              >
                <defs>
                  <linearGradient id="roseGoldRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ff9ebb" />
                    <stop offset="55%" stopColor="#ffd4a3" />
                    <stop offset="100%" stopColor="#ff6b9d" />
                  </linearGradient>
                </defs>
                <circle
                  cx="66"
                  cy="66"
                  r="56"
                  fill="none"
                  stroke="rgba(255, 210, 224, 0.16)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="66"
                  cy="66"
                  r="56"
                  fill="none"
                  stroke="url(#roseGoldRing)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={stage === 'eye_opening' ? 0 : strokeDashoffset}
                  style={{
                    transition: 'stroke-dashoffset 90ms linear',
                    filter: 'drop-shadow(0 0 10px rgba(255, 180, 195, 0.65))',
                  }}
                />
              </svg>

              {/* Minimal animated eye silhouette inside the halo */}
              <svg
                width="46"
                height="28"
                viewBox="0 0 46 28"
                style={{ position: 'absolute' }}
                aria-hidden="true"
              >
                {stage === 'eye_opening' ? (
                  <motion.path
                    d="M4 14 Q23 2 42 14 Q23 26 4 14 Z"
                    fill="none"
                    stroke="#ffe5d9"
                    strokeWidth="1.7"
                    initial={{ opacity: 0.4 }}
                    animate={{ opacity: [0.55, 1, 0.55] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  />
                ) : eyeState.eyesClosed || holding ? (
                  <path
                    d="M5 14 Q23 23 41 14"
                    fill="none"
                    stroke="#ffd4a3"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <path
                      d="M5 14 Q23 3 41 14 Q23 25 5 14 Z"
                      fill="none"
                      stroke="rgba(255, 228, 224, 0.78)"
                      strokeWidth="1.5"
                    />
                    <circle cx="23" cy="14" r="4" fill="rgba(255, 210, 220, 0.85)" />
                  </>
                )}
              </svg>
            </motion.div>

            {/* Main poetic prompt */}
            <AnimatePresence mode="wait">
              <motion.h1
                key={headline}
                className="romantic-headline romantic-headline-lg"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                style={{
                  maxWidth: '22ch',
                  color: stage === 'eye_opening' ? '#ffe6cf' : '#fff6f0',
                }}
              >
                {headline}
              </motion.h1>
            </AnimatePresence>

            {/* Subtle guidance line */}
            {subtext && (
              <motion.p
                className="subtle-caption"
                animate={{ opacity: [0.6, 0.92, 0.6] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  marginTop: '1.35rem',
                  maxWidth: '42ch',
                  lineHeight: 1.6,
                }}
              >
                {subtext}
              </motion.p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
