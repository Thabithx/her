import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ExperienceProvider, useExperience } from './state/ExperienceContext';
import { useEyeTracking } from './hooks/useEyeTracking';
import { useBackgroundMusic } from './hooks/useBackgroundMusic';
import { ExperienceCanvas } from './components/scene/ExperienceCanvas';
import { EyeTrackingStage } from './components/overlay/EyeTrackingStage';
import { HeartPromptOverlay } from './components/overlay/HeartPromptOverlay';
import { RomanticMessagesOverlay } from './components/overlay/RomanticMessagesOverlay';
import { MusicToggle } from './components/overlay/MusicToggle';
import { MEMORY_PHOTOS } from './data/memories';

const RomanticExperience: React.FC = () => {
  const {
    stage,
    focusedPhotoId,
    setFocusedPhotoId,
    beginEyeClosing,
    cancelEyeClosing,
    completeEyeClosing,
    triggerEyesOpened,
    popHeart,
  } = useExperience();

  const videoRef = useRef<HTMLVideoElement>(null);
  const [fallbackProgress, setFallbackProgress] = useState(0);

  const eyeState = useEyeTracking({
    stage,
    videoRef,
    onEyeClosingStart: beginEyeClosing,
    onEyeClosingCancel: cancelEyeClosing,
    onEyeClosingComplete: completeEyeClosing,
    onEyesReopened: triggerEyesOpened,
  });

  const eyeReady = eyeState.status !== 'initializing';
  const music = useBackgroundMusic(stage, eyeReady);

  const activeCloseProgress =
    eyeState.status === 'fallback' ? fallbackProgress : eyeState.closeProgress;

  const handlePopHeart = useCallback(() => {
    music.unmuteAndPlay();
    popHeart();
  }, [music, popHeart]);

  const focusedPhoto = useMemo(
    () => MEMORY_PHOTOS.find((p) => p.id === focusedPhotoId) ?? null,
    [focusedPhotoId],
  );

  return (
    <main className="experience-shell">
      <ExperienceCanvas
        stage={stage}
        closeProgress={activeCloseProgress}
        preloadAssets={eyeReady}
        focusedPhotoId={focusedPhotoId}
        onSetFocusedPhotoId={setFocusedPhotoId}
        onPopHeart={handlePopHeart}
      />

      <div className="hud-layer">
        <MusicToggle music={music} />

        <EyeTrackingStage
          stage={stage}
          eyeState={eyeState}
          videoRef={videoRef}
          onFallbackCloseStart={beginEyeClosing}
          onFallbackCloseCancel={cancelEyeClosing}
          onFallbackCloseComplete={completeEyeClosing}
          onFallbackReopen={triggerEyesOpened}
          onFallbackProgress={setFallbackProgress}
        />

        <HeartPromptOverlay
          visible={stage === 'central_heart'}
          onPop={handlePopHeart}
        />

        <RomanticMessagesOverlay
          visible={stage === 'photo_reveal'}
          dimmed={focusedPhotoId !== null}
        />

        {/* Subtle photo caption only when a user taps a photo card to inspect it */}
        <AnimatePresence>
          {focusedPhoto && (
            <motion.div
              key={focusedPhoto.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.35 }}
              style={{
                position: 'fixed',
                bottom: 'max(2rem, env(safe-area-inset-bottom))',
                left: '50%',
                transform: 'translateX(-50%)',
                textAlign: 'center',
                pointerEvents: 'none',
              }}
            >
              <p
                className="romantic-quote-text"
                style={{ fontSize: 'clamp(1.05rem, 0.95rem + 0.6vw, 1.4rem)' }}
              >
                {focusedPhoto.caption}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ExperienceProvider>
        <RomanticExperience />
      </ExperienceProvider>
    </MotionConfig>
  );
}

export default App;
