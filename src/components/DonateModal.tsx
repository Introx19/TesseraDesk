import { useEffect, useRef, useState } from 'react';
import { X, Heart, Copy, Check, Mail } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';

export default function DonateModal({ onClose }: { onClose: () => void }) {
  const { language } = useSettings();
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const email = "demcheyaroslav31@gmail.com";

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(email);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(language as Lang, 'donateTitle')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', 
        backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center', 
        justifyContent: 'center', zIndex: 10000,
        animation: 'fadeIn 0.3s ease-out'
      }}
    >
      <div style={{ 
        width: '420px', maxWidth: '95%', maxHeight: '90vh',
        borderRadius: '18px', position: 'relative',
        boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        border: '1px solid var(--glass-border)',
        overflow: 'hidden',
        background: 'var(--bg-main)',
        display: 'flex', flexDirection: 'column'
      }}>
        
        {/* Header gradient */}
        <div style={{ 
          background: 'linear-gradient(135deg, rgba(255,68,102,0.1) 0%, var(--hover-bg) 100%)',
          padding: '20px 24px 16px', 
          borderBottom: '1px solid var(--glass-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '2px' }}>
              <Heart size={20} style={{ color: '#ff4466' }} />
              <h2 style={{ margin: 0, fontSize: '1.15em', color: 'var(--text-main)' }}>
                {t(language as Lang, 'donateTitle')}
              </h2>
            </div>
            <span style={{ fontSize: '0.85em', color: 'var(--text-muted)' }}>
              {t(language as Lang, 'donateDesc')}
            </span>
          </div>
          <button 
            onClick={onClose}
            title={t(language as Lang, 'close')}
            aria-label={t(language as Lang, 'close')}
            style={{ background: 'var(--hover-bg)', border: '1px solid var(--glass-border)', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="custom-scrollbar" style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto' }}>
          
          <div style={{ fontSize: '0.9em', color: 'var(--text-main)', lineHeight: '1.5' }}>
            {t(language as Lang, 'donateInfo')}
          </div>

          <div style={{ background: 'var(--hover-bg)', border: '1px solid var(--glass-border)', borderRadius: '12px', padding: '16px' }}>
            <div style={{ fontSize: '0.85em', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={14} />
              {t(language as Lang, 'donateEmailLabel')}
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="selectable" style={{ flex: 1, fontSize: '1.1em', color: 'var(--accent)', fontFamily: 'monospace', fontWeight: 500, userSelect: 'all' }}>
                {email}
              </div>
              <button 
                className="action-btn" 
                onClick={handleCopy}
                title={t(language as Lang, 'donateCopyEmail')}
                aria-label={t(language as Lang, 'donateCopyEmail')}
                style={{ padding: '8px 12px', minWidth: '100px', display: 'flex', justifyContent: 'center' }}
              >
                {copied ? <><Check size={16} /> {t(language as Lang, 'shCopied')}</> : <><Copy size={16} /> {t(language as Lang, 'copy')}</>}
              </button>
            </div>
          </div>

          <div style={{ fontSize: '0.95em', color: 'var(--text-main)', textAlign: 'center', fontStyle: 'italic', marginTop: '10px' }}>
            {t(language as Lang, 'donateFooter')}
          </div>

        </div>
      </div>
    </div>
  );
}
