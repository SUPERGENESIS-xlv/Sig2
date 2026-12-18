'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import rack from '@/lib/animalDemoRack.json';
import { drawScreen, SCREEN_H as H, SCREEN_W as W } from './mrScreenDraw';

/** Demo data for the Animal chart: a seeded toy rack (curves, spring, engine). Not market data. */
export const DEMO_BARS = rack.engine.length;
export const DEMO_BARS_PER_SECOND = 6;

export type DemoReading = { vortexSpeed: number; acceleration: boolean; spring: number; energy: number };

export function demoReading(bar: number): DemoReading {
  const e = rack.engine[Math.max(0, Math.min(DEMO_BARS - 1, bar))];
  return { vortexSpeed: e.omega, acceleration: e.acceleration, spring: e.spring, energy: e.energy };
}

/** Large measurement screen for the Animal chart's demo mode, drawn on a canvas texture. */
export default function MRMeasureScreen({ position = [0, 0.8, -4.4] as [number, number, number], width = 6.4 }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const lastBar = useRef(-1);
  const canvas = useMemo(() => {
    const element = document.createElement('canvas');
    element.width = W;
    element.height = H;
    return element;
  }, []);
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [canvas]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(({ clock }) => {
    const bar = Math.floor(clock.getElapsedTime() * DEMO_BARS_PER_SECOND) % (DEMO_BARS + 12);
    const shown = Math.min(bar, DEMO_BARS - 1);
    if (shown === lastBar.current) return;
    lastBar.current = shown;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawScreen(ctx, shown, rack);
    texture.needsUpdate = true;
  });
  const height = (width * H) / W;
  return (
    <group position={position}>
      <mesh ref={meshRef}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[width + 0.18, height + 0.18]} />
        <meshBasicMaterial color="#0ea5e9" toneMapped={false} transparent opacity={0.35} />
      </mesh>
    </group>
  );
}
