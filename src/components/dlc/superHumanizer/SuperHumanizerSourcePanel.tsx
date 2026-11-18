import { AlertTriangle, Bot, Check, Copy, FileText, RefreshCw, X } from 'lucide-react';
import Markdown from 'react-markdown';
import { t } from '../../../i18n/texts';
import type { ResponseStatusMeta, SuperHumanizerLang } from './superHumanizerHelpers';
import { SuperHumanizerStatusBadges } from './SuperHumanizerStatusBadges';

interface SuperHumanizerSourcePanelProps {
  activeLang: SuperHumanizerLang;
  isSm: boolean;
  leftTab: 'text' | 'analysis';
  onLeftTabChange: (tab: 'text' | 'analysis') => void;
  text: string;
  onTextChange: (value: string) => void;
  onClearText: () => void;
  currentWords: number;
  isNearWordLimit: boolean;
  analysisResult: string;
  analysisMeta: ResponseStatusMeta | null;
  copiedAnalysis: boolean;
  onCopyAnalysis: () => void;
  inputError: string;
  onClearInputError: () => void;
  isAnalyzing: boolean;
  onAnalyze: () => void;
}

export const SuperHumanizerSourcePanel = ({
  activeLang,
  isSm,
  leftTab,
  onLeftTabChange,
  text,
  onTextChange,
  onClearText,
  currentWords,
  isNearWordLimit,
  analysisResult,
  analysisMeta,
  copiedAnalysis,
  onCopyAnalysis,
  inputError,
  onClearInputError,
  isAnalyzing,
  onAnalyze,
}: SuperHumanizerSourcePanelProps) => {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      background: 'var(--bg-card)',
      padding: '15px',
      borderRadius: '14px',
      border: '1px solid var(--glass-border)',
      minHeight: isSm ? '340px' : 0
    }}>
      {/* Pill Tabs + Counter + Clear */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{
          display: 'inline-flex',
          background: 'var(--bg-main)',
          padding: '3px',
          borderRadius: '10px',
          border: '1px solid var(--glass-border)',
          gap: '3px'
        }}>
          <button
            type="button"
            onClick={() => onLeftTabChange('text')}
            style={{
              background: leftTab === 'text' ? 'var(--accent)' : 'transparent',
              border: 'none',
              color: leftTab === 'text' ? '#000' : 'var(--text-muted)',
              fontWeight: leftTab === 'text' ? 700 : 500,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <FileText size={14} /> {t(activeLang, 'shSourceText')}
          </button>
          <button
            type="button"
            onClick={() => onLeftTabChange('analysis')}
            style={{
              background: leftTab === 'analysis' ? 'var(--accent)' : 'transparent',
              border: 'none',
              color: leftTab === 'analysis' ? '#000' : 'var(--text-muted)',
              fontWeight: leftTab === 'analysis' ? 700 : 500,
              fontSize: '12.5px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '7px',
              transition: 'all 0.15s ease'
            }}
          >
            <Bot size={14} /> {t(activeLang, 'shAnalyze')}
          </button>
        </div>

        {leftTab === 'text' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: isNearWordLimit ? '#ff9944' : 'var(--text-muted)', fontWeight: isNearWordLimit ? 700 : 400 }}>
              {currentWords} {t(activeLang, 'shWords')} • {text.length} {t(activeLang, 'shChars')}
            </span>
            {text && (
              <button
                type="button"
                onClick={onClearText}
                title={t(activeLang, 'shClearText')}
                style={{
                  background: 'var(--bg-main)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-muted)',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <X size={12} /> {t(activeLang, 'shClearText')}
              </button>
            )}
          </div>
        )}
      </div>

      {leftTab === 'text' ? (
        <textarea
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={t(activeLang, 'shScanPrompt')}
          style={{
            flex: 1,
            width: '100%',
            background: 'var(--bg-main)',
            border: '1px solid var(--glass-border)',
            borderRadius: '10px',
            padding: '14px',
            color: 'var(--text-main)',
            outline: 'none',
            resize: 'none',
            fontSize: '14px',
            lineHeight: '1.55',
            minHeight: 0
          }}
        />
      ) : (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '10px', padding: '14px', fontSize: '14px', lineHeight: '1.6' }}>
          {analysisResult ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                <div><SuperHumanizerStatusBadges meta={analysisMeta} activeLang={activeLang} /></div>
                <button
                  type="button"
                  onClick={onCopyAnalysis}
                  style={{
                    background: 'var(--bg-card)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-main)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {copiedAnalysis ? <Check size={12} color="var(--accent)" /> : <Copy size={12} />}
                  {copiedAnalysis ? t(activeLang, 'shCopied') : t(activeLang, 'shCopy')}
                </button>
              </div>
              <div className="selectable" style={{ flex: 1, overflowY: 'auto' }}>
                <div className="prose prose-invert max-w-none prose-headings:text-amber-500 prose-headings:font-bold selectable">
                  <Markdown>{analysisResult}</Markdown>
                </div>
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '40px' }}>
              {t(activeLang, 'shScanPrompt')}
            </div>
          )}
        </div>
      )}

      {inputError && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px',
          background: 'var(--status-danger-bg)',
          border: '1px solid rgba(255, 80, 80, 0.35)',
          borderRadius: '8px', padding: '8px 12px',
          fontSize: '12px', color: 'var(--status-danger)'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={14} />
            {inputError}
          </span>
          <button
            type="button"
            onClick={onClearInputError}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'flex', padding: 0 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <button
        type="button"
        className="action-btn outline"
        onClick={onAnalyze}
        disabled={isAnalyzing}
        style={{ width: '100%', margin: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
      >
        {isAnalyzing ? <RefreshCw size={16} className="animate-spin" /> : <Bot size={16} />}
        {isAnalyzing ? t(activeLang, 'shAnalyzeLoading') : t(activeLang, 'shAnalyze')}
      </button>
    </div>
  );
};
