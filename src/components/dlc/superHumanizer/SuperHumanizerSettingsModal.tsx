import { ExternalLink, HelpCircle, Key, Settings, X } from 'lucide-react';
import Dropdown from '../../ui/Dropdown';
import { t } from '../../../i18n/texts';
import type { SuperHumanizerLang } from './superHumanizerHelpers';

interface SuperHumanizerSettingsModalProps {
  activeLang: SuperHumanizerLang;
  showSettings: boolean;
  onCloseSettings: () => void;
  showApiKeyGuide: boolean;
  onOpenApiKeyGuide: () => void;
  onCloseApiKeyGuide: () => void;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  model: string;
  onModelChange: (value: string) => void;
  language: SuperHumanizerLang;
  onLanguageChange: (value: SuperHumanizerLang) => void;
  panicHotkey: string;
  recordingHotkey: boolean;
  onToggleRecordingHotkey: () => void;
  onSaveSettings: () => void;
  onOpenAiStudio: (e: React.MouseEvent) => void;
}

export const SuperHumanizerSettingsModal = ({
  activeLang,
  showSettings,
  onCloseSettings,
  showApiKeyGuide,
  onOpenApiKeyGuide,
  onCloseApiKeyGuide,
  apiKey,
  onApiKeyChange,
  model,
  onModelChange,
  language,
  onLanguageChange,
  panicHotkey,
  recordingHotkey,
  onToggleRecordingHotkey,
  onSaveSettings,
  onOpenAiStudio,
}: SuperHumanizerSettingsModalProps) => {
  return (
    <>
      {showSettings && (
        <div
          onClick={onCloseSettings}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.6)', backdropFilter: 'blur(4px)'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '16px',
              padding: '24px', width: '90%', maxWidth: '450px', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '12px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <Settings size={20} style={{ color: 'var(--accent)' }} /> {t(activeLang, 'shAppConfig')}
              </h2>
              <button
                type="button"
                onClick={onCloseSettings}
                title={t(activeLang, 'close')}
                aria-label={t(activeLang, 'close')}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <label style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--text-secondary)' }}>{t(activeLang, 'shApiKey')}</label>
                  <button
                    type="button"
                    onClick={onOpenApiKeyGuide}
                    style={{ background: 'transparent', border: 'none', fontSize: '11px', fontWeight: 'bold', color: 'var(--accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <HelpCircle size={12} /> {t(activeLang, 'shGetApiKey')}
                  </button>
                </div>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => onApiKeyChange(e.target.value)}
                  placeholder="AIzaSy..."
                  style={{ width: '100%', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '10px', color: 'var(--text-main)', outline: 'none', fontFamily: 'monospace' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: 'var(--text-secondary)', marginBottom: '8px' }}>{t(activeLang, 'shModel')}</label>
                <Dropdown
                  value={model}
                  onChange={onModelChange}
                  options={[
                    { value: 'gemini-3.6-flash', label: t(activeLang, 'shModelFast') },
                    { value: 'gemini-3.5-flash-lite', label: t(activeLang, 'shModelInstant') },
                    { value: 'gemini-3.7-flash', label: t(activeLang, 'shModelExp') },
                    { value: 'gemini-3.1-pro-preview', label: t(activeLang, 'shModelDeep') }
                  ]}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: 'var(--text-secondary)', marginBottom: '8px' }}>{t(activeLang, 'shLanguage')}</label>
                <Dropdown
                  value={language}
                  onChange={(v) => onLanguageChange(v as SuperHumanizerLang)}
                  options={[
                    { value: 'ru', label: t(activeLang, 'shLangRu') },
                    { value: 'en', label: t(activeLang, 'shLangEn') }
                  ]}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 'bold', color: 'var(--text-secondary)', marginBottom: '8px' }}>{t(activeLang, 'shDisguiseHotkey')}</label>
                <button
                  type="button"
                  onClick={onToggleRecordingHotkey}
                  style={{
                    width: '100%', background: recordingHotkey ? 'var(--accent)' : 'var(--bg-main)',
                    color: recordingHotkey ? '#000' : 'var(--accent)', border: recordingHotkey ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                    borderRadius: '8px', padding: '10px', fontWeight: 'bold', fontFamily: 'monospace', cursor: 'pointer'
                  }}
                >
                  {recordingHotkey ? t(activeLang, 'shPressKey') : `[ ${panicHotkey} ]`}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--glass-border)', paddingTop: '15px' }}>
              <button
                type="button"
                onClick={onCloseSettings}
                className="icon-btn"
                style={{ padding: '8px 15px' }}
              >
                {t(activeLang, 'shCancel')}
              </button>
              <button
                type="button"
                onClick={onSaveSettings}
                className="action-btn"
                style={{ padding: '8px 20px', margin: 0, fontWeight: 'bold' }}
              >
                {t(activeLang, 'shSave')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showApiKeyGuide && (
        <div
          onClick={onCloseApiKeyGuide}
          style={{
            position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.7)', backdropFilter: 'blur(6px)'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '16px',
              padding: '24px', width: '90%', maxWidth: '450px', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <Key size={18} style={{ color: 'var(--accent)' }} /> {t(activeLang, 'shHowToGetKeyTitle')}
              </h2>
              <button
                type="button"
                onClick={onCloseApiKeyGuide}
                title={t(activeLang, 'close')}
                aria-label={t(activeLang, 'close')}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', fontSize: '13px', lineHeight: '1.5' }}>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ background: 'var(--accent)', color: '#000', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>1</div>
                <div>{t(activeLang, 'shHowToGetKeyStep1')}</div>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ background: 'var(--accent)', color: '#000', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>2</div>
                <div>{t(activeLang, 'shHowToGetKeyStep2')}</div>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{ background: 'var(--accent)', color: '#000', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>3</div>
                <div>{t(activeLang, 'shHowToGetKeyStep3')}</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--glass-border)', paddingTop: '15px' }}>
              <button
                type="button"
                onClick={onOpenAiStudio}
                className="action-btn"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0, background: 'var(--hover-bg)', border: '1px solid var(--glass-border)', color: 'var(--text-main)' }}
              >
                Google AI Studio <ExternalLink size={14} />
              </button>

              <button
                type="button"
                onClick={onCloseApiKeyGuide}
                className="action-btn"
                style={{ margin: 0, fontWeight: 'bold' }}
              >
                {t(activeLang, 'shUnderstood')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
