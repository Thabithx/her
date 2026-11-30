export type SceneStage =
  | 'eye_instruction'
  | 'eye_closing'
  | 'eye_opening'
  | 'flower_explosion'
  | 'central_heart'
  | 'heart_pop'
  | 'photo_reveal';

export type EyeTrackingStatus =
  | 'initializing'
  | 'ready'
  | 'fallback'
  | 'error';

export interface EyeTrackingState {
  status: EyeTrackingStatus;
  statusMessage: string | null;
  faceDetected: boolean;
  eyesClosed: boolean;
  leftClosed: boolean;
  rightClosed: boolean;
  ear: number;
  closeProgress: number; // 0 to 1 over ~3 seconds
}

export interface MemoryPhoto {
  id: string;
  src: string;
  caption: string;
}

export interface RomanticMessageItem {
  id: string;
  text: string;
  /** Normalized viewport coordinates in percentage [0..100] */
  desktopPos: { x: number; y: number };
  mobilePos: { x: number; y: number };
  rotationDeg: number;
  scale: number;
  delaySec: number;
  floatDurationSec: number;
}
