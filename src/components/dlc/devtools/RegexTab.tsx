import { useMemo } from 'react';
import { t, type Lang } from '../../../i18n/texts';
import { evaluateRegex } from './devtoolsHelpers';

interface RegexTabProps {
  language: Lang;
  regexPattern: string;
  setRegexPattern: (val: string) => void;
  regexFlags: string;
  setRegexFlags: (val: string) => void;
  regexTestStr: string;
  setRegexTestStr: (val: string) => void;
}

export default function RegexTab({
  language,
  regexPattern,
  setRegexPattern,
  regexFlags,
  setRegexFlags,
  regexTestStr,
  setRegexTestStr,
}: RegexTabProps) {
  const regexOutput = useMemo(
    () => evaluateRegex(regexPattern, regexFlags, regexTestStr),
    [regexPattern, regexFlags, regexTestStr],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <div style={{ display: 'flex', gap: '10px' }}>
        <input
          className="task-input"
          value={regexPattern}
          onChange={(e) => setRegexPattern(e.target.value)}
          placeholder={t(language, 'devTools_regexPattern')}
          style={{ flex: 2, fontFamily: 'monospace' }}
        />
        <input
          className="task-input"
          value={regexFlags}
          onChange={(e) => setRegexFlags(e.target.value)}
          placeholder={t(language, 'devTools_regexFlags')}
          style={{ flex: 1, fontFamily: 'monospace' }}
        />
      </div>

      <textarea
        className="task-input"
        value={regexTestStr}
        onChange={(e) => setRegexTestStr(e.target.value)}
        placeholder={t(language, 'devTools_testString')}
        style={{ minHeight: '100px', resize: 'vertical' }}
      />

      <div
        className="selectable"
        style={{
          background: 'var(--bg-card)',
          padding: '15px',
          borderRadius: '8px',
          border: '1px solid var(--glass-border)',
        }}
      >
        <h4 style={{ marginTop: 0 }}>
          {t(language, 'dtMatches')} ({regexOutput.matches.length})
        </h4>
        {regexOutput.error && (
          <div
            className="selectable"
            style={{
              color: 'var(--status-danger, #ef4444)',
              fontSize: '0.88em',
              marginBottom: '8px',
              padding: '8px',
              background: 'var(--status-danger-bg, rgba(239, 68, 68, 0.12))',
              borderRadius: '6px',
              fontFamily: 'monospace',
            }}
          >
            {t(language, 'dtRegexSyntaxError')}: {regexOutput.error}
          </div>
        )}
        {regexOutput.capped && (
          <div style={{ color: '#ffb020', fontSize: '0.85em', marginBottom: '8px' }}>
            {t(language, 'dtRegexLimit')}
          </div>
        )}
        {regexOutput.matches.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {regexOutput.matches.map((m, i) => (
              <div
                key={i}
                style={{
                  background: 'var(--hover-bg)',
                  padding: '8px',
                  borderRadius: '4px',
                  fontFamily: 'monospace',
                  fontSize: '0.9em',
                }}
              >
                <span style={{ color: 'var(--accent)' }}>[{m.index}]</span> {m.match}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.9em' }}>
            {t(language, 'dtNoMatches')}
          </div>
        )}
      </div>
    </div>
  );
}
