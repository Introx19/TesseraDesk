import { t, type Lang } from '../../i18n/texts';
import type { PendingImport } from './notesUtils';

interface NotesImportModalProps {
  language: Lang;
  pendingImport: PendingImport;
  onImportNewTab: () => void;
  onImportReplace: () => void;
  onClose: () => void;
}

export default function NotesImportModal({
  language,
  pendingImport,
  onImportNewTab,
  onImportReplace,
  onClose,
}: NotesImportModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(380px, 90vw)',
          background: 'var(--bg-card)',
          border: '1px solid var(--glass-border)',
          borderRadius: '14px',
          padding: '20px',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4)',
          color: 'var(--text-main)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.05em', fontWeight: 700 }}>
          {t(language, 'notesImportTitle')}
        </h3>
        <p style={{ margin: 0, fontSize: '0.88em', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {t(language, 'notesImportDesc').replace('{name}', pendingImport.fileName)}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            className="btn"
            onClick={onImportNewTab}
            style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', fontWeight: 600 }}
          >
            {t(language, 'notesImportNewTab')}
          </button>
          <button
            type="button"
            className="action-btn outline"
            onClick={onImportReplace}
            style={{ width: '100%', padding: '9px 12px', borderRadius: '8px' }}
          >
            {t(language, 'notesImportReplace')}
          </button>
          <button
            type="button"
            className="action-btn outline"
            onClick={onClose}
            style={{ width: '100%', padding: '7px 12px', borderRadius: '8px', opacity: 0.75 }}
          >
            {t(language, 'cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
