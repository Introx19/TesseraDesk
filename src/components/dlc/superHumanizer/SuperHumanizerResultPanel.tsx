import {
  ArrowLeftRight, Check, CheckCircle2, Copy, Globe, Play, RefreshCw, Scale, Settings
} from 'lucide-react';
import { t } from '../../../i18n/texts';
import {
  STYLES_LIST,
  wordCount,
  type ResponseStatusMeta,
  type SuperHumanizerLang,
} from './superHumanizerHelpers';
import { SuperHumanizerStatusBadges } from './SuperHumanizerStatusBadges';

interface SuperHumanizerResultPanelProps {
  activeLang: SuperHumanizerLang;
  isSm: boolean;
  strictLength: boolean;
  onToggleStrictLength: () => void;
  useWebSearch: boolean;
  onToggleUseWebSearch: () => void;
  style: string;
  onStyleChange: (value: string) => void;
  context: string;
  onContextChange: (value: string) => void;
  instructions: string;
  onInstructionsChange: (value: string) => void;
  isHumanizing: boolean;
  onHumanize: () => void;
  result: string;
  currentWords: number;
  wordDiff: number | null;
  humanizeMeta: ResponseStatusMeta | null;
  copied: boolean;
  onCopyResult: () => void;
  onUseAsInput: () => void;
}

export const SuperHumanizerResultPanel = ({
  activeLang,
  isSm,
  strictLength,
  onToggleStrictLength,
  useWebSearch,
  onToggleUseWebSearch,
  style,
  onStyleChange,
  context,
  onContextChange,
  instructions,
  onInstructionsChange,
  isHumanizing,
  onHumanize,
  result,
  currentWords,
  wordDiff,
  humanizeMeta,
  copied,
  onCopyResult,
  onUseAsInput,
}: SuperHumanizerResultPanelProps) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', overflowY: isSm ? 'visible' : 'auto', minHeight: 0 }}>
      {/* Parameters Card */}
      <div style={{ background: 'var(--bg-card)', padding: '15px', borderRadius: '14px', border: '1px solid var(--glass-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.95em' }}>
            <Settings size={15} style={{ color: 'var(--accent)' }} /> {t(activeLang, 'shParamsSettings')}
          </h3>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onToggleStrictLength}
              title={t(activeLang, 'shStrictLengthTooltip')}
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s',
                background: strictLength ? 'var(--accent)' : 'var(--bg-main)',
                border: strictLength ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                color: strictLength ? '#000' : 'var(--text-muted)'
              }}
            >
              <Scale size={13} /> {t(activeLang, 'shStrictLength')}
            </button>
            <button
              type="button"
              onClick={onToggleUseWebSearch}
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s',
                background: useWebSearch ? 'var(--accent)' : 'var(--bg-main)',
                border: useWebSearch ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                color: useWebSearch ? '#000' : 'var(--text-muted)'
              }}
            >
              <Globe size={13} /> {t(activeLang, 'shUseWebSearch')}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
          {STYLES_LIST.map((s) => {
            const selected = style === s.name;
            return (
              <button
                type="button"
                key={s.name}
                onClick={() => onStyleChange(s.name)}
                style={{
                  background: selected ? 'var(--accent)' : 'var(--bg-main)',
                  border: selected ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                  color: selected ? '#000' : 'var(--text-muted)',
                  borderRadius: '10px',
                  padding: '8px 6px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 700 }}>{s.name}</span>
                <span style={{ fontSize: '9.5px', opacity: 0.8, marginTop: '2px', textAlign: 'center' }}>{t(activeLang, s.key)}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <input
            type="text"
            value={context}
            onChange={(e) => onContextChange(e.target.value)}
            placeholder={t(activeLang, 'shContextPlaceholder')}
            style={{ width: '100%', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '9px 12px', color: 'var(--text-main)', outline: 'none', fontSize: '13px' }}
          />
          <input
            type="text"
            value={instructions}
            onChange={(e) => onInstructionsChange(e.target.value)}
            placeholder={t(activeLang, 'shCustomInstructions')}
            style={{ width: '100%', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '9px 12px', color: 'var(--text-main)', outline: 'none', fontSize: '13px' }}
          />
        </div>

        <button
          type="button"
          className="btn"
          onClick={onHumanize}
          disabled={isHumanizing}
          style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', width: '100%', fontSize: '14px', padding: '11px', fontWeight: 700, borderRadius: '10px' }}
        >
          {isHumanizing ? <RefreshCw size={17} className="animate-spin" /> : <Play size={17} />}
          {isHumanizing ? t(activeLang, 'shHumanizeLoading') : t(activeLang, 'shHumanize')}
        </button>
      </div>

      {/* Result Card */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-card)', padding: '15px', borderRadius: '14px', border: '1px solid var(--glass-border)', minHeight: isSm ? '240px' : '180px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent)', fontSize: '0.95em' }}>
            <CheckCircle2 size={16} /> {t(activeLang, 'shResult')}
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {wordCount(result)} {t(activeLang, 'shWords')}
            </span>
            {wordDiff !== null && result && (
              <span style={{
                fontSize: '11px', fontWeight: 700,
                color: Math.abs(wordDiff) > currentWords * 0.15 ? '#ff9944' : '#44cc88',
                background: Math.abs(wordDiff) > currentWords * 0.15 ? 'rgba(255,153,68,0.12)' : 'rgba(68,204,136,0.12)',
                border: `1px solid ${Math.abs(wordDiff) > currentWords * 0.15 ? 'rgba(255,153,68,0.3)' : 'rgba(68,204,136,0.3)'}`,
                borderRadius: '6px', padding: '2px 7px'
              }}>
                {wordDiff > 0 ? '+' : ''}{wordDiff} {t(activeLang, 'shWordsShort')}
              </span>
            )}
            {result && (
              <button
                type="button"
                onClick={onUseAsInput}
                style={{
                  background: 'var(--bg-main)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-main)',
                  padding: '4px 10px',
                  borderRadius: '8px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <ArrowLeftRight size={12} /> {t(activeLang, 'shUseAsInput')}
              </button>
            )}
            <button
              type="button"
              onClick={onCopyResult}
              disabled={!result}
              style={{
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-main)',
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: result ? 'pointer' : 'default',
                opacity: result ? 1 : 0.45,
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              {copied ? <Check size={13} color="var(--accent)" /> : <Copy size={13} />}
              {copied ? t(activeLang, 'shCopied') : t(activeLang, 'shCopy')}
            </button>
          </div>
        </div>

        {humanizeMeta && (
          <div style={{ marginBottom: '10px' }}>
            <SuperHumanizerStatusBadges meta={humanizeMeta} activeLang={activeLang} />
          </div>
        )}

        <textarea
          className="selectable"
          value={result}
          readOnly
          placeholder={t(activeLang, 'shResultPlaceholder')}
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
            lineHeight: '1.55'
          }}
        />
      </div>
    </div>
  );
};
