import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import { getErrorMessage } from './devtoolsHelpers';

interface HashUuidTabProps {
  language: Lang;
  isSm: boolean;
  hashInput: string;
  setHashInput: (val: string) => void;
  hashOutput: string;
  setHashOutput: (val: string) => void;
  passwordLength: number;
  setPasswordLength: (val: number) => void;
  passwordSymbols: boolean;
  setPasswordSymbols: (val: boolean) => void;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function HashUuidTab({
  language,
  isSm,
  hashInput,
  setHashInput,
  hashOutput,
  setHashOutput,
  passwordLength,
  setPasswordLength,
  passwordSymbols,
  setPasswordSymbols,
  copiedKey,
  onCopy,
}: HashUuidTabProps) {
  const [lengthInput, setLengthInput] = useState<string | null>(null);

  const generateUUID = () => setHashOutput(crypto.randomUUID());

  const generateHash = async (algo: string) => {
    try {
      const msgBuffer = new TextEncoder().encode(hashInput);
      const hashBuffer = await crypto.subtle.digest(algo, msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      setHashOutput(hashHex);
    } catch (e: unknown) {
      setHashOutput('Error: ' + getErrorMessage(e));
    }
  };

  const generatePassword = () => {
    const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const digits = '0123456789';
    const symbols = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    const chars = passwordSymbols ? letters + digits + symbols : letters + digits;
    const len = Math.max(8, Math.min(64, Number(passwordLength) || 16));
    const maxValid = Math.floor(0x100000000 / chars.length) * chars.length;
    const randomBuffer = new Uint32Array(1);
    let pwd = '';
    while (pwd.length < len) {
      crypto.getRandomValues(randomBuffer);
      if (randomBuffer[0] < maxValid) {
        pwd += chars[randomBuffer[0] % chars.length];
      }
    }
    setHashOutput(pwd);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', height: '100%' }}>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <button className="btn" onClick={generateUUID}>
          {t(language, 'dtGenerateUuid')}
        </button>
        <button className="btn" onClick={() => generateHash('SHA-1')}>
          SHA-1
        </button>
        <button className="btn" onClick={() => generateHash('SHA-256')}>
          SHA-256
        </button>
        <button className="btn" onClick={() => generateHash('SHA-512')}>
          SHA-512
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: '12px',
          flexWrap: 'wrap',
          alignItems: 'center',
          background: 'var(--bg-card)',
          padding: '10px 14px',
          borderRadius: '8px',
          border: '1px solid var(--glass-border)',
        }}
      >
        <button className="btn" onClick={generatePassword}>
          {t(language, 'dtPasswordGen')}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9em' }}>
          <span>{t(language, 'dtPasswordLength')}</span>
          <input
            type="range"
            min={8}
            max={64}
            value={passwordLength}
            onChange={(e) => {
              setLengthInput(null);
              setPasswordLength(Number(e.target.value));
            }}
            style={{ width: '100px' }}
          />
          <input
            type="number"
            min={8}
            max={64}
            value={lengthInput !== null ? lengthInput : passwordLength}
            onFocus={() => setLengthInput(String(passwordLength))}
            onChange={(e) => {
              const raw = e.target.value;
              setLengthInput(raw);
              const parsed = Number(raw);
              if (raw !== '' && Number.isFinite(parsed) && parsed >= 8 && parsed <= 64) {
                setPasswordLength(Math.round(parsed));
              }
            }}
            onBlur={() => {
              if (lengthInput !== null) {
                const parsed = Number(lengthInput);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(8, Math.min(64, Math.round(parsed)))
                  : passwordLength;
                setPasswordLength(clamped);
                setLengthInput(null);
              }
            }}
            style={{ width: '55px', padding: '4px', textAlign: 'center' }}
            className="task-input"
          />
        </div>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            cursor: 'pointer',
            fontSize: '0.9em',
          }}
        >
          <input
            type="checkbox"
            checked={passwordSymbols}
            onChange={(e) => setPasswordSymbols(e.target.checked)}
          />
          {t(language, 'dtPasswordSymbols')}
        </label>
      </div>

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
          placeholder={t(language, 'dtHashInputPlaceholder')}
          value={hashInput}
          onChange={(e) => setHashInput(e.target.value)}
          style={{ flex: 1, resize: 'none', fontFamily: 'monospace', minHeight: '150px' }}
          spellCheck={false}
        />
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column' }}>
          <textarea
            className="task-input selectable"
            placeholder={t(language, 'dtOutputPlaceholder')}
            value={hashOutput}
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
            onClick={() => onCopy(hashOutput, 'hash')}
            title={t(language, 'copy')}
            aria-label={t(language, 'copy')}
          >
            {copiedKey === 'hash' ? <Check size={16} color="var(--accent)" /> : <Copy size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
