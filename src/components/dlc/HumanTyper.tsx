import InfoButton from '../InfoButton';
import React, { useState, useEffect } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useWindowSize } from '../../hooks/useWindowSize';
import { Keyboard, Type, Settings, Play, Square, AlertCircle, Pause, ClipboardPaste, X, ArrowLeft, Sliders, CornerDownLeft } from 'lucide-react';
import { t, type Lang } from '../../i18n/texts';
import { keyEventToAccelerator } from '../../utils/hotkeys';

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

const TYPING_PRESETS: ReadonlyArray<{
  key: 'htPresetFast' | 'htPresetNatural' | 'htPresetCareful';
  speed: number;
  errors: number;
  thinkPct: number;
}> = [
  { key: 'htPresetFast', speed: 45, errors: 8, thinkPct: 10 },
  { key: 'htPresetNatural', speed: 95, errors: 25, thinkPct: 35 },
  { key: 'htPresetCareful', speed: 145, errors: 4, thinkPct: 20 },
];

const HumanTyper: React.FC = () => {
  const {
    language,
    updateSettings,
    humanTyperSpeed,
    humanTyperErrors,
    humanTyperThinkPct,
    humanTyperThinkMin,
    humanTyperThinkMax,
    humanTyperStartHotkey,
    humanTyperStopHotkey,
    humanTyperPauseHotkey,
    humanTyperEnterMode,
  } = useSettings();
  const lang = language as Lang;
  const { isSm } = useWindowSize();
  const [isActive, setIsActive] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [runtimeError, setRuntimeError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [localText, setLocalText] = useState('');
  const [editingField, setEditingField] = useState<{ name: string; raw: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    let cleanupState: (() => void) | undefined;
    let cleanupPaused: (() => void) | undefined;
    let cleanupError: (() => void) | undefined;
    if (window.electronAPI) {
      if (window.electronAPI.getHumanTyperState) {
        window.electronAPI.getHumanTyperState()
          .then((state) => {
            if (!mounted || !state) return;
            setIsActive(Boolean(state.running));
            setIsPaused(Boolean(state.paused));
            if (typeof state.text === 'string' && state.text.length > 0) {
              setLocalText(state.text);
            }
          })
          .catch(() => {
            // Ignore initial state fetch errors in non-electron test environments
          });
      }
      if (window.electronAPI.onHumanTyperState) {
        cleanupState = window.electronAPI.onHumanTyperState((state: boolean) => {
          setIsActive(state);
          if (!state) setIsPaused(false);
          if (state) setRuntimeError('');
        });
      }
      if (window.electronAPI.onHumanTyperPaused) {
        cleanupPaused = window.electronAPI.onHumanTyperPaused((pausedState: boolean) => {
          setIsPaused(pausedState);
        });
      }
      if (window.electronAPI.onHumanTyperError) {
        cleanupError = window.electronAPI.onHumanTyperError((err: string) => {
          setRuntimeError(err || '');
        });
      }
    }
    return () => {
      mounted = false;
      if (cleanupState) cleanupState();
      if (cleanupPaused) cleanupPaused();
      if (cleanupError) cleanupError();
    };
  }, []);

  const handleStart = () => {
    if (window.electronAPI?.startHumanTyping) {
      window.electronAPI.startHumanTyping(localText, {
        speed: clampInt(humanTyperSpeed, 10, 500, 95),
        errors: clampInt(humanTyperErrors, 0, 100, 28),
        thinkPct: clampInt(humanTyperThinkPct, 0, 100, 35),
        thinkMin: humanTyperThinkMin ?? 350,
        thinkMax: humanTyperThinkMax ?? 1400,
        enterMode: humanTyperEnterMode ?? 'enter',
      });
    }
  };

  const handlePause = () => {
    if (window.electronAPI?.pauseHumanTyping) {
      window.electronAPI.pauseHumanTyping();
    }
  };

  const handleStop = () => {
    if (window.electronAPI?.stopHumanTyping) {
      window.electronAPI.stopHumanTyping();
    }
  };

  const handlePaste = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setLocalText(clipText);
        window.electronAPI?.updateHumanTyperText?.(clipText);
      }
    } catch {
      // Clipboard read may be unavailable in restricted contexts
    }
  };

  const estimatedSeconds = Math.max(
    0,
    Math.round((localText.length * clampInt(humanTyperSpeed, 10, 500, 95)) / 1000)
  );

  const numericSettingFields = [
    {
      key: 'speed',
      label: t(lang, 'htBaseDelay'),
      desc: t(lang, 'htBaseDelayDesc'),
      value: humanTyperSpeed,
      min: 10,
      max: 500,
      step: 5,
      unit: t(lang, 'unitMs'),
      fallback: 10,
      apply: (v: number) => updateSettings({ humanTyperSpeed: v }),
    },
    {
      key: 'errors',
      label: t(lang, 'htTypoChance'),
      desc: t(lang, 'htTypoChanceDesc'),
      value: humanTyperErrors,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      fallback: 0,
      apply: (v: number) => updateSettings({ humanTyperErrors: v }),
    },
    {
      key: 'thinkPct',
      label: t(lang, 'htThinkChance'),
      desc: t(lang, 'htThinkChanceDesc'),
      value: humanTyperThinkPct,
      min: 0,
      max: 100,
      step: 1,
      unit: '%',
      fallback: 0,
      apply: (v: number) => updateSettings({ humanTyperThinkPct: v }),
    },
    {
      key: 'thinkMin',
      label: t(lang, 'htThinkMin'),
      desc: '',
      value: humanTyperThinkMin ?? 350,
      min: 0,
      max: 10000,
      step: 50,
      unit: t(lang, 'unitMs'),
      fallback: 350,
      apply: (v: number) => updateSettings({
        humanTyperThinkMin: v,
        ...(v > (humanTyperThinkMax ?? 1400) ? { humanTyperThinkMax: v } : {}),
      }),
    },
    {
      key: 'thinkMax',
      label: t(lang, 'htThinkMax'),
      desc: '',
      value: humanTyperThinkMax ?? 1400,
      min: 0,
      max: 10000,
      step: 50,
      unit: t(lang, 'unitMs'),
      fallback: 1400,
      apply: (v: number) => updateSettings({
        humanTyperThinkMax: Math.max(v, humanTyperThinkMin ?? 350),
      }),
    },
  ];

  const hotkeyFields = [
    {
      label: t(lang, 'htStartHotkey'),
      value: humanTyperStartHotkey,
      apply: (val: string) => updateSettings({ humanTyperStartHotkey: val }),
    },
    {
      label: t(lang, 'htPauseHotkey'),
      value: humanTyperPauseHotkey,
      apply: (val: string) => updateSettings({ humanTyperPauseHotkey: val }),
    },
    {
      label: t(lang, 'htStopHotkey'),
      value: humanTyperStopHotkey,
      apply: (val: string) => updateSettings({ humanTyperStopHotkey: val }),
    },
  ];

  return (
    <div className="tool-window autoclicker-window" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        className="tool-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          width: '100%',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Keyboard size={20} className="tool-icon" style={{ color: 'var(--accent)' }} />
          <h2 style={{ margin: 0 }}>{t(lang, 'htTitle')}</h2>
          <InfoButton text={t(lang, 'htDesc')} />
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            className={`icon-btn ${showSettings ? 'active' : ''}`}
            onClick={() => setShowSettings(!showSettings)}
            title={t(lang, 'htSettings')}
            style={{
              background: showSettings ? 'var(--accent)' : undefined,
              color: showSettings ? '#000' : undefined,
              borderColor: showSettings ? 'var(--accent)' : undefined
            }}
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      <div className="tool-content" style={{ display: 'flex', flexDirection: 'column', gap: '14px', overflowY: 'auto', flex: 1 }}>

        {runtimeError && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#ef4444',
            fontSize: '0.85em',
            fontWeight: 600
          }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{t(lang, 'htRuntimeError')}: {runtimeError}</span>
          </div>
        )}

        {showSettings ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px' }}>
            {/* Top Settings Header + Presets Card */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              borderRadius: '14px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sliders size={16} style={{ color: 'var(--accent)' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05em' }}>{t(lang, 'htSettings')}</h3>
                </div>
                <button
                  type="button"
                  className="action-btn outline"
                  onClick={() => setShowSettings(false)}
                  style={{ padding: '6px 12px', fontSize: '0.84em', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px' }}
                >
                  <ArrowLeft size={14} /> {t(lang, 'htBackToEditor')}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: isSm ? '1fr' : 'repeat(3, 1fr)', gap: '8px' }}>
                {TYPING_PRESETS.map((preset) => {
                  const isSelected =
                    humanTyperSpeed === preset.speed &&
                    humanTyperErrors === preset.errors &&
                    humanTyperThinkPct === preset.thinkPct;
                  return (
                    <button
                      type="button"
                      key={preset.key}
                      onClick={() => {
                        setEditingField(null);
                        updateSettings({
                          humanTyperSpeed: preset.speed,
                          humanTyperErrors: preset.errors,
                          humanTyperThinkPct: preset.thinkPct,
                        });
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: isSelected ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                        background: isSelected ? 'var(--accent)' : 'var(--bg-main)',
                        color: isSelected ? '#000' : 'var(--text-main)',
                        fontWeight: 700,
                        fontSize: '0.86em',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span>{t(lang, preset.key)}</span>
                      <span style={{ fontSize: '0.82em', opacity: 0.78, fontFamily: 'monospace', fontWeight: 500 }}>
                        {preset.speed} {t(lang, 'unitMs')} • {preset.errors}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Simulation Sliders & Numeric Controls */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              borderRadius: '14px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px'
            }}>
              {numericSettingFields.map((field) => {
                const val = editingField?.name === field.key ? editingField.raw : String(field.value);
                return (
                  <div
                    key={field.key}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      paddingBottom: '12px',
                      borderBottom: '1px solid var(--glass-border)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <span style={{ fontWeight: 600, fontSize: '0.94em', color: 'var(--text-main)' }}>{field.label}</span>
                        {field.desc && <span style={{ fontSize: '0.78em', color: 'var(--text-muted)' }}>{field.desc}</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <input
                          type="number"
                          aria-label={field.label}
                          value={val}
                          onFocus={() => setEditingField({ name: field.key, raw: String(field.value) })}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setEditingField({ name: field.key, raw });
                            if (raw === '') return;
                            field.apply(clampInt(Number(raw), field.min, field.max, field.fallback));
                          }}
                          onBlur={() => setEditingField((prev) => (prev?.name === field.key ? null : prev))}
                          style={{
                            width: '74px',
                            textAlign: 'center',
                            background: 'var(--bg-main)',
                            border: '1px solid var(--glass-border)',
                            borderRadius: '8px',
                            padding: '6px 8px',
                            color: 'var(--accent)',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            outline: 'none'
                          }}
                          min={field.min}
                          max={field.max}
                        />
                        <span style={{ fontSize: '0.78em', color: 'var(--text-muted)', minWidth: '18px' }}>{field.unit}</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={field.value}
                      onChange={(e) => {
                        setEditingField(null);
                        field.apply(clampInt(Number(e.target.value), field.min, field.max, field.fallback));
                      }}
                      style={{ width: '100%', accentColor: 'var(--accent)', height: '5px', cursor: 'pointer' }}
                    />
                  </div>
                );
              })}

              {/* Enter Mode Segmented Control */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.94em', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CornerDownLeft size={14} style={{ color: 'var(--accent)' }} />
                    {t(lang, 'htEnterMode')}
                  </span>
                  <span style={{ fontSize: '0.78em', color: 'var(--text-muted)' }}>{t(lang, 'htEnterModeDesc')}</span>
                </div>
                <div style={{
                  display: 'flex',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '10px',
                  padding: '3px',
                  gap: '3px'
                }}>
                  {([
                    { value: 'enter' as const, label: t(lang, 'htEnterOnly') },
                    { value: 'shift+enter' as const, label: t(lang, 'htShiftEnter') },
                  ]).map((opt) => {
                    const active = (humanTyperEnterMode || 'enter') === opt.value;
                    return (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => updateSettings({ humanTyperEnterMode: opt.value })}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '7px',
                          border: 'none',
                          cursor: 'pointer',
                          background: active ? 'var(--accent)' : 'transparent',
                          color: active ? '#000' : 'var(--text-muted)',
                          fontWeight: active ? 700 : 500,
                          fontSize: '0.82em',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Global Hotkeys Grid Card */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              borderRadius: '14px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Keyboard size={15} style={{ color: 'var(--accent)' }} />
                <h4 style={{ margin: 0, fontSize: '0.95em', color: 'var(--text-main)' }}>{t(lang, 'htGlobalHotkeys')}</h4>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: isSm ? '1fr' : 'repeat(3, 1fr)', gap: '10px' }}>
                {hotkeyFields.map((hf) => (
                  <div
                    key={hf.label}
                    style={{
                      background: 'var(--bg-main)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '10px',
                      padding: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    <span style={{ fontSize: '0.78em', color: 'var(--text-muted)', fontWeight: 600 }}>{hf.label}</span>
                    <input
                      type="text"
                      className="custom-hotkey-input"
                      value={hf.value}
                      readOnly
                      onKeyDown={(e) => {
                        const next = keyEventToAccelerator(e);
                        if (next !== null) {
                          hf.apply(next);
                        }
                      }}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        textAlign: 'center',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '7px',
                        padding: '7px',
                        color: 'var(--accent)',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        outline: 'none',
                        cursor: 'pointer'
                      }}
                      placeholder={t(lang, 'htPressKey')}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              padding: '15px',
              borderRadius: '14px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <label style={{ fontSize: '0.9em', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                  <Type size={16} style={{ color: 'var(--accent)' }} /> {t(lang, 'htTextInput')}
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="action-btn outline"
                    onClick={handlePaste}
                    style={{ padding: '4px 10px', fontSize: '0.78em', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <ClipboardPaste size={13} /> {t(lang, 'htPaste')}
                  </button>
                  {localText && (
                    <button
                      type="button"
                      className="action-btn outline"
                      onClick={() => {
                        setLocalText('');
                        window.electronAPI?.updateHumanTyperText?.('');
                      }}
                      style={{ padding: '4px 10px', fontSize: '0.78em', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <X size={13} /> {t(lang, 'htClear')}
                    </button>
                  )}
                </div>
              </div>
              <textarea
                className="custom-scrollbar"
                style={{ minHeight: '140px', resize: 'vertical', width: '100%', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '10px', color: 'var(--text-main)', outline: 'none' }}
                placeholder={t(lang, 'htTextPlaceholder')}
                value={localText}
                onChange={e => {
                  const next = e.target.value;
                  setLocalText(next);
                  window.electronAPI?.updateHumanTyperText?.(next);
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78em', color: 'var(--text-muted)' }}>
                <span>{localText.length} {t(lang, 'shChars')}</span>
                <span>{t(lang, 'htEstTime')}: ~{estimatedSeconds} {t(lang, 'unitSec')}</span>
              </div>
            </div>

            {isActive ? (
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" className="timer-btn stop" onClick={handleStop} style={{ padding: '15px', flex: 1 }}>
                  <Square size={20} />
                  {t(lang, 'htStop')}
                </button>
                <button
                  type="button"
                  className={`timer-btn ${isPaused ? 'start' : 'pause'}`}
                  onClick={handlePause}
                  style={{ padding: '15px', flex: 1, background: isPaused ? 'var(--accent)' : '#ffb020', color: '#1a1a24' }}
                >
                  {isPaused ? <Play size={20} /> : <Pause size={20} />}
                  {isPaused ? t(lang, 'htResume') : t(lang, 'htPause')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="timer-btn start"
                onClick={handleStart}
                style={{ padding: '15px' }}
                disabled={!localText.trim()}
              >
                <Play size={20} />
                {t(lang, 'htStart')}
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: 0.7, fontSize: '0.85em', marginTop: '4px', justifyContent: 'center' }}>
              <AlertCircle size={14} />
              <span>{t(lang, 'htStartWarning')}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default HumanTyper;
