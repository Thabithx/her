import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { MEMORY_PHOTOS } from '../../data/memories';
import { createRoundedRectGeometry } from '../../utils/geometryBuilders';

interface PhotoCards3DProps {
  active: boolean;
  focusedPhotoId: string | null;
  onToggleFocus: (id: string | null) => void;
}

interface CardSlot {
  xFrac: number;
  yFrac: number;
  z: number;
  tiltZ: number;
  tiltY: number;
}

const DESKTOP_SLOTS: CardSlot[] = [
  { xFrac: -0.26, yFrac: 0.22, z: 0.08, tiltZ: 0.07, tiltY: 0.14 },
  { xFrac: 0.0, yFrac: 0.24, z: -0.22, tiltZ: -0.02, tiltY: 0.0 },
  { xFrac: 0.26, yFrac: 0.22, z: 0.05, tiltZ: -0.07, tiltY: -0.14 },
  { xFrac: -0.35, yFrac: -0.01, z: -0.25, tiltZ: -0.08, tiltY: 0.2 },
  { xFrac: 0.35, yFrac: -0.01, z: -0.2, tiltZ: 0.08, tiltY: -0.2 },
  { xFrac: -0.27, yFrac: -0.23, z: 0.16, tiltZ: 0.06, tiltY: 0.15 },
  { xFrac: 0.0, yFrac: -0.21, z: 0.22, tiltZ: 0.02, tiltY: 0.0 },
  { xFrac: 0.27, yFrac: -0.23, z: 0.14, tiltZ: -0.06, tiltY: -0.15 },
  { xFrac: -0.14, yFrac: 0.02, z: -0.42, tiltZ: 0.04, tiltY: 0.08 },
];

const MOBILE_SLOTS: CardSlot[] = [
  { xFrac: -0.27, yFrac: 0.3, z: 0.1, tiltZ: 0.07, tiltY: 0.12 },
  { xFrac: 0.0, yFrac: 0.32, z: -0.18, tiltZ: -0.02, tiltY: 0.0 },
  { xFrac: 0.27, yFrac: 0.3, z: 0.05, tiltZ: -0.07, tiltY: -0.12 },
  { xFrac: -0.3, yFrac: 0.08, z: -0.22, tiltZ: -0.06, tiltY: 0.15 },
  { xFrac: 0.3, yFrac: 0.08, z: -0.18, tiltZ: 0.06, tiltY: -0.15 },
  { xFrac: -0.29, yFrac: -0.13, z: 0.15, tiltZ: 0.05, tiltY: 0.14 },
  { xFrac: 0.29, yFrac: -0.13, z: 0.1, tiltZ: -0.05, tiltY: -0.14 },
  { xFrac: -0.22, yFrac: -0.32, z: -0.12, tiltZ: -0.05, tiltY: 0.1 },
  { xFrac: 0.22, yFrac: -0.32, z: -0.16, tiltZ: 0.05, tiltY: -0.1 },
];

function createFallbackTexture(index: number, caption: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const palettes = [
      ['#ff8fab', '#fb6f92', '#ffe5ec'],
      ['#f7a399', '#e56b6f', '#fff1e6'],
      ['#d883a6', '#7b2cbf', '#ffd6ff'],
      ['#ffb5a7', '#f28482', '#f8edeb'],
    ];
    const p = palettes[index % palettes.length];
    const grad = ctx.createLinearGradient(0, 0, 512, 640);
    grad.addColorStop(0, p[0]);
    grad.addColorStop(0.55, p[1]);
    grad.addColorStop(1, '#3b0d22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    // Dreamy bokeh circles
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 240, 235, ${0.06 + (i % 5) * 0.03})`;
      ctx.arc(
        (Math.sin(i * 7.1 + index) * 0.5 + 0.5) * 512,
        (Math.cos(i * 4.3 + index) * 0.5 + 0.5) * 640,
        24 + (i % 4) * 28,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 245, 240, 0.88)';
    ctx.font = 'italic 30px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(caption, 256, 560);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function applyCoverUV(tex: THREE.Texture, frameAspect: number): void {
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (!img || !img.width || !img.height) return;
  const imageAspect = img.width / img.height;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;

  if (imageAspect > frameAspect) {
    const scaleX = frameAspect / imageAspect;
    tex.repeat.set(scaleX, 1);
    tex.offset.set((1 - scaleX) * 0.5, 0);
  } else {
    const scaleY = imageAspect / frameAspect;
    tex.repeat.set(1, scaleY);
    tex.offset.set(0, (1 - scaleY) * 0.5);
  }
  tex.needsUpdate = true;
}

interface SinglePhotoCardProps {
  index: number;
  id: string;
  src: string;
  caption: string;
  isFocused: boolean;
  onToggleFocus: (id: string) => void;
  startedAtRef: React.MutableRefObject<number | null>;
  frameGeo: THREE.BufferGeometry;
  photoGeo: THREE.BufferGeometry;
  shadowGeo: THREE.BufferGeometry;
}

const CARD_PHOTO_ASPECT = 1.06 / 1.24;

const SinglePhotoCard: React.FC<SinglePhotoCardProps> = ({
  index,
  id,
  src,
  caption,
  isFocused,
  onToggleFocus,
  startedAtRef,
  frameGeo,
  photoGeo,
  shadowGeo,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const localStartRef = useRef<number | null>(null);
  const [hovered, setHovered] = useState(false);
  const [texture, setTexture] = useState<THREE.Texture>(() =>
    createFallbackTexture(index, caption),
  );
  const { viewport, size } = useThree();

  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      src,
      (loaded) => {
        if (!alive) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 4;
        applyCoverUV(loaded, CARD_PHOTO_ASPECT);
        setTexture(loaded);
      },
      undefined,
      () => {
        // Keep fallback texture on error
      },
    );
    return () => {
      alive = false;
    };
  }, [src]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const isMobile = size.width < 768;
  const slots = isMobile ? MOBILE_SLOTS : DESKTOP_SLOTS;
  const slot = slots[index % slots.length];

  useFrame(({ clock, pointer }, delta) => {
    const g = groupRef.current;
    if (!g) return;

    const dt = Math.min(0.05, delta);
    const now = clock.elapsedTime;
    if (localStartRef.current === null) {
      localStartRef.current = startedAtRef.current ?? now;
    }
    const baseStart = startedAtRef.current ?? localStartRef.current;
    const stagger = index * 0.08;
    const rawT = Math.max(0, now - baseStart - stagger);
    const emerge = Math.min(1, rawT / 1.35);

    // Smooth overshoot easing from heart center -> target orbit
    const c1 = 1.35;
    const c3 = c1 + 1;
    const eased =
      emerge === 0
        ? 0
        : emerge === 1
          ? 1
          : 1 + c3 * Math.pow(emerge - 1, 3) + c1 * Math.pow(emerge - 1, 2);

    const cardResponsiveScale = isMobile
      ? Math.min(0.62, viewport.width / 6.2)
      : Math.min(0.95, viewport.width / 13.5);

    if (isFocused) {
      const targetPos = new THREE.Vector3(0, 0.05, 3.1);
      g.position.lerp(targetPos, dt * 6);
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, pointer.y * 0.08, dt * 6);
      g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, -pointer.x * 0.1, dt * 6);
      g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, 0, dt * 6);
      const zoomScale = isMobile ? 1.35 : 1.7;
      g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, zoomScale, dt * 6));
      return;
    }

    const tx = slot.xFrac * viewport.width;
    const ty = slot.yFrac * viewport.height;
    const tz = slot.z;

    // Gentle organic floating drift once arrived
    const phase = index * 1.15;
    const floatX = Math.sin(now * 0.55 + phase) * 0.14 * emerge;
    const floatY = Math.cos(now * 0.68 + phase * 1.3) * 0.16 * emerge;
    const floatZ = Math.sin(now * 0.45 + phase * 0.8) * 0.15 * emerge;

    const archZ = Math.sin(emerge * Math.PI) * 1.45;

    const destX = THREE.MathUtils.lerp(0, tx, eased) + floatX;
    const destY = THREE.MathUtils.lerp(0.16, ty, eased) + floatY;
    const destZ = THREE.MathUtils.lerp(0.6, tz, eased) + archZ + floatZ;

    g.position.x = THREE.MathUtils.lerp(g.position.x, destX, dt * 7);
    g.position.y = THREE.MathUtils.lerp(g.position.y, destY, dt * 7);
    g.position.z = THREE.MathUtils.lerp(g.position.z, destZ, dt * 7);

    const spinReveal = (1 - emerge) * Math.PI * 0.9 * (index % 2 === 0 ? 1 : -1);
    const targetRotX =
      Math.sin(now * 0.5 + phase) * 0.06 + pointer.y * 0.08;
    const targetRotY =
      slot.tiltY + Math.cos(now * 0.45 + phase) * 0.08 + spinReveal - pointer.x * 0.1;
    const targetRotZ = slot.tiltZ + Math.sin(now * 0.4 + phase) * 0.03;

    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, dt * 5);
    g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetRotY, dt * 5);
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, targetRotZ, dt * 5);

    const targetScale =
      Math.max(0.005, eased * cardResponsiveScale) * (hovered ? 1.08 : 1.0);
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, targetScale, dt * 8));
  });

  return (
    <group
      ref={groupRef}
      position={[0, 0.16, 0.6]}
      scale={0.01}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onToggleFocus(id);
      }}
    >
      {/* Soft ambient drop shadow */}
      <mesh geometry={shadowGeo} position={[0.03, -0.05, -0.025]}>
        <meshBasicMaterial color="#120208" transparent opacity={0.42} depthWrite={false} />
      </mesh>

      {/* Cream-ivory rounded museum frame */}
      <mesh geometry={frameGeo} position={[0, 0, 0]}>
        <meshStandardMaterial
          color="#fff6f0"
          roughness={0.62}
          metalness={0.05}
          emissive="#4a2030"
          emissiveIntensity={hovered || isFocused ? 0.25 : 0.12}
        />
      </mesh>

      {/* Photograph surface */}
      <mesh geometry={photoGeo} position={[0, 0.075, 0.014]}>
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
};

export const PhotoCards3D: React.FC<PhotoCards3DProps> = ({
  active,
  focusedPhotoId,
  onToggleFocus,
}) => {
  const startedAtRef = useRef<number | null>(null);

  const frameGeo = useMemo(() => createRoundedRectGeometry(1.22, 1.54, 0.085), []);
  const photoGeo = useMemo(() => createRoundedRectGeometry(1.06, 1.24, 0.052), []);
  const shadowGeo = useMemo(() => createRoundedRectGeometry(1.3, 1.62, 0.11), []);

  useFrame(({ clock }) => {
    if (active && startedAtRef.current === null) {
      startedAtRef.current = clock.elapsedTime;
    }
  });

  if (!active) return null;

  return (
    <group>
      {MEMORY_PHOTOS.map((photo, idx) => (
        <SinglePhotoCard
          key={photo.id}
          index={idx}
          id={photo.id}
          src={photo.src}
          caption={photo.caption}
          isFocused={focusedPhotoId === photo.id}
          onToggleFocus={(id) =>
            onToggleFocus(focusedPhotoId === id ? null : id)
          }
          startedAtRef={startedAtRef}
          frameGeo={frameGeo}
          photoGeo={photoGeo}
          shadowGeo={shadowGeo}
        />
      ))}
    </group>
  );
};
