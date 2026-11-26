import { useEffect, useRef } from 'react';
import { ClawScene } from './game/ClawScene';
import { GameHUD } from './components/GameHUD';
import { PhoneController } from './components/PhoneController';
import { LaGarraWsClient } from './lib/wsClient';
import { TURN_DURATION_SECONDS, useGameStore } from './game/useGameStore';

function CabinetExperience() {
  const wsRef = useRef<LaGarraWsClient | null>(null);
  const lastSentEndNonceRef = useRef(0);

  const roomCode = useGameStore((s) => s.roomCode);
  const phase = useGameStore((s) => s.phase);
  const turnStage = useGameStore((s) => s.turnStage);
  const countdown = useGameStore((s) => s.countdown);
  const turnActive = useGameStore((s) => s.turnActive);
  const timeLeft = useGameStore((s) => s.timeLeft);
  const lastWonPrize = useGameStore((s) => s.lastWonPrize);
  const endSessionNonce = useGameStore((s) => s.endSessionNonce);

  useEffect(() => {
    const client = new LaGarraWsClient();
    wsRef.current = client;

    const unsubStatus = client.onStatus((status) => {
      useGameStore.getState().setWsStatus(status);
      if (status === 'open') {
        client.send({ type: 'CREATE_ROOM', client: 'web-cabinet' });
      } else if (status === 'closed') {
        useGameStore.getState().setControllerConnected(false);
        useGameStore.getState().resetInputs();
      }
    });

    const unsubMsg = client.onMessage((msg) => {
      const store = useGameStore.getState();
      switch (msg.type) {
        case 'ROOM_CREATED': {
          store.setRoomCode(msg.roomCode);
          client.send({
            type: 'GAME_STATE',
            roomCode: msg.roomCode,
            phase: store.phase,
            timeLeft: store.timeLeft,
            turnActive: store.turnActive,
            countdown: store.countdown,
          });
          break;
        }
        case 'PEER_STATUS': {
          if (msg.role === 'controller') {
            store.setControllerConnected(msg.connected);
            if (msg.connected) {
              store.startTurn();
              const nextState = useGameStore.getState();
              client.send({
                type: 'GAME_STATE',
                roomCode: msg.roomCode,
                phase: 'IDLE',
                timeLeft: TURN_DURATION_SECONDS,
                turnActive: false,
                countdown: nextState.countdown,
              });
            }
          }
          break;
        }
        case 'INPUT': {
          if (msg.action === 'LEFT') {
            store.setInput('left', msg.pressed);
          } else if (msg.action === 'RIGHT') {
            store.setInput('right', msg.pressed);
          } else if (msg.action === 'DROP' && msg.pressed) {
            store.triggerDrop();
          }
          break;
        }
        case 'INPUT_RESET': {
          store.resetInputs();
          break;
        }
      }
    });

    client.connect();

    return () => {
      unsubStatus();
      unsubMsg();
      client.dispose();
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (turnStage !== 'COUNTDOWN') return;
    const timer = window.setInterval(() => {
      useGameStore.getState().tickCountdown();
    }, 900);
    return () => window.clearInterval(timer);
  }, [turnStage]);

  useEffect(() => {
    if (turnStage !== 'PLAYING' || phase !== 'IDLE') return;
    const timer = window.setInterval(() => {
      useGameStore.getState().tickTimer();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [turnStage, phase]);

  useEffect(() => {
    if (!roomCode || !wsRef.current) return;
    wsRef.current.send({
      type: 'GAME_STATE',
      roomCode,
      phase,
      timeLeft,
      turnActive,
      countdown,
      wonPrize: lastWonPrize,
    });
  }, [roomCode, phase, timeLeft, turnActive, countdown, lastWonPrize]);

  useEffect(() => {
    if (endSessionNonce === 0 || endSessionNonce === lastSentEndNonceRef.current) return;
    lastSentEndNonceRef.current = endSessionNonce;
    if (!roomCode || !wsRef.current) return;

    const state = useGameStore.getState();
    wsRef.current.send({
      type: 'END_SESSION',
      roomCode,
      wonPrize: state.turnWonPrize,
    });
  }, [endSessionNonce, roomCode]);

  return (
    <div className="cabinet-root">
      <ClawScene />
      <GameHUD />
    </div>
  );
}

export function App() {
  const params = new URLSearchParams(window.location.search);
  const isController =
    params.get('mode') === 'controller' || window.location.pathname === '/controller';

  return isController ? <PhoneController /> : <CabinetExperience />;
}

export default App;
