import { EyeOff, FileText, Settings, Sparkles } from 'lucide-react';
import InfoButton from '../../InfoButton';
import { t } from '../../../i18n/texts';
import { SH_VERSION, type SuperHumanizerLang } from './superHumanizerHelpers';

interface SuperHumanizerHeaderProps {
  activeLang: SuperHumanizerLang;
  geminiApiKey: string;
  model: string;
  panicHotkey: string;
  showSettings: boolean;
  onOpenSettings: () => void;
  onOpenLogs: () => void;
  onDisguise: () => void;
}

export const SuperHumanizerHeader = ({
  activeLang,
  geminiApiKey,
  model,
  panicHotkey,
  showSettings,
  onOpenSettings,
  onOpenLogs,
  onDisguise,
}: SuperHumanizerHeaderProps) => {
  return (
    <div className="tool-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px 10px', flexWrap: 'wrap', gap: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <Sparkles size={20} className="tool-icon" style={{ color: 'var(--accent)' }} />
        <h2 style={{ margin: 0 }}>{t(activeLang, 'shTitle')}</h2>
        <span style={{
          fontSize: '0.68em', fontWeight: 700, letterSpacing: '0.08em',
          background: 'var(--bg-card)', border: '1px solid var(--glass-border)',
          borderRadius: '6px', padding: '2px 7px', color: 'var(--text-muted)'
        }}>v{SH_VERSION}</span>
        <button
          type="button"
          onClick={onOpenSettings}
          title={t(activeLang, 'shSettingsTooltip')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '3px 9px',
            borderRadius: '999px',
            background: 'var(--bg-card)',
            border: geminiApiKey ? '1px solid var(--glass-border)' : '1px solid var(--status-warning)',
            color: geminiApiKey ? 'var(--text-muted)' : 'var(--status-warning)',
            fontSize: '0.74em',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <span style={{
            width: '7px',
            height: '7px',
            borderRadius: '50%',
            background: geminiApiKey ? 'var(--status-success)' : 'var(--status-warning)'
          }} />
          <span>{model}</span>
          {!geminiApiKey && <span>• {t(activeLang, 'shQuickSettings')}</span>}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenLogs}
          title={t(activeLang, 'shLogsTooltip')}
          aria-label={t(activeLang, 'shLogsTooltip')}
          style={{ padding: '6px' }}
        >
          <FileText size={16} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onDisguise}
          title={`${t(activeLang, 'shDisguiseMode')} (${panicHotkey})`}
          aria-label={`${t(activeLang, 'shDisguiseMode')} (${panicHotkey})`}
          style={{ padding: '6px' }}
        >
          <EyeOff size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${showSettings ? 'active' : ''}`}
          onClick={onOpenSettings}
          title={t(activeLang, 'shSettingsTooltip')}
          aria-label={t(activeLang, 'shSettingsTooltip')}
          style={{ padding: '6px' }}
        >
          <Settings size={16} />
        </button>
        <div style={{ transform: 'scale(0.9)' }}>
          <InfoButton text={t(activeLang, 'shDesc')} />
        </div>
      </div>
    </div>
  );
};
