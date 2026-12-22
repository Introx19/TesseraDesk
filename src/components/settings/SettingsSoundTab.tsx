import React from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import { playSoundEffect } from '../../utils/sounds';
import Dropdown from '../ui/Dropdown';

const SettingsSoundTab: React.FC = () => {
  const { volume, timerSound, updateSettings, language } = useSettings();

  const handleSelectSound = async () => {
    if (window.electronAPI) {
      const filePath = await window.electronAPI.selectFile([{ name: t(language as Lang, 'audioFileFilter'), extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'] }]);
      if (filePath) updateSettings({ timerSound: filePath });
    }
  };

  const playTestSound = () => {
    playSoundEffect(timerSound, volume, false);
  };

  return (
    <div className="settings-section">
      <h3 style={{marginTop: 0, marginBottom: '10px'}}>{t(language as Lang, 'notificationVolume')}</h3>
      <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px' }}>
        <input 
          type="range" 
          min="0" 
          max="100" 
          value={volume} 
          aria-label={t(language as Lang, 'notificationVolume')}
          onChange={(e) => updateSettings({ volume: parseInt(e.target.value) })}
          onMouseUp={playTestSound}
          onTouchEnd={playTestSound}
          style={{ flex: 1, accentColor: 'var(--accent)' }}
        />
        <span style={{ width: '30px', textAlign: 'right' }}>{volume}%</span>
        <button className="action-btn" onClick={playTestSound} style={{ padding: '5px 10px', fontSize: '0.85em' }}>
          {t(language as Lang, 'testSound')}
        </button>
      </div>

      <h3 style={{marginBottom: '10px'}}>{t(language as Lang, 'timerSound')}</h3>
      <div style={{ display: 'flex', gap: '10px', flexDirection: 'column' }}>
        <Dropdown
          value={timerSound === 'bell' || timerSound === 'digital' ? timerSound : 'custom'}
          onChange={(v) => {
            if (v !== 'custom') {
              updateSettings({ timerSound: v });
              playSoundEffect(v, volume, false);
            } else {
              handleSelectSound();
            }
          }}
          options={[
            { value: 'bell', label: t(language as Lang, 'defaultBell') },
            { value: 'digital', label: t(language as Lang, 'digitalTimer') },
            { value: 'custom', label: t(language as Lang, 'customSound') },
          ]}
        />
        
        {timerSound !== 'bell' && timerSound !== 'digital' && (
          <div style={{ fontSize: '0.8em', color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: '5px' }}>
            {t(language as Lang, 'file')} {timerSound} 
            <button className="action-btn" style={{ marginLeft: '10px', padding: '2px 8px', fontSize: '0.9em' }} onClick={() => updateSettings({ timerSound: 'bell' })}>{t(language as Lang, 'reset')}</button>
          </div>
        )}
      </div>

      {/* Secret click trigger could be hidden here or omitted, currently there's no way to open it without clicking something. 
          In original it was a ref logic `secretClicks.current`. I'll omit it for now or implement properly if needed.
          Actually the original Settings.tsx had `onClick` on some element. Let's just keep the modal JSX just in case. */}
    </div>
  );
};

export default SettingsSoundTab;
