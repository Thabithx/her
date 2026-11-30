import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import type { SceneStage } from '../../types/experience';
import { AmbientAtmosphere } from './AmbientAtmosphere';
import { PhotorealisticGarden } from './PhotorealisticGarden';
import { CentralHeart } from './CentralHeart';
import { HeartExplosion } from './HeartExplosion';
import { PhotoCards3D } from './PhotoCards3D';

interface ExperienceCanvasProps {
  stage: SceneStage;
  closeProgress: number;
  preloadAssets: boolean;
  focusedPhotoId: string | null;
  onSetFocusedPhotoId: (id: string | null) => void;
  onPopHeart: () => void;
}

const CANVAS_DPR: [number, number] = [1, 1.5];
const CANVAS_CAMERA = { position: [0, 0, 8.5] as [number, number, number], fov: 45, near: 0.1, far: 80 };
const CANVAS_GL = {
  antialias: true,
  powerPreference: 'high-performance' as const,
  toneMapping: THREE.ACESFilmicToneMapping,
  toneMappingExposure: 0.98,
};

const VELVET_BG = new THREE.Color('#18040e');
const GARDEN_BG = new THREE.Color('#efe0e6');

const CameraRig: React.FC<{ stage: SceneStage; flowersActive: boolean }> = ({
  stage,
  flowersActive,
}) => {
  const { camera, pointer, size, scene } = useThree();
  const basePos = useRef(new THREE.Vector3(0, 0, 8.5));
  const bgBlend = useRef(0);
  const lerpedBg = useRef(VELVET_BG.clone());

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const isPortrait = size.width < size.height;
    cam.fov = isPortrait ? 56 : 45;
    basePos.current.z = isPortrait ? 9.6 : 8.5;
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(0.05, delta);
    const t = clock.elapsedTime;

    // Smooth background colour transition: dark velvet → warm blush garden
    bgBlend.current = THREE.MathUtils.damp(
      bgBlend.current,
      flowersActive ? 1 : 0,
      2.8,
      dt,
    );
    lerpedBg.current.lerpColors(VELVET_BG, GARDEN_BG, bgBlend.current);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(lerpedBg.current);
    }

    // Keep camera completely steady on the initial velvet eye-tracking screen
    if (!flowersActive) {
      camera.position.lerp(basePos.current, dt * 4);
      camera.lookAt(0, 0, 0);
      return;
    }

    const parallaxAmp = stage === 'photo_reveal' ? 0.32 : 0.48;
    const swayX = Math.sin(t * 0.24) * 0.1 + pointer.x * parallaxAmp;
    const swayY = Math.cos(t * 0.2) * 0.07 + pointer.y * (parallaxAmp * 0.65);

    const targetZ =
      stage === 'heart_pop'
        ? basePos.current.z - 0.55
        : stage === 'flower_explosion'
          ? basePos.current.z - 0.25
          : basePos.current.z;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, swayX, 3.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, swayY, 3.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetZ, 3.4, dt);
    camera.lookAt(0, 0, 0);
  });

  return null;
};

export const ExperienceCanvas: React.FC<ExperienceCanvasProps> = ({
  stage,
  closeProgress,
  preloadAssets,
  focusedPhotoId,
  onSetFocusedPhotoId,
  onPopHeart,
}) => {
  const flowersActive =
    stage === 'flower_explosion' ||
    stage === 'central_heart' ||
    stage === 'heart_pop' ||
    stage === 'photo_reveal';

  const heartVisible = stage === 'central_heart';
  const heartExploded = stage === 'heart_pop' || stage === 'photo_reveal';
  const mountHeavyScene = preloadAssets || flowersActive;

  return (
    <div className="canvas-layer">
      <Canvas
        dpr={CANVAS_DPR}
        camera={CANVAS_CAMERA}
        gl={CANVAS_GL}
        onPointerMissed={() => {
          if (focusedPhotoId) {
            onSetFocusedPhotoId(null);
          }
        }}
      >
        {/* Background starts velvet-dark; CameraRig smoothly blends it to warm blush once flowers bloom */}
        <color attach="background" args={[VELVET_BG]} />

        {/* Studio & floral-garden bounce reflections for the glass crystal heart */}
        {mountHeavyScene && (
          <Environment resolution={256} frames={1}>
            <Lightformer
              form="rect"
              intensity={2.4}
              color="#fff9f5"
              position={[0, 7, 5]}
              rotation={[Math.PI / 2.8, 0, 0]}
              scale={[12, 5, 1]}
            />
            <Lightformer
              form="ring"
              intensity={1.65}
              color="#f79bb9"
              position={[-6, 1.5, 4]}
              rotation={[0, Math.PI / 2.6, 0]}
              scale={[7, 7, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.7}
              color="#ffdbe6"
              position={[6, 2, 4]}
              rotation={[0, -Math.PI / 2.6, 0]}
              scale={[7, 9, 1]}
            />
            <Lightformer
              form="circle"
              intensity={1.4}
              color="#fff4ea"
              position={[0, -5, 3]}
              rotation={[-Math.PI / 2.4, 0, 0]}
              scale={[9, 9, 1]}
            />
            <Lightformer
              form="rect"
              intensity={1.5}
              color="#f5a6c2"
              position={[0, 0, -8]}
              scale={[18, 12, 1]}
            />
          </Environment>
        )}

        {/* Soft diffused morning daylight for realistic flowers without overexposure */}
        <ambientLight intensity={flowersActive ? 1.1 : 0.6} color="#fffaf7" />
        <hemisphereLight
          args={[
            '#fffaf6',
            flowersActive ? '#cdb0ba' : '#2e0819',
            flowersActive ? 0.55 : 0.45,
          ]}
        />
        <directionalLight
          position={[4, 7, 8]}
          intensity={flowersActive ? 0.72 : 1.1}
          color="#fff7ef"
        />
        <directionalLight
          position={[-5, -2, 5]}
          intensity={flowersActive ? 0.25 : 0.5}
          color="#ffdbe8"
        />

        <CameraRig stage={stage} flowersActive={flowersActive} />

        <AmbientAtmosphere stage={stage} closeProgress={closeProgress} />
        {mountHeavyScene && (
          <>
            <PhotorealisticGarden active={flowersActive} />
            <CentralHeart visible={heartVisible} onPop={onPopHeart} />
            <HeartExplosion active={heartExploded} />
            <PhotoCards3D
              active={heartExploded}
              focusedPhotoId={focusedPhotoId}
              onToggleFocus={onSetFocusedPhotoId}
            />
          </>
        )}
      </Canvas>
    </div>
  );
};
