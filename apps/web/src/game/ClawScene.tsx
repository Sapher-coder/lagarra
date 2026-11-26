import { Suspense, useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { ArcadeCabinet } from './ArcadeCabinet';
import { ClawAssembly } from './ClawAssembly';
import { PrizeItem } from './PrizeItem';
import { ParticleBurst } from './ParticleBurst';
import { useGameStore } from './useGameStore';

function FixedCamera() {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(0, 2.75, 7.15);
    camera.lookAt(0, 1.85, 0);
    camera.updateProjectionMatrix();
  }, [camera]);

  return null;
}

export function ClawScene() {
  const prizes = useGameStore((s) => s.prizes);
  const setInput = useGameStore((s) => s.setInput);
  const triggerDrop = useGameStore((s) => s.triggerDrop);

  // Silent keyboard controls in dev mode for rapid local testing
  useEffect(() => {
    if (!import.meta.env.DEV) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const store = useGameStore.getState();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (store.turnStage === 'WAITING' && store.phase === 'IDLE') {
          store.startTurn();
        }
        setInput('left', true);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (store.turnStage === 'WAITING' && store.phase === 'IDLE') {
          store.startTurn();
        }
        setInput('right', true);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        if (!e.repeat) {
          e.preventDefault();
          triggerDrop();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        setInput('left', false);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        setInput('right', false);
      }
    };

    const onBlur = () => {
      useGameStore.getState().resetInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [setInput, triggerDrop]);

  return (
    <div className="canvas-shell">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 2.75, 7.15], fov: 40 }}
        gl={{ antialias: true }}
      >
        <FixedCamera />
        <color attach="background" args={['#1c1917']} />
        <fog attach="fog" args={['#1c1917', 12, 24]} />

        <Environment resolution={256}>
          <Lightformer
            form="rect"
            intensity={2.2}
            color="#ffffff"
            position={[0, 5, 3]}
            rotation={[Math.PI / 3, 0, 0]}
            scale={[8, 3, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.4}
            color="#fef3c7"
            position={[-4, 2, 2]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[4, 4, 1]}
          />
          <Lightformer
            form="rect"
            intensity={1.4}
            color="#e0f2fe"
            position={[4, 2, 2]}
            rotation={[0, -Math.PI / 2, 0]}
            scale={[4, 4, 1]}
          />
        </Environment>

        <ambientLight intensity={0.8} color="#fff7ed" />
        <hemisphereLight args={['#ffffff', '#44403c', 0.7]} />
        <spotLight
          position={[1.2, 6.8, 5.4]}
          angle={0.58}
          penumbra={0.45}
          intensity={125}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          color="#fffbeb"
        />
        <pointLight position={[0.2, 3.6, 0.8]} intensity={10} color="#ffffff" />

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.6, 0]} receiveShadow>
          <planeGeometry args={[28, 28]} />
          <meshStandardMaterial color="#292524" roughness={0.85} metalness={0.1} />
        </mesh>

        <Suspense fallback={null}>
          <Physics gravity={[0, -9.81, 0]} timeStep={1 / 60} maxCcdSubsteps={2}>
            <ArcadeCabinet />
            <ClawAssembly />
            {prizes.map((prize) => (
              <PrizeItem key={prize.id} prize={prize} />
            ))}
          </Physics>
          <ParticleBurst />
        </Suspense>
      </Canvas>
    </div>
  );
}
