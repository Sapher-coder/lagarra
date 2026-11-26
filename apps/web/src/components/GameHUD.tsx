import { useEffect, useRef, useState } from 'react';
import { translations } from '../i18n/translations';
import { TURN_DURATION_SECONDS, useGameStore } from '../game/useGameStore';
import { QRConnectCard } from './QRConnectCard';

const RADIAL_RADIUS = 30;
const RADIAL_CIRCUMFERENCE = 2 * Math.PI * RADIAL_RADIUS;

export function GameHUD() {
  const lang = useGameStore((s) => s.lang);
  const toggleLang = useGameStore((s) => s.toggleLang);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const roomCode = useGameStore((s) => s.roomCode);
  const wsStatus = useGameStore((s) => s.wsStatus);
  const controllerConnected = useGameStore((s) => s.controllerConnected);
  const phase = useGameStore((s) => s.phase);
  const turnStage = useGameStore((s) => s.turnStage);
  const countdown = useGameStore((s) => s.countdown);
  const turnActive = useGameStore((s) => s.turnActive);
  const timeLeft = useGameStore((s) => s.timeLeft);
  const lastWonPrize = useGameStore((s) => s.lastWonPrize);
  const turnResult = useGameStore((s) => s.turnResult);
  const startTurn = useGameStore((s) => s.startTurn);
  const refillPrizes = useGameStore((s) => s.refillPrizes);

  const [qrOpen, setQrOpen] = useState(false);
  const [showTurnEndToast, setShowTurnEndToast] = useState(false);
  const [showGoBanner, setShowGoBanner] = useState(false);
  const prevStageRef = useRef(turnStage);

  const t = translations[lang];

  useEffect(() => {
    if (prevStageRef.current === 'COUNTDOWN' && turnStage === 'PLAYING') {
      setShowGoBanner(true);
      const timer = window.setTimeout(() => setShowGoBanner(false), 750);
      prevStageRef.current = turnStage;
      return () => window.clearTimeout(timer);
    }
    prevStageRef.current = turnStage;
  }, [turnStage]);

  // Auto-close QR modal as soon as a phone pairs for the turn
  useEffect(() => {
    if (controllerConnected) {
      setQrOpen(false);
    }
  }, [controllerConnected]);

  // Show turn result toast briefly, then automatically present the fresh QR code for the next session
  useEffect(() => {
    if (!turnResult?.finished) {
      setShowTurnEndToast(false);
      return;
    }

    if (!turnResult.wonPrize) {
      setShowTurnEndToast(true);
    }

    const qrTimer = window.setTimeout(() => {
      setShowTurnEndToast(false);
      useGameStore.getState().clearLastWonPrize();
      setQrOpen(true);
    }, 1800);

    return () => window.clearTimeout(qrTimer);
  }, [turnResult]);

  const isUrgentTimer = turnActive && timeLeft <= 5;
  const progress = Math.max(0, Math.min(1, timeLeft / TURN_DURATION_SECONDS));
  const strokeDashoffset = RADIAL_CIRCUMFERENCE * (1 - progress);

  const connectionLabel = controllerConnected
    ? t.statusPhoneLive
    : wsStatus === 'open'
      ? import.meta.env.DEV && roomCode
        ? `${t.statusOnline} (${roomCode})`
        : t.statusOnline
      : wsStatus === 'connecting'
        ? t.statusConnecting
        : t.statusOffline;

  const connectionTone = controllerConnected
    ? 'is-phone-live'
    : wsStatus === 'open'
      ? 'is-online'
      : 'is-offline';

  return (
    <>
      <header className="hud-topbar">
        <div className="hud-left">
          <button
            type="button"
            className={`btn-chip btn-connection ${connectionTone}`}
            onClick={() => setQrOpen(true)}
          >
            <span className="dot" aria-hidden="true" />
            <span>{connectionLabel}</span>
          </button>
        </div>

        <nav className="hud-actions" aria-label="Controles del gabinete">
          {import.meta.env.DEV && (
            <>
              <button
                type="button"
                className="btn-chip btn-arcade-start"
                onClick={startTurn}
                disabled={phase !== 'IDLE' || turnStage === 'COUNTDOWN'}
              >
                {turnActive ? t.turnRunning : t.playTurn}
              </button>
              <button type="button" className="btn-chip" onClick={refillPrizes}>
                {t.refillPrizes}
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-chip"
            onClick={toggleSound}
            aria-label={soundEnabled ? t.soundOn : t.soundOff}
          >
            <span aria-hidden="true">{soundEnabled ? '🔊' : '🔇'}</span>
          </button>
          <button type="button" className="btn-chip" onClick={toggleLang}>
            {lang.toUpperCase()}
          </button>
        </nav>
      </header>

      <aside
        className={`claw-radial-timer ${turnActive ? 'is-active' : ''} ${
          isUrgentTimer ? 'is-urgent' : ''
        }`}
        aria-label={t.timerLabel}
      >
        <div className="radial-ring-wrap">
          <svg viewBox="0 0 76 76" className="radial-svg" aria-hidden="true">
            <circle cx="38" cy="38" r={RADIAL_RADIUS} className="radial-track" />
            <circle
              cx="38"
              cy="38"
              r={RADIAL_RADIUS}
              className="radial-progress"
              strokeDasharray={RADIAL_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <strong className="radial-seconds led-readout">{timeLeft}</strong>
        </div>
        <span className="radial-phase-label">
          {countdown !== null ? t.getReadyLabel : t.phases[phase]}
        </span>
      </aside>

      {(countdown !== null || showGoBanner) && (
        <div className="countdown-stage-overlay" role="status" aria-live="assertive">
          <div className={`countdown-burst ${showGoBanner ? 'is-go' : ''}`}>
            {countdown !== null ? (
              <>
                <span className="countdown-kicker">{t.getReadyLabel}</span>
                <strong className="countdown-digit led-readout">{countdown}</strong>
              </>
            ) : (
              <strong className="countdown-go">{t.goLabel}</strong>
            )}
          </div>
        </div>
      )}

      <div className="hud-alerts" aria-live="polite">
        {lastWonPrize && (
          <div className="toast-win">
            <span className="rarity-badge">{t.rarities[lastWonPrize.rarity]}</span>
            <strong>
              {t.wonBannerPrefix} {lang === 'es' ? lastWonPrize.nameEs : lastWonPrize.nameEn}
            </strong>
          </div>
        )}
        {turnStage === 'RESOLVING' && timeLeft === 0 && !lastWonPrize && (
          <div className="toast-warn">{t.timeUpMessage}</div>
        )}
        {showTurnEndToast && !lastWonPrize && !turnActive && (
          <div className="toast-slip">{t.turnLostMessage}</div>
        )}
      </div>

      <QRConnectCard open={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  );
}
