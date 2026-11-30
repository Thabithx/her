import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { BackgroundMusicState } from '../../hooks/useBackgroundMusic';

interface MusicToggleProps {
  music: BackgroundMusicState;
}

export const MusicToggle: React.FC<MusicToggleProps> = ({ music }) => {
  const isActuallyAudible = music.isPlaying && !music.isMuted;
  const ariaLabel = isActuallyAudible ? 'Pause music' : 'Unmute & Play music';

  return (
    <>
      {/* Hidden YouTube IFrame host: 2x2px visible to WebKit so mobile browsers never force-mute */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          width: 2,
          height: 2,
          opacity: 0.15,
          pointerEvents: 'none',
          overflow: 'hidden',
          zIndex: 2,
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
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
            }}
          >
            {music.blockedByAutoplay && !isActuallyAudible && (
              <motion.button
                type="button"
                onClick={music.togglePlay}
                initial={{ opacity: 0, x: 6 }}
                animate={{ opacity: [0.75, 1, 0.75], x: 0 }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  background: 'rgba(68, 14, 36, 0.56)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 195, 215, 0.45)',
                  borderRadius: '999px',
                  padding: '0.32rem 0.78rem',
                  color: '#fff6f0',
                  fontFamily: 'var(--font-optima)',
                  fontSize: '0.76rem',
                  letterSpacing: '0.09em',
                  cursor: 'pointer',
                }}
              >
                Tap For Sound
              </motion.button>
            )}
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
                border: isActuallyAudible
                  ? '1px solid rgba(255, 232, 240, 0.34)'
                  : '1px solid rgba(255, 180, 205, 0.65)',
                background: isActuallyAudible
                  ? 'rgba(68, 14, 36, 0.42)'
                  : 'rgba(92, 18, 48, 0.65)',
                boxShadow: isActuallyAudible
                  ? 'none'
                  : '0 0 12px rgba(255, 160, 195, 0.45)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                color: '#fff6f0',
                cursor: 'pointer',
                transition: 'transform 0.2s ease, background-color 0.25s ease, border-color 0.25s ease',
              }}
            >
              {isActuallyAudible ? (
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
                    opacity="0.65"
                  />
                  <circle cx="6" cy="18" r="3" stroke="currentColor" strokeWidth="1.75" opacity="0.65" />
                  <circle cx="18" cy="16" r="3" stroke="currentColor" strokeWidth="1.75" opacity="0.65" />
                  <line
                    x1="3"
                    y1="3"
                    x2="21"
                    y2="21"
                    stroke="#ff8fb3"
                    strokeWidth="2"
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
