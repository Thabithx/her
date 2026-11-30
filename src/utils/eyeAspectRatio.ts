export interface Landmark2D {
  x: number;
  y: number;
  z?: number;
}

/**
 * Standard 6-point Eye Aspect Ratio (EAR) landmark indices in MediaPipe Face Mesh (478 landmarks).
 * Order: [outerCorner, upperOuter, upperInner, innerCorner, lowerInner, lowerOuter]
 */
export const LEFT_EYE_INDICES = [33, 160, 158, 133, 153, 144] as const;
export const RIGHT_EYE_INDICES = [362, 385, 387, 263, 373, 380] as const;

function dist2D(a: Landmark2D, b: Landmark2D, aspect: number): number {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Computes the Eye Aspect Ratio (EAR) for a 6-landmark eye contour,
 * corrected for the video frame's width/height aspect ratio.
 */
export function computeSingleEyeEAR(
  landmarks: Landmark2D[],
  indices: readonly [number, number, number, number, number, number],
  videoAspect: number,
): number {
  const p1 = landmarks[indices[0]];
  const p2 = landmarks[indices[1]];
  const p3 = landmarks[indices[2]];
  const p4 = landmarks[indices[3]];
  const p5 = landmarks[indices[4]];
  const p6 = landmarks[indices[5]];

  if (!p1 || !p2 || !p3 || !p4 || !p5 || !p6) {
    return 0.3;
  }

  const verticalA = dist2D(p2, p6, videoAspect);
  const verticalB = dist2D(p3, p5, videoAspect);
  const horizontal = dist2D(p1, p4, videoAspect);

  if (horizontal < 1e-5) {
    return 0.3;
  }

  return (verticalA + verticalB) / (2.0 * horizontal);
}

export interface EyeClosureSample {
  leftEAR: number;
  rightEAR: number;
  avgEAR: number;
  leftClosed: boolean;
  rightClosed: boolean;
  bothClosed: boolean;
}

/**
 * Evaluates eye closure using BOTH geometric Eye Aspect Ratio (EAR) from eye landmarks
 * and MediaPipe's neural `eyeBlinkLeft` / `eyeBlinkRight` blendshapes (when present),
 * with hysteresis to avoid rapid flicker between open and closed states.
 */
export function evaluateEyeClosure(
  landmarks: Landmark2D[],
  videoAspect: number,
  previouslyClosed: boolean,
  blinkLeftScore?: number,
  blinkRightScore?: number,
): EyeClosureSample {
  const leftEAR = computeSingleEyeEAR(landmarks, LEFT_EYE_INDICES, videoAspect);
  const rightEAR = computeSingleEyeEAR(landmarks, RIGHT_EYE_INDICES, videoAspect);
  const avgEAR = (leftEAR + rightEAR) * 0.5;

  // Hysteresis thresholds: slightly stricter to enter closed state, slightly forgiving to stay closed
  const earCloseThreshold = previouslyClosed ? 0.225 : 0.195;
  const blinkCloseThreshold = previouslyClosed ? 0.44 : 0.54;

  const hasBlendshapes =
    typeof blinkLeftScore === 'number' && typeof blinkRightScore === 'number';

  const leftClosedByEAR = leftEAR < earCloseThreshold;
  const rightClosedByEAR = rightEAR < earCloseThreshold;

  const leftClosed = hasBlendshapes
    ? leftClosedByEAR || (blinkLeftScore >= blinkCloseThreshold && leftEAR < 0.27)
    : leftClosedByEAR;

  const rightClosed = hasBlendshapes
    ? rightClosedByEAR || (blinkRightScore >= blinkCloseThreshold && rightEAR < 0.27)
    : rightClosedByEAR;

  const bothClosed = leftClosed && rightClosed;

  return {
    leftEAR,
    rightEAR,
    avgEAR,
    leftClosed,
    rightClosed,
    bothClosed,
  };
}
