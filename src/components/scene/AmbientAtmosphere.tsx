import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { SceneStage } from '../../types/experience';

interface AmbientAtmosphereProps {
  stage: SceneStage;
  closeProgress: number;
}

const STARDUST_COUNT = 420;

const stardustVertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vec3 p = position;
    p.y += sin(uTime * 0.35 + aPhase) * 0.45;
    p.x += cos(uTime * 0.28 + aPhase * 1.3) * 0.35;
    p.z += sin(uTime * 0.22 + aPhase * 0.7) * 0.35;

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * (260.0 / max(1.0, -mvPosition.z));
    float twinkle = 0.45 + 0.55 * sin(uTime * 1.4 + aPhase * 3.1);
    vAlpha = twinkle * uIntensity;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const stardustFragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.1);
    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`;

const auraVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const auraFragmentShader = /* glsl */ `
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    float breathe = 1.0 + 0.06 * sin(uTime * 1.2);
    float falloff = exp(-dist * dist * (2.6 / breathe));
    vec3 col = mix(uColorOuter, uColorInner, smoothstep(0.9, 0.0, dist));
    gl_FragColor = vec4(col, falloff * uOpacity);
  }
`;

export const AmbientAtmosphere: React.FC<AmbientAtmosphereProps> = ({
  stage,
  closeProgress,
}) => {
  const dustMatRef = useRef<THREE.ShaderMaterial>(null);
  const auraMatRef = useRef<THREE.ShaderMaterial>(null);

  const { positions, sizes, phases, colors } = useMemo(() => {
    const pos = new Float32Array(STARDUST_COUNT * 3);
    const sz = new Float32Array(STARDUST_COUNT);
    const ph = new Float32Array(STARDUST_COUNT);
    const col = new Float32Array(STARDUST_COUNT * 3);

    const palette = [
      new THREE.Color('#f9a8c8'),
      new THREE.Color('#ffd4e8'),
      new THREE.Color('#f7b8d0'),
      new THREE.Color('#e8729e'),
    ];

    for (let i = 0; i < STARDUST_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 26;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 18 - 2;
      sz[i] = 0.22 + Math.random() * 0.62;
      ph[i] = Math.random() * Math.PI * 2;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }

    return { positions: pos, sizes: sz, phases: ph, colors: col };
  }, []);

  const dustUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uIntensity: { value: 0.65 },
    }),
    [],
  );

  const auraUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.48 },
      uColorInner: { value: new THREE.Color('#6b1339') },
      uColorOuter: { value: new THREE.Color('#18040e') },
    }),
    [],
  );

  const targetInner = useMemo(() => new THREE.Color(), []);
  const targetOuter = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const dt = Math.min(0.05, delta);

    if (dustMatRef.current) {
      dustMatRef.current.uniforms.uTime.value = t;
      const targetDust =
        stage === 'eye_instruction'
          ? 0.45
          : stage === 'eye_closing'
            ? 0.55 + closeProgress * 0.35
            : stage === 'eye_opening'
              ? 0.95
              : 0.85;
      dustMatRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        dustMatRef.current.uniforms.uIntensity.value,
        targetDust,
        dt * 3,
      );
    }

    if (auraMatRef.current) {
      auraMatRef.current.uniforms.uTime.value = t;

      let targetOp = 0.48;
      if (stage === 'eye_instruction') {
        targetInner.set('#6b1339');
        targetOuter.set('#18040e');
        targetOp = 0.46;
      } else if (stage === 'eye_closing') {
        targetInner.set('#a82e5c').lerp(new THREE.Color('#e8997a'), closeProgress);
        targetOuter.set('#220613');
        targetOp = 0.52 + closeProgress * 0.28;
      } else if (stage === 'eye_opening') {
        targetInner.set('#f4b49a');
        targetOuter.set('#4d102b');
        targetOp = 0.72;
      } else {
        // Fade velvet aura softly down once the daylight flower garden opens
        targetInner.set('#ffd6e8');
        targetOuter.set('#fceaf2');
        targetOp = 0.06;
      }

      auraMatRef.current.uniforms.uColorInner.value.lerp(targetInner, dt * 2.5);
      auraMatRef.current.uniforms.uColorOuter.value.lerp(targetOuter, dt * 2.5);
      auraMatRef.current.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        auraMatRef.current.uniforms.uOpacity.value,
        targetOp,
        dt * 2.5,
      );
    }
  });

  return (
    <group>
      {/* Atmospheric background glow */}
      <mesh position={[0, 0, -14]} scale={[34, 24, 1]}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={auraMatRef}
          vertexShader={auraVertexShader}
          fragmentShader={auraFragmentShader}
          uniforms={auraUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Floating stardust motes */}
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={STARDUST_COUNT}
            array={positions}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-aSize"
            count={STARDUST_COUNT}
            array={sizes}
            itemSize={1}
          />
          <bufferAttribute
            attach="attributes-aPhase"
            count={STARDUST_COUNT}
            array={phases}
            itemSize={1}
          />
          <bufferAttribute
            attach="attributes-aColor"
            count={STARDUST_COUNT}
            array={colors}
            itemSize={3}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={dustMatRef}
          vertexShader={stardustVertexShader}
          fragmentShader={stardustFragmentShader}
          uniforms={dustUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};
