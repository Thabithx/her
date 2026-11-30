import { useEffect, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { EyeTrackingState, SceneStage } from '../types/experience';
import { evaluateEyeClosure } from '../utils/eyeAspectRatio';

const REQUIRED_CLOSE_MS = 2000;
const MICRO_BLINK_TOLERANCE_MS = 120;
const CLOSURE_START_DEBOUNCE_MS = 180;
const REOPEN_CONFIRM_MS = 100;

const LOCAL_WASM_PATH = '/mediapipe/wasm';
const CDN_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

const LOCAL_MODEL_PATH = '/mediapipe/face_landmarker.task';
const CDN_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

interface UseEyeTrackingParams {
  stage: SceneStage;
  videoRef: React.RefObject<HTMLVideoElement>;
  onEyeClosingStart: () => void;
  onEyeClosingCancel: () => void;
  onEyeClosingComplete: () => void;
  onEyesReopened: () => void;
}

async function createFaceLandmarker(): Promise<FaceLandmarker> {
  // Try local WASM first (guarding against SPA HTML fallback responses), else official CDN
  let vision;
  try {
    const res = await fetch(`${LOCAL_WASM_PATH}/vision_wasm_internal.js`, {
      method: 'HEAD',
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && !contentType.includes('text/html')) {
      vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
    } else {
      vision = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
    }
  } catch {
    vision = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
  }

  let modelAssetPath = CDN_MODEL_PATH;
  try {
    const modelRes = await fetch(LOCAL_MODEL_PATH, { method: 'HEAD' });
    const contentType = modelRes.headers.get('content-type') ?? '';
    if (modelRes.ok && !contentType.includes('text/html')) {
      modelAssetPath = LOCAL_MODEL_PATH;
    }
  } catch {
    modelAssetPath = CDN_MODEL_PATH;
  }

  try {
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'GPU',
      },
      outputFaceBlendshapes: true,
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  } catch {
    // Fallback to CPU delegate if WebGL delegate isn't available for MediaPipe
    return await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath,
        delegate: 'CPU',
      },
      outputFaceBlendshapes: true,
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
  }
}

export function useEyeTracking({
  stage,
  videoRef,
  onEyeClosingStart,
  onEyeClosingCancel,
  onEyeClosingComplete,
  onEyesReopened,
}: UseEyeTrackingParams): EyeTrackingState {
  const [state, setState] = useState<EyeTrackingState>({
    status: 'initializing',
    statusMessage: 'Allow Camera Access To Begin...',
    faceDetected: false,
    eyesClosed: false,
    leftClosed: false,
    rightClosed: false,
    ear: 0.3,
    closeProgress: 0,
  });

  const stageRef = useRef<SceneStage>(stage);
  stageRef.current = stage;

  const callbacksRef = useRef({
    onEyeClosingStart,
    onEyeClosingCancel,
    onEyeClosingComplete,
    onEyesReopened,
  });
  callbacksRef.current = {
    onEyeClosingStart,
    onEyeClosingCancel,
    onEyeClosingComplete,
    onEyesReopened,
  };

  const active =
    stage === 'eye_instruction' ||
    stage === 'eye_closing' ||
    stage === 'eye_opening';

  useEffect(() => {
    if (!active) {
      return undefined;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;

    let lastVideoTime = -1;
    let closedAccumMs = 0;
    let lastFrameTime = performance.now();
    let openGapMs = 0;
    let reopenConfirmedMs = 0;
    let smoothedClosed = false;
    let completedClosure = false;
    let reopenedOnce = false;
    let lastUiUpdate = 0;
    let lastRenderedFace = false;
    let lastRenderedClosed = false;
    let lastRenderedPct = -1;

    async function init() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            status: 'fallback',
            statusMessage:
              'Camera Access Unavailable. Hold Anywhere Or Press Space For 2 Seconds.',
          }));
        }
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        const msg =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Camera Permission Declined. Hold Anywhere Or Press Space For 2 Seconds.'
            : 'No Webcam Detected. Hold Anywhere Or Press Space For 2 Seconds.';
        setState((prev) => ({
          ...prev,
          status: 'fallback',
          statusMessage: msg,
        }));
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Ignore autoplay quirk if metadata is still settling
      }

      if (!cancelled) {
        setState((prev) => ({
          ...prev,
          status: 'initializing',
          statusMessage: 'Preparing Eye Tracking...',
        }));
      }

      try {
        landmarker = await createFaceLandmarker();
      } catch {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            status: 'fallback',
            statusMessage:
              'Could Not Load Eye Tracking. Hold Anywhere Or Press Space For 2 Seconds.',
          }));
        }
        return;
      }

      if (cancelled) {
        landmarker.close();
        return;
      }

      setState((prev) => ({
        ...prev,
        status: 'ready',
        statusMessage: null,
      }));

      lastFrameTime = performance.now();

      const detectLoop = (now: number) => {
        if (cancelled) return;

        if (document.hidden || !video || video.readyState < 2 || !landmarker) {
          lastFrameTime = now;
          rafId = requestAnimationFrame(detectLoop);
          return;
        }

        const dt = Math.min(100, Math.max(0, now - lastFrameTime));
        lastFrameTime = now;

        if (video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;

          const result = landmarker.detectForVideo(video, now);
          const landmarks = result.faceLandmarks?.[0];
          const blendshapes = result.faceBlendshapes?.[0]?.categories;

          let faceDetected = false;
          let leftClosed = false;
          let rightClosed = false;
          let avgEAR = 0.3;

          if (landmarks && landmarks.length >= 468) {
            faceDetected = true;
            const blinkLeft = blendshapes?.find(
              (c) => c.categoryName === 'eyeBlinkLeft',
            )?.score;
            const blinkRight = blendshapes?.find(
              (c) => c.categoryName === 'eyeBlinkRight',
            )?.score;

            const aspect =
              video.videoWidth > 0 && video.videoHeight > 0
                ? video.videoWidth / video.videoHeight
                : 4 / 3;

            const sample = evaluateEyeClosure(
              landmarks,
              aspect,
              smoothedClosed,
              blinkLeft,
              blinkRight,
            );

            leftClosed = sample.leftClosed;
            rightClosed = sample.rightClosed;
            avgEAR = sample.avgEAR;
            smoothedClosed = sample.bothClosed;
          } else {
            smoothedClosed = false;
          }

          const currentStage = stageRef.current;

          if (
            currentStage === 'eye_instruction' ||
            currentStage === 'eye_closing'
          ) {
            if (smoothedClosed && faceDetected) {
              openGapMs = 0;
              closedAccumMs = Math.min(REQUIRED_CLOSE_MS, closedAccumMs + dt);
              if (
                currentStage === 'eye_instruction' &&
                closedAccumMs >= CLOSURE_START_DEBOUNCE_MS
              ) {
                callbacksRef.current.onEyeClosingStart();
              }
              if (closedAccumMs >= REQUIRED_CLOSE_MS && !completedClosure) {
                completedClosure = true;
                reopenConfirmedMs = 0;
                callbacksRef.current.onEyeClosingComplete();
              }
            } else {
              openGapMs += dt;
              if (openGapMs > MICRO_BLINK_TOLERANCE_MS) {
                // Require continuous 2s closure: opening resets progress smoothly
                closedAccumMs = Math.max(0, closedAccumMs - dt * 4.0);
                if (closedAccumMs === 0 && currentStage === 'eye_closing') {
                  callbacksRef.current.onEyeClosingCancel();
                }
              }
            }
          } else if (currentStage === 'eye_opening' && !reopenedOnce) {
            if (faceDetected && !smoothedClosed) {
              reopenConfirmedMs += dt;
              if (reopenConfirmedMs >= REOPEN_CONFIRM_MS) {
                reopenedOnce = true;
                callbacksRef.current.onEyesReopened();
              }
            } else {
              reopenConfirmedMs = 0;
            }
          }

          const nextProgress = Math.min(1, closedAccumMs / REQUIRED_CLOSE_MS);
          const nextPct = Math.round(nextProgress * 100);
          if (
            now - lastUiUpdate > 50 &&
            (faceDetected !== lastRenderedFace ||
              smoothedClosed !== lastRenderedClosed ||
              nextPct !== lastRenderedPct)
          ) {
            lastUiUpdate = now;
            lastRenderedFace = faceDetected;
            lastRenderedClosed = smoothedClosed;
            lastRenderedPct = nextPct;
            setState({
              status: 'ready',
              statusMessage: null,
              faceDetected,
              eyesClosed: smoothedClosed,
              leftClosed,
              rightClosed,
              ear: avgEAR,
              closeProgress: nextProgress,
            });
          }
        }

        rafId = requestAnimationFrame(detectLoop);
      };

      rafId = requestAnimationFrame(detectLoop);
    }

    void init();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (landmarker) {
        try {
          landmarker.close();
        } catch {
          // ignore
        }
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      const video = videoRef.current;
      if (video && video.srcObject) {
        video.srcObject = null;
      }
    };
  }, [active, videoRef]);

  return state;
}
