import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import Dropdown from '../ui/Dropdown';

// «1 секунда», «2 секунды», «5 секунд»: правильная форма по языку (вместо захардкоженных русских строк)
const formatSeconds = (lang: Lang, n: number): string => {
  const category = new Intl.PluralRules(lang === 'ru' ? 'ru' : 'en').select(n);
  const key = category === 'one' ? 'toolsSecondOne' : category === 'few' ? 'toolsSecondFew' : 'toolsSecondMany';
  return `${n} ${t(lang, key)}`;
};

const SCREENSHOT_DELAYS = [1, 2, 3, 4, 5, 10];

const SettingsToolsTab: React.FC = () => {
  const { pomodoroEnabled, pomodoroWork, pomodoroBreak, multiScreenshot, fastScreenshot, screenshotAllDisplays, saveFastScreenshotDisk, customScreenshotFolder, screenshotDelay, updateSettings, language } = useSettings();

  return (
    <div className="settings-section" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <h3 style={{marginTop: '20px', marginBottom: '10px'}}>{t(language as Lang, 'pomodoroSettings')}</h3>
      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '15px' }}>
        <input 
          type="checkbox" 
          checked={pomodoroEnabled} 
          onChange={(e) => updateSettings({ pomodoroEnabled: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        {t(language as Lang, 'enablePomodoro')}
      </label>
      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', opacity: pomodoroEnabled ? 1 : 0.5, pointerEvents: pomodoroEnabled ? 'auto' : 'none' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.9em', color: 'var(--text-muted)', marginBottom: '5px' }}>{t(language as Lang, 'focusMin')}</label>
          <input 
             type="number" 
             className="task-input" 
             style={{ width: '80px' }} 
             value={pomodoroWork} 
             onChange={e => updateSettings({ pomodoroWork: Math.max(1, parseInt(e.target.value, 10) || 1) })} 
             min="1"
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '0.9em', color: 'var(--text-muted)', marginBottom: '5px' }}>{t(language as Lang, 'breakMin')}</label>
          <input 
             type="number" 
             className="task-input" 
             style={{ width: '80px' }} 
             value={pomodoroBreak} 
             onChange={e => updateSettings({ pomodoroBreak: Math.max(1, parseInt(e.target.value, 10) || 1) })} 
             min="1"
          />
        </div>
      </div>
      
      <h3 style={{marginTop: '20px', marginBottom: '10px'}}>{t(language as Lang, 'screenshots')}</h3>
      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '10px' }}>
        <input 
          type="checkbox" 
          checked={multiScreenshot} 
          onChange={(e) => updateSettings({ multiScreenshot: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        {t(language as Lang, 'multiScreenshot')}
      </label>

      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '10px' }}>
        <input 
          type="checkbox" 
          checked={fastScreenshot} 
          onChange={(e) => updateSettings({ fastScreenshot: e.target.checked })}
          style={{ accentColor: 'var(--accent)', width: '16px', height: '16px' }}
        />
        {t(language as Lang, 'fastScreenshot')}
      </label>

      <div className="setting-item" style={{ marginBottom: '15px' }}>
        <div>
          <div style={{ fontWeight: 500, color: 'var(--text-main)' }}>{t(language as Lang, 'screenshotAllDisplays')}</div>
          <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', marginTop: 4 }}>
            {t(language as Lang, 'screenshotAllDisplaysDesc')}
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={screenshotAllDisplays} onChange={(e) => updateSettings({ screenshotAllDisplays: e.target.checked })} />
          <span className="slider round"></span>
        </label>
      </div>

      <div className="setting-item" style={{ marginBottom: '15px' }}>
        <div>
          <div style={{ fontWeight: 500, color: 'var(--text-main)' }}>{t(language as Lang, 'saveFastScreenshotDisk')}</div>
          <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', marginTop: 4 }}>
            {t(language as Lang, 'saveFastScreenshotDiskDesc')}
          </div>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={saveFastScreenshotDisk} onChange={(e) => updateSettings({ saveFastScreenshotDisk: e.target.checked })} />
          <span className="slider round"></span>
        </label>
      </div>

      {saveFastScreenshotDisk && (
        <div className="setting-item" style={{ marginBottom: '15px', paddingLeft: '15px', borderLeft: '2px solid var(--accent)' }}>
          <div>
            <div style={{ fontWeight: 500, color: 'var(--text-main)' }}>{t(language as Lang, 'toolsSaveFolder')}</div>
            <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', marginTop: 4 }}>
              {customScreenshotFolder || t(language as Lang, 'toolsDefaultFolder')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="action-btn outline" onClick={async () => {
              const folder = await window.electronAPI?.selectFolder();
              if (folder) updateSettings({ customScreenshotFolder: folder });
            }}>
              {t(language as Lang, 'toolsSelectFolder')}
            </button>
            {customScreenshotFolder && (
              <button className="action-btn outline" onClick={() => updateSettings({ customScreenshotFolder: null })}>
                {t(language as Lang, 'toolsResetFolder')}
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '15px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.9em', color: 'var(--text-muted)', marginBottom: '5px' }}>{t(language as Lang, 'toolsScreenshotDelay')}</label>
          <Dropdown
            style={{ width: '160px' }}
            value={String(screenshotDelay || 0)}
            onChange={(v) => updateSettings({ screenshotDelay: parseInt(v, 10) || 0 })}
            options={[
              { value: '0', label: t(language as Lang, 'toolsNoDelay') },
              ...SCREENSHOT_DELAYS.map((n) => ({
                value: String(n),
                label: formatSeconds(language as Lang, n),
              })),
            ]}
          />
        </div>
      </div>
    </div>
  );
};

export default SettingsToolsTab;
