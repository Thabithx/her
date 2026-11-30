import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { SceneStage } from '../types/experience';
import { playEyeTriggerChime, playHeartPopSound } from '../utils/chimeSound';

interface ExperienceContextValue {
  stage: SceneStage;
  stageTimestamp: number;
  focusedPhotoId: string | null;
  setFocusedPhotoId: (id: string | null) => void;
  beginEyeClosing: () => void;
  cancelEyeClosing: () => void;
  completeEyeClosing: () => void;
  triggerEyesOpened: () => void;
  popHeart: () => void;
}

const ExperienceContext = createContext<ExperienceContextValue | null>(null);

export const ExperienceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stage, setStage] = useState<SceneStage>('eye_instruction');
  const [stageTimestamp, setStageTimestamp] = useState<number>(() => performance.now());
  const [focusedPhotoId, setFocusedPhotoId] = useState<string | null>(null);
  const stageRef = useRef<SceneStage>(stage);
  stageRef.current = stage;
  const completedOnceRef = useRef(false);
  const reopenedOnceRef = useRef(false);

  const transitionTo = useCallback((next: SceneStage) => {
    stageRef.current = next;
    setStage(next);
    setStageTimestamp(performance.now());
  }, []);

  const beginEyeClosing = useCallback(() => {
    if (stageRef.current === 'eye_instruction' && !completedOnceRef.current) {
      transitionTo('eye_closing');
    }
  }, [transitionTo]);

  const cancelEyeClosing = useCallback(() => {
    if (stageRef.current === 'eye_closing' && !completedOnceRef.current) {
      transitionTo('eye_instruction');
    }
  }, [transitionTo]);

  const completeEyeClosing = useCallback(() => {
    if (
      !completedOnceRef.current &&
      (stageRef.current === 'eye_instruction' || stageRef.current === 'eye_closing')
    ) {
      completedOnceRef.current = true;
      playEyeTriggerChime();
      transitionTo('eye_opening');
    }
  }, [transitionTo]);

  const triggerEyesOpened = useCallback(() => {
    if (!reopenedOnceRef.current && stageRef.current === 'eye_opening') {
      reopenedOnceRef.current = true;
      transitionTo('flower_explosion');
    }
  }, [transitionTo]);

  const popHeart = useCallback(() => {
    if (stageRef.current === 'central_heart') {
      playHeartPopSound();
      transitionTo('heart_pop');
    }
  }, [transitionTo]);

  useEffect(() => {
    if (stage === 'flower_explosion') {
      const timer = window.setTimeout(() => {
        transitionTo('central_heart');
      }, 2400);
      return () => window.clearTimeout(timer);
    }
    if (stage === 'heart_pop') {
      const timer = window.setTimeout(() => {
        transitionTo('photo_reveal');
      }, 700);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [stage, transitionTo]);

  return (
    <ExperienceContext.Provider
      value={{
        stage,
        stageTimestamp,
        focusedPhotoId,
        setFocusedPhotoId,
        beginEyeClosing,
        cancelEyeClosing,
        completeEyeClosing,
        triggerEyesOpened,
        popHeart,
      }}
    >
      {children}
    </ExperienceContext.Provider>
  );
};

export function useExperience(): ExperienceContextValue {
  const ctx = useContext(ExperienceContext);
  if (!ctx) {
    throw new Error('useExperience must be used inside ExperienceProvider');
  }
  return ctx;
}
