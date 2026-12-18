"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Line, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import styles from "./eternal-chess.module.css";

type Position = { row: number; column: number };
type Props = {
  fairyPosition: Position;
  lunaPosition: Position;
  onCanvasReady: (canvas: HTMLCanvasElement) => void;
};

const BOARD_CELLS = Array.from({ length: 64 }, (_, index) => ({
  row: Math.floor(index / 8),
  column: index % 8,
}));

function toWorld(position: Position): [number, number, number] {
  return [position.column - 3.5, 0.13, position.row - 3.5];
}

function crystalRoute(reverse: boolean): [number, number, number][] {
  return Array.from({ length: 8 }, (_, step) => [
    (reverse ? 3.5 - step : step - 3.5),
    0.064,
    3.5 - step,
  ]);
}

function CrystalMaterial({ color }: { color: string }) {
  return (
    <meshPhysicalMaterial
      color={color}
      emissive={color}
      emissiveIntensity={0.15}
      roughness={0.045}
      metalness={0.12}
      transmission={0.86}
      thickness={0.8}
      ior={1.48}
      clearcoat={1}
      clearcoatRoughness={0.04}
      transparent
      opacity={0.82}
      flatShading
    />
  );
}

function CrystalSkull({
  position,
  color,
  shadow,
  phase,
}: {
  position: Position;
  color: string;
  shadow: string;
  phase: number;
}) {
  const root = useRef<THREE.Group>(null);
  const [x, , z] = toWorld(position);

  useFrame(({ clock }) => {
    if (!root.current) return;
    const time = clock.elapsedTime + phase;
    root.current.position.y = 0.13 + Math.sin(time * 0.8) * 0.045;
    root.current.rotation.y = Math.sin(time * 0.32) * 0.18;
    root.current.rotation.z = Math.sin(time * 0.48) * 0.025;
  });

  return (
    <group ref={root} position={[x, 0.13, z]} scale={0.63}>
      <mesh position={[0, 0.48, 0]} scale={[0.83, 0.92, 0.68]}>
        <icosahedronGeometry args={[0.58, 2]} />
        <CrystalMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.1, 0.17]} scale={[0.5, 0.43, 0.46]}>
        <icosahedronGeometry args={[0.52, 1]} />
        <CrystalMaterial color={color} />
      </mesh>
      <mesh position={[-0.19, 0.32, 0.36]} rotation={[0, 0, 0.08]}>
        <torusGeometry args={[0.14, 0.025, 8, 24]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.34}
          roughness={0.08}
          metalness={0.18}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh position={[0.19, 0.32, 0.36]} rotation={[0, 0, -0.08]}>
        <torusGeometry args={[0.14, 0.025, 8, 24]} />
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.34}
          roughness={0.08}
          metalness={0.18}
          transparent
          opacity={0.9}
        />
      </mesh>
      <mesh position={[-0.19, 0.32, 0.365]} scale={[0.1, 0.11, 0.045]}>
        <sphereGeometry args={[1, 20, 16]} />
        <meshPhysicalMaterial color={shadow} roughness={0.2} metalness={0.2} />
      </mesh>
      <mesh position={[0.19, 0.32, 0.365]} scale={[0.1, 0.11, 0.045]}>
        <sphereGeometry args={[1, 20, 16]} />
        <meshPhysicalMaterial color={shadow} roughness={0.2} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.12, 0.43]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.085, 0.15, 3]} />
        <meshPhysicalMaterial color={shadow} roughness={0.16} metalness={0.16} />
      </mesh>
      <mesh position={[0, -0.1, 0.27]} scale={[0.42, 0.19, 0.3]}>
        <icosahedronGeometry args={[0.5, 1]} />
        <CrystalMaterial color={color} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((tooth) => (
        <mesh key={tooth} position={[tooth * 0.105, -0.13, 0.43]}>
          <boxGeometry args={[0.065, 0.08, 0.045]} />
          <meshPhysicalMaterial
            color={color}
            emissive={color}
            emissiveIntensity={0.08}
            roughness={0.12}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}
      <mesh position={[0, 0.88, 0]} rotation={[0, 0, 0.18]}>
        <octahedronGeometry args={[0.12, 0]} />
        <CrystalMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <torusGeometry args={[0.44, 0.018, 6, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

function FairyCompanion() {
  const body = useRef<THREE.Group>(null);
  const leftWing = useRef<THREE.Group>(null);
  const rightWing = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    if (body.current) body.current.position.y = 0.52 + Math.sin(time * 0.7) * 0.07;
    if (leftWing.current) leftWing.current.rotation.z = Math.sin(time * 8) * 0.42 + 0.2;
    if (rightWing.current) rightWing.current.rotation.z = -Math.sin(time * 8) * 0.42 - 0.2;
  });

  return (
    <group position={[-4.8, 0, -0.1]} scale={0.82}>
      <group ref={body}>
        <mesh position={[0, 0.98, 0]}>
          <sphereGeometry args={[0.17, 24, 20]} />
          <meshPhysicalMaterial color="#ffe7ce" roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <sphereGeometry args={[0.13, 20, 16]} />
          <meshPhysicalMaterial color="#77e9c3" roughness={0.22} metalness={0.16} />
        </mesh>
        <mesh position={[0, 0.48, 0]}>
          <coneGeometry args={[0.24, 0.42, 7]} />
          <meshPhysicalMaterial color="#1e9270" roughness={0.25} metalness={0.16} />
        </mesh>
        <mesh position={[0, 1.08, -0.035]} scale={[1.05, 0.54, 0.8]}>
          <sphereGeometry args={[0.18, 18, 14]} />
          <meshPhysicalMaterial color="#d5b77b" roughness={0.42} />
        </mesh>
        <group ref={leftWing} position={[-0.1, 0.79, -0.08]}>
          <mesh rotation={[0, 0, -0.34]} scale={[0.16, 0.38, 0.025]}>
            <sphereGeometry args={[1, 20, 16]} />
            <meshPhysicalMaterial color="#9fffea" transmission={0.72} transparent opacity={0.38} roughness={0.08} />
          </mesh>
        </group>
        <group ref={rightWing} position={[0.1, 0.79, -0.08]}>
          <mesh rotation={[0, 0, 0.34]} scale={[0.16, 0.38, 0.025]}>
            <sphereGeometry args={[1, 20, 16]} />
            <meshPhysicalMaterial color="#83cfff" transmission={0.72} transparent opacity={0.38} roughness={0.08} />
          </mesh>
        </group>
        <mesh position={[0.27, 0.79, 0.04]} rotation={[0, 0, -0.3]}>
          <cylinderGeometry args={[0.012, 0.012, 0.42, 8]} />
          <meshStandardMaterial color="#e8d492" emissive="#d4ae55" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[0.34, 1.02, 0.04]}>
          <octahedronGeometry args={[0.075, 0]} />
          <meshBasicMaterial color="#c8fff0" />
        </mesh>
      </group>
      <pointLight position={[0, 1.1, 0.3]} color="#8df5d0" intensity={1.1} distance={2.8} />
    </group>
  );
}

function BoardScene({
  fairyPosition,
  lunaPosition,
}: Pick<Props, "fairyPosition" | "lunaPosition">) {
  return (
    <>
      <mesh position={[0, -0.16, 0]}>
        <boxGeometry args={[8.4, 0.3, 8.4]} />
        <meshStandardMaterial color="#0b1c22" metalness={0.58} roughness={0.32} />
      </mesh>
      {BOARD_CELLS.map(({ row, column }) => (
        <mesh
          key={`${row}-${column}`}
          position={[column - 3.5, 0, row - 3.5]}
          receiveShadow
        >
          <boxGeometry args={[0.98, 0.08, 0.98]} />
          <meshPhysicalMaterial
            color={(row + column) % 2 === 0 ? "#9ab5a5" : "#25464a"}
            roughness={0.38}
            metalness={0.18}
            clearcoat={0.45}
          />
        </mesh>
      ))}
      <Line points={crystalRoute(false)} color="#5cf0b7" transparent opacity={0.56} lineWidth={1.4} />
      <Line points={crystalRoute(true)} color="#75c7ff" transparent opacity={0.56} lineWidth={1.4} />
      <CrystalSkull position={fairyPosition} color="#48e7a5" shadow="#082b20" phase={0} />
      <CrystalSkull position={lunaPosition} color="#50b9ff" shadow="#0b2035" phase={Math.PI} />
      <FairyCompanion />
      <Sparkles count={48} scale={[10, 3.6, 10]} size={2.2} speed={0.22} color="#a8ffe5" opacity={0.5} />
    </>
  );
}

export default function CrystalChessScene({
  fairyPosition,
  lunaPosition,
  onCanvasReady,
}: Props) {
  return (
    <div className={styles.sceneCanvas} role="img" aria-label="Low-angle 3D chessboard with a green crystal skull, a blue crystal skull, and an animated Fairy">
      <Canvas
        camera={{ position: [0, 3.2, 10.8], fov: 40, near: 0.1, far: 80 }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => onCanvasReady(gl.domElement)}
      >
        <color attach="background" args={["#071116"]} />
        <fog attach="fog" args={["#071116", 13, 27]} />
        <ambientLight intensity={1.15} />
        <hemisphereLight args={["#c4fff0", "#091522", 1.2]} />
        <pointLight position={[-5, 5, 5]} color="#39e6a3" intensity={85} distance={15} />
        <pointLight position={[5, 4, 2]} color="#4ea8ff" intensity={78} distance={15} />
        <directionalLight position={[0, 7, -5]} color="#d5faff" intensity={1.7} />
        <BoardScene fairyPosition={fairyPosition} lunaPosition={lunaPosition} />
      </Canvas>
    </div>
  );
}
