import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isValidRoomCode,
  normalizeRoomCode,
  type ClawAction,
  type ClawPhase,
  type PrizeSummary,
} from '@lagarra/protocol';
import { LaGarraWsClient, type WsConnectionStatus } from '../lib/wsClient';
import { detectInitialLanguage, translations, type Language } from '../i18n/translations';

interface EndedSummary {
  wonPrize: PrizeSummary | null;
}

export function PhoneController() {
  const initialRoom = useMemo(() => {
    const raw = new URLSearchParams(window.location.search).get('room') ?? '';
    return isValidRoomCode(raw) ? normalizeRoomCode(raw) : '';
  }, []);

  const [lang, setLang] = useState<Language>(() => detectInitialLanguage());
  const [roomInput, setRoomInput] = useState(initialRoom);
  const [joinedRoom, setJoinedRoom] = useState<string | null>(initialRoom || null);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('connecting');
  const [hostConnected, setHostConnected] = useState(false);
  const [phase, setPhase] = useState<ClawPhase>('IDLE');
  const [timeLeft, setTimeLeft] = useState<number>(20);
  const [turnActive, setTurnActive] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showGoBanner, setShowGoBanner] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wonBanner, setWonBanner] = useState<PrizeSummary | null>(null);
  const [sessionEnded, setSessionEnded] = useState<EndedSummary | null>(null);

  const [stickTilt, setStickTilt] = useState<number>(0);
  const [dropPressed, setDropPressed] = useState<boolean>(false);

  const wsRef = useRef<LaGarraWsClient | null>(null);
  const seqRef = useRef(0);
  const activeDirectionRef = useRef<'LEFT' | 'RIGHT' | null>(null);
  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const prevCountdownRef = useRef<number | null>(null);
  const lastDropSentAtRef = useRef<number>(0);

  const t = translations[lang];

  const sendInput = useCallback(
    (action: ClawAction, pressed: boolean) => {
      if (!joinedRoom || !wsRef.current) return;
      seqRef.current += 1;
      wsRef.current.send({
        type: 'INPUT',
        roomCode: joinedRoom,
        action,
        pressed,
        seq: seqRef.current,
      });
    },
    [joinedRoom],
  );

  const setJoystickDirection = useCallback(
    (nextDir: 'LEFT' | 'RIGHT' | null, normalizedOffset = 0) => {
      setStickTilt(normalizedOffset);
      const prevDir = activeDirectionRef.current;
      if (prevDir === nextDir) return;

      if (prevDir) {
        sendInput(prevDir, false);
      }
      activeDirectionRef.current = nextDir;
      if (nextDir) {
        navigator.vibrate?.(12);
        sendInput(nextDir, true);
      }
    },
    [sendInput],
  );

  useEffect(() => {
    if (!joinedRoom || sessionEnded) return;

    const client = new LaGarraWsClient();
    wsRef.current = client;

    const unsubStatus = client.onStatus((status) => {
      setWsStatus(status);
      if (status === 'open') {
        setErrorMsg(null);
        client.send({ type: 'JOIN_ROOM', roomCode: joinedRoom, role: 'controller' });
      }
    });

    const unsubMsg = client.onMessage((msg) => {
      switch (msg.type) {
        case 'ROOM_JOINED': {
          setErrorMsg(null);
          setHostConnected(true);
          break;
        }
        case 'PEER_STATUS': {
          if (msg.role === 'host') {
            setHostConnected(msg.connected);
          }
          break;
        }
        case 'GAME_STATE': {
          const nextCountdown = msg.countdown ?? null;
          if (prevCountdownRef.current !== null && nextCountdown === null && msg.turnActive) {
            setShowGoBanner(true);
            navigator.vibrate?.(30);
            window.setTimeout(() => setShowGoBanner(false), 750);
          }
          prevCountdownRef.current = nextCountdown;

          setPhase(msg.phase);
          setTimeLeft(msg.timeLeft);
          setTurnActive(msg.turnActive);
          setCountdown(nextCountdown);
          if (msg.wonPrize) {
            setWonBanner(msg.wonPrize);
            navigator.vibrate?.([40, 40, 90]);
          }
          break;
        }
        case 'SESSION_ENDED': {
          setJoystickDirection(null, 0);
          setHostConnected(false);
          setTurnActive(false);
          setCountdown(null);
          setSessionEnded({
            wonPrize: msg.wonPrize ?? null,
          });
          client.dispose();
          wsRef.current = null;
          break;
        }
        case 'ERROR': {
          if (msg.code === 'ROOM_NOT_FOUND') {
            setHostConnected(false);
            setErrorMsg(t.controller.roomNotFound);
          } else {
            setErrorMsg(msg.message);
          }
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
  }, [joinedRoom, sessionEnded, setJoystickDirection, t.controller.roomNotFound]);

  useEffect(() => {
    const releaseAll = () => {
      setJoystickDirection(null, 0);
    };
    const onVisChange = () => {
      if (document.hidden) releaseAll();
    };
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [setJoystickDirection]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRoomCode(roomInput);
    if (!isValidRoomCode(normalized)) {
      setErrorMsg(t.controller.roomNotFound);
      return;
    }
    setErrorMsg(null);
    setSessionEnded(null);
    setWonBanner(null);
    setJoinedRoom(normalized);
  };

  const canControl = hostConnected && phase === 'IDLE' && turnActive && countdown === null;

  const updateStickFromPointer = (clientX: number) => {
    if (!canControl) return;
    const el = stickZoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const halfW = Math.max(1, rect.width / 2);
    const rawRatio = (clientX - centerX) / halfW;
    const clamped = Math.max(-1, Math.min(1, rawRatio));

    if (clamped < -0.14) {
      setJoystickDirection('LEFT', clamped);
    } else if (clamped > 0.14) {
      setJoystickDirection('RIGHT', clamped);
    } else {
      setJoystickDirection(null, clamped);
    }
  };

  const handleStickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canControl) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStickFromPointer(e.clientX);
  };

  const handleStickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    updateStickFromPointer(e.clientX);
  };

  const handleStickRelease = () => {
    setJoystickDirection(null, 0);
  };

  const handleHoldButtonDown = (
    dir: 'LEFT' | 'RIGHT',
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!canControl) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoystickDirection(dir, dir === 'LEFT' ? -1 : 1);
  };

  const fireDrop = () => {
    if (!canControl) return;
    const now = performance.now();
    if (now - lastDropSentAtRef.current < 300) return;
    lastDropSentAtRef.current = now;

    setJoystickDirection(null, 0);
    setDropPressed(true);
    navigator.vibrate?.([25, 25, 45]);
    sendInput('DROP', true);
    window.setTimeout(() => setDropPressed(false), 200);
  };

  const handleDropPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    fireDrop();
  };

  const statusText =
    wsStatus !== 'open'
      ? t.controller.connecting
      : hostConnected
        ? t.controller.connected
        : t.controller.waitingHost;

  const isUrgent = turnActive && timeLeft <= 5;

  return (
    <main className="pad-shell">
      <header className="pad-header">
        <div className="pad-title-group">
          <h1 className="pad-title">{t.controller.title}</h1>
          <span className={`status-pill ${hostConnected ? 'is-live' : 'is-wait'}`}>
            {statusText}
          </span>
        </div>

        <div className="pad-header-actions">
          {joinedRoom && (
            <button
              type="button"
              className="btn-chip"
              onClick={() => {
                setSessionEnded(null);
                setJoinedRoom(null);
                setHostConnected(false);
                setErrorMsg(null);
              }}
            >
              {t.controller.roomLabel}: {joinedRoom}
            </button>
          )}
          <button
            type="button"
            className="btn-chip"
            onClick={() => setLang((prev) => (prev === 'en' ? 'es' : 'en'))}
          >
            {lang.toUpperCase()}
          </button>
        </div>
      </header>

      {!joinedRoom ? (
        <section className="pad-join-card">
          <h2>{t.controller.enterRoomTitle}</h2>
          <p>{t.controller.enterRoomHint}</p>
          <form onSubmit={handleJoinSubmit} className="pad-join-form">
            <input
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              maxLength={4}
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
              placeholder="A7K2"
              className="room-code-input"
              aria-label={t.controller.roomLabel}
            />
            <button type="submit" className="btn-primary btn-join">
              {t.controller.joinButton}
            </button>
          </form>
          {errorMsg && <p className="pad-error">{errorMsg}</p>}
        </section>
      ) : sessionEnded ? (
        <section className="pad-ended-card" role="status">
          <div className="ended-badge">{sessionEnded.wonPrize ? '★' : '⏱'}</div>
          <h2>
            {sessionEnded.wonPrize
              ? t.controller.sessionEndedWinTitle
              : t.controller.sessionEndedTitle}
          </h2>
          {sessionEnded.wonPrize && (
            <div className="pad-win-banner">
              {t.controller.winToast}{' '}
              {lang === 'es' ? sessionEnded.wonPrize.nameEs : sessionEnded.wonPrize.nameEn}
            </div>
          )}
          <p>{t.controller.sessionEndedSub}</p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setSessionEnded(null);
              setWonBanner(null);
              setJoinedRoom(null);
              setRoomInput('');
              setTimeLeft(20);
            }}
          >
            {t.controller.reconnectBtn}
          </button>
        </section>
      ) : (
        <>
          <section className="pad-telemetry">
            <div className={`telemetry-box ${isUrgent ? 'is-urgent' : ''}`}>
              <span>{t.timerLabel}</span>
              <strong className="led-readout">{timeLeft}s</strong>
            </div>
            <div className="telemetry-box telemetry-phase">
              <span>STATUS</span>
              <strong>{countdown !== null ? `${t.getReadyLabel} ${countdown}` : t.phases[phase]}</strong>
            </div>
          </section>

          {(countdown !== null || showGoBanner) && (
            <div className={`pad-countdown-banner ${showGoBanner ? 'is-go' : ''}`} role="status">
              {countdown !== null ? `${t.getReadyLabel} ${countdown}` : t.goLabel}
            </div>
          )}

          {wonBanner && (
            <div className="pad-win-banner" role="status">
              {t.controller.winToast} {lang === 'es' ? wonBanner.nameEs : wonBanner.nameEn}
            </div>
          )}
          {errorMsg && (
            <div className="pad-error" role="alert">
              {errorMsg}
            </div>
          )}

          <section className="arcade-deck" aria-label="Arcade claw control deck">
            <div className="deck-joystick-area">
              <span className="deck-plate-label">{t.controller.joystickLabel}</span>

              <div
                ref={stickZoneRef}
                className={`joystick-gate ${!canControl ? 'is-locked' : ''}`}
                onPointerDown={handleStickPointerDown}
                onPointerMove={handleStickPointerMove}
                onPointerUp={handleStickRelease}
                onPointerCancel={handleStickRelease}
                onLostPointerCapture={handleStickRelease}
                onContextMenu={(e) => e.preventDefault()}
              >
                <div className="joystick-well" aria-hidden="true" />
                <div className="joystick-dust-washer" aria-hidden="true" />
                <div
                  className="joystick-pivot"
                  style={{ transform: `rotate(${stickTilt * 26}deg)` }}
                  aria-hidden="true"
                >
                  <div className="joystick-shaft" />
                  <div className="joystick-balltop" />
                </div>
              </div>

              <div className="stick-direction-tabs">
                <button
                  type="button"
                  className={`stick-tab ${stickTilt < -0.14 ? 'is-active' : ''}`}
                  disabled={!canControl}
                  onPointerDown={(e) => handleHoldButtonDown('LEFT', e)}
                  onPointerUp={handleStickRelease}
                  onPointerCancel={handleStickRelease}
                  onLostPointerCapture={handleStickRelease}
                  aria-label="Move claw left"
                >
                  <span aria-hidden="true">◀</span> {t.controller.leftShort}
                </button>
                <button
                  type="button"
                  className={`stick-tab ${stickTilt > 0.14 ? 'is-active' : ''}`}
                  disabled={!canControl}
                  onPointerDown={(e) => handleHoldButtonDown('RIGHT', e)}
                  onPointerUp={handleStickRelease}
                  onPointerCancel={handleStickRelease}
                  onLostPointerCapture={handleStickRelease}
                  aria-label="Move claw right"
                >
                  {t.controller.rightShort} <span aria-hidden="true">▶</span>
                </button>
              </div>
            </div>

            <div className="deck-button-area">
              <div className="red-button-bezel">
                <button
                  type="button"
                  className={`big-red-button ${dropPressed ? 'is-pressed' : ''} ${
                    !canControl ? 'is-disabled' : ''
                  }`}
                  disabled={!canControl}
                  onPointerDown={handleDropPointerDown}
                  onClick={fireDrop}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <span className="red-button-cap">
                    {phase === 'IDLE' ? t.controller.drop : t.controller.dropping}
                  </span>
                </button>
              </div>
            </div>
          </section>

          <p className="pad-hint">{t.controller.holdHint}</p>
        </>
      )}
    </main>
  );
}
