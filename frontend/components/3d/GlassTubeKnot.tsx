'use client';
/**
 * Glass tube tied in a knot with one stream of matter per chamber (up to 6).
 * Input is a decoded scene: per-chamber curve readings on the fixed -1..+1 axis (see kaggle/lego_circuit/make_tube.py)
 * plus a `.tubespec` description. It draws structure only; it never takes pixels, never calls a network, never stores anything.
 * Toy data unless you supply your own series. Not a signal, not advice.
 */
import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { MeshTransmissionMaterial, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';

export interface TubeSpec {
  kind: 'trefoil' | 'figure_eight' | 'torus_knot';
  radius: number; turns: number; lanes: number; bloom: number; samples: number; palette: string[];
}
export interface GlassTubeScene { chambers: string[]; curves: Record<string, number[]>; n: number; tubespec: TubeSpec }

const PARTS = 26;
const HIT = 0.045 / 2.6; // collision distance in scene units (tube is scaled below)

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

class KnotCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private kind: TubeSpec['kind'], private turns: number) { super(); }
  getPoint(u: number, target = new THREE.Vector3()) {
    const t = u * Math.PI * 2;
    if (this.kind === 'figure_eight') {
      return target.set((2 + Math.cos(2 * t)) * Math.cos(3 * t) * 0.6, (2 + Math.cos(2 * t)) * Math.sin(3 * t) * 0.6, Math.sin(4 * t));
    }
    if (this.kind === 'torus_knot') { // T(p, q), q = smallest number >= 2 sharing no factor with p, so it is one closed knot
      const p = Math.max(2, Math.round(this.turns)); let q = 2;
      while (gcd(p, q) !== 1) q++;
      const r = 2 + Math.cos(q * t);
      return target.set(r * Math.cos(p * t) * 0.6, r * Math.sin(p * t) * 0.6, Math.sin(q * t));
    }
    return target.set(Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t));
  }
}

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));
function reading(curve: number[] | undefined, bar: number) {
  if (!curve || curve.length === 0) return 0;
  const i = Math.floor(bar) % curve.length, j = (i + 1) % curve.length, w = bar - Math.floor(bar);
  return clamp1(curve[i] * (1 - w) + curve[j] * w);
}

function Tube({ scene, playing, barsPerSecond }: { scene: GlassTubeScene; playing: boolean; barsPerSecond: number }) {
  const mm = scene.tubespec;
  const lanes = Math.min(6, mm.lanes, scene.chambers.length);
  const curve = useMemo(() => new KnotCurve(mm.kind, mm.turns), [mm.kind, mm.turns]);
  const frames = useMemo(() => curve.computeFrenetFrames(mm.samples, true), [curve, mm.samples]);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, mm.samples, mm.radius, 24, true), [curve, mm.samples, mm.radius]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ring = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => mm.palette.map((c) => new THREE.Color(c)), [mm.palette]);
  const flashes = useRef<{ p: THREE.Vector3; life: number }[]>([]);

  useFrame((_, dt) => {
    if (!mesh.current || !ring.current) return;
    if (playing) clock.current += Math.min(dt, 0.05);
    const t = clock.current, bar = (t * barsPerSecond) % Math.max(1, scene.n - 1);
    const pos: { k: number; p: THREE.Vector3 }[] = [];
    let idx = 0;
    for (let k = 0; k < lanes; k++) {
      const v = reading(scene.curves[scene.chambers[k]], bar);
      for (let q = 0; q < PARTS; q++) {
        const u = (q / PARTS + t * (0.03 + 0.012 * k) + k * 0.07) % 1;
        const f = Math.floor(u * mm.samples) % mm.samples;
        const c = curve.getPointAt(u), n = frames.normals[f], b = frames.binormals[f];
        const ang = (k * Math.PI) / 3 + u * 6 + v * Math.PI * 0.9;           // lane drifts with the reading
        const rr = mm.radius * (0.35 + 0.25 * (v + 1) / 2);
        const p = c.clone().addScaledVector(n, Math.cos(ang) * rr).addScaledVector(b, Math.sin(ang) * rr);
        tmp.position.copy(p); tmp.scale.setScalar(0.035); tmp.updateMatrix();
        mesh.current.setMatrixAt(idx, tmp.matrix); mesh.current.setColorAt(idx, colors[k]);
        pos.push({ k, p }); idx++;
      }
    }
    mesh.current.count = idx;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      if (pos[i].k !== pos[j].k && pos[i].p.distanceTo(pos[j].p) < HIT && flashes.current.length < 24)
        flashes.current.push({ p: pos[i].p.clone(), life: 1 });
    }
    let r = 0;
    flashes.current = flashes.current.filter((f) => (f.life -= dt * 2.5) > 0);
    for (const f of flashes.current) {
      tmp.position.copy(f.p); tmp.scale.setScalar(0.05 + (1 - f.life) * 0.25); tmp.updateMatrix();
      ring.current.setMatrixAt(r++, tmp.matrix);
    }
    ring.current.count = r; ring.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group scale={0.9}>
      <mesh geometry={geo}>
        <MeshTransmissionMaterial transmission={1} thickness={0.25} roughness={0.05} ior={1.45} chromaticAberration={0.04}
          backside={false} samples={4} resolution={512} color="#cfe6ff" />
      </mesh>
      <instancedMesh ref={mesh} args={[undefined, undefined, PARTS * 6]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={ring} args={[undefined, undefined, 24]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export default function GlassTubeKnot({ scene, playing = true, barsPerSecond = 1.5, height = 480, aspect, onCanvas }:
  { scene: GlassTubeScene; playing?: boolean; barsPerSecond?: number; height?: number; aspect?: number; onCanvas?: (el: HTMLCanvasElement) => void }) {
  return (
    <div style={{ width: '100%', ...(aspect ? { aspectRatio: String(aspect) } : { height }), background: '#050810', borderRadius: 10 }}>
      <Canvas camera={{ position: [0, 0, 11], fov: 45 }} dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }} onCreated={({ gl }) => onCanvas?.(gl.domElement)}>
        <color attach="background" args={['#050810']} />
        <ambientLight intensity={0.4} />
        <pointLight position={[6, 6, 8]} intensity={40} />
        <Tube scene={scene} playing={playing} barsPerSecond={barsPerSecond} />
        <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.8} />
        <EffectComposer>
          <Bloom intensity={scene.tubespec.bloom} luminanceThreshold={0.6} mipmapBlur />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
