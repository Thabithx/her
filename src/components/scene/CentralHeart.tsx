import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createSculptedHeartGeometry } from '../../utils/geometryBuilders';
import { unlockChimeAudio } from '../../utils/chimeSound';

interface CentralHeartProps {
  visible: boolean;
  onPop: () => void;
}

const softAuraVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const softAuraFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uHover;
  uniform float uPopSurge;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float pulse = 1.0 + 0.04 * sin(uTime * 2.1);
    float core = exp(-r * r * (4.2 / pulse));
    vec3 col = mix(vec3(0.98, 0.56, 0.72), vec3(1.0, 0.92, 0.95), core);
    float alpha = core * (0.14 + uHover * 0.1 + uPopSurge * 0.55);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const CentralHeart: React.FC<CentralHeartProps> = ({ visible, onPop }) => {
  const groupRef = useRef<THREE.Group>(null);
  const heartSpinRef = useRef<THREE.Group>(null);
  const crystalMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const auraMatRef = useRef<THREE.ShaderMaterial>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const [hovered, setHovered] = useState(false);
  const appearProgressRef = useRef(0);
  const popTriggeredAtRef = useRef<number | null>(null);
  const popCallbackFiredRef = useRef(false);
  const { size } = useThree();

  const heartGeo = useMemo(() => createSculptedHeartGeometry(), []);

  useEffect(() => {
    return () => {
      heartGeo.dispose();
    };
  }, [heartGeo]);

  const auraUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uHover: { value: 0 },
      uPopSurge: { value: 0 },
    }),
    [],
  );

  useEffect(() => {
    if (!visible) {
      appearProgressRef.current = 0;
      popTriggeredAtRef.current = null;
      popCallbackFiredRef.current = false;
      setHovered(false);
      document.body.style.cursor = 'auto';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [visible]);

  const handleTap = () => {
    if (popTriggeredAtRef.current !== null) return;
    unlockChimeAudio();
    popTriggeredAtRef.current = performance.now() * 0.001;
    popCallbackFiredRef.current = false;
  };

  useFrame(({ clock, pointer }, delta) => {
    if (!visible || !groupRef.current || !heartSpinRef.current) return;

    const dt = Math.min(0.05, delta);
    const t = clock.elapsedTime;

    appearProgressRef.current = Math.min(1, appearProgressRef.current + dt * 1.35);
    const p = appearProgressRef.current;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const easeOut = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);

    // Subtle organic crystal pulse + pre-pop glow surge
    const gentlePulse = 1 + Math.sin(t * 1.9) * 0.015;
    let popSurge = 0;
    if (popTriggeredAtRef.current !== null) {
      const popElapsed = performance.now() * 0.001 - popTriggeredAtRef.current;
      popSurge = Math.min(1, popElapsed / 0.22);
      if (popElapsed >= 0.24 && !popCallbackFiredRef.current) {
        popCallbackFiredRef.current = true;
        onPop();
      }
    }

    const responsiveScale = size.width < 640 ? 0.8 : 1.04;
    const hoverScale = hovered ? 1.06 : 1.0;
    const popScale = 1 + popSurge * 0.16;
    const finalScale = Math.max(
      0.001,
      easeOut * gentlePulse * hoverScale * popScale * responsiveScale,
    );

    groupRef.current.scale.setScalar(finalScale);
    groupRef.current.position.y = Math.sin(t * 1.15) * 0.13 + 0.16;

    heartSpinRef.current.rotation.y += dt * (hovered ? 0.65 : 0.34);
    heartSpinRef.current.rotation.x = THREE.MathUtils.lerp(
      heartSpinRef.current.rotation.x,
      pointer.y * 0.14,
      dt * 3.5,
    );
    heartSpinRef.current.rotation.z = Math.sin(t * 0.78) * 0.04;

    if (crystalMatRef.current) {
      crystalMatRef.current.emissiveIntensity =
        0.04 + (hovered ? 0.05 : 0) + popSurge * 0.85;
      crystalMatRef.current.envMapIntensity = 1.65 + popSurge * 1.2;
    }

    if (lightRef.current) {
      lightRef.current.intensity = 1.2 + (hovered ? 0.8 : 0) + popSurge * 12;
    }

    if (auraMatRef.current) {
      auraMatRef.current.uniforms.uTime.value = t;
      auraMatRef.current.uniforms.uHover.value = THREE.MathUtils.lerp(
        auraMatRef.current.uniforms.uHover.value,
        hovered ? 1 : 0,
        dt * 6,
      );
      auraMatRef.current.uniforms.uPopSurge.value = popSurge;
    }
  });

  if (!visible) return null;

  return (
    <group ref={groupRef} position={[0, 0.16, 0.65]}>
      {/* Delicate soft rose-pearl aura behind the crystal ornament */}
      <mesh position={[0, 0, -0.75]} scale={[4.4, 4.4, 1]}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={auraMatRef}
          vertexShader={softAuraVertexShader}
          fragmentShader={softAuraFragmentShader}
          uniforms={auraUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Soft internal crystal illumination + brief pre-pop brighten */}
      <pointLight
        ref={lightRef}
        position={[0, 0.1, 0.4]}
        color="#ffbfd6"
        intensity={1.2}
        distance={6}
      />

      {/* Sculpted translucent pink crystal/glass ornament with real refraction */}
      <group ref={heartSpinRef}>
        <mesh geometry={heartGeo}>
          <meshPhysicalMaterial
            ref={crystalMatRef}
            color="#fff2f6"
            transmission={0.96}
            thickness={1.85}
            ior={1.54}
            attenuationColor="#f26b9d"
            attenuationDistance={1.32}
            roughness={0.032}
            metalness={0.0}
            clearcoat={1.0}
            clearcoatRoughness={0.025}
            specularIntensity={1.0}
            specularColor="#ffffff"
            iridescence={0.2}
            iridescenceIOR={1.36}
            reflectivity={0.95}
            envMapIntensity={1.65}
            emissive="#ffd6e5"
            emissiveIntensity={0.04}
          />
        </mesh>
      </group>

      {/* Generous invisible hit sphere for effortless desktop/mobile tapping */}
      <mesh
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
          handleTap();
        }}
      >
        <sphereGeometry args={[1.65, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};
