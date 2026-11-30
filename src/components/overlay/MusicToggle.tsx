import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { BackgroundMusicState } from '../../hooks/useBackgroundMusic';

interface MusicToggleProps {
  music: BackgroundMusicState;
}

export const MusicToggle: React.FC<MusicToggleProps> = ({ music }) => {
  const ariaLabel = music.blockedByAutoplay
    ? 'Play music'
    : music.isPlaying
      ? 'Pause music'
      : 'Play music';

  return (
    <>
      {/* Hidden YouTube IFrame host (kept at 240x135 off-corner so browsers allow continuous audio) */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: 240,
          height: 135,
          opacity: 0.001,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: -1,
        }}
      >
        <div id={music.playerContainerId} />
      </div>

      <AnimatePresence>
        {music.visible && (
          <motion.div
            key="music-toggle"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              top: 'max(1.15rem, env(safe-area-inset-top))',
              right: 'max(1.25rem, env(safe-area-inset-right))',
              zIndex: 10,
              pointerEvents: 'auto',
            }}
          >
            <button
              type="button"
              onClick={music.togglePlay}
              aria-label={ariaLabel}
              style={{
                width: 38,
                height: 38,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%',
                border: '1px solid rgba(255, 232, 240, 0.34)',
                background: 'rgba(68, 14, 36, 0.42)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                color: '#fff6f0',
                cursor: 'pointer',
                transition: 'transform 0.2s ease, background-color 0.25s ease',
              }}
            >
              {music.isPlaying ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M9 18V5l12-2v13"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="6" cy="18" r="3" stroke="currentColor" strokeWidth="1.75" />
                  <circle cx="18" cy="16" r="3" stroke="currentColor" strokeWidth="1.75" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M9 18V5l12-2v13"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.55"
                  />
                  <circle cx="6" cy="18" r="3" stroke="currentColor" strokeWidth="1.75" opacity="0.55" />
                  <circle cx="18" cy="16" r="3" stroke="currentColor" strokeWidth="1.75" opacity="0.55" />
                  <line
                    x1="3"
                    y1="3"
                    x2="21"
                    y2="21"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
