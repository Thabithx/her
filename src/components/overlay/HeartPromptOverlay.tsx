import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface HeartPromptOverlayProps {
  visible: boolean;
  onPop: () => void;
}

export const HeartPromptOverlay: React.FC<HeartPromptOverlayProps> = ({
  visible,
  onPop,
}) => {
  return (
    <AnimatePresence>
      {visible && (
        <>
          {/* Direct touch hit-area over the heart so tapping the heart on mobile is 100% native DOM event */}
          <button
            type="button"
            onClick={onPop}
            aria-label="Pop the heart"
            style={{
              position: 'absolute',
              top: '46%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 'min(65vw, 240px)',
              height: 'min(65vw, 240px)',
              borderRadius: '50%',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              pointerEvents: 'auto',
              WebkitTapHighlightColor: 'transparent',
              zIndex: 5,
            }}
          />

          <motion.div
            key="tap-to-pop"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.08, transition: { duration: 0.3 } }}
            transition={{ delay: 0.55, duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '63.5%',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 6,
              pointerEvents: 'none',
            }}
          >
            <motion.button
              type="button"
              onClick={onPop}
              animate={{ opacity: [0.88, 1, 0.88] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                background: 'transparent',
                border: 'none',
                padding: '0.45rem 1.1rem',
                cursor: 'pointer',
                pointerEvents: 'auto',
                color: '#fff9fb',
                fontFamily: 'var(--font-optima)',
                fontWeight: 300,
                fontSize: 'clamp(0.84rem, 0.76rem + 0.34vw, 1.04rem)',
                letterSpacing: '0.14em',
                textAlign: 'center',
                WebkitTextStroke: '0.45px rgba(58, 8, 28, 0.78)',
                textShadow:
                  '0 1px 2px rgba(48, 6, 22, 0.88), 0 -1px 2px rgba(48, 6, 22, 0.65), 1px 0 2px rgba(48, 6, 22, 0.65), -1px 0 2px rgba(48, 6, 22, 0.65), 0 0 14px rgba(255, 228, 240, 0.95), 0 0 28px rgba(255, 160, 198, 0.85)',
              }}
            >
              Tap To Pop
            </motion.button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
