import { useEffect, useRef } from 'react';
import { X, Sparkles, GripVertical, StickyNote, Layers, Crop, Zap } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { CURRENT_VERSION } from '../utils/whatsNew';
import { t, type Lang } from '../i18n/texts';

interface WhatsNewModalProps {
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function WhatsNewModal({ onClose }: WhatsNewModalProps) {
  const { language } = useSettings();
  const lang = language as Lang;
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();

    return () => {
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (e.key === 'Tab') {
        const container = dialogRef.current;
        if (!container) return;

        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !container.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !container.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const items = [
    {
      Icon: GripVertical,
      color: 'color-mix(in srgb, #0ea5e9 68%, var(--text-main))',
      bg: 'rgba(14, 165, 233, 0.14)',
      category: t(lang, 'whatsNewCatWorkspace'),
      title: t(lang, 'whatsNewV19_1_Title'),
      desc: t(lang, 'whatsNewV19_1_Desc'),
    },
    {
      Icon: StickyNote,
      color: 'color-mix(in srgb, #d97706 68%, var(--text-main))',
      bg: 'rgba(217, 119, 6, 0.14)',
      category: t(lang, 'whatsNewCatTools'),
      title: t(lang, 'whatsNewV19_2_Title'),
      desc: t(lang, 'whatsNewV19_2_Desc'),
    },
    {
      Icon: Layers,
      color: 'color-mix(in srgb, #8b5cf6 68%, var(--text-main))',
      bg: 'rgba(139, 92, 246, 0.14)',
      category: t(lang, 'whatsNewCatTools'),
      title: t(lang, 'whatsNewV19_3_Title'),
      desc: t(lang, 'whatsNewV19_3_Desc'),
    },
    {
      Icon: Crop,
      color: 'color-mix(in srgb, #10b981 68%, var(--text-main))',
      bg: 'rgba(16, 185, 129, 0.14)',
      category: t(lang, 'whatsNewCatEditor'),
      title: t(lang, 'whatsNewV19_4_Title'),
      desc: t(lang, 'whatsNewV19_4_Desc'),
    },
    {
      Icon: Zap,
      color: 'color-mix(in srgb, #ec4899 68%, var(--text-main))',
      bg: 'rgba(236, 72, 153, 0.14)',
      category: t(lang, 'whatsNewCatEngine'),
      title: t(lang, 'whatsNewV19_5_Title'),
      desc: t(lang, 'whatsNewV19_5_Desc'),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        animation: 'fadeIn 0.25s ease-out',
      }}
    >
      <div
        ref={dialogRef}
        style={{
          width: '540px',
          maxWidth: '95vw',
          maxHeight: '90vh',
          borderRadius: '20px',
          position: 'relative',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
          border: '1px solid var(--glass-border)',
          overflow: 'hidden',
          background: 'var(--bg-modal)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, var(--hover-bg) 0%, var(--bg-card) 100%)',
            padding: '20px 24px 18px',
            borderBottom: '1px solid var(--glass-border)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '16px',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.72em',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                }}
              >
                <Sparkles size={12} />
                TESSERA DESK v{CURRENT_VERSION}
              </span>
            </div>
            <h2
              id="whats-new-title"
              style={{
                margin: 0,
                fontSize: '1.25em',
                fontWeight: 700,
                color: 'var(--text-main)',
                lineHeight: 1.25,
              }}
            >
              {t(lang, 'whatsNewTitle')}
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: '0.84em',
                color: 'var(--text-muted)',
                lineHeight: 1.4,
              }}
            >
              {t(lang, 'whatsNewSubtitle')}
            </p>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            title={t(lang, 'close')}
            aria-label={t(lang, 'close')}
            style={{
              background: 'var(--hover-bg)',
              border: '1px solid var(--glass-border)',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable feature cards */}
        <div
          className="custom-scrollbar"
          style={{
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            overflowY: 'auto',
            flex: 1,
          }}
        >
          {items.map(({ Icon, color, bg, category, title, desc }, idx) => (
            <div
              key={idx}
              style={{
                display: 'flex',
                gap: '14px',
                alignItems: 'flex-start',
                background: 'var(--bg-card)',
                border: '1px solid var(--glass-border)',
                borderRadius: '14px',
                padding: '14px',
              }}
            >
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: bg,
                  color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '2px',
                }}
              >
                <Icon size={19} />
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                    marginBottom: '4px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.7em',
                      fontWeight: 700,
                      letterSpacing: '0.03em',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: bg,
                      color,
                    }}
                  >
                    {category}
                  </span>
                </div>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.9em',
                    marginBottom: '4px',
                    color: 'var(--text-main)',
                    lineHeight: 1.35,
                  }}
                >
                  {title}
                </div>
                <div
                  style={{
                    fontSize: '0.81em',
                    color: 'var(--text-muted)',
                    lineHeight: 1.55,
                  }}
                >
                  {desc}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--glass-border)',
            background: 'var(--bg-modal)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="action-btn"
            style={{
              width: '100%',
              padding: '12px',
              fontSize: '0.95em',
              fontWeight: 700,
              borderRadius: '12px',
              background: 'var(--accent)',
              color: 'var(--on-accent)',
              border: 'none',
              cursor: 'pointer',
            }}
            onClick={onClose}
          >
            {t(lang, 'whatsNewGoBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}
