import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useGameStore } from './useGameStore';

interface Spark {
  vx: number;
  vy: number;
  vz: number;
  color: string;
}

const SPARK_COUNT = 24;
const SPARK_COLORS = ['#ef4444', '#facc15', '#ffffff', '#22c55e'];

export function ParticleBurst() {
  const winBurstNonce = useGameStore((s) => s.winBurstNonce);
  const groupRef = useRef<THREE.Group | null>(null);
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lifeRef = useRef<number>(0);

  const sparks = useMemo<Spark[]>(
    () =>
      Array.from({ length: SPARK_COUNT }, (_, i) => {
        const angle = (i / SPARK_COUNT) * Math.PI * 2;
        const speed = 1.4 + (i % 4) * 0.45;
        return {
          vx: Math.cos(angle) * speed,
          vy: 2.3 + (i % 3) * 0.85,
          vz: Math.sin(angle) * speed,
          color: SPARK_COLORS[i % SPARK_COLORS.length],
        };
      }),
    [],
  );

  useEffect(() => {
    if (winBurstNonce === 0) return;
    lifeRef.current = 1.25;
    meshRefs.current.forEach((mesh) => {
      if (mesh) {
        mesh.position.set(0, 0, 0);
        mesh.scale.setScalar(1);
        mesh.visible = true;
      }
    });
  }, [winBurstNonce]);

  useFrame((_, rawDelta) => {
    if (lifeRef.current <= 0) return;
    const dt = Math.min(rawDelta, 0.05);
    lifeRef.current = Math.max(0, lifeRef.current - dt);
    const t = 1.25 - lifeRef.current;

    meshRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      if (lifeRef.current <= 0) {
        mesh.visible = false;
        return;
      }
      const sp = sparks[idx];
      mesh.position.set(sp.vx * t, sp.vy * t - 2.6 * t * t, sp.vz * t);
      mesh.rotation.x += dt * 6;
      mesh.rotation.y += dt * 5;
      const scale = Math.max(0.01, lifeRef.current / 1.25);
      mesh.scale.setScalar(scale);
    });
  });

  return (
    <group ref={groupRef} position={[-2.04, 0.22, 0]}>
      {sparks.map((sp, idx) => (
        <mesh
          key={idx}
          visible={false}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
        >
          <octahedronGeometry args={[0.075, 0]} />
          <meshStandardMaterial color={sp.color} emissive={sp.color} emissiveIntensity={1.2} />
        </mesh>
      ))}
    </group>
  );
}
