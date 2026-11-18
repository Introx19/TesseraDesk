import { useMemo } from 'react';
import { Check, Copy, ChevronDown, ChevronRight } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import {
  base64ToUtf8,
  computeLineDiff,
  getErrorMessage,
  toCamelCase,
  toKebabCase,
  toSnakeCase,
  utf8ToBase64,
} from './devtoolsHelpers';

interface TextJsonTabProps {
  language: Lang;
  isSm: boolean;
  textInput: string;
  setTextInput: (val: string) => void;
  textOutput: string;
  setTextOutput: (val: string) => void;
  textError: string;
  setTextError: (val: string) => void;
  showDiff: boolean;
  setShowDiff: React.Dispatch<React.SetStateAction<boolean>>;
  diffOriginal: string;
  setDiffOriginal: (val: string) => void;
  diffModified: string;
  setDiffModified: (val: string) => void;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function TextJsonTab({
  language,
  isSm,
  textInput,
  setTextInput,
  textOutput,
  setTextOutput,
  textError,
  setTextError,
  showDiff,
  setShowDiff,
  diffOriginal,
  setDiffOriginal,
  diffModified,
  setDiffModified,
  copiedKey,
  onCopy,
}: TextJsonTabProps) {
  const formatJson = () => {
    try {
      const parsed: unknown = JSON.parse(textInput);
      setTextOutput(JSON.stringify(parsed, null, 2));
      setTextError('');
    } catch (e: unknown) {
      setTextError(getErrorMessage(e));
    }
  };

  const minifyJson = () => {
    try {
      const parsed: unknown = JSON.parse(textInput);
      setTextOutput(JSON.stringify(parsed));
      setTextError('');
    } catch (e: unknown) {
      setTextError(getErrorMessage(e));
    }
  };

  const encodeB64 = () => {
    try {
      setTextOutput(utf8ToBase64(textInput));
      setTextError('');
    } catch (e: unknown) {
      setTextError(getErrorMessage(e));
    }
  };

  const decodeB64 = () => {
    try {
      setTextOutput(base64ToUtf8(textInput));
      setTextError('');
    } catch (e: unknown) {
      setTextError(getErrorMessage(e));
    }
  };

  const urlEncode = () => {
    setTextOutput(encodeURIComponent(textInput));
    setTextError('');
  };

  const urlDecode = () => {
    try {
      setTextOutput(decodeURIComponent(textInput));
      setTextError('');
    } catch (e: unknown) {
      setTextError(getErrorMessage(e));
    }
  };

  const applyCase = (fn: (s: string) => string) => {
    setTextOutput(fn(textInput));
    setTextError('');
  };

  const diffResult = useMemo(() => {
    if (!diffOriginal && !diffModified) return [];
    return computeLineDiff(diffOriginal, diffModified);
  }, [diffOriginal, diffModified]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', height: '100%' }}>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button className="btn" onClick={formatJson}>
          {t(language, 'devTools_formatJson')}
        </button>
        <button className="btn" onClick={minifyJson}>
          {t(language, 'devTools_minifyJson')}
        </button>
        <button className="btn" onClick={encodeB64}>
          {t(language, 'devTools_encodeB64')}
        </button>
        <button className="btn" onClick={decodeB64}>
          {t(language, 'devTools_decodeB64')}
        </button>
        <button className="btn" onClick={urlEncode}>
          {t(language, 'dtUrlEncode')}
        </button>
        <button className="btn" onClick={urlDecode}>
          {t(language, 'dtUrlDecode')}
        </button>
        <button className="btn" onClick={() => applyCase(toCamelCase)}>
          camelCase
        </button>
        <button className="btn" onClick={() => applyCase(toSnakeCase)}>
          snake_case
        </button>
        <button className="btn" onClick={() => applyCase(toKebabCase)}>
          kebab-case
        </button>
        <button className="btn" onClick={() => applyCase((s) => s.toUpperCase())}>
          UPPER
        </button>
        <button className="btn" onClick={() => applyCase((s) => s.toLowerCase())}>
          lower
        </button>
        <button
          className="btn"
          onClick={() => setShowDiff((prev) => !prev)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            background: showDiff ? 'var(--hover-bg)' : undefined,
          }}
        >
          {showDiff ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {t(language, 'dtDiffTitle')}
        </button>
      </div>
      {textError && (
        <div
          className="selectable"
          style={{
            color: '#ff5252',
            fontSize: '0.9em',
            padding: '10px',
            background: 'rgba(255,82,82,0.1)',
            borderRadius: '6px',
          }}
        >
          {textError}
        </div>
      )}

      {showDiff && (
        <div
          style={{
            background: 'var(--bg-card)',
            padding: '14px',
            borderRadius: '8px',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontWeight: 600, fontSize: '0.95em' }}>{t(language, 'dtDiffTitle')}</div>
          <div style={{ display: 'flex', gap: '10px', flexDirection: isSm ? 'column' : 'row' }}>
            <textarea
              className="task-input"
              placeholder={t(language, 'dtDiffOriginal')}
              value={diffOriginal}
              onChange={(e) => setDiffOriginal(e.target.value)}
              style={{ flex: 1, resize: 'vertical', fontFamily: 'monospace', minHeight: '90px', fontSize: '0.85em' }}
              spellCheck={false}
            />
            <textarea
              className="task-input"
              placeholder={t(language, 'dtDiffModified')}
              value={diffModified}
              onChange={(e) => setDiffModified(e.target.value)}
              style={{ flex: 1, resize: 'vertical', fontFamily: 'monospace', minHeight: '90px', fontSize: '0.85em' }}
              spellCheck={false}
            />
          </div>

          <div
            style={{
              background: 'var(--bg-main)',
              padding: '10px',
              borderRadius: '6px',
              border: '1px solid var(--glass-border)',
              fontFamily: 'monospace',
              fontSize: '0.85em',
              maxHeight: '220px',
              overflowY: 'auto',
            }}
          >
            {diffResult.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>--</div>
            ) : (
              diffResult.map((line, idx) => (
                <div
                  key={idx}
                  className="selectable"
                  style={{
                    padding: '2px 8px',
                    borderRadius: '3px',
                    whiteSpace: 'pre-wrap',
                    background:
                      line.type === 'add'
                        ? 'var(--status-success-bg)'
                        : line.type === 'remove'
                        ? 'var(--status-danger-bg)'
                        : 'transparent',
                    color:
                      line.type === 'add'
                        ? 'var(--status-success)'
                        : line.type === 'remove'
                        ? 'var(--status-danger)'
                        : 'var(--text-main)',
                  }}
                >
                  <span style={{ userSelect: 'none', marginRight: '6px', opacity: 0.8 }}>
                    {line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : '  '}
                  </span>
                  {line.text}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flex: 1,
          gap: '15px',
          minHeight: '250px',
          flexDirection: isSm ? 'column' : 'row',
        }}
      >
        <textarea
          className="task-input"
          placeholder={t(language, 'dtInputPlaceholder')}
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          style={{ flex: 1, resize: 'none', fontFamily: 'monospace', minHeight: '150px' }}
          spellCheck={false}
        />
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <textarea
            className="task-input selectable"
            placeholder={t(language, 'dtOutputPlaceholder')}
            value={textOutput}
            readOnly
            style={{
              flex: 1,
              resize: 'none',
              fontFamily: 'monospace',
              background: 'var(--bg-card)',
              opacity: 0.8,
              minHeight: '150px',
            }}
            spellCheck={false}
          />
          <button
            className="icon-btn"
            style={{
              position: 'absolute',
              top: '10px',
              right: '10px',
              background: 'var(--bg-card)',
              padding: '5px',
            }}
            onClick={() => onCopy(textOutput, 'output')}
            title={t(language, 'copy')}
            aria-label={t(language, 'copy')}
          >
            {copiedKey === 'output' ? <Check size={16} color="var(--accent)" /> : <Copy size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
