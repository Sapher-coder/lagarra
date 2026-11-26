import { useCallback } from 'react';
import { CuboidCollider, RigidBody, type IntersectionEnterPayload } from '@react-three/rapier';
import { Text } from '@react-three/drei';
import { useGameStore } from './useGameStore';

export function ArcadeCabinet() {
  const recordPrizeWin = useGameStore((s) => s.recordPrizeWin);

  const handleChuteEnter = useCallback(
    (payload: IntersectionEnterPayload) => {
      const userData = payload.other.rigidBodyObject?.userData as { prizeId?: string } | undefined;
      if (userData?.prizeId) {
        recordPrizeWin(userData.prizeId);
      }
    },
    [recordPrizeWin],
  );

  return (
    <group>
      {/* Static Physics Colliders for the Cabinet Playfield */}
      <RigidBody type="fixed" colliders={false} friction={0.8} restitution={0.08}>
        {/* Main Playfield Floor (X ∈ [-1.40, 2.55]) */}
        <CuboidCollider args={[1.975, 0.1, 0.95]} position={[0.575, 0.0, 0]} />
        {/* Chute Divider Wall at X = -1.42 (height reaches Y = 1.24) */}
        <CuboidCollider args={[0.06, 0.62, 0.95]} position={[-1.42, 0.62, 0]} />
        {/* Left Outer Wall (past chute) */}
        <CuboidCollider args={[0.08, 2.5, 0.95]} position={[-2.68, 1.85, 0]} />
        {/* Right Outer Wall */}
        <CuboidCollider args={[0.08, 2.5, 0.95]} position={[2.62, 1.85, 0]} />
        {/* Back Wall */}
        <CuboidCollider args={[2.68, 2.5, 0.08]} position={[-0.03, 1.85, -0.95]} />
        {/* Front Glass Wall */}
        <CuboidCollider args={[2.68, 2.5, 0.08]} position={[-0.03, 1.85, 0.95]} />
        {/* Subtle sloped edge guides so outer prizes funnel naturally toward center X-rail */}
        <CuboidCollider
          args={[1.9, 0.06, 0.25]}
          position={[0.575, 0.12, -0.78]}
          rotation={[0.22, 0, 0]}
        />
        <CuboidCollider
          args={[1.9, 0.06, 0.25]}
          position={[0.575, 0.12, 0.78]}
          rotation={[-0.22, 0, 0]}
        />
        {/* Chute Floor Catcher */}
        <CuboidCollider args={[0.58, 0.08, 0.95]} position={[-2.04, -0.78, 0]} />
      </RigidBody>

      {/* Prize Chute Win Sensor */}
      <RigidBody type="fixed" colliders={false} sensor onIntersectionEnter={handleChuteEnter}>
        <CuboidCollider args={[0.56, 0.42, 0.88]} position={[-2.04, -0.36, 0]} />
      </RigidBody>

      {/* Classic Red Enamel Cabinet Base & Pedestal */}
      <mesh receiveShadow position={[-0.03, -0.85, 0]}>
        <boxGeometry args={[5.44, 1.5, 2.02]} />
        <meshStandardMaterial color="#b91c1c" metalness={0.35} roughness={0.4} />
      </mesh>
      {/* Cream Accent Base Trim */}
      <mesh receiveShadow position={[-0.03, -0.14, 1.01]}>
        <boxGeometry args={[5.44, 0.12, 0.04]} />
        <meshStandardMaterial color="#f5f0e6" roughness={0.35} />
      </mesh>

      {/* Cream-Checkered Playfield Floor Deck */}
      <mesh receiveShadow position={[0.575, 0.02, 0]}>
        <boxGeometry args={[3.95, 0.14, 1.84]} />
        <meshStandardMaterial color="#e7e5e4" roughness={0.5} metalness={0.1} />
      </mesh>

      {/* Clear Acrylic Chute Divider Wall with Red Top Trim */}
      <mesh castShadow receiveShadow position={[-1.42, 0.62, 0]}>
        <boxGeometry args={[0.07, 1.24, 1.82]} />
        <meshPhysicalMaterial
          color="#f8fafc"
          transparent
          opacity={0.42}
          roughness={0.08}
          metalness={0.05}
        />
      </mesh>
      <mesh position={[-1.42, 1.24, 0]}>
        <boxGeometry args={[0.09, 0.05, 1.84]} />
        <meshStandardMaterial color="#dc2626" roughness={0.3} metalness={0.25} />
      </mesh>

      {/* Prize Chute Funnel Rim */}
      <mesh position={[-2.04, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.56, 32]} />
        <meshStandardMaterial color="#e5e7eb" metalness={0.75} roughness={0.25} />
      </mesh>
      <mesh position={[-2.04, -0.25, 0]}>
        <cylinderGeometry args={[0.48, 0.48, 0.55, 24, 1, true]} />
        <meshStandardMaterial color="#1f2937" roughness={0.6} side={2} />
      </mesh>

      {/* Warm Cream Interior Backboard */}
      <mesh receiveShadow position={[-0.03, 2.05, -0.92]}>
        <boxGeometry args={[5.32, 4.1, 0.08]} />
        <meshStandardMaterial color="#f3efe6" roughness={0.55} metalness={0.05} />
      </mesh>

      {/* Classic Arcade Red & Gold Diagonal Stripes on Backboard */}
      {[-1.45, 0.1, 1.65].map((xPos, idx) => (
        <mesh key={idx} position={[xPos, 2.05, -0.875]}>
          <boxGeometry args={[0.14, 3.65, 0.02]} />
          <meshStandardMaterial color={idx === 1 ? '#eab308' : '#dc2626'} roughness={0.4} />
        </mesh>
      ))}

      {/* Red Corner Structural Pillars with Brushed Aluminum Trim */}
      {[
        [-2.66, 0.94],
        [2.6, 0.94],
        [-2.66, -0.94],
        [2.6, -0.94],
      ].map(([px, pz], idx) => (
        <group key={idx} position={[px, 2.05, pz]}>
          <mesh castShadow>
            <boxGeometry args={[0.17, 4.2, 0.17]} />
            <meshStandardMaterial color="#b91c1c" metalness={0.35} roughness={0.38} />
          </mesh>
          {pz > 0 && (
            <mesh position={[px < 0 ? 0.088 : -0.088, 0, 0.04]}>
              <boxGeometry args={[0.03, 3.85, 0.04]} />
              <meshStandardMaterial color="#e5e7eb" metalness={0.85} roughness={0.22} />
            </mesh>
          )}
        </group>
      ))}

      {/* Interior Showcase LED Bar (bright cool-white) */}
      <mesh position={[-0.03, 3.96, 0.72]}>
        <boxGeometry args={[4.95, 0.045, 0.06]} />
        <meshStandardMaterial color="#ffffff" emissive="#fffbeb" emissiveIntensity={1.6} />
      </mesh>

      {/* Overhead Classic Red Marquee Canopy */}
      <mesh castShadow position={[-0.03, 4.28, 0]}>
        <boxGeometry args={[5.48, 0.56, 2.04]} />
        <meshStandardMaterial color="#b91c1c" metalness={0.35} roughness={0.35} />
      </mesh>
      {/* Illuminated Cream Marquee Sign */}
      <mesh position={[-0.03, 4.28, 1.03]}>
        <boxGeometry args={[4.8, 0.4, 0.04]} />
        <meshStandardMaterial color="#fffbeb" emissive="#fef3c7" emissiveIntensity={0.75} roughness={0.25} />
      </mesh>
      <Text
        position={[-0.03, 4.28, 1.07]}
        fontSize={0.25}
        letterSpacing={0.14}
        color="#b91c1c"
        anchorX="center"
        anchorY="middle"
      >
        LA GARRA  ★  PRIZE CATCHER
      </Text>

      {/* Overhead Chrome Gantry Rail */}
      <mesh position={[0.06, 3.82, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.045, 0.045, 4.85, 16]} />
        <meshStandardMaterial color="#e5e7eb" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0.06, 3.9, 0]}>
        <boxGeometry args={[4.85, 0.055, 0.14]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Clear Tempered Glass Front & Side Panes */}
      <mesh position={[-0.03, 2.05, 0.94]}>
        <planeGeometry args={[5.12, 3.86]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.07}
          roughness={0.04}
          metalness={0.1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[-2.6, 2.05, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.72, 3.86]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.09}
          roughness={0.04}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[2.54, 2.05, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.72, 3.86]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.09}
          roughness={0.04}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
