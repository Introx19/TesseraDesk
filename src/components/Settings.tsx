import React, { useState } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { Palette, Volume2, Keyboard, PenTool, Package, Info, Database } from 'lucide-react';
import { t, type Lang } from '../i18n/texts';
import { useWindowSize } from '../hooks/useWindowSize';

import SettingsInterfaceTab from './settings/SettingsInterfaceTab';
import SettingsSoundTab from './settings/SettingsSoundTab';
import SettingsHotkeysTab from './settings/SettingsHotkeysTab';
import SettingsToolsTab from './settings/SettingsToolsTab';
import SettingsDLCTab from './settings/SettingsDLCTab';
import SettingsDataTab from './settings/SettingsDataTab';
import SettingsAboutTab from './settings/SettingsAboutTab';

type SettingsTabId = 'interface' | 'sound' | 'hotkeys' | 'tools' | 'dlc' | 'data' | 'about';

interface SettingsProps {
  onPluginsChange?: () => void;
}

const Settings: React.FC<SettingsProps> = ({ onPluginsChange }) => {
  const { language } = useSettings();
  const { isSm } = useWindowSize();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('interface');

  const tabs: { id: SettingsTabId; icon: React.ReactNode; label: string; title: string }[] = [
    { id: 'interface', icon: <Palette size={18} />, label: t(language as Lang, 'general'), title: t(language as Lang, 'tabInterface') },
    { id: 'sound', icon: <Volume2 size={18} />, label: t(language as Lang, 'menuSounds'), title: t(language as Lang, 'tabSound') },
    { id: 'hotkeys', icon: <Keyboard size={18} />, label: t(language as Lang, 'shortcuts'), title: t(language as Lang, 'tabHotkeys') },
    { id: 'tools', icon: <PenTool size={18} />, label: t(language as Lang, 'menuTools'), title: t(language as Lang, 'tabTools') },
    { id: 'dlc', icon: <Package size={18} />, label: t(language as Lang, 'tools'), title: t(language as Lang, 'tabDlc') },
    { id: 'data', icon: <Database size={18} />, label: t(language as Lang, 'tabDataLabel'), title: t(language as Lang, 'tabDataTitle') },
    { id: 'about', icon: <Info size={18} />, label: t(language as Lang, 'tabAbout'), title: t(language as Lang, 'tabAbout') },
  ];

  const currentTab = tabs.find(tab => tab.id === activeTab);

  return (
    <div
      className="settings-container"
      style={isSm ? { flexDirection: 'column' } : undefined}
    >
      <div
        className="settings-sidebar"
        role="tablist"
        style={
          isSm
            ? {
                width: '100%',
                flexDirection: 'row',
                flexWrap: 'wrap',
                borderRight: 'none',
                borderBottom: '1px solid var(--glass-border)',
              }
            : undefined
        }
      >
        {tabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              key={tab.id}
              className={`settings-tab ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: 'transparent',
                border: 'none',
                textAlign: 'left',
                font: 'inherit',
                ...(isSm
                  ? {
                      padding: '8px 10px',
                      borderLeft: 'none',
                      borderBottom: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                      fontSize: '0.82em',
                    }
                  : {}),
              }}
            >
              {tab.icon} {tab.label}
            </button>
          );
        })}
      </div>
      <div className="settings-content" style={isSm ? { padding: '12px' } : undefined}>
        <h2>{currentTab?.title}</h2>
        {activeTab === 'interface' && <SettingsInterfaceTab />}
        {activeTab === 'sound' && <SettingsSoundTab />}
        {activeTab === 'hotkeys' && <SettingsHotkeysTab />}
        {activeTab === 'tools' && <SettingsToolsTab />}
        {activeTab === 'dlc' && <SettingsDLCTab onPluginsChange={onPluginsChange} />}
        {activeTab === 'data' && <SettingsDataTab />}
        {activeTab === 'about' && <SettingsAboutTab />}
      </div>
    </div>
  );
};

export default Settings;
