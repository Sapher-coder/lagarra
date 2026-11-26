import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  type RapierRigidBody,
} from '@react-three/rapier';
import * as THREE from 'three';
import type { ClawPhase } from '@lagarra/protocol';
import { useGameStore } from './useGameStore';
import { prizeRegistry } from './prizeRegistry';
import { arcadeAudio } from '../lib/audio';

const MIN_X = -1.10;
const MAX_X = 2.15;
const HOME_X = 0.25;
const CHUTE_X = -2.04;
const TOP_Y = 3.45;
const MIN_CLAW_Y = 0.98;
const MOVE_SPEED = 1.9;
const LOWER_SPEED = 1.35;
const RISE_SPEED = 1.15;
const RETURN_SPEED = 1.35;

const CLOSED_PRONG_ANGLE = -0.02;
const MAX_PRIZE_SPEED = 4.2;
const MAX_PRIZE_ANGVEL = 8.0;

interface ClawInternalState {
  phase: ClawPhase;
  phaseElapsed: number;
  x: number;
  y: number;
  prongAngle: number;
  swayZ: number;
  swayVel: number;
  targetDropY: number;
  lastDropNonce: number;
  hadDropCycle: boolean;
}

export function ClawAssembly() {
  const carriageRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const pistonRef = useRef<THREE.Group | null>(null);
  const cableRef = useRef<THREE.Mesh | null>(null);
  const prongRefs = useRef<Array<THREE.Group | null>>([null, null, null]);
  const lowerLinkRefs = useRef<Array<THREE.Mesh | null>>([null, null, null]);

  const hubBodyRef = useRef<RapierRigidBody | null>(null);
  const prongBodyRefs = useRef<Array<RapierRigidBody | null>>([null, null, null]);

  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  const setPhase = useGameStore((s) => s.setPhase);
  const completeTurn = useGameStore((s) => s.completeTurn);

  const tineGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.145, -0.23, 0),
      new THREE.Vector3(0.295, -0.34, 0),
      new THREE.Vector3(0.325, -0.52, 0),
      new THREE.Vector3(0.245, -0.68, 0),
      new THREE.Vector3(0.165, -0.77, 0),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.019, 10, false);
  }, []);

  const springCoils = useMemo(() => Array.from({ length: 7 }, (_, i) => 0.14 + i * 0.026), []);

  const stateRef = useRef<ClawInternalState>({
    phase: 'IDLE',
    phaseElapsed: 0,
    x: HOME_X,
    y: TOP_Y,
    prongAngle: 0.34,
    swayZ: 0,
    swayVel: 0,
    targetDropY: MIN_CLAW_Y,
    lastDropNonce: useGameStore.getState().dropNonce,
    hadDropCycle: false,
  });

  useEffect(() => {
    setPhase('IDLE');
  }, [setPhase]);

  const setClawPhase = (nextPhase: ClawPhase) => {
    stateRef.current.phase = nextPhase;
    stateRef.current.phaseElapsed = 0;
    setPhase(nextPhase);
  };

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = stateRef.current;
    const store = useGameStore.getState();

    // Velocity-cap guard so kinematic contact impulses can never launch a prize flying
    for (const entry of prizeRegistry.values()) {
      const lv = entry.body.linvel();
      const speed = Math.hypot(lv.x, lv.y, lv.z);
      if (speed > MAX_PRIZE_SPEED) {
        const s = MAX_PRIZE_SPEED / speed;
        entry.body.setLinvel({ x: lv.x * s, y: lv.y * s, z: lv.z * s }, true);
      }
      const av = entry.body.angvel();
      const angSpeed = Math.hypot(av.x, av.y, av.z);
      if (angSpeed > MAX_PRIZE_ANGVEL) {
        const s = MAX_PRIZE_ANGVEL / angSpeed;
        entry.body.setAngvel({ x: av.x * s, y: av.y * s, z: av.z * s }, true);
      }
    }

    if (store.dropNonce !== st.lastDropNonce) {
      st.lastDropNonce = store.dropNonce;
      if (st.phase === 'IDLE') {
        let topPileY = 0.28;
        for (const entry of prizeRegistry.values()) {
          const pos = entry.body.translation();
          if (Math.abs(pos.x - st.x) < 0.34 && Math.abs(pos.z) < 0.45) {
            topPileY = Math.max(topPileY, pos.y);
          }
        }
        st.targetDropY = Math.max(MIN_CLAW_Y, Math.min(2.35, topPileY + 0.72));
        st.hadDropCycle = true;
        setClawPhase('LOWERING');
      }
    }

    st.phaseElapsed += dt;
    let targetProngAngle = 0.34;
    let prongInterpSpeed = 6;
    let horizontalVel = 0;

    switch (st.phase) {
      case 'IDLE': {
        targetProngAngle = 0.34;
        if (store.turnStage === 'PLAYING') {
          const dir = (store.activeInputs.right ? 1 : 0) - (store.activeInputs.left ? 1 : 0);
          if (dir !== 0) {
            const nextX = Math.max(MIN_X, Math.min(MAX_X, st.x + dir * MOVE_SPEED * dt));
            horizontalVel = (nextX - st.x) / Math.max(dt, 0.001);
            st.x = nextX;
            arcadeAudio.playMoveTick();
          }
        }
        break;
      }

      case 'LOWERING': {
        targetProngAngle = 0.48;
        prongInterpSpeed = 6;
        st.y = Math.max(st.targetDropY, st.y - LOWER_SPEED * dt);
        if (st.y <= st.targetDropY + 0.001) {
          arcadeAudio.playGrabSnap();
          setClawPhase('CLOSING');
        }
        break;
      }

      case 'CLOSING': {
        targetProngAngle = CLOSED_PRONG_ANGLE;
        prongInterpSpeed = 3.6;
        if (st.phaseElapsed >= 0.9) {
          setClawPhase('RISING');
        }
        break;
      }

      case 'RISING': {
        targetProngAngle = CLOSED_PRONG_ANGLE;
        prongInterpSpeed = 4.5;
        st.y = Math.min(TOP_Y, st.y + RISE_SPEED * dt);
        if (st.y >= TOP_Y - 0.001) {
          setClawPhase('RETURNING');
        }
        break;
      }

      case 'RETURNING': {
        targetProngAngle = CLOSED_PRONG_ANGLE;
        prongInterpSpeed = 4.5;
        const diff = CHUTE_X - st.x;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), RETURN_SPEED * dt);
        horizontalVel = step / Math.max(dt, 0.001);
        st.x += step;
        if (Math.abs(CHUTE_X - st.x) <= 0.01) {
          st.x = CHUTE_X;
          setClawPhase('RELEASING');
        }
        break;
      }

      case 'RELEASING': {
        targetProngAngle = 0.54;
        prongInterpSpeed = 4.2;
        if (st.phaseElapsed >= 0.95) {
          setClawPhase('COOLDOWN');
        }
        break;
      }

      case 'COOLDOWN': {
        targetProngAngle = 0.34;
        prongInterpSpeed = 5;
        const diff = HOME_X - st.x;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), RETURN_SPEED * dt);
        horizontalVel = step / Math.max(dt, 0.001);
        st.x += step;
        if (Math.abs(HOME_X - st.x) <= 0.015 && st.phaseElapsed >= 1.1) {
          st.x = HOME_X;
          setClawPhase('IDLE');
          if (st.hadDropCycle) {
            st.hadDropCycle = false;
            completeTurn();
          }
        }
        break;
      }
    }

    st.prongAngle += (targetProngAngle - st.prongAngle) * Math.min(1, dt * prongInterpSpeed);

    const springForce = -st.swayZ * 26 - st.swayVel * 9.5 - horizontalVel * 0.04;
    st.swayVel += springForce * dt;
    st.swayZ = Math.max(-0.05, Math.min(0.05, st.swayZ + st.swayVel * dt));

    if (carriageRef.current) {
      carriageRef.current.position.set(st.x, 3.82, 0);
    }
    if (headRef.current) {
      headRef.current.position.set(0, st.y - 3.82, 0);
      headRef.current.rotation.set(0, 0, st.swayZ);
    }
    if (pistonRef.current) {
      const pistonOffset = -0.27 - st.prongAngle * 0.16;
      pistonRef.current.position.set(0, pistonOffset, 0);
    }
    if (cableRef.current) {
      const cableLen = Math.max(0.2, 3.82 - st.y);
      cableRef.current.position.set(0, -cableLen / 2, 0);
      cableRef.current.scale.set(1, cableLen, 1);
    }
    prongRefs.current.forEach((group, idx) => {
      if (!group) return;
      const yaw = (idx * Math.PI * 2) / 3;
      group.rotation.set(0, yaw, st.prongAngle);
    });
    lowerLinkRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const yaw = (idx * Math.PI * 2) / 3;
      mesh.rotation.set(0, yaw, 0.72 - st.prongAngle * 0.55);
    });

    if (carriageRef.current && headRef.current) {
      carriageRef.current.updateWorldMatrix(true, true);

      if (hubBodyRef.current) {
        headRef.current.getWorldPosition(tmpPos);
        headRef.current.getWorldQuaternion(tmpQuat);
        hubBodyRef.current.setNextKinematicTranslation(tmpPos);
        hubBodyRef.current.setNextKinematicRotation(tmpQuat);
      }

      prongRefs.current.forEach((group, idx) => {
        const body = prongBodyRefs.current[idx];
        if (!group || !body) return;
        group.getWorldPosition(tmpPos);
        group.getWorldQuaternion(tmpQuat);
        body.setNextKinematicTranslation(tmpPos);
        body.setNextKinematicRotation(tmpQuat);
      });
    }
  });

  const chromeMat = { color: '#e5e7eb', metalness: 0.9, roughness: 0.2 };
  const brushedSteelMat = { color: '#cbd5e1', metalness: 0.86, roughness: 0.28 };
  const darkPinMat = { color: '#64748b', metalness: 0.85, roughness: 0.32 };

  return (
    <>
      <group ref={carriageRef} position={[HOME_X, 3.82, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.46, 0.22, 0.36]} />
          <meshStandardMaterial color="#b91c1c" metalness={0.55} roughness={0.32} />
        </mesh>
        <mesh position={[0, -0.11, 0]}>
          <boxGeometry args={[0.32, 0.05, 0.26]} />
          <meshStandardMaterial {...chromeMat} />
        </mesh>

        <mesh ref={cableRef} position={[0, -0.2, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 1, 8]} />
          <meshStandardMaterial {...chromeMat} />
        </mesh>

        <group ref={headRef} position={[0, TOP_Y - 3.82, 0]}>
          {springCoils.map((yPos, idx) => (
            <mesh key={idx} position={[0, yPos, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.024, 0.006, 6, 14]} />
              <meshStandardMaterial {...chromeMat} />
            </mesh>
          ))}

          <mesh castShadow position={[0, 0.11, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.032, 24]} />
            <meshStandardMaterial {...chromeMat} />
          </mesh>
          <mesh castShadow position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.09, 24]} />
            <meshStandardMaterial {...brushedSteelMat} />
          </mesh>
          <mesh castShadow position={[0, 0.005, 0]}>
            <cylinderGeometry args={[0.11, 0.11, 0.028, 24]} />
            <meshStandardMaterial {...chromeMat} />
          </mesh>
          <mesh castShadow position={[0, -0.045, 0]}>
            <cylinderGeometry args={[0.084, 0.084, 0.075, 24]} />
            <meshStandardMaterial {...brushedSteelMat} />
          </mesh>
          <mesh castShadow position={[0, -0.095, 0]}>
            <cylinderGeometry args={[0.112, 0.112, 0.03, 24]} />
            <meshStandardMaterial {...chromeMat} />
          </mesh>
          <mesh castShadow position={[0, -0.155, 0]}>
            <cylinderGeometry args={[0.082, 0.082, 0.1, 24]} />
            <meshStandardMaterial {...brushedSteelMat} />
          </mesh>

          <mesh castShadow position={[0, -0.26, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.24, 16]} />
            <meshStandardMaterial {...chromeMat} />
          </mesh>

          <group ref={pistonRef} position={[0, -0.34, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.056, 0.056, 0.045, 20]} />
              <meshStandardMaterial {...chromeMat} />
            </mesh>
            <mesh position={[0, -0.12, 0]}>
              <torusGeometry args={[0.02, 0.006, 8, 18]} />
              <meshStandardMaterial {...chromeMat} />
            </mesh>
            <mesh position={[-0.018, -0.06, 0]}>
              <cylinderGeometry args={[0.006, 0.006, 0.12, 8]} />
              <meshStandardMaterial {...chromeMat} />
            </mesh>
            <mesh position={[0.018, -0.06, 0]}>
              <cylinderGeometry args={[0.006, 0.006, 0.12, 8]} />
              <meshStandardMaterial {...chromeMat} />
            </mesh>

            {[0, 1, 2].map((idx) => (
              <mesh
                key={idx}
                ref={(el) => {
                  lowerLinkRefs.current[idx] = el;
                }}
                position={[0, 0.02, 0]}
              >
                <boxGeometry args={[0.16, 0.024, 0.018]} />
                <meshStandardMaterial {...brushedSteelMat} />
              </mesh>
            ))}
          </group>

          {[0, 1, 2].map((idx) => (
            <group
              key={idx}
              ref={(el) => {
                prongRefs.current[idx] = el;
              }}
              position={[0, -0.095, 0]}
            >
              <mesh position={[0.098, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.045, 12]} />
                <meshStandardMaterial {...darkPinMat} />
              </mesh>
              <mesh castShadow position={[0.125, -0.115, 0]} rotation={[0, 0, 0.25]}>
                <boxGeometry args={[0.032, 0.24, 0.022]} />
                <meshStandardMaterial {...chromeMat} />
              </mesh>
              <mesh position={[0.15, -0.23, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.014, 0.014, 0.045, 12]} />
                <meshStandardMaterial {...darkPinMat} />
              </mesh>
              <mesh castShadow geometry={tineGeometry}>
                <meshStandardMaterial {...chromeMat} />
              </mesh>
              <mesh position={[0.165, -0.77, 0]}>
                <sphereGeometry args={[0.021, 12, 12]} />
                <meshStandardMaterial {...chromeMat} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      <RigidBody
        ref={hubBodyRef}
        type="kinematicPosition"
        colliders={false}
        position={[HOME_X, TOP_Y, 0]}
        friction={0.85}
        restitution={0.04}
        ccd
      >
        <CylinderCollider args={[0.14, 0.095]} position={[0, -0.02, 0]} />
      </RigidBody>

      {[0, 1, 2].map((idx) => (
        <RigidBody
          key={`kinematic-prong-${idx}`}
          ref={(el) => {
            prongBodyRefs.current[idx] = el;
          }}
          type="kinematicPosition"
          colliders={false}
          position={[HOME_X, TOP_Y - 0.095, 0]}
          friction={1.4}
          restitution={0.02}
          ccd
        >
          <CuboidCollider
            args={[0.024, 0.14, 0.032]}
            position={[0.215, -0.30, 0]}
            rotation={[0, 0, 0.58]}
          />
          <CuboidCollider
            args={[0.024, 0.14, 0.036]}
            position={[0.295, -0.49, 0]}
            rotation={[0, 0, -0.06]}
          />
          <CuboidCollider
            args={[0.026, 0.135, 0.044]}
            position={[0.225, -0.68, 0]}
            rotation={[0, 0, -0.54]}
          />
        </RigidBody>
      ))}
    </>
  );
}
