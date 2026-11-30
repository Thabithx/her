/**
 * PhotorealisticGarden — Lush, 60fps 3D photographic botanical garden.
 * Features 440 layered blooms across 10 photographic flower varieties that bloom
 * sequentially across 3 depth layers (background → midground → foreground) and
 * keep blooming continuously in staggered organic waves.
 * Uses a zero-allocation 3D spatial hash grid for O(N) smooth separation steering.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  createCurvedPetalCardGeometry,
  createDomedFlowerCardGeometry,
} from '../../utils/geometryBuilders';

interface PhotorealisticGardenProps {
  active: boolean;
}

const FLOWER_TEXTURES = [
  '/flowers/rose-pink.png',
  '/flowers/rose-white.png',
  '/flowers/rose-deep.png',
  '/flowers/peony-blush.png',
  '/flowers/peony-white.png',
  '/flowers/sakura-cluster.png',
  '/flowers/tulip-blush.png',
  '/flowers/tulip-white.png',
  '/flowers/daisy-white.png',
  '/flowers/babys-breath.png',
] as const;

const PETAL_TEXTURES = Array.from(
  { length: 12 },
  (_, i) => `/flowers/petal-${i + 1}.png`,
);

// 440 lush layered blooms mixed uniformly across all 10 flower varieties
const BLOOMS_PER_TYPE = 44;
const TOTAL_BLOOMS = FLOWER_TEXTURES.length * BLOOMS_PER_TYPE;

// 420 continuously drifting real photographic petals across 12 unique petal cutouts
const PETALS_PER_TYPE = 35;
const TOTAL_PETALS = PETAL_TEXTURES.length * PETALS_PER_TYPE;

// Spatial hash grid dimensions for O(N) zero-GC neighbor separation
const GRID_X = 12;
const GRID_Y = 8;
const GRID_Z = 6;
const GRID_TOTAL = GRID_X * GRID_Y * GRID_Z;

const VELVET_COLOR = new THREE.Color('#18040e');
const CANOPY_COLOR = new THREE.Color('#eadce0');

/** Curved panoramic amphitheater wall for the deep flower garden canopy. */
function createCanopyWallGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(48, 28, 20, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 24;
    const ny = y / 14;
    const curveZ = nx * nx * 2.2 + ny * ny * 1.1;
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Organic bud-to-bloom curve with a gentle petal-flare overshoot. */
function evalBloomCurve(t: number): number {
  if (t <= 0) return 0.001;
  if (t >= 1) return 1.0;
  if (t < 0.72) {
    const u = t / 0.72;
    return u * u * (3 - 2 * u) * 1.07;
  }
  const u = (t - 0.72) / 0.28;
  return 1.07 - 0.07 * (u * u * (3 - 2 * u));
}

export const PhotorealisticGarden: React.FC<PhotorealisticGardenProps> = ({
  active,
}) => {
  const bloomRefs = useRef<Array<THREE.InstancedMesh | null>>(
    new Array(FLOWER_TEXTURES.length).fill(null),
  );
  const petalRefs = useRef<Array<THREE.InstancedMesh | null>>(
    new Array(PETAL_TEXTURES.length).fill(null),
  );
  const canopyMeshRef = useRef<THREE.Mesh>(null);

  const startedAtRef = useRef<number | null>(null);
  const smoothPtr = useRef(new THREE.Vector2(0, 0));
  const ptrVel = useRef(new THREE.Vector2(0, 0));
  const gustRef = useRef({ x: 0, y: 0, startedAt: -99 });

  const { viewport } = useThree();

  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();

    const configure = (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    };

    const canopy = configure(loader.load('/flowers/garden-canopy.jpg'));
    const flowers = FLOWER_TEXTURES.map((url) => configure(loader.load(url)));
    const petals = PETAL_TEXTURES.map((url) => configure(loader.load(url)));

    return { canopy, flowers, petals };
  }, []);

  const geometries = useMemo(
    () => ({
      bloomCard: createDomedFlowerCardGeometry(),
      petalCard: createCurvedPetalCardGeometry(),
      canopyWall: createCanopyWallGeometry(),
    }),
    [],
  );

  // Soft natural daylight materials (alpha-tested opaque so they refract cleanly through the crystal heart)
  const materials = useMemo(() => {
    const canopyMat = new THREE.MeshBasicMaterial({
      map: textures.canopy,
      color: VELVET_COLOR.clone(),
    });

    const flowerMats = textures.flowers.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: false,
          alphaTest: 0.25,
          depthWrite: true,
          side: THREE.DoubleSide,
          roughness: 0.92,
          metalness: 0.0,
          envMapIntensity: 0.14,
        }),
    );

    const petalMats = textures.petals.map(
      (tex) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: false,
          alphaTest: 0.24,
          depthWrite: true,
          side: THREE.DoubleSide,
          roughness: 0.88,
          metalness: 0.0,
          envMapIntensity: 0.16,
        }),
    );

    return { canopyMat, flowerMats, petalMats };
  }, [textures]);

  useEffect(() => {
    return () => {
      geometries.bloomCard.dispose();
      geometries.petalCard.dispose();
      geometries.canopyWall.dispose();
      textures.canopy.dispose();
      textures.flowers.forEach((t) => t.dispose());
      textures.petals.forEach((t) => t.dispose());
      materials.canopyMat.dispose();
      materials.flowerMats.forEach((m) => m.dispose());
      materials.petalMats.forEach((m) => m.dispose());
    };
  }, [geometries, textures, materials]);

  // Interactive tap/click breeze ripple anywhere on the garden
  useEffect(() => {
    if (!active) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(e.clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      gustRef.current.x = nx * (viewport.width * 0.55);
      gustRef.current.y = ny * (viewport.height * 0.55);
      gustRef.current.startedAt = performance.now() * 0.001;
    };
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [active, viewport.width, viewport.height]);

  // Pre-allocated spatial hash buffers (zero GC per frame)
  const spatialGrid = useMemo(
    () => ({
      head: new Int16Array(GRID_TOTAL),
      next: new Int16Array(TOTAL_BLOOMS),
    }),
    [],
  );

  // Pre-relaxed 440 dynamic blooms with 3-layer bloom delays & continuous re-bloom cycles
  const bloomData = useMemo(() => {
    const typeIdx = new Uint8Array(TOTAL_BLOOMS);
    const localIdx = new Uint16Array(TOTAL_BLOOMS);
    const pos = new Float32Array(TOTAL_BLOOMS * 3);
    const renderPos = new Float32Array(TOTAL_BLOOMS * 3);
    const vel = new Float32Array(TOTAL_BLOOMS * 3);
    const bias = new Float32Array(TOTAL_BLOOMS * 3);
    const rot = new Float32Array(TOTAL_BLOOMS * 3);
    const spin = new Float32Array(TOTAL_BLOOMS * 3);
    const scale = new Float32Array(TOTAL_BLOOMS);
    const phase = new Float32Array(TOTAL_BLOOMS);
    const tint = new Float32Array(TOTAL_BLOOMS);
    const bloomDelay = new Float32Array(TOTAL_BLOOMS);
    const cycleOffset = new Float32Array(TOTAL_BLOOMS);
    const cyclePeriod = new Float32Array(TOTAL_BLOOMS);
    const wrapRebloomAt = new Float32Array(TOTAL_BLOOMS);

    const cols = 22;
    const rows = 20; // 440 cells
    const cellOrder = Array.from({ length: TOTAL_BLOOMS }, (_, i) => i);
    for (let i = cellOrder.length - 1; i > 0; i--) {
      const j = (i * 61 + 23) % (i + 1);
      const tmp = cellOrder[i];
      cellOrder[i] = cellOrder[j];
      cellOrder[j] = tmp;
    }

    const typeOrder = Array.from(
      { length: TOTAL_BLOOMS },
      (_, i) => i % FLOWER_TEXTURES.length,
    );
    for (let i = typeOrder.length - 1; i > 0; i--) {
      const j = (i * 97 + 41) % (i + 1);
      const tmp = typeOrder[i];
      typeOrder[i] = typeOrder[j];
      typeOrder[j] = tmp;
    }
    const typeCursors = new Uint16Array(FLOWER_TEXTURES.length);

    for (let i = 0; i < TOTAL_BLOOMS; i++) {
      const tIdx = typeOrder[i];
      const lIdx = typeCursors[tIdx]++;
      typeIdx[i] = tIdx;
      localIdx[i] = lIdx;

      const cell = cellOrder[i];
      const col = cell % cols;
      const row = Math.floor(cell / cols);

      const jx = (Math.sin(i * 19.31 + 0.7) * 0.5 + 0.5) * 0.76 + 0.12;
      const jy = (Math.cos(i * 14.17 + 1.9) * 0.5 + 0.5) * 0.76 + 0.12;

      let x = -17.8 + (col + jx) * (35.6 / cols);
      let y = -11.2 + (row + jy) * (22.4 / rows);

      // Distribute across 3 distinct depth layers: deep (-12..-7.5), mid (-7.5..-2.6), fore (-2.6..+3.6)
      const depthNorm = ((i * 53 + 17) % TOTAL_BLOOMS) / TOTAL_BLOOMS;
      const z = -11.8 + depthNorm * 15.2;

      // Clear central heart sanctuary in foreground/midground
      if (z > -3.2 && Math.hypot(x, y - 0.16) < 2.8) {
        const ang = Math.atan2(y - 0.16, x || 0.1);
        x = Math.cos(ang) * 3.0;
        y = Math.sin(ang) * 2.7 + 0.16;
      }

      const depthFactor = (z + 11.8) / 15.2; // 0 in deep back -> 1 in foreground
      const baseScale =
        THREE.MathUtils.lerp(2.25, 1.38, depthFactor) *
        (0.84 + ((i * 7) % 5) * 0.08);

      const speciesMult =
        tIdx === 9
          ? 1.12
          : tIdx === 5
            ? 1.04
            : tIdx === 8
              ? 0.86
              : tIdx === 6 || tIdx === 7
                ? 0.92
                : 1.0;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      // Layered bloom stagger: background blooms first -> midground -> foreground
      const radialNorm = Math.min(1, Math.hypot(x * 0.06, y * 0.09));
      const layerBaseDelay =
        z < -7.5
          ? 0.0
          : z < -2.6
            ? 0.35
            : 0.72;
      bloomDelay[i] = layerBaseDelay + radialNorm * 0.45 + ((i * 11) % 7) * 0.06;

      // Continuous staggered re-blooming cycles so layers keep blooming over time
      cyclePeriod[i] = 13.0 + ((i * 17) % 11);
      cycleOffset[i] = ((i * 29) % 100) * 0.01 * cyclePeriod[i];
      wrapRebloomAt[i] = -10;

      const motionType = (i * 13 + 5) % 4;
      const speedVar = 0.75 + ((i * 11) % 7) * 0.08;
      if (motionType === 0) {
        bias[i * 3] = Math.cos(i * 2.1) * 0.12 * speedVar;
        bias[i * 3 + 1] = Math.sin(i * 1.7) * 0.1 * speedVar;
        bias[i * 3 + 2] = (0.36 + (i % 5) * 0.07) * speedVar;
      } else if (motionType === 1) {
        bias[i * 3] = Math.sin(i * 1.9) * 0.12 * speedVar;
        bias[i * 3 + 1] = Math.cos(i * 2.3) * 0.1 * speedVar;
        bias[i * 3 + 2] = -(0.32 + (i % 4) * 0.07) * speedVar;
      } else if (motionType === 2) {
        const dir = i % 2 === 0 ? 1 : -1;
        bias[i * 3] = dir * (0.26 + (i % 4) * 0.07) * speedVar;
        bias[i * 3 + 1] = Math.sin(i * 3.1) * 0.1 * speedVar;
        bias[i * 3 + 2] = Math.cos(i * 2.7) * 0.08 * speedVar;
      } else {
        bias[i * 3] = Math.cos(i * 2.9) * 0.18 * speedVar;
        bias[i * 3 + 1] = Math.sin(i * 2.9) * 0.15 * speedVar;
        bias[i * 3 + 2] = Math.sin(i * 1.4) * 0.14 * speedVar;
      }

      vel[i * 3] = bias[i * 3];
      vel[i * 3 + 1] = bias[i * 3 + 1];
      vel[i * 3 + 2] = bias[i * 3 + 2];

      rot[i * 3] = Math.sin(i * 4.3) * 0.34;
      rot[i * 3 + 1] = Math.cos(i * 6.1) * 0.38;
      rot[i * 3 + 2] = (i * 2.39996) % (Math.PI * 2);

      const dir = i % 2 === 0 ? 1 : -1;
      spin[i * 3] = Math.sin(i * 1.3) * 0.045;
      spin[i * 3 + 1] = Math.cos(i * 1.7) * 0.05;
      spin[i * 3 + 2] = dir * (0.035 + (i % 5) * 0.015);

      scale[i] = baseScale * speciesMult;
      phase[i] = (i * 1.37) % (Math.PI * 2);
      tint[i] = THREE.MathUtils.lerp(0.84, 0.99, depthFactor);
    }

    // 4 quick startup relaxation passes
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < TOTAL_BLOOMS; i++) {
        const i3 = i * 3;
        for (let j = i + 1; j < TOTAL_BLOOMS; j++) {
          const j3 = j * 3;
          const dz = pos[i3 + 2] - pos[j3 + 2];
          if (Math.abs(dz) > 1.35) continue;
          const dx = pos[i3] - pos[j3];
          const dy = pos[i3 + 1] - pos[j3 + 1];
          const minSep = (scale[i] + scale[j]) * 0.36;
          const dSq = dx * dx + dy * dy;
          if (dSq < minSep * minSep && dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            const push = (minSep - d) * 0.22;
            const nx = dx / d;
            const ny = dy / d;
            pos[i3] += nx * push;
            pos[i3 + 1] += ny * push;
            pos[j3] -= nx * push;
            pos[j3 + 1] -= ny * push;
          }
        }
      }
    }

    renderPos.set(pos);

    return {
      typeIdx,
      localIdx,
      pos,
      renderPos,
      vel,
      bias,
      rot,
      spin,
      scale,
      phase,
      tint,
      bloomDelay,
      cycleOffset,
      cyclePeriod,
      wrapRebloomAt,
    };
  }, []);

  // 420 smoothly drifting real photographic petals across foreground, mid, and background
  const petalData = useMemo(() => {
    const pos = new Float32Array(TOTAL_PETALS * 3);
    const vel = new Float32Array(TOTAL_PETALS * 3);
    const rot = new Float32Array(TOTAL_PETALS * 3);
    const spin = new Float32Array(TOTAL_PETALS * 3);
    const scale = new Float32Array(TOTAL_PETALS);
    const phase = new Float32Array(TOTAL_PETALS);

    for (let i = 0; i < TOTAL_PETALS; i++) {
      const layer = i % 3;
      pos[i * 3] = (Math.random() - 0.5) * 25;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] =
        layer === 0
          ? -9.5 + Math.random() * 4.0
          : layer === 1
            ? -4.5 + Math.random() * 4.5
            : 0.8 + Math.random() * 4.4;

      const speedMult = layer === 0 ? 0.55 : layer === 1 ? 0.85 : 1.1;
      const moveRoll = i % 4;
      if (moveRoll === 0) {
        vel[i * 3] = (Math.random() - 0.5) * 0.4 * speedMult;
        vel[i * 3 + 1] = -(0.14 + Math.random() * 0.3) * speedMult;
        vel[i * 3 + 2] = (0.38 + Math.random() * 0.72) * speedMult;
      } else if (moveRoll === 1) {
        vel[i * 3] = (i % 2 === 0 ? 1 : -1) * (0.38 + Math.random() * 0.58) * speedMult;
        vel[i * 3 + 1] = -(0.12 + Math.random() * 0.25) * speedMult;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.16;
      } else {
        vel[i * 3] = (Math.random() - 0.35) * 0.48 * speedMult;
        vel[i * 3 + 1] = -(0.24 + Math.random() * 0.42) * speedMult;
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.28 * speedMult;
      }

      rot[i * 3] = Math.random() * Math.PI * 2;
      rot[i * 3 + 1] = Math.random() * Math.PI * 2;
      rot[i * 3 + 2] = Math.random() * Math.PI * 2;

      const spinScale = 0.32 + Math.random() * 0.78;
      spin[i * 3] = (Math.random() - 0.5) * spinScale;
      spin[i * 3 + 1] = (Math.random() - 0.5) * spinScale;
      spin[i * 3 + 2] = (Math.random() - 0.5) * spinScale * 0.85;

      scale[i] =
        layer === 0
          ? 0.28 + Math.random() * 0.2
          : layer === 1
            ? 0.22 + Math.random() * 0.18
            : 0.18 + Math.random() * 0.16;

      phase[i] = Math.random() * Math.PI * 2;
    }

    return { pos, vel, rot, spin, scale, phase };
  }, []);

  useEffect(() => {
    const col = new THREE.Color();
    for (let i = 0; i < TOTAL_BLOOMS; i++) {
      const tIdx = bloomData.typeIdx[i];
      const lIdx = bloomData.localIdx[i];
      const mesh = bloomRefs.current[tIdx];
      if (!mesh) continue;
      const shade = bloomData.tint[i];
      col.setRGB(shade, shade * 0.985, shade * 0.99);
      mesh.setColorAt(lIdx, col);
    }
    bloomRefs.current.forEach((m) => {
      if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [bloomData]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock, pointer }, delta) => {
    if (!active) {
      startedAtRef.current = null;
      return;
    }

    const now = clock.elapsedTime;
    const dt = Math.min(0.035, Math.max(0.001, delta));

    if (startedAtRef.current === null) {
      startedAtRef.current = now;
    }
    const elapsed = now - startedAtRef.current;

    // Smooth canopy fade from dark velvet into daylight botanical wall
    const canopyBlend = Math.min(1, elapsed / 1.35);
    const canopyEase = canopyBlend * canopyBlend * (3 - 2 * canopyBlend);
    materials.canopyMat.color.lerpColors(VELVET_COLOR, CANOPY_COLOR, canopyEase);

    const targetPtrX = pointer.x * (viewport.width * 0.55);
    const targetPtrY = pointer.y * (viewport.height * 0.55);
    const prevPtrX = smoothPtr.current.x;
    const prevPtrY = smoothPtr.current.y;

    smoothPtr.current.x = THREE.MathUtils.damp(prevPtrX, targetPtrX, 5.5, dt);
    smoothPtr.current.y = THREE.MathUtils.damp(prevPtrY, targetPtrY, 5.5, dt);
    ptrVel.current.set(
      (smoothPtr.current.x - prevPtrX) / dt,
      (smoothPtr.current.y - prevPtrY) / dt,
    );

    const gustAge = performance.now() * 0.001 - gustRef.current.startedAt;
    const gustActive = gustAge >= 0 && gustAge < 2.0;
    const gustRadius = gustAge * 8.5;

    if (canopyMeshRef.current) {
      canopyMeshRef.current.position.x = THREE.MathUtils.damp(
        canopyMeshRef.current.position.x,
        -smoothPtr.current.x * 0.05,
        4.5,
        dt,
      );
      canopyMeshRef.current.position.y = THREE.MathUtils.damp(
        canopyMeshRef.current.position.y,
        -smoothPtr.current.y * 0.05,
        4.5,
        dt,
      );
      const breath = 1 + Math.sin(now * 0.25) * 0.012;
      canopyMeshRef.current.scale.setScalar(breath * (0.95 + 0.05 * canopyEase));
    }

    // 1. Update cohesive environmental flow & populate O(N) spatial hash grid
    spatialGrid.head.fill(-1);

    for (let i = 0; i < TOTAL_BLOOMS; i++) {
      const i3 = i * 3;
      const x = bloomData.pos[i3];
      const y = bloomData.pos[i3 + 1];
      const z = bloomData.pos[i3 + 2];
      const ph = bloomData.phase[i];

      const depthNorm = THREE.MathUtils.clamp((z + 12.0) / 16.5, 0, 1);
      const depthSpeed = 0.45 + depthNorm * 0.55;

      const flowX =
        Math.sin(now * 0.34 + y * 0.18 + z * 0.12) * 0.28 +
        Math.sin(now * 0.52 + ph) * 0.08;
      const flowY =
        Math.cos(now * 0.29 + x * 0.15 + z * 0.1) * 0.22 +
        Math.cos(now * 0.46 + ph) * 0.07;
      const flowZ = Math.sin(now * 0.24 + x * 0.12 + y * 0.12) * 0.16;

      let targetVx = (bloomData.bias[i3] + flowX) * depthSpeed;
      let targetVy = (bloomData.bias[i3 + 1] + flowY) * depthSpeed;
      let targetVz = (bloomData.bias[i3 + 2] + flowZ) * depthSpeed;

      if (z > -3.2) {
        const cx = x;
        const cy = y - 0.16;
        const r = Math.hypot(cx, cy);
        if (r < 2.95) {
          const factor = (2.95 - r) / 2.95;
          const ang = Math.atan2(cy, cx || 0.1);
          targetVx += Math.cos(ang) * factor * 1.4;
          targetVy += Math.sin(ang) * factor * 1.4;
        }
      }

      bloomData.vel[i3] = THREE.MathUtils.damp(bloomData.vel[i3], targetVx, 2.4, dt);
      bloomData.vel[i3 + 1] = THREE.MathUtils.damp(bloomData.vel[i3 + 1], targetVy, 2.4, dt);
      bloomData.vel[i3 + 2] = THREE.MathUtils.damp(bloomData.vel[i3 + 2], targetVz, 2.4, dt);

      // Insert into spatial grid
      const gx = Math.min(GRID_X - 1, Math.max(0, Math.floor(((x + 20) / 40) * GRID_X)));
      const gy = Math.min(GRID_Y - 1, Math.max(0, Math.floor(((y + 13) / 26) * GRID_Y)));
      const gz = Math.min(GRID_Z - 1, Math.max(0, Math.floor(((z + 13) / 18) * GRID_Z)));
      const cellId = (gz * GRID_Y + gy) * GRID_X + gx;
      spatialGrid.next[i] = spatialGrid.head[cellId];
      spatialGrid.head[cellId] = i;
    }

    // 2. O(N) local-neighborhood separation steering (zero GC, ~25x faster than O(N^2))
    for (let i = 0; i < TOTAL_BLOOMS; i++) {
      const i3 = i * 3;
      const x = bloomData.pos[i3];
      const y = bloomData.pos[i3 + 1];
      const z = bloomData.pos[i3 + 2];

      const gx = Math.min(GRID_X - 1, Math.max(0, Math.floor(((x + 20) / 40) * GRID_X)));
      const gy = Math.min(GRID_Y - 1, Math.max(0, Math.floor(((y + 13) / 26) * GRID_Y)));
      const gz = Math.min(GRID_Z - 1, Math.max(0, Math.floor(((z + 13) / 18) * GRID_Z)));

      const minZ = Math.max(0, gz - 1);
      const maxZ = Math.min(GRID_Z - 1, gz + 1);
      const minY = Math.max(0, gy - 1);
      const maxY = Math.min(GRID_Y - 1, gy + 1);
      const minX = Math.max(0, gx - 1);
      const maxX = Math.min(GRID_X - 1, gx + 1);

      for (let cz = minZ; cz <= maxZ; cz++) {
        for (let cy = minY; cy <= maxY; cy++) {
          for (let cx = minX; cx <= maxX; cx++) {
            let j = spatialGrid.head[(cz * GRID_Y + cy) * GRID_X + cx];
            while (j !== -1) {
              if (j > i) {
                const j3 = j * 3;
                const dz = z - bloomData.pos[j3 + 2];
                if (Math.abs(dz) < 1.25) {
                  const dx = x - bloomData.pos[j3];
                  const dy = y - bloomData.pos[j3 + 1];
                  const minSep = (bloomData.scale[i] + bloomData.scale[j]) * 0.36;
                  const dSq = dx * dx + dy * dy;

                  if (dSq < minSep * minSep && dSq > 1e-5) {
                    const d = Math.sqrt(dSq);
                    const overlap = (minSep - d) / minSep;
                    const steer = overlap * 1.55 * dt;
                    const nx = dx / d;
                    const ny = dy / d;
                    const nz = dz >= 0 ? 0.35 : -0.35;

                    bloomData.vel[i3] += nx * steer;
                    bloomData.vel[i3 + 1] += ny * steer;
                    bloomData.vel[i3 + 2] += nz * steer * 0.35;

                    bloomData.vel[j3] -= nx * steer;
                    bloomData.vel[j3 + 1] -= ny * steer;
                    bloomData.vel[j3 + 2] -= nz * steer * 0.35;
                  }
                }
              }
              j = spatialGrid.next[j];
            }
          }
        }
      }
    }

    // 3. Advance positions, apply layered blooming + continuous re-bloom waves, and upload matrices
    for (let i = 0; i < TOTAL_BLOOMS; i++) {
      const i3 = i * 3;

      bloomData.pos[i3] += bloomData.vel[i3] * dt;
      bloomData.pos[i3 + 1] += bloomData.vel[i3 + 1] * dt;
      bloomData.pos[i3 + 2] += bloomData.vel[i3 + 2] * dt;

      let wrapped = false;
      if (bloomData.pos[i3 + 2] > 5.0) {
        bloomData.pos[i3 + 2] = -11.9;
        wrapped = true;
      } else if (bloomData.pos[i3 + 2] < -12.1) {
        bloomData.pos[i3 + 2] = 4.6;
        const ang = (i * 2.399 + now) % (Math.PI * 2);
        const rr = 3.2 + (i % 5) * 0.8;
        bloomData.pos[i3] = Math.cos(ang) * rr * 1.45;
        bloomData.pos[i3 + 1] = Math.sin(ang) * rr * 0.9;
        wrapped = true;
      }
      if (bloomData.pos[i3] > 19.5) {
        bloomData.pos[i3] = -19.5;
        wrapped = true;
      } else if (bloomData.pos[i3] < -19.5) {
        bloomData.pos[i3] = 19.5;
        wrapped = true;
      }
      if (bloomData.pos[i3 + 1] > 12.6) {
        bloomData.pos[i3 + 1] = -12.6;
        wrapped = true;
      } else if (bloomData.pos[i3 + 1] < -12.6) {
        bloomData.pos[i3 + 1] = 12.6;
        wrapped = true;
      }

      if (wrapped) {
        bloomData.renderPos[i3] = bloomData.pos[i3];
        bloomData.renderPos[i3 + 1] = bloomData.pos[i3 + 1];
        bloomData.renderPos[i3 + 2] = bloomData.pos[i3 + 2];
        bloomData.wrapRebloomAt[i] = elapsed;
      }

      let ix = 0;
      let iy = 0;
      let iz = 0;
      let tiltX = 0;
      let tiltY = 0;

      const zNow = bloomData.pos[i3 + 2];
      const dx = bloomData.pos[i3] - smoothPtr.current.x;
      const dy = bloomData.pos[i3 + 1] - smoothPtr.current.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < 18.0) {
        const dist = Math.sqrt(distSq) + 0.001;
        const influence = (1 - dist / 4.24) * (1 - dist / 4.24);
        const depthBoost = zNow > -2 ? 0.68 : 0.34;
        ix += (dx / dist) * influence * depthBoost + ptrVel.current.x * influence * 0.018;
        iy += (dy / dist) * influence * depthBoost + ptrVel.current.y * influence * 0.018;
        iz += influence * 0.25;
        tiltY += (dx / dist) * influence * 0.32;
        tiltX -= (dy / dist) * influence * 0.32;
      }

      if (gustActive) {
        const gdx = bloomData.pos[i3] - gustRef.current.x;
        const gdy = bloomData.pos[i3 + 1] - gustRef.current.y;
        const gDist = Math.sqrt(gdx * gdx + gdy * gdy) + 0.001;
        const ringBand = Math.exp(-Math.pow(gDist - gustRadius, 2) * 0.35);
        const fade = Math.max(0, 1 - gustAge / 2.0);
        const wave = ringBand * fade * 0.45;
        ix += (gdx / gDist) * wave;
        iy += (gdy / gDist) * wave;
        tiltY += (gdx / gDist) * wave * 0.5;
      }

      bloomData.renderPos[i3] = THREE.MathUtils.damp(
        bloomData.renderPos[i3],
        bloomData.pos[i3] + ix,
        7.5,
        dt,
      );
      bloomData.renderPos[i3 + 1] = THREE.MathUtils.damp(
        bloomData.renderPos[i3 + 1],
        bloomData.pos[i3 + 1] + iy,
        7.5,
        dt,
      );
      bloomData.renderPos[i3 + 2] = THREE.MathUtils.damp(
        bloomData.renderPos[i3 + 2],
        zNow + iz,
        7.5,
        dt,
      );

      bloomData.rot[i3] += bloomData.spin[i3] * dt;
      bloomData.rot[i3 + 1] += bloomData.spin[i3 + 1] * dt;
      bloomData.rot[i3 + 2] += bloomData.spin[i3 + 2] * dt;

      // ── Layered Initial Bloom + Continuous Re-Blooming Waves ─────────────────
      const initT = THREE.MathUtils.clamp(
        (elapsed - bloomData.bloomDelay[i]) / 1.05,
        0,
        1,
      );
      const initBloom = evalBloomCurve(initT);

      // Periodic staggered re-bloom wave across all layers so flowers keep blooming
      const period = bloomData.cyclePeriod[i];
      const cycTime = (elapsed + bloomData.cycleOffset[i]) % period;
      let cycleBloom = 1.0;
      if (elapsed > 2.8 && cycTime < 2.2) {
        if (cycTime < 0.7) {
          // Gently close into bud
          const c = cycTime / 0.7;
          cycleBloom = 1.0 - 0.85 * (c * c * (3 - 2 * c));
        } else {
          // Blossom open again from bud to lush flower!
          const o = (cycTime - 0.7) / 1.5;
          cycleBloom = 0.15 + 0.85 * evalBloomCurve(o);
        }
      }

      // Wrap-triggered fresh bud bloom
      const wrapElapsed = elapsed - bloomData.wrapRebloomAt[i];
      const wrapBloom =
        wrapElapsed >= 0 && wrapElapsed < 1.3
          ? evalBloomCurve(wrapElapsed / 1.3)
          : 1.0;

      // Subtle living petal breathing wave
      const breathPulse = 0.96 + 0.06 * Math.sin(now * 1.15 + bloomData.phase[i]);
      const combinedBloom = initBloom * cycleBloom * wrapBloom;
      const unfurlRemaining = Math.max(0, 1 - Math.min(1, combinedBloom));

      const rz = bloomData.renderPos[i3 + 2];
      const farFade =
        rz < -10.5 ? THREE.MathUtils.clamp((rz + 12.1) / 1.6, 0.001, 1) : 1.0;
      const nearFade =
        rz > 3.6 ? THREE.MathUtils.clamp((5.0 - rz) / 1.4, 0.001, 1) : 1.0;

      dummy.position.set(
        bloomData.renderPos[i3],
        bloomData.renderPos[i3 + 1],
        rz,
      );
      dummy.rotation.set(
        Math.sin(bloomData.rot[i3]) * 0.38 + tiltX + unfurlRemaining * 0.52,
        Math.sin(bloomData.rot[i3 + 1]) * 0.42 + tiltY,
        bloomData.rot[i3 + 2] + unfurlRemaining * 0.85 * (i % 2 === 0 ? 1 : -1),
      );
      dummy.scale.setScalar(
        bloomData.scale[i] * combinedBloom * breathPulse * farFade * nearFade,
      );
      dummy.updateMatrix();

      bloomRefs.current[bloomData.typeIdx[i]]?.setMatrixAt(
        bloomData.localIdx[i],
        dummy.matrix,
      );
    }

    bloomRefs.current.forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });

    // 4. Update 420 smoothly drifting photographic petals in connected air currents
    const petalIntro = Math.min(1, elapsed / 1.4);
    const petalEase = petalIntro * petalIntro * (3 - 2 * petalIntro);

    for (let i = 0; i < TOTAL_PETALS; i++) {
      const i3 = i * 3;
      const ph = petalData.phase[i];

      const windX =
        Math.sin(now * 0.48 + ph + petalData.pos[i3 + 1] * 0.22) * 0.28;
      const windY = Math.cos(now * 0.4 + ph) * 0.08;

      let pushX = 0;
      let pushY = 0;
      const dx = petalData.pos[i3] - smoothPtr.current.x;
      const dy = petalData.pos[i3 + 1] - smoothPtr.current.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 10.0) {
        const d = Math.sqrt(d2) + 0.001;
        const f = (1 - d / 3.16) * (1 - d / 3.16) * 1.45;
        pushX = (dx / d) * f + ptrVel.current.x * 0.02;
        pushY = (dy / d) * f + 0.32 * f + ptrVel.current.y * 0.02;
      }

      petalData.pos[i3] += (petalData.vel[i3] + windX + pushX) * dt;
      petalData.pos[i3 + 1] += (petalData.vel[i3 + 1] + windY + pushY) * dt;
      petalData.pos[i3 + 2] += petalData.vel[i3 + 2] * dt;

      if (petalData.pos[i3 + 1] < -9.0) {
        petalData.pos[i3 + 1] = 9.0;
        petalData.pos[i3] = (Math.random() - 0.5) * 24;
      }
      if (petalData.pos[i3 + 1] > 9.8) petalData.pos[i3 + 1] = -8.6;
      if (petalData.pos[i3] > 14.0) petalData.pos[i3] = -14.0;
      if (petalData.pos[i3] < -14.0) petalData.pos[i3] = 14.0;
      if (petalData.pos[i3 + 2] > 7.8) {
        petalData.pos[i3 + 2] = -9.5;
        petalData.pos[i3] = (Math.random() - 0.5) * 20;
        petalData.pos[i3 + 1] = (Math.random() - 0.3) * 14;
      }
      if (petalData.pos[i3 + 2] < -10.5) petalData.pos[i3 + 2] = 5.2;

      petalData.rot[i3] += petalData.spin[i3] * dt;
      petalData.rot[i3 + 1] += petalData.spin[i3 + 1] * dt;
      petalData.rot[i3 + 2] += petalData.spin[i3 + 2] * dt;

      const pz = petalData.pos[i3 + 2];
      const petalNearFade =
        pz > 6.6 ? THREE.MathUtils.clamp((7.8 - pz) / 1.2, 0.001, 1) : 1.0;

      dummy.position.set(petalData.pos[i3], petalData.pos[i3 + 1], pz);
      dummy.rotation.set(
        petalData.rot[i3],
        petalData.rot[i3 + 1],
        petalData.rot[i3 + 2],
      );
      dummy.scale.setScalar(petalData.scale[i] * petalEase * petalNearFade);
      dummy.updateMatrix();

      const pType = i % PETAL_TEXTURES.length;
      const pLocal = Math.floor(i / PETAL_TEXTURES.length);
      petalRefs.current[pType]?.setMatrixAt(pLocal, dummy.matrix);
    }

    petalRefs.current.forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group visible={active}>
      {/* Deep panoramic real flower garden backdrop */}
      <mesh
        ref={canopyMeshRef}
        position={[0, 0, -15.4]}
        geometry={geometries.canopyWall}
        material={materials.canopyMat}
      />

      {/* 440 Cohesive Layered 3D Botanical Flower Cutouts */}
      {FLOWER_TEXTURES.map((url, idx) => (
        <instancedMesh
          key={url}
          ref={(el) => {
            bloomRefs.current[idx] = el;
          }}
          args={[geometries.bloomCard, materials.flowerMats[idx], BLOOMS_PER_TYPE]}
          frustumCulled={false}
        />
      ))}

      {/* 420 Gently Drifting Photographic Petals */}
      {PETAL_TEXTURES.map((url, idx) => (
        <instancedMesh
          key={url}
          ref={(el) => {
            petalRefs.current[idx] = el;
          }}
          args={[geometries.petalCard, materials.petalMats[idx], PETALS_PER_TYPE]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};
