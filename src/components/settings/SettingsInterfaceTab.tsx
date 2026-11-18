import React from 'react';
import { useSettings, type AppStyle } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import Dropdown from '../ui/Dropdown';

const ACCENT_PRESETS = ['#eab308', '#3b82f6', '#10b981', '#f43f5e', '#a855f7', '#06b6d4'];

const SettingsInterfaceTab: React.FC = () => {
  const { theme, appStyle, customAccent, autoUpdate, updateSettings, language, runAtStartup, oledProtection } = useSettings();
  const lang = language as Lang;

  const activeAccent = customAccent || (theme === 'light' ? '#3b82f6' : theme === 'soft' ? '#f97316' : '#eab308');

  return (
    <div className="settings-section">
      <h3 style={{ marginTop: 0, marginBottom: '10px' }}>{t(lang, 'themePresets')}</h3>
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button type="button" className={`action-btn ${theme === 'dark' ? 'active' : ''}`} onClick={() => updateSettings({ theme: 'dark' })}>{t(lang, 'dark')}</button>
        <button type="button" className={`action-btn ${theme === 'light' ? 'active' : ''}`} onClick={() => updateSettings({ theme: 'light' })}>{t(lang, 'light')}</button>
        <button type="button" className={`action-btn ${theme === 'soft' ? 'active' : ''}`} onClick={() => updateSettings({ theme: 'soft' })}>{t(lang, 'soft')}</button>
      </div>

      <h3 style={{ marginBottom: '10px' }}>{t(lang, 'appStyle') || 'App Style'}</h3>
      <div style={{ marginBottom: '20px', maxWidth: '280px' }}>
        <Dropdown
          value={appStyle}
          onChange={(v) => updateSettings({ appStyle: v as AppStyle })}
          options={[
            { value: 'glassmorphism', label: t(lang, 'glassmorphism') },
            { value: 'neumorphism', label: t(lang, 'styleNeumorphism') },
            { value: 'flat-design', label: t(lang, 'styleFlatDesign') },
            { value: 'midnight-oled', label: t(lang, 'styleMidnightOled') },
            { value: 'claymorphism', label: t(lang, 'styleClaymorphism') },
            { value: 'cyberpunk', label: t(lang, 'styleCyberpunk') },
          ]}
        />
      </div>

      <h3 style={{ marginBottom: '10px' }}>{t(lang, 'customColors')}</h3>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap' }}>
        <input
          type="color"
          aria-label={t(lang, 'accentColor')}
          value={activeAccent}
          onChange={e => updateSettings({ customAccent: e.target.value })}
          style={{ width: '38px', height: '38px', padding: '0', border: '1px solid var(--glass-border)', borderRadius: '8px', cursor: 'pointer', background: 'transparent' }}
        />
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          {ACCENT_PRESETS.map((hex) => {
            const isSelected = activeAccent.toLowerCase() === hex.toLowerCase();
            return (
              <button
                type="button"
                key={hex}
                onClick={() => updateSettings({ customAccent: hex })}
                title={hex}
                aria-label={hex}
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  background: hex,
                  border: isSelected ? '2px solid #fff' : '1px solid var(--glass-border)',
                  boxShadow: isSelected ? `0 0 0 2px ${hex}` : 'none',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            );
          })}
        </div>
        {customAccent && (
          <button type="button" className="win-btn" onClick={() => updateSettings({ customAccent: null })}>
            {t(lang, 'reset')}
          </button>
        )}
      </div>

      <h3 style={{ marginBottom: '10px' }}>{t(lang, 'interfaceLanguage')}</h3>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <button
          type="button"
          className={`action-btn ${language === 'ru' ? 'active' : 'outline'}`}
          onClick={() => updateSettings({ language: 'ru' })}
        >
          Русский
        </button>
        <button
          type="button"
          className={`action-btn ${language === 'en' ? 'active' : 'outline'}`}
          onClick={() => updateSettings({ language: 'en' })}
        >
          English
        </button>
      </div>

      <h3 style={{ marginBottom: '10px' }}>{t(lang, 'systemSettings')}</h3>
      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '10px' }}>
        <input
          type="checkbox"
          checked={runAtStartup}
          onChange={(e) => updateSettings({ runAtStartup: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        {t(lang, 'runAtStartup')}
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '10px' }}>
        <input
          type="checkbox"
          checked={autoUpdate}
          onChange={(e) => updateSettings({ autoUpdate: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        {t(lang, 'autoUpdateSettings')}
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '20px' }}>
        <input
          type="checkbox"
          checked={oledProtection}
          onChange={(e) => updateSettings({ oledProtection: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        <div>
          <div>{t(lang, 'oledProtectionTitle')}</div>
          <div style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>{t(lang, 'oledProtectionDesc')}</div>
        </div>
      </label>

      <div style={{ marginBottom: '20px' }}>
        <button type="button" className="action-btn outline" onClick={() => window.electronAPI?.showNotification(t(lang, 'testNotificationTitle'), t(lang, 'testNotificationContent'))}>
          {t(lang, 'testSystemNotifications')}
        </button>
      </div>
    </div>
  );
};

export default SettingsInterfaceTab;
