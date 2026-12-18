'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import * as THREE from 'three';
import UnderwaterEnvironment from '@/components/3d/UnderwaterEnvironment';

function Submersible() {
  const group = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = Math.sin(clock.elapsedTime * 0.7) * 0.16;
    group.current.rotation.z = Math.sin(clock.elapsedTime * 0.35) * 0.035;
  });

  return (
    <group ref={group} position={[0, 0, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 2.4, 32]} />
        <meshStandardMaterial color="#e5b84b" metalness={0.52} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.5, 0.15]}>
        <sphereGeometry args={[0.43, 24, 16]} />
        <meshPhysicalMaterial color="#42c6d6" metalness={0.2} roughness={0.12} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, 0, 1.18]}>
        <sphereGeometry args={[0.2, 20, 16]} />
        <meshBasicMaterial color="#b9f5ff" />
      </mesh>
      <pointLight position={[0, 0, 1.55]} color="#83ecff" intensity={14} distance={12} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.62, -0.5, -0.1]} rotation={[0, 0, side * -0.18]}>
          <boxGeometry args={[0.9, 0.08, 0.55]} />
          <meshStandardMaterial color="#b89038" metalness={0.4} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export default function UnderwaterDemoPage() {
  const [clarity, setClarity] = useState(0.62);
  const [caustics, setCaustics] = useState(0.7);

  return (
    <main className="min-h-screen bg-[#03111d] text-cyan-50">
      <section className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-cyan-400">ChartUI / Rendering Lab</p>
            <h1 className="mt-2 text-3xl font-semibold">Underwater field</h1>
            <p className="mt-2 max-w-2xl text-sm text-cyan-100/65">
              Procedural caustics, depth fog, suspended particles, and a normalized current field.
              Rendering demo only; no real ocean measurements are implied.
            </p>
          </div>
          <div className="grid gap-3 text-xs text-cyan-100/80 sm:grid-cols-2">
            <label className="grid gap-1">
              <span>Water clarity</span>
              <input aria-label="Water clarity" type="range" min="0" max="1" step="0.01" value={clarity} onChange={(event) => setClarity(Number(event.target.value))} />
            </label>
            <label className="grid gap-1">
              <span>Caustic intensity</span>
              <input aria-label="Caustic intensity" type="range" min="0" max="1" step="0.01" value={caustics} onChange={(event) => setCaustics(Number(event.target.value))} />
            </label>
          </div>
        </header>

        <div className="relative h-[70vh] min-h-[420px] overflow-hidden rounded-2xl border border-cyan-300/15 bg-[#04263a]">
          <Canvas camera={{ position: [0, 1.2, 9], fov: 48, near: 0.1, far: 80 }} dpr={[1, 1.5]}>
            <UnderwaterEnvironment clarity={clarity} causticIntensity={caustics} current={[0.25, -0.1]}>
              <Submersible />
            </UnderwaterEnvironment>
          </Canvas>
          <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-cyan-200/15 bg-slate-950/45 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-100/70">
            procedural preview / fixed local parameters
          </div>
        </div>
      </section>
    </main>
  );
}
