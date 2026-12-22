import { useEffect, useState } from 'react';
import { Timer, X } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';

function readInitialSeconds(): number {
  const query = window.location.hash.split('?')[1] ?? '';
  const raw = new URLSearchParams(query).get('sec');
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.round(parsed) : 3;
}

export default function ScreenshotCountdown() {
  const { language } = useSettings();
  const [remaining, setRemaining] = useState<number>(() => readInitialSeconds());

  useEffect(() => {
    const unsub = window.electronAPI?.onScreenshotCountdownTick?.((sec) => {
      setRemaining(sec);
    });
    return () => {
      unsub?.();
    };
  }, []);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 14px',
          borderRadius: '999px',
          background: 'rgba(18, 18, 24, 0.92)',
          border: '1.5px solid var(--accent)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
          color: '#ffffff',
          fontSize: '14px',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <Timer size={16} color="var(--accent)" />
        <span>{t(language as Lang, 'ssCountdownBadge').replace('{n}', String(remaining))}</span>
        <button
          type="button"
          onClick={() => window.electronAPI?.cancelScreenshotCountdown?.()}
          title={t(language as Lang, 'cancel')}
          aria-label={t(language as Lang, 'cancel')}
          style={{
            background: 'rgba(255, 255, 255, 0.1)',
            border: 'none',
            color: '#f87171',
            width: '22px',
            height: '22px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            marginLeft: '2px',
          }}
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
