import { useState, useEffect, useRef } from 'react';
import { Terminal } from 'lucide-react';
import InfoButton from '../InfoButton';
import { useWindowSize } from '../../hooks/useWindowSize';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import {
  parseExpandedSnippets,
  parseSavedSnippets,
  type DevToolTab,
  type Snippet,
} from './devtools/devtoolsHelpers';
import TextJsonTab from './devtools/TextJsonTab';
import TimeUrlTab from './devtools/TimeUrlTab';
import HashUuidTab from './devtools/HashUuidTab';
import JwtTab from './devtools/JwtTab';
import PortKillerTab from './devtools/PortKillerTab';
import RegexTab from './devtools/RegexTab';
import ColorTab from './devtools/ColorTab';
import SnippetsTab from './devtools/SnippetsTab';

export default function DevTools() {
  const { isSm } = useWindowSize();
  const { language } = useSettings();
  const lang = language as Lang;
  const [activeTab, setActiveTab] = useState<DevToolTab>('text');

  // Text/JSON state
  const [textInput, setTextInput] = useState('');
  const [textOutput, setTextOutput] = useState('');
  const [textError, setTextError] = useState('');
  const [showDiff, setShowDiff] = useState(false);
  const [diffOriginal, setDiffOriginal] = useState('');
  const [diffModified, setDiffModified] = useState('');

  // Time / URL state
  const [timeInput, setTimeInput] = useState('');
  const [urlInput, setUrlInput] = useState('');

  // Port Killer state
  const [portInput, setPortInput] = useState('');
  const [portStatus, setPortStatus] = useState<{ success: boolean; msg: string } | null>(null);

  // Hash/UUID & Password state
  const [hashInput, setHashInput] = useState('');
  const [hashOutput, setHashOutput] = useState('');
  const [passwordLength, setPasswordLength] = useState(16);
  const [passwordSymbols, setPasswordSymbols] = useState(true);

  // JWT state
  const [jwtInput, setJwtInput] = useState('');
  const [jwtOutput, setJwtOutput] = useState('');

  // Regex state
  const [regexPattern, setRegexPattern] = useState('');
  const [regexFlags, setRegexFlags] = useState('gm');
  const [regexTestStr, setRegexTestStr] = useState('');

  // Color & copy feedback state
  const [colorInput, setColorInput] = useState('#00ffcc');
  const [copiedColor, setCopiedColor] = useState('');
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Snippets state
  const [snippets, setSnippets] = useState<Snippet[]>(parseSavedSnippets);
  const [newSnippetTitle, setNewSnippetTitle] = useState('');
  const [newSnippetContent, setNewSnippetContent] = useState('');
  const [expandedSnippets, setExpandedSnippets] = useState<Record<string, boolean>>(parseExpandedSnippets);

  useEffect(() => {
    try {
      localStorage.setItem('td-snippets-expanded', JSON.stringify(expandedSnippets));
    } catch (err) {
      console.warn('Failed to save expanded snippet state:', err);
    }
  }, [expandedSnippets]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const saveSnippets = (data: Snippet[]) => {
    setSnippets(data);
    try {
      localStorage.setItem('td-snippets', JSON.stringify(data));
    } catch (err) {
      console.warn('Failed to save snippets:', err);
    }
  };

  const handleCopy = (text: string, type: string = '') => {
    navigator.clipboard?.writeText(text)?.catch((err) => {
      console.warn('Failed to copy to clipboard:', err);
    });
    setCopiedColor(type);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedColor('');
      copyTimerRef.current = null;
    }, 1500);
  };

  const tabs: { id: DevToolTab; label: string }[] = [
    { id: 'text', label: t(lang, 'devTools_jsonTitle') },
    { id: 'timeUrl', label: t(lang, 'devTools_timeUrlTitle') },
    { id: 'hash', label: t(lang, 'devTools_hashTitle') },
    { id: 'jwt', label: t(lang, 'devTools_jwtTitle') },
    { id: 'port', label: t(lang, 'devTools_portsTitle') },
    { id: 'regex', label: t(lang, 'devTools_regexTitle') },
    { id: 'color', label: t(lang, 'devTools_colorTitle') },
    { id: 'snippets', label: t(lang, 'devTools_snippetsTitle') },
  ];

  return (
    <div
      className="panel"
      style={{
        height: '100%',
        padding: '0',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-main)',
      }}
    >
      {!isSm && (
        <h2
          style={{
            padding: '15px 20px 0',
            margin: 0,
            borderBottom: '1px solid var(--glass-border)',
            paddingBottom: '15px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Terminal size={14} style={{ marginRight: '6px' }} />
          {t(lang, 'devTools')}
          <InfoButton text={t(lang, 'devToolsInfo')} />
        </h2>
      )}

      <div
        role="tablist"
        style={{
          display: 'flex',
          borderBottom: '1px solid var(--glass-border)',
          background: 'rgba(0,0,0,0.2)',
          overflowX: 'auto',
          flexWrap: 'nowrap',
        }}
      >
        {tabs.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '12px 15px',
              cursor: 'pointer',
              fontSize: '0.9em',
              whiteSpace: 'nowrap',
              fontWeight: activeTab === tab.id ? 'bold' : 'normal',
              color: activeTab === tab.id ? 'var(--accent)' : 'var(--text-main)',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
              transition: 'all 0.2s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
        {activeTab === 'text' && (
          <TextJsonTab
            language={lang}
            isSm={isSm}
            textInput={textInput}
            setTextInput={setTextInput}
            textOutput={textOutput}
            setTextOutput={setTextOutput}
            textError={textError}
            setTextError={setTextError}
            showDiff={showDiff}
            setShowDiff={setShowDiff}
            diffOriginal={diffOriginal}
            setDiffOriginal={setDiffOriginal}
            diffModified={diffModified}
            setDiffModified={setDiffModified}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}

        {activeTab === 'timeUrl' && (
          <TimeUrlTab
            language={lang}
            isSm={isSm}
            timeInput={timeInput}
            setTimeInput={setTimeInput}
            urlInput={urlInput}
            setUrlInput={setUrlInput}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}

        {activeTab === 'hash' && (
          <HashUuidTab
            language={lang}
            isSm={isSm}
            hashInput={hashInput}
            setHashInput={setHashInput}
            hashOutput={hashOutput}
            setHashOutput={setHashOutput}
            passwordLength={passwordLength}
            setPasswordLength={setPasswordLength}
            passwordSymbols={passwordSymbols}
            setPasswordSymbols={setPasswordSymbols}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}

        {activeTab === 'jwt' && (
          <JwtTab
            language={lang}
            isSm={isSm}
            jwtInput={jwtInput}
            setJwtInput={setJwtInput}
            jwtOutput={jwtOutput}
            setJwtOutput={setJwtOutput}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}

        {activeTab === 'port' && (
          <PortKillerTab
            language={lang}
            portInput={portInput}
            setPortInput={setPortInput}
            portStatus={portStatus}
            setPortStatus={setPortStatus}
          />
        )}

        {activeTab === 'regex' && (
          <RegexTab
            language={lang}
            regexPattern={regexPattern}
            setRegexPattern={setRegexPattern}
            regexFlags={regexFlags}
            setRegexFlags={setRegexFlags}
            regexTestStr={regexTestStr}
            setRegexTestStr={setRegexTestStr}
          />
        )}

        {activeTab === 'color' && (
          <ColorTab
            language={lang}
            colorInput={colorInput}
            setColorInput={setColorInput}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}

        {activeTab === 'snippets' && (
          <SnippetsTab
            language={lang}
            snippets={snippets}
            saveSnippets={saveSnippets}
            newSnippetTitle={newSnippetTitle}
            setNewSnippetTitle={setNewSnippetTitle}
            newSnippetContent={newSnippetContent}
            setNewSnippetContent={setNewSnippetContent}
            expandedSnippets={expandedSnippets}
            setExpandedSnippets={setExpandedSnippets}
            copiedKey={copiedColor}
            onCopy={handleCopy}
          />
        )}
      </div>
    </div>
  );
}
