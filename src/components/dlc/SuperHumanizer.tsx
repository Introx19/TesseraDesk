import { useState, useEffect, useRef } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useWindowSize } from '../../hooks/useWindowSize';
import Notes from '../Notes';
import { t } from '../../i18n/texts';
import {
  EULA_KEY,
  MAX_SAFE_WORDS,
  wordCount,
  type ResponseStatusMeta,
  type SuperHumanizerLang,
} from './superHumanizer/superHumanizerHelpers';
import { SuperHumanizerEulaView } from './superHumanizer/SuperHumanizerEulaView';
import { SuperHumanizerHeader } from './superHumanizer/SuperHumanizerHeader';
import { SuperHumanizerSourcePanel } from './superHumanizer/SuperHumanizerSourcePanel';
import { SuperHumanizerResultPanel } from './superHumanizer/SuperHumanizerResultPanel';
import { SuperHumanizerSettingsModal } from './superHumanizer/SuperHumanizerSettingsModal';
import { SuperHumanizerLogsModal } from './superHumanizer/SuperHumanizerLogsModal';

const SuperHumanizer = () => {
  const { isSm } = useWindowSize();
  const [text, setText] = useState('');
  const [context, setContext] = useState('');
  const [result, setResult] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isHumanizing, setIsHumanizing] = useState(false);

  const { geminiApiKey, geminiModel, superHumanizerLanguage, panicHotkey: globalPanicHotkey, updateSettings } = useSettings();
  const activeLang: SuperHumanizerLang = superHumanizerLanguage || 'ru';

  const [showSettings, setShowSettings] = useState(false);
  const [showApiKeyGuide, setShowApiKeyGuide] = useState(false);

  const [apiKey, setApiKey] = useState(geminiApiKey || '');
  const [model, setModel] = useState(geminiModel || 'gemini-3.6-flash');
  const [language, setLanguage] = useState<SuperHumanizerLang>(activeLang);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [style, setStyle] = useState('Stealth');
  const [instructions, setInstructions] = useState('');
  const [analysisResult, setAnalysisResult] = useState('');
  const [analysisMeta, setAnalysisMeta] = useState<ResponseStatusMeta | null>(null);
  const [humanizeMeta, setHumanizeMeta] = useState<ResponseStatusMeta | null>(null);
  const [copied, setCopied] = useState(false);
  const [leftTab, setLeftTab] = useState<'text' | 'analysis'>('text');
  const [strictLength, setStrictLength] = useState(false);
  const [copiedAnalysis, setCopiedAnalysis] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [actionLogs, setActionLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  const [isDisguised, setIsDisguised] = useState(false);
  const [panicHotkey, setPanicHotkey] = useState(globalPanicHotkey || 'F9');
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [wordDiff, setWordDiff] = useState<number | null>(null);
  const [inputError, setInputError] = useState('');
  const [eulaAccepted, setEulaAccepted] = useState(() => !!localStorage.getItem(EULA_KEY));

  const copyTimerRef = useRef<number | null>(null);
  const copyAnalysisTimerRef = useRef<number | null>(null);
  const copyLogsTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (copyAnalysisTimerRef.current !== null) window.clearTimeout(copyAnalysisTimerRef.current);
      if (copyLogsTimerRef.current !== null) window.clearTimeout(copyLogsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isDisguised) return;
    const previousTitle = document.title;
    document.title = t(activeLang, 'shDisguiseWindowTitle');
    return () => {
      document.title = previousTitle;
    };
  }, [isDisguised, activeLang]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (recordingHotkey) {
        e.preventDefault();
        e.stopPropagation();

        let combo = '';
        if (e.ctrlKey) combo += 'Ctrl+';
        if (e.altKey) combo += 'Alt+';
        if (e.shiftKey) combo += 'Shift+';

        let keyName = e.key;
        if (keyName === 'Control' || keyName === 'Alt' || keyName === 'Shift') return;
        if (keyName === ' ') keyName = 'Space';
        else if (keyName.length === 1) keyName = keyName.toUpperCase();

        combo += keyName;
        setPanicHotkey(combo);
        setRecordingHotkey(false);
        return;
      }

      if (e.key === 'Escape') {
        if (showApiKeyGuide) {
          e.preventDefault();
          setShowApiKeyGuide(false);
          return;
        }
        if (showSettings) {
          e.preventDefault();
          setShowSettings(false);
          return;
        }
        if (showLogs) {
          e.preventDefault();
          setShowLogs(false);
          return;
        }
      }

      let pressed = '';
      if (e.ctrlKey) pressed += 'Ctrl+';
      if (e.altKey) pressed += 'Alt+';
      if (e.shiftKey) pressed += 'Shift+';

      let keyName = e.key;
      if (keyName === ' ') keyName = 'Space';
      else if (keyName.length === 1) keyName = keyName.toUpperCase();
      pressed += keyName;

      const target = e.target as HTMLElement | null;
      const isEditableTarget = Boolean(
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      );
      const isSingleNonFKey = !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && !/^F\d{1,2}$/i.test(e.key);

      if (
        !(isEditableTarget && isSingleNonFKey) &&
        (pressed.toLowerCase() === panicHotkey.toLowerCase() || keyName.toLowerCase() === panicHotkey.toLowerCase())
      ) {
        e.preventDefault();
        const winHeight = window.innerHeight;
        if (!isDisguised && winHeight < 200) return;
        setIsDisguised(prev => !prev);
        return;
      }

      if (e.key === 'Escape' && isDisguised) {
        e.preventDefault();
        setIsDisguised(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [recordingHotkey, panicHotkey, isDisguised, showApiKeyGuide, showSettings, showLogs]);

  const saveSettings = async () => {
    updateSettings({ geminiApiKey: apiKey, geminiModel: model, superHumanizerLanguage: language, panicHotkey });
    window.electronAPI?.updateAiKey?.(apiKey);
    setShowSettings(false);
  };

  const handleOpenAiStudio = (e: React.MouseEvent) => {
    e.preventDefault();
    if (window.electronAPI?.openExternal) {
      window.electronAPI.openExternal('https://ai.google.dev/gemini-api/docs/api-key?authuser=1');
    } else {
      window.open('https://ai.google.dev/gemini-api/docs/api-key?authuser=1', '_blank');
    }
  };

  const handleAnalyze = async () => {
    if (!text.trim()) {
      setInputError(t(activeLang, 'shErrorEmptyAnalyze'));
      return;
    }
    if (!geminiApiKey) {
      setInputError(t(activeLang, 'shErrorKey'));
      return;
    }
    setLeftTab('analysis');
    setInputError('');
    setIsAnalyzing(true);
    setAnalysisResult('');
    setAnalysisMeta(null);
    try {
      const res = await window.electronAPI.analyzeText({ text, context, useWebSearch, language: activeLang, model });
      const nextLogs = res.logs;
      if (nextLogs?.length) {
        setActionLogs(prev => [...prev, ...nextLogs]);
      }
      if (res.error) {
        setAnalysisResult(t(activeLang, 'shErrorPrefix') + res.error);
      } else {
        setAnalysisResult(res.result || '');
        setAnalysisMeta({
          usedModel: res.usedModel,
          usedWebSearch: res.usedWebSearch,
          fallbackUsed: res.fallbackUsed,
        });
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      setAnalysisResult(t(activeLang, 'shAnalyzeErrorGeneral'));
      setActionLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ❌ Unknown Error: ${errMsg}`]);
    }
    setIsAnalyzing(false);
  };

  const handleHumanize = async () => {
    if (!text.trim()) {
      setInputError(t(activeLang, 'shErrorEmptyHumanize'));
      return;
    }
    if (!geminiApiKey) {
      setInputError(t(activeLang, 'shErrorKey'));
      return;
    }
    const wc = wordCount(text);
    if (wc > MAX_SAFE_WORDS) {
      setInputError(t(activeLang, 'shErrorLength').replace('{count}', wc.toString()).replace('{max}', MAX_SAFE_WORDS.toString()));
      return;
    }
    setInputError('');
    setIsHumanizing(true);
    setWordDiff(null);
    setHumanizeMeta(null);
    try {
      const res = await window.electronAPI.humanizeText({
        text,
        style,
        additionalInstructions: instructions,
        context,
        useWebSearch,
        strictLength,
        model
      });
      const nextLogs = res.logs;
      if (nextLogs?.length) {
        setActionLogs(prev => [...prev, ...nextLogs]);
      }
      if (res.error) {
        setResult(t(activeLang, 'shErrorPrefix') + res.error);
      } else {
        const resultText = res.result || '';
        setResult(resultText);
        setHumanizeMeta({
          usedModel: res.usedModel,
          usedWebSearch: res.usedWebSearch,
          fallbackUsed: res.fallbackUsed,
        });
        const originalWc = wordCount(text);
        const resultWc = wordCount(resultText);
        setWordDiff(resultWc - originalWc);
      }
    } catch (e: unknown) {
      const errMsg = e instanceof Error ? e.message : String(e);
      setResult(t(activeLang, 'shErrorGeneral') + (errMsg ? ` ${errMsg}` : ''));
      setActionLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ❌ Unknown Error: ${errMsg}`]);
    }
    setIsHumanizing(false);
  };

  const handleCopy = async (strToCopy: string) => {
    if (!strToCopy) return;
    try {
      await navigator.clipboard.writeText(strToCopy);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyAnalysis = async () => {
    if (!analysisResult) return;
    try {
      await navigator.clipboard.writeText(analysisResult);
      setCopiedAnalysis(true);
      if (copyAnalysisTimerRef.current !== null) window.clearTimeout(copyAnalysisTimerRef.current);
      copyAnalysisTimerRef.current = window.setTimeout(() => setCopiedAnalysis(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCopyLogs = async () => {
    if (actionLogs.length === 0) return;
    try {
      await navigator.clipboard.writeText(actionLogs.join('\n'));
      setCopiedLogs(true);
      if (copyLogsTimerRef.current !== null) window.clearTimeout(copyLogsTimerRef.current);
      copyLogsTimerRef.current = window.setTimeout(() => setCopiedLogs(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!eulaAccepted) {
    return (
      <SuperHumanizerEulaView
        activeLang={activeLang}
        onAccept={() => { localStorage.setItem(EULA_KEY, '1'); setEulaAccepted(true); }}
      />
    );
  }

  if (isDisguised) {
    return (
      <div style={{ height: '100%', width: '100%', background: 'var(--bg-main)' }}>
        <Notes />
      </div>
    );
  }

  const currentWords = wordCount(text);
  const isNearWordLimit = currentWords > MAX_SAFE_WORDS * 0.85;

  return (
    <div className="tool-window" style={{ display: 'flex', flexDirection: 'column', height: '100%', paddingBottom: '16px' }}>
      <SuperHumanizerHeader
        activeLang={activeLang}
        geminiApiKey={geminiApiKey}
        model={model}
        panicHotkey={panicHotkey}
        showSettings={showSettings}
        onOpenSettings={() => {
          setApiKey(geminiApiKey || '');
          setModel(geminiModel || 'gemini-3.6-flash');
          setLanguage(superHumanizerLanguage || 'ru');
          setPanicHotkey(globalPanicHotkey || 'F9');
          setShowSettings(true);
        }}
        onOpenLogs={() => setShowLogs(true)}
        onDisguise={() => setIsDisguised(true)}
      />

      <div
        className="tool-content"
        style={{
          display: 'grid',
          gridTemplateColumns: isSm ? '1fr' : '1.05fr 1fr',
          gap: '16px',
          flex: 1,
          overflowY: isSm ? 'auto' : 'hidden',
          padding: '0 20px'
        }}
      >
        <SuperHumanizerSourcePanel
          activeLang={activeLang}
          isSm={isSm}
          leftTab={leftTab}
          onLeftTabChange={setLeftTab}
          text={text}
          onTextChange={(val) => { setText(val); setInputError(''); }}
          onClearText={() => { setText(''); setInputError(''); }}
          currentWords={currentWords}
          isNearWordLimit={isNearWordLimit}
          analysisResult={analysisResult}
          analysisMeta={analysisMeta}
          copiedAnalysis={copiedAnalysis}
          onCopyAnalysis={handleCopyAnalysis}
          inputError={inputError}
          onClearInputError={() => setInputError('')}
          isAnalyzing={isAnalyzing}
          onAnalyze={handleAnalyze}
        />

        <SuperHumanizerResultPanel
          activeLang={activeLang}
          isSm={isSm}
          strictLength={strictLength}
          onToggleStrictLength={() => setStrictLength(!strictLength)}
          useWebSearch={useWebSearch}
          onToggleUseWebSearch={() => setUseWebSearch(!useWebSearch)}
          style={style}
          onStyleChange={setStyle}
          context={context}
          onContextChange={setContext}
          instructions={instructions}
          onInstructionsChange={setInstructions}
          isHumanizing={isHumanizing}
          onHumanize={handleHumanize}
          result={result}
          currentWords={currentWords}
          wordDiff={wordDiff}
          humanizeMeta={humanizeMeta}
          copied={copied}
          onCopyResult={() => handleCopy(result)}
          onUseAsInput={() => { setText(result); setLeftTab('text'); setInputError(''); }}
        />
      </div>

      <SuperHumanizerSettingsModal
        activeLang={activeLang}
        showSettings={showSettings}
        onCloseSettings={() => setShowSettings(false)}
        showApiKeyGuide={showApiKeyGuide}
        onOpenApiKeyGuide={() => setShowApiKeyGuide(true)}
        onCloseApiKeyGuide={() => setShowApiKeyGuide(false)}
        apiKey={apiKey}
        onApiKeyChange={setApiKey}
        model={model}
        onModelChange={setModel}
        language={language}
        onLanguageChange={setLanguage}
        panicHotkey={panicHotkey}
        recordingHotkey={recordingHotkey}
        onToggleRecordingHotkey={() => setRecordingHotkey(!recordingHotkey)}
        onSaveSettings={saveSettings}
        onOpenAiStudio={handleOpenAiStudio}
      />

      <SuperHumanizerLogsModal
        activeLang={activeLang}
        showLogs={showLogs}
        onClose={() => setShowLogs(false)}
        actionLogs={actionLogs}
        copiedLogs={copiedLogs}
        onCopyLogs={handleCopyLogs}
        onClearLogs={() => setActionLogs([])}
      />
    </div>
  );
};

export default SuperHumanizer;
