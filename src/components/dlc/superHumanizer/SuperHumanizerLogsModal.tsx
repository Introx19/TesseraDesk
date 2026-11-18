import { Check, Copy, FileText, Trash2, X } from 'lucide-react';
import { t } from '../../../i18n/texts';
import type { SuperHumanizerLang } from './superHumanizerHelpers';

interface SuperHumanizerLogsModalProps {
  activeLang: SuperHumanizerLang;
  showLogs: boolean;
  onClose: () => void;
  actionLogs: string[];
  copiedLogs: boolean;
  onCopyLogs: () => void;
  onClearLogs: () => void;
}

export const SuperHumanizerLogsModal = ({
  activeLang,
  showLogs,
  onClose,
  actionLogs,
  copiedLogs,
  onCopyLogs,
  onClearLogs,
}: SuperHumanizerLogsModalProps) => {
  if (!showLogs) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(10px)', display: 'flex', alignItems: 'center',
        justifyContent: 'center', zIndex: 10000
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '600px', maxWidth: '95%', maxHeight: '80vh',
          borderRadius: '16px', position: 'relative',
          boxShadow: '0 24px 60px rgba(0,0,0,0.4)',
          border: '1px solid var(--glass-border)',
          background: 'var(--bg-main)',
          display: 'flex', flexDirection: 'column'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 600 }}>
            <FileText size={18} style={{ color: 'var(--accent)' }} /> {t(activeLang, 'shLogsTitle')}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            title={t(activeLang, 'close')}
            aria-label={t(activeLang, 'close')}
            style={{ padding: '4px' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="custom-scrollbar selectable" style={{ padding: '16px 20px', flex: 1, overflowY: 'auto', fontFamily: 'monospace', fontSize: '13px', color: 'var(--text-muted)' }}>
          {actionLogs.length === 0 ? (
            <div>{t(activeLang, 'shLogsEmpty')}</div>
          ) : (
            actionLogs.map((log, i) => (
              <div key={i} style={{ marginBottom: '4px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                {log}
              </div>
            ))
          )}
        </div>

        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
          <button
            type="button"
            className="action-btn outline"
            onClick={onCopyLogs}
            disabled={actionLogs.length === 0}
            style={{ padding: '6px 12px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', opacity: actionLogs.length === 0 ? 0.45 : 1 }}
          >
            {copiedLogs ? <Check size={14} color="var(--accent)" /> : <Copy size={14} />}
            {copiedLogs ? t(activeLang, 'shCopied') : t(activeLang, 'shCopyLogs')}
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={onClearLogs}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#ef4444',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Trash2 size={14} /> {t(activeLang, 'shLogsClear')}
          </button>
        </div>
      </div>
    </div>
  );
};
