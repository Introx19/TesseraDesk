import { t } from '../../../i18n/texts';
import { SH_VERSION, type SuperHumanizerLang } from './superHumanizerHelpers';

interface SuperHumanizerEulaViewProps {
  activeLang: SuperHumanizerLang;
  onAccept: () => void;
}

export const SuperHumanizerEulaView = ({ activeLang, onAccept }: SuperHumanizerEulaViewProps) => {
  return (
    <div className="tool-window" style={{ display: 'flex', flexDirection: 'column', height: '100%', alignItems: 'center', justifyContent: 'center', padding: '30px' }}>
      <div style={{ maxWidth: '420px', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3em', marginBottom: '10px' }}>🤖</div>
          <h2 style={{ margin: 0, color: 'var(--accent)' }}>{t(activeLang, 'shTitle')}</h2>
          <span style={{ fontSize: '0.75em', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.1em' }}>v{SH_VERSION} — {t(activeLang, 'shEarlyAccess')}</span>
        </div>

        <div style={{
          background: 'rgba(255, 150, 50, 0.08)',
          border: '1px solid rgba(255, 150, 50, 0.3)',
          borderRadius: '12px', padding: '16px 18px',
          fontSize: '0.85em', lineHeight: '1.7', color: 'var(--text-muted)'
        }}>
          <div style={{ fontWeight: 700, color: '#ff9944', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            ⚠️ {t(activeLang, 'shWarningFirstRun')}
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <li>{t(activeLang, 'shWarningDesc')}</li>
          </ul>
        </div>

        <button
          type="button"
          className="action-btn start-btn"
          style={{ padding: '14px', fontSize: '1em', fontWeight: 700, width: '100%' }}
          onClick={onAccept}
        >
          {t(activeLang, 'shEulaAccept')}
        </button>
        <div style={{ textAlign: 'center', fontSize: '0.78em', color: 'var(--text-muted)', marginTop: '-8px' }}>
          {t(activeLang, 'shEulaOnce')}
        </div>
      </div>
    </div>
  );
};
