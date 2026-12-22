import { useEffect, useState } from 'react';
import { Check, Copy, Pipette } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import { hexToHsl, hexToRgb, type WindowWithEyeDropper } from './devtoolsHelpers';

interface ColorTabProps {
  language: Lang;
  colorInput: string;
  setColorInput: (val: string) => void;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function ColorTab({
  language,
  colorInput,
  setColorInput,
  copiedKey,
  onCopy,
}: ColorTabProps) {
  const [hexDraft, setHexDraft] = useState(colorInput);

  useEffect(() => {
    setHexDraft(colorInput);
  }, [colorInput]);

  const handleHexChange = (raw: string) => {
    setHexDraft(raw);
    const trimmed = raw.trim();
    const match = /^#?([a-f\d]{6})$/i.exec(trimmed);
    if (match) {
      setColorInput(`#${match[1].toLowerCase()}`);
    }
  };

  const handleHexBlur = () => {
    const trimmed = hexDraft.trim();
    const match = /^#?([a-f\d]{6})$/i.exec(trimmed);
    if (match) {
      const normalized = `#${match[1].toLowerCase()}`;
      setColorInput(normalized);
      setHexDraft(normalized);
    } else {
      setHexDraft(colorInput);
    }
  };

  const pickColor = async () => {
    const EyeDropperCtor = (window as WindowWithEyeDropper).EyeDropper;
    if (!EyeDropperCtor) return;

    const originalOpacity = document.body.style.opacity;
    const originalPointer = document.body.style.pointerEvents;

    document.body.style.opacity = '0';
    document.body.style.pointerEvents = 'none';

    window.electronAPI?.expandForPicker();

    try {
      const eyeDropper = new EyeDropperCtor();
      const result = await eyeDropper.open();
      setColorInput(result.sRGBHex);
    } catch (err) {
      console.warn('EyeDropper canceled or failed:', err);
    } finally {
      document.body.style.opacity = originalOpacity;
      document.body.style.pointerEvents = originalPointer;
      window.electronAPI?.restoreFromPicker();
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
        alignItems: 'center',
        height: '100%',
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: '30px',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'center',
          marginTop: '20px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', alignItems: 'center' }}>
          <div
            style={{
              position: 'relative',
              width: '150px',
              height: '150px',
              borderRadius: '50%',
              overflow: 'hidden',
              border: '4px solid var(--glass-border)',
            }}
          >
            <input
              type="color"
              value={colorInput}
              onChange={(e) => setColorInput(e.target.value)}
              style={{
                position: 'absolute',
                top: '-50%',
                left: '-50%',
                width: '200%',
                height: '200%',
                padding: 0,
                border: 'none',
                cursor: 'pointer',
                outline: 'none',
                background: 'transparent',
              }}
            />
          </div>
          {'EyeDropper' in window && (
            <button
              className="btn"
              onClick={pickColor}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <Pipette size={16} /> {t(language, 'dtPickFromScreen')}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', minWidth: '250px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '40px', color: 'var(--text-muted)', fontSize: '0.9em', fontWeight: 'bold' }}>
              {t(language, 'devTools_colorHex')}
            </div>
            <input
              type="text"
              className="task-input"
              aria-label={t(language, 'devTools_colorHex')}
              value={hexDraft}
              onChange={(e) => handleHexChange(e.target.value)}
              onBlur={handleHexBlur}
              maxLength={7}
              style={{
                flex: 1,
                background: 'var(--bg-card)',
                padding: '10px',
                borderRadius: '6px',
                fontFamily: 'monospace',
                border: '1px solid var(--glass-border)',
              }}
            />
            <button
              className="icon-btn"
              onClick={() => onCopy(colorInput, t(language, 'devTools_colorHex'))}
              title={t(language, 'copy')}
              aria-label={t(language, 'copy')}
            >
              {copiedKey === t(language, 'devTools_colorHex') ? <Check size={18} color="var(--accent)" /> : <Copy size={18} />}
            </button>
          </div>
          {[
            { label: t(language, 'devTools_colorRgb'), val: hexToRgb(colorInput) },
            { label: t(language, 'devTools_colorHsl'), val: hexToHsl(colorInput) },
          ].map((c) => (
            <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ width: '40px', color: 'var(--text-muted)', fontSize: '0.9em', fontWeight: 'bold' }}>
                {c.label}
              </div>
              <div
                className="selectable"
                style={{
                  flex: 1,
                  background: 'var(--bg-card)',
                  padding: '10px',
                  borderRadius: '6px',
                  fontFamily: 'monospace',
                  border: '1px solid var(--glass-border)',
                }}
              >
                {c.val}
              </div>
              <button
                className="icon-btn"
                onClick={() => onCopy(c.val, c.label)}
                title={t(language, 'copy')}
                aria-label={t(language, 'copy')}
              >
                {copiedKey === c.label ? <Check size={18} color="var(--accent)" /> : <Copy size={18} />}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: '20px', display: 'flex', gap: '20px', width: '100%', maxWidth: '500px' }}>
        <div
          style={{
            flex: 1,
            background: '#fff',
            color: colorInput,
            padding: '20px',
            borderRadius: '8px',
            textAlign: 'center',
            fontWeight: 'bold',
            fontSize: '1.2em',
          }}
        >
          {t(language, 'dtTextOnLight')}
        </div>
        <div
          style={{
            flex: 1,
            background: '#000',
            color: colorInput,
            padding: '20px',
            borderRadius: '8px',
            textAlign: 'center',
            fontWeight: 'bold',
            fontSize: '1.2em',
          }}
        >
          {t(language, 'dtTextOnDark')}
        </div>
      </div>
    </div>
  );
}
