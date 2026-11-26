import { useEffect, useRef } from 'react';
import { BallCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { PrizeInstance } from '../lib/prizes';
import { prizeRegistry } from './prizeRegistry';

interface PrizeItemProps {
  prize: PrizeInstance;
}

function PrizeVisual({ prize }: PrizeItemProps) {
  switch (prize.kind) {
    case 'gacha-capsule':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow position={[0, -0.03, 0]}>
            <sphereGeometry args={[0.21, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
            <meshStandardMaterial color={prize.color} roughness={0.18} metalness={0.15} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.01, 0]}>
            <sphereGeometry args={[0.21, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial
              color="#ffffff"
              roughness={0.08}
              transparent
              opacity={0.78}
            />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.21, 0.022, 10, 28]} />
            <meshStandardMaterial color={prize.accentColor} roughness={0.25} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <octahedronGeometry args={[0.085, 0]} />
            <meshStandardMaterial color={prize.accentColor} metalness={0.65} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'cyber-bear':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow position={[0, -0.05, 0]}>
            <capsuleGeometry args={[0.135, 0.13, 8, 16]} />
            <meshStandardMaterial color={prize.color} roughness={0.85} metalness={0.02} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.14, 0]}>
            <sphereGeometry args={[0.145, 20, 16]} />
            <meshStandardMaterial color={prize.color} roughness={0.85} metalness={0.02} />
          </mesh>
          <mesh castShadow position={[-0.1, 0.25, 0]}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshStandardMaterial color={prize.color} roughness={0.85} />
          </mesh>
          <mesh castShadow position={[0.1, 0.25, 0]}>
            <sphereGeometry args={[0.05, 12, 12]} />
            <meshStandardMaterial color={prize.color} roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.12, 0.125]}>
            <sphereGeometry args={[0.058, 12, 12]} />
            <meshStandardMaterial color={prize.accentColor} roughness={0.75} />
          </mesh>
          <mesh position={[-0.048, 0.17, 0.125]}>
            <sphereGeometry args={[0.018, 10, 10]} />
            <meshStandardMaterial color="#111827" roughness={0.2} />
          </mesh>
          <mesh position={[0.048, 0.17, 0.125]}>
            <sphereGeometry args={[0.018, 10, 10]} />
            <meshStandardMaterial color="#111827" roughness={0.2} />
          </mesh>
          <mesh position={[0, 0.135, 0.175]}>
            <sphereGeometry args={[0.02, 10, 10]} />
            <meshStandardMaterial color="#111827" roughness={0.3} />
          </mesh>
        </group>
      );

    case 'lucky-star':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow>
            <octahedronGeometry args={[0.23, 0]} />
            <meshStandardMaterial color={prize.color} metalness={0.7} roughness={0.2} />
          </mesh>
          <mesh rotation={[0, Math.PI / 4, Math.PI / 4]}>
            <torusGeometry args={[0.21, 0.028, 10, 24]} />
            <meshStandardMaterial color={prize.accentColor} metalness={0.6} roughness={0.25} />
          </mesh>
        </group>
      );

    case 'neon-ramen':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.19, 0.13, 0.26, 20]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.178, 0.16, 0.095, 20]} />
            <meshStandardMaterial color={prize.color} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.14, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.04, 20]} />
            <meshStandardMaterial color={prize.accentColor} roughness={0.45} />
          </mesh>
          <mesh position={[0.04, 0.22, 0.02]} rotation={[0.1, 0, -0.45]}>
            <cylinderGeometry args={[0.012, 0.008, 0.32, 8]} />
            <meshStandardMaterial color="#b45309" roughness={0.5} />
          </mesh>
          <mesh position={[0.08, 0.22, -0.02]} rotation={[-0.08, 0, -0.35]}>
            <cylinderGeometry args={[0.012, 0.008, 0.32, 8]} />
            <meshStandardMaterial color="#b45309" roughness={0.5} />
          </mesh>
        </group>
      );

    case 'pixel-heart':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow position={[-0.075, 0.05, 0]}>
            <sphereGeometry args={[0.11, 16, 16]} />
            <meshStandardMaterial color={prize.color} roughness={0.2} metalness={0.15} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.075, 0.05, 0]}>
            <sphereGeometry args={[0.11, 16, 16]} />
            <meshStandardMaterial color={prize.color} roughness={0.2} metalness={0.15} />
          </mesh>
          <mesh castShadow receiveShadow position={[0, -0.06, 0]} rotation={[0, 0, Math.PI]}>
            <coneGeometry args={[0.165, 0.22, 16]} />
            <meshStandardMaterial color={prize.color} roughness={0.2} metalness={0.15} />
          </mesh>
        </group>
      );

    case 'golden-crown':
      return (
        <group scale={0.88}>
          <mesh castShadow receiveShadow position={[0, -0.05, 0]}>
            <cylinderGeometry args={[0.19, 0.17, 0.13, 16]} />
            <meshStandardMaterial color={prize.color} metalness={0.88} roughness={0.16} />
          </mesh>
          {[0, 1, 2, 3, 4].map((idx) => {
            const angle = (idx / 5) * Math.PI * 2;
            const r = 0.135;
            return (
              <mesh
                key={idx}
                castShadow
                position={[Math.cos(angle) * r, 0.09, Math.sin(angle) * r]}
              >
                <coneGeometry args={[0.05, 0.16, 6]} />
                <meshStandardMaterial color={prize.color} metalness={0.9} roughness={0.16} />
              </mesh>
            );
          })}
          <mesh position={[0, 0.04, 0]}>
            <octahedronGeometry args={[0.08, 0]} />
            <meshStandardMaterial color={prize.accentColor} metalness={0.35} roughness={0.15} />
          </mesh>
        </group>
      );
  }
}

export function PrizeItem({ prize }: PrizeItemProps) {
  const bodyRef = useRef<RapierRigidBody | null>(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    prizeRegistry.set(prize.id, { body, meta: prize });
    return () => {
      prizeRegistry.delete(prize.id);
    };
  }, [prize]);

  return (
    <RigidBody
      ref={bodyRef}
      colliders={false}
      position={prize.initialPosition}
      rotation={prize.initialRotation}
      restitution={0.08}
      friction={0.95}
      linearDamping={0.5}
      angularDamping={0.6}
      userData={{ prizeId: prize.id }}
    >
      {prize.kind === 'neon-ramen' ? (
        <CylinderCollider args={[0.14, 0.165]} />
      ) : (
        <BallCollider args={[prize.radius]} />
      )}
      <PrizeVisual prize={prize} />
    </RigidBody>
  );
}
