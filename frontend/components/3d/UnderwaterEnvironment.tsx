'use client';

import type { ReactNode } from 'react';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

type UnderwaterEnvironmentProps = {
  children?: ReactNode;
  clarity?: number;
  causticIntensity?: number;
  bubbleCount?: number;
  current?: readonly [number, number];
};

const CAUSTIC_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const CAUSTIC_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uIntensity;
void main() {
  vec2 p = vUv * vec2(22.0, 16.0);
  float t = uTime * 0.22;
  p += 0.3 * sin(p.yx * 0.8 + vec2(t, -t * 1.3));
  float cells = abs(sin(p.x + sin(p.y + t)) * sin(p.y * 0.9 - t + sin(p.x * 0.7)));
  float caustic = pow(clamp(1.0 - cells, 0.0, 1.0), 12.0);
  vec3 deep = vec3(0.015, 0.12, 0.19);
  vec3 light = vec3(0.2, 0.86, 0.94);
  vec3 color = mix(deep, light, caustic * uIntensity);
  float alpha = 0.28 + caustic * 0.58 * uIntensity;
  gl_FragColor = vec4(color, alpha);
}`;

const BUBBLE_VERTEX = `
attribute float aSeed;
uniform float uTime;
uniform vec2 uCurrent;
varying float vSeed;
void main() {
  vec3 p = position;
  float speed = 0.25 + aSeed * 0.5;
  p.y = mod(p.y + uTime * speed + 5.0, 10.0) - 5.0;
  p.x += sin(uTime * 0.45 + aSeed * 6.28318) * 0.16 + uCurrent.x * uTime * 0.025;
  p.z += cos(uTime * 0.3 + aSeed * 9.0) * 0.12 + uCurrent.y * uTime * 0.025;
  vec4 viewPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * viewPosition;
  gl_PointSize = clamp((2.0 + aSeed * 3.0) * (180.0 / max(1.0, -viewPosition.z)), 1.0, 8.0);
  vSeed = aSeed;
}`;

const BUBBLE_FRAGMENT = `
precision highp float;
varying float vSeed;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float radius = length(p);
  float rim = (1.0 - smoothstep(0.29, 0.5, radius)) * smoothstep(0.16, 0.29, radius);
  float glint = 1.0 - smoothstep(0.02, 0.18, length(p - vec2(-0.12, 0.12)));
  float alpha = rim * (0.25 + vSeed * 0.35) + glint * 0.35;
  if (alpha < 0.015) discard;
  gl_FragColor = vec4(vec3(0.45, 0.88, 1.0), alpha);
}`;

function CausticFloor({ intensity }: { intensity: number }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: CAUSTIC_VERTEX,
    fragmentShader: CAUSTIC_FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity },
    },
  }), []);

  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uIntensity.value = THREE.MathUtils.clamp(intensity, 0, 1);
  });

  return (
    <mesh
      position={[0, -4.8, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      material={material}
    >
      <planeGeometry args={[80, 80]} />
    </mesh>
  );
}

function SuspendedBubbles({
  count,
  current,
}: {
  count: number;
  current: readonly [number, number];
}) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let index = 0; index < count; index += 1) {
      const seed = (index * 0.61803398875) % 1;
      seeds[index] = seed;
      positions[index * 3] = seed * 18 - 9;
      positions[index * 3 + 1] = ((index * 0.754877666) % 1) * 10 - 5;
      positions[index * 3 + 2] = ((index * 0.569840291) % 1) * 14 - 7;
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    buffer.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    return buffer;
  }, [count]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: BUBBLE_VERTEX,
    fragmentShader: BUBBLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uCurrent: { value: new THREE.Vector2() },
    },
  }), []);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uCurrent.value.set(
      THREE.MathUtils.clamp(current[0], -1, 1),
      THREE.MathUtils.clamp(current[1], -1, 1),
    );
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

export default function UnderwaterEnvironment({
  children,
  clarity = 0.62,
  causticIntensity = 0.7,
  bubbleCount = 320,
  current = [0, 0],
}: UnderwaterEnvironmentProps) {
  const safeClarity = THREE.MathUtils.clamp(clarity, 0, 1);
  const safeBubbleCount = Math.floor(THREE.MathUtils.clamp(bubbleCount, 0, 1500));

  return (
    <>
      <color attach="background" args={['#031b2c']} />
      <fog attach="fog" args={['#06334a', 4, THREE.MathUtils.lerp(12, 44, safeClarity)]} />
      <ambientLight color="#4db9cf" intensity={0.65} />
      <directionalLight color="#a6f1ff" intensity={2.2} position={[-5, 8, 3]} />
      <pointLight color="#0ea5b7" intensity={18} distance={24} position={[0, 3, -3]} />
      <mesh position={[0, 5, -2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial color="#1385a1" transparent opacity={0.16} side={THREE.DoubleSide} />
      </mesh>
      <CausticFloor intensity={causticIntensity} />
      <SuspendedBubbles count={safeBubbleCount} current={current} />
      {children}
    </>
  );
}
