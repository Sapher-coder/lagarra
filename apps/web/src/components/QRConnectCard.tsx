import { useEffect, useId, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { translations } from '../i18n/translations';
import { useGameStore } from '../game/useGameStore';
import { useModalDialog } from './useDialogHelpers';

interface QRConnectCardProps {
  open: boolean;
  onClose: () => void;
}

interface NetworkInfoResponse {
  lanIps: string[];
  primaryLanIp: string | null;
  port: number;
}

export function QRConnectCard({ open, onClose }: QRConnectCardProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const baseUrlInputId = useId();

  const lang = useGameStore((s) => s.lang);
  const roomCode = useGameStore((s) => s.roomCode);
  const controllerConnected = useGameStore((s) => s.controllerConnected);
  const t = translations[lang];

  const [baseUrl, setBaseUrl] = useState<string>(() => window.location.origin);
  const [detectedLan, setDetectedLan] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useModalDialog(dialogRef, open, onClose);

  useEffect(() => {
    const isLocalhost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocalhost) {
      setBaseUrl(window.location.origin);
      setDetectedLan(true);
      return;
    }

    let cancelled = false;
    fetch('/api/network-info')
      .then((res) => (res.ok ? (res.json() as Promise<NetworkInfoResponse>) : null))
      .then((data) => {
        if (cancelled || !data?.primaryLanIp) return;
        const portPart = window.location.port ? `:${window.location.port}` : '';
        setBaseUrl(`${window.location.protocol}//${data.primaryLanIp}${portPart}`);
        setDetectedLan(true);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const controllerUrl = useMemo(() => {
    const cleanBase = baseUrl.trim().replace(/\/+$/, '');
    const code = roomCode ?? '----';
    return `${cleanBase}/?mode=controller&room=${encodeURIComponent(code)}`;
  }, [baseUrl, roomCode]);

  const localSimulatorUrl = useMemo(() => {
    const code = roomCode ?? '';
    return `${window.location.origin}/?mode=controller${code ? `&room=${encodeURIComponent(code)}` : ''}`;
  }, [roomCode]);

  useEffect(() => {
    if (!roomCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(controllerUrl, {
      width: 260,
      margin: 2,
      color: {
        dark: '#18181b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [controllerUrl, roomCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(controllerUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const usesLocalhost = controllerUrl.includes('localhost') || controllerUrl.includes('127.0.0.1');

  return (
    <dialog
      ref={dialogRef}
      className="arcade-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id={titleId}>{t.qrModal.title}</h1>
        <form method="dialog">
          <button
            type="submit"
            className="btn-ghost btn-icon"
            aria-label={t.qrModal.close}
            autoFocus
          >
            <span aria-hidden="true">✕</span>
          </button>
        </form>
      </div>

      <p className="dialog-subtitle">{t.qrModal.subtitle}</p>

      <div className={`qr-grid ${import.meta.env.DEV ? '' : 'is-prod-only'}`}>
        <div className="qr-frame">
          {qrDataUrl ? (
            <img src={qrDataUrl} alt="QR" className="qr-image" />
          ) : (
            <div className="qr-placeholder">…</div>
          )}
        </div>

        {import.meta.env.DEV && (
          <div className="qr-meta">
            <div className="room-code-card">
              <span className="meta-label">{t.qrModal.roomLabel}</span>
              <strong className="room-code-value">{roomCode ?? '----'}</strong>
              <span className={`status-pill ${controllerConnected ? 'is-live' : 'is-wait'}`}>
                {controllerConnected ? t.qrModal.phoneConnected : t.qrModal.phoneWaiting}
              </span>
            </div>

            <label className="field-label" htmlFor={baseUrlInputId}>
              {t.qrModal.baseUrlLabel}
            </label>
            <input
              id={baseUrlInputId}
              type="url"
              className="url-input"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              spellCheck={false}
            />

            <p className={`hint-text ${usesLocalhost ? 'is-warn' : ''}`}>
              {usesLocalhost
                ? t.qrModal.localhostWarning
                : detectedLan
                  ? t.qrModal.lanHint
                  : ''}
            </p>

            <code className="controller-url-preview">{controllerUrl}</code>

            <div className="dialog-actions">
              <button type="button" className="btn-primary" onClick={handleCopy}>
                {copied ? t.qrModal.copied : t.qrModal.copyLink}
              </button>
              <a
                href={localSimulatorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                {t.qrModal.openSimulator}
              </a>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
