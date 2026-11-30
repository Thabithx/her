import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createCurvedPetalCardGeometry } from '../../utils/geometryBuilders';

interface HeartExplosionProps {
  active: boolean;
}

const PETAL_TEXTURES = Array.from(
  { length: 12 },
  (_, i) => `/flowers/petal-${i + 1}.png`,
);

// 1,200 genuine photographic petals across all 12 rose, peony, sakura & ivory petal cutouts
const PETALS_PER_SHAPE = 100;
const TOTAL_EXPLOSION_PETALS = PETAL_TEXTURES.length * PETALS_PER_SHAPE;

export const HeartExplosion: React.FC<HeartExplosionProps> = ({ active }) => {
  const petalMeshRefs = useRef<Array<THREE.InstancedMesh | null>>(
    new Array(PETAL_TEXTURES.length).fill(null),
  );
  const ringRef = useRef<THREE.Mesh>(null);
  const flashLightRef = useRef<THREE.PointLight>(null);

  const startedAtRef = useRef<number | null>(null);
  const smoothPtr = useRef(new THREE.Vector2(0, 0));
  const { viewport } = useThree();

  const petalGeo = useMemo(() => createCurvedPetalCardGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    return PETAL_TEXTURES.map((url) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    });
  }, []);

  const materials = useMemo(
    () =>
      textures.map(
        (tex) =>
          new THREE.MeshStandardMaterial({
            map: tex,
            transparent: false,
            alphaTest: 0.24,
            depthWrite: true,
            side: THREE.DoubleSide,
            roughness: 0.88,
            metalness: 0.0,
            envMapIntensity: 0.18,
          }),
      ),
    [textures],
  );

  useEffect(() => {
    return () => {
      petalGeo.dispose();
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    };
  }, [petalGeo, textures, materials]);

  // 1,200 explosion petals shooting outward in 360°, toward the camera, and into depth,
  // then transitioning seamlessly into gentle floating & falling garden petals.
  const petalData = useMemo(() => {
    const pos = new Float32Array(TOTAL_EXPLOSION_PETALS * 3);
    const vel = new Float32Array(TOTAL_EXPLOSION_PETALS * 3);
    const rot = new Float32Array(TOTAL_EXPLOSION_PETALS * 3);
    const spin = new Float32Array(TOTAL_EXPLOSION_PETALS * 3);
    const scale = new Float32Array(TOTAL_EXPLOSION_PETALS);
    const phase = new Float32Array(TOTAL_EXPLOSION_PETALS);
    const zone = new Uint8Array(TOTAL_EXPLOSION_PETALS); // 0: camera-rush, 1: radial burst, 2: deep burst

    for (let i = 0; i < TOTAL_EXPLOSION_PETALS; i++) {
      const i3 = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r0 = Math.random() * 0.48;

      // Start clustered inside the crystal heart at [0, 0.16, 0.65]
      pos[i3] = Math.sin(phi) * Math.cos(theta) * r0;
      pos[i3 + 1] = Math.sin(phi) * Math.sin(theta) * r0 + 0.16;
      pos[i3 + 2] = Math.cos(phi) * r0 + 0.65;

      const roll = i % 10;
      let vx = 0;
      let vy = 0;
      let vz = 0;

      if (roll < 4) {
        // 40%: Dramatic 3D wave rushing directly toward & past the camera lens
        zone[i] = 0;
        const spread = 0.65 + Math.random() * 0.65;
        const speedZ = 6.2 + Math.random() * 11.5;
        vx = Math.cos(theta) * (1.8 + Math.random() * 5.8) * spread;
        vy = Math.sin(theta) * (1.4 + Math.random() * 4.6) * spread + 0.6;
        vz = speedZ;
      } else if (roll < 8) {
        // 40%: Wide radial & upward botanical fountain across the screen
        zone[i] = 1;
        const radialSpeed = 4.2 + Math.random() * 9.5;
        vx = Math.cos(theta) * Math.sin(phi) * radialSpeed * 1.25;
        vy = Math.sin(theta) * Math.sin(phi) * radialSpeed * 0.95 + 2.2;
        vz = (Math.random() - 0.35) * 4.2;
      } else {
        // 20%: Shooting deep back into the flower garden
        zone[i] = 2;
        const backSpeed = 4.5 + Math.random() * 8.0;
        vx = Math.cos(theta) * backSpeed * 0.95;
        vy = Math.sin(theta) * backSpeed * 0.78 + 0.9;
        vz = -(3.5 + Math.random() * 8.5);
      }

      vel[i3] = vx;
      vel[i3 + 1] = vy;
      vel[i3 + 2] = vz;

      rot[i3] = Math.random() * Math.PI * 2;
      rot[i3 + 1] = Math.random() * Math.PI * 2;
      rot[i3 + 2] = Math.random() * Math.PI * 2;

      // Rich organic tumbling spin
      const spinAmp = 1.6 + Math.random() * 3.8;
      spin[i3] = (Math.random() - 0.5) * spinAmp;
      spin[i3 + 1] = (Math.random() - 0.5) * spinAmp;
      spin[i3 + 2] = (Math.random() - 0.5) * spinAmp * 0.9;

      scale[i] = 0.19 + Math.random() * 0.34;
      phase[i] = Math.random() * Math.PI * 2;
    }

    return { pos, vel, rot, spin, scale, phase, zone };
  }, []);

  useFrame(({ clock, pointer }, delta) => {
    if (!active) {
      startedAtRef.current = null;
      return;
    }

    const now = clock.elapsedTime;
    if (startedAtRef.current === null) {
      startedAtRef.current = now;
    }
    const elapsed = now - startedAtRef.current;
    const dt = Math.min(0.04, delta);

    smoothPtr.current.x = THREE.MathUtils.lerp(
      smoothPtr.current.x,
      pointer.x * (viewport.width * 0.55),
      dt * 6,
    );
    smoothPtr.current.y = THREE.MathUtils.lerp(
      smoothPtr.current.y,
      pointer.y * (viewport.height * 0.55),
      dt * 6,
    );

    if (flashLightRef.current) {
      flashLightRef.current.intensity = Math.max(0, 10 * Math.exp(-elapsed * 3.4));
    }

    if (ringRef.current) {
      const s = 0.35 + elapsed * 11.0;
      ringRef.current.scale.setScalar(s);
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.42 * Math.exp(-elapsed * 2.8));
    }

    // Smooth aerodynamic air drag transitioning from explosive burst into continuous garden float
    const burstScale = Math.min(1, elapsed / 0.18);
    const drag = elapsed < 1.35 ? Math.pow(0.24, dt) : Math.pow(0.55, dt);

    for (let i = 0; i < TOTAL_EXPLOSION_PETALS; i++) {
      const i3 = i * 3;
      const ph = petalData.phase[i];
      const zn = petalData.zone[i];

      // Ambient gentle floating currents after initial burst
      const settleMix = Math.min(1, Math.max(0, (elapsed - 0.95) / 1.4));
      const windX = Math.sin(now * 0.65 + ph + petalData.pos[i3 + 1] * 0.28) * 0.72;
      const windY = -0.34 + Math.cos(now * 0.48 + ph) * 0.14;
      const windZ =
        zn === 0
          ? 0.45 + Math.sin(now * 0.32 + ph) * 0.25
          : zn === 2
            ? -0.22 + Math.cos(now * 0.3 + ph) * 0.2
            : Math.sin(now * 0.36 + ph) * 0.25;

      petalData.vel[i3] = petalData.vel[i3] * drag + windX * settleMix * dt * 1.8;
      petalData.vel[i3 + 1] =
        petalData.vel[i3 + 1] * drag +
        (elapsed < 1.2 ? -0.9 * dt : windY * settleMix * dt * 1.6);
      petalData.vel[i3 + 2] =
        petalData.vel[i3 + 2] * drag + windZ * settleMix * dt * 1.4;

      // Subtle interactive breeze push from cursor
      let pushX = 0;
      let pushY = 0;
      const dx = petalData.pos[i3] - smoothPtr.current.x;
      const dy = petalData.pos[i3 + 1] - smoothPtr.current.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 8.5) {
        const d = Math.sqrt(d2) + 0.001;
        const f = Math.pow(1 - d / 2.92, 2) * 1.65;
        pushX = (dx / d) * f;
        pushY = (dy / d) * f + 0.3 * f;
      }

      petalData.pos[i3] += (petalData.vel[i3] + pushX) * dt;
      petalData.pos[i3 + 1] += (petalData.vel[i3 + 1] + pushY) * dt;
      petalData.pos[i3 + 2] += petalData.vel[i3 + 2] * dt;

      // Wrap petals continuously through the scene after flying past camera or out of bounds
      if (petalData.pos[i3 + 2] > 8.15) {
        petalData.pos[i3 + 2] = -9.5 - Math.random() * 2.5;
        petalData.pos[i3] = (Math.random() - 0.5) * 20;
        petalData.pos[i3 + 1] = (Math.random() - 0.3) * 14;
        petalData.vel[i3 + 2] = 0.35 + Math.random() * 0.7;
      }
      if (petalData.pos[i3 + 2] < -13.5) {
        petalData.pos[i3 + 2] = 5.2;
      }
      if (petalData.pos[i3 + 1] < -9.2) {
        petalData.pos[i3 + 1] = 8.8 + Math.random() * 1.4;
        petalData.pos[i3] = (Math.random() - 0.5) * 22;
        petalData.pos[i3 + 2] = -7 + Math.random() * 12;
      }
      if (petalData.pos[i3 + 1] > 10.6) petalData.pos[i3 + 1] = -8.4;
      if (petalData.pos[i3] > 14.5) petalData.pos[i3] = -14.5;
      if (petalData.pos[i3] < -14.5) petalData.pos[i3] = 14.5;

      const spinSlowdown = 1 - settleMix * 0.62;
      petalData.rot[i3] += petalData.spin[i3] * spinSlowdown * dt;
      petalData.rot[i3 + 1] += petalData.spin[i3 + 1] * spinSlowdown * dt;
      petalData.rot[i3 + 2] += petalData.spin[i3 + 2] * spinSlowdown * dt;

      dummy.position.set(
        petalData.pos[i3],
        petalData.pos[i3 + 1],
        petalData.pos[i3 + 2],
      );
      dummy.rotation.set(
        petalData.rot[i3],
        petalData.rot[i3 + 1],
        petalData.rot[i3 + 2],
      );
      dummy.scale.setScalar(petalData.scale[i] * burstScale);
      dummy.updateMatrix();

      const pType = i % PETAL_TEXTURES.length;
      const pLocal = Math.floor(i / PETAL_TEXTURES.length);
      petalMeshRefs.current[pType]?.setMatrixAt(pLocal, dummy.matrix);
    }

    petalMeshRefs.current.forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  });

  if (!active) return null;

  return (
    <group>
      <pointLight
        ref={flashLightRef}
        position={[0, 0.16, 0.9]}
        color="#ffe0ec"
        intensity={10}
        distance={14}
      />

      {/* Soft luminous shockwave aura ring on burst */}
      <mesh ref={ringRef} position={[0, 0.16, 0.65]}>
        <ringGeometry args={[0.92, 1.0, 64]} />
        <meshBasicMaterial
          color="#ffdbe8"
          transparent
          opacity={0.42}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* 1,200 Real Photographic Petals Bursting & Floating in 3D */}
      {PETAL_TEXTURES.map((url, idx) => (
        <instancedMesh
          key={url}
          ref={(el) => {
            petalMeshRefs.current[idx] = el;
          }}
          args={[petalGeo, materials[idx], PETALS_PER_SHAPE]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
};
