import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import { decodeJwtToken, getErrorMessage, isPlainObject } from './devtoolsHelpers';

interface JwtTabProps {
  language: Lang;
  isSm: boolean;
  jwtInput: string;
  setJwtInput: (val: string) => void;
  jwtOutput: string;
  setJwtOutput: (val: string) => void;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function JwtTab({
  language,
  isSm,
  jwtInput,
  setJwtInput,
  jwtOutput,
  setJwtOutput,
  copiedKey,
  onCopy,
}: JwtTabProps) {
  const [expStatus, setExpStatus] = useState<{ expired: boolean; dateStr: string } | null>(null);

  const decodeJwt = () => {
    try {
      const decoded = decodeJwtToken(jwtInput);
      setJwtOutput(decoded);
      try {
        const parsed: unknown = JSON.parse(decoded);
        if (isPlainObject(parsed) && isPlainObject(parsed.payload)) {
          const exp = parsed.payload.exp;
          if (typeof exp === 'number' && Number.isFinite(exp)) {
            const expMs = exp * 1000;
            setExpStatus({
              expired: expMs <= Date.now(),
              dateStr: new Date(expMs).toLocaleString(),
            });
            return;
          }
        }
      } catch {
        // Ignore payload inspection errors
      }
      setExpStatus(null);
    } catch (e: unknown) {
      setJwtOutput('Error: ' + getErrorMessage(e));
      setExpStatus(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', height: '100%' }}>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn" onClick={decodeJwt}>
          {t(language, 'dtDecodeJwt')}
        </button>
        {expStatus && (
          <span
            style={{
              padding: '4px 10px',
              borderRadius: '999px',
              fontSize: '0.82em',
              fontWeight: 600,
              background: expStatus.expired ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
              color: expStatus.expired ? '#ef4444' : '#10b981',
              border: `1px solid ${expStatus.expired ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)'}`,
            }}
          >
            {expStatus.expired ? t(language, 'dtJwtExpired') : t(language, 'dtJwtValid')} ({expStatus.dateStr})
          </span>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          flex: 1,
          gap: '15px',
          minHeight: '300px',
          flexDirection: isSm ? 'column' : 'row',
        }}
      >
        <textarea
          className="task-input"
          placeholder={t(language, 'dtJwtInputPlaceholder')}
          value={jwtInput}
          onChange={(e) => setJwtInput(e.target.value)}
          style={{ flex: 1, resize: 'none', fontFamily: 'monospace', minHeight: '150px' }}
          spellCheck={false}
        />
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <textarea
            className="task-input selectable"
            placeholder={t(language, 'dtJwtOutputPlaceholder')}
            value={jwtOutput}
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
            onClick={() => onCopy(jwtOutput, 'jwt')}
            title={t(language, 'copy')}
            aria-label={t(language, 'copy')}
          >
            {copiedKey === 'jwt' ? <Check size={16} color="var(--accent)" /> : <Copy size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
