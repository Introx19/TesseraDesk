import InfoButton from '../InfoButton';
import React, { useState, useEffect } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useWindowSize } from '../../hooks/useWindowSize';
import { t, type Lang } from '../../i18n/texts';
import { keyEventToAccelerator } from '../../utils/hotkeys';
import { MousePointerClick, Zap, Keyboard, Mouse, X, AlertCircle } from 'lucide-react';

const DELAY_PRESETS: ReadonlyArray<{ value: number; unit: 'ms' | 's'; label: string }> = [
  { value: 10, unit: 'ms', label: '10 ms' },
  { value: 50, unit: 'ms', label: '50 ms' },
  { value: 100, unit: 'ms', label: '100 ms' },
  { value: 500, unit: 'ms', label: '500 ms' },
  { value: 1, unit: 's', label: '1 s' },
];

export default function AutoClicker() {
  const {
    language,
    autoclickerHotkey,
    autoclickerInterval,
    autoclickerIntervalUnit,
    autoclickerButton,
    autoclickerRandomize,
    autoclickerClickDelay,
    updateSettings
  } = useSettings();
  const lang = language as Lang;
  const { isSm } = useWindowSize();

  const [isActive, setIsActive] = useState(false);
  const [runtimeError, setRuntimeError] = useState('');
  const [localHotkey, setLocalHotkey] = useState(autoclickerHotkey);
  const [editingInterval, setEditingInterval] = useState<string | null>(null);

  useEffect(() => {
    setLocalHotkey(autoclickerHotkey);
  }, [autoclickerHotkey]);

  useEffect(() => {
    let mounted = true;
    let cleanupFn: (() => void) | undefined;
    let cleanupErrorFn: (() => void) | undefined;
    if (window.electronAPI?.getAutoclickerState) {
      window.electronAPI.getAutoclickerState()
        .then((state) => {
          if (!mounted || !state) return;
          setIsActive(Boolean(state.active));
          if (state.error) setRuntimeError(state.error);
        })
        .catch(() => {
          // Ignore initial state fetch errors in non-electron test environments
        });
    }
    const handleStateChange = (active: boolean) => {
      setIsActive(active);
    };
    if (window.electronAPI?.onAutoclickerStateChanged) {
      cleanupFn = window.electronAPI.onAutoclickerStateChanged(handleStateChange);
    }
    if (window.electronAPI?.onAutoclickerError) {
      cleanupErrorFn = window.electronAPI.onAutoclickerError((err: string) => {
        setRuntimeError(err || '');
      });
    }
    return () => {
      mounted = false;
      if (cleanupFn) cleanupFn();
      if (cleanupErrorFn) cleanupErrorFn();
    };
  }, []);

  useEffect(() => {
    if (window.electronAPI?.setAutoclickerConfig) {
      const safeInterval = Number.isFinite(autoclickerInterval) ? Math.max(1, Math.round(autoclickerInterval)) : 100;
      const safeRandomize = Number.isFinite(autoclickerRandomize) ? Math.max(0, Math.min(200, Math.round(autoclickerRandomize))) : 0;
      const safeClickDelay = Number.isFinite(autoclickerClickDelay) ? Math.max(1, Math.min(200, Math.round(autoclickerClickDelay))) : 10;
      window.electronAPI.setAutoclickerConfig(autoclickerHotkey, safeInterval, autoclickerIntervalUnit, autoclickerButton, safeRandomize, safeClickDelay);
    }
  }, [autoclickerHotkey, autoclickerInterval, autoclickerIntervalUnit, autoclickerButton, autoclickerRandomize, autoclickerClickDelay]);

  const handleShortcutChange = (e: React.KeyboardEvent) => {
    const newShortcut = keyEventToAccelerator(e);
    if (newShortcut === null) return;
    setLocalHotkey(newShortcut);
    updateSettings({ autoclickerHotkey: newShortcut });
  };

  const intervalMs =
    autoclickerIntervalUnit === 'm'
      ? autoclickerInterval * 60_000
      : autoclickerIntervalUnit === 's'
        ? autoclickerInterval * 1000
        : autoclickerInterval;
  const totalCycleMs = Math.max(1, intervalMs + (autoclickerClickDelay ?? 10));
  const estimatedCps = 1000 / totalCycleMs;
  const cpsFormatted = estimatedCps >= 10 ? estimatedCps.toFixed(1) : estimatedCps.toFixed(2);

  return (
    <div className="tool-container">
      <div className="tool-header" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <MousePointerClick size={20} style={{ color: 'var(--accent)' }} />
        <span className="tool-title">{t(lang, 'autoclicker')}</span>
        <InfoButton text={t(lang, 'acInfo')} />
      </div>

      <div className="tool-content" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto' }}>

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
            <span style={{ flex: 1 }}>{t(lang, 'acRuntimeError')}: {runtimeError}</span>
          </div>
        )}

        {/* Status Hero Card */}
        <div style={{
          padding: '20px 24px',
          borderRadius: '16px',
          background: isActive ? 'var(--accent)' : 'var(--bg-card)',
          color: isActive ? '#000' : 'var(--text-main)',
          transition: 'all 0.3s ease',
          boxShadow: isActive ? '0 10px 28px rgba(0, 0, 0, 0.25)' : '0 4px 15px rgba(0,0,0,0.08)',
          border: isActive ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: isActive ? 'rgba(0,0,0,0.12)' : 'var(--bg-main)',
              border: isActive ? '1px solid rgba(0,0,0,0.18)' : '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <MousePointerClick size={22} style={{ color: isActive ? '#000' : 'var(--accent)' }} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  background: isActive ? '#000' : 'var(--text-muted)',
                  display: 'inline-block',
                  animation: isActive ? 'acPulse 1.2s infinite' : 'none'
                }} />
                <h2 style={{ margin: 0, fontSize: '1.25em', fontWeight: 700 }}>
                  {isActive ? t(lang, 'clickerStatusActive') : t(lang, 'clickerStatusStopped')}
                </h2>
              </div>
              <div style={{ fontSize: '0.85em', opacity: isActive ? 0.85 : 0.75, marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>{t(lang, 'autoclickerHotkey')}:</span>
                <kbd style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: isActive ? 'rgba(0,0,0,0.15)' : 'var(--bg-main)',
                  border: isActive ? '1px solid rgba(0,0,0,0.2)' : '1px solid var(--glass-border)',
                  color: isActive ? '#000' : 'var(--accent)',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  fontSize: '0.95em'
                }}>
                  {autoclickerHotkey || '---'}
                </kbd>
              </div>
            </div>
          </div>

          <div style={{
            padding: '8px 14px',
            borderRadius: '12px',
            background: isActive ? 'rgba(0,0,0,0.12)' : 'var(--bg-main)',
            border: isActive ? '1px solid rgba(0,0,0,0.15)' : '1px solid var(--glass-border)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <Zap size={16} style={{ color: isActive ? '#000' : 'var(--accent)' }} />
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
              <span style={{ fontSize: '0.7em', opacity: 0.75 }}>{t(lang, 'acEstimatedCps')}</span>
              <span style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '1.05em' }}>
                ~{cpsFormatted} {t(lang, 'acCpsUnit')}
              </span>
            </div>
          </div>
        </div>

        {/* Grid Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: isSm ? '1fr' : '1fr 1fr',
          gap: '14px'
        }}>
          {/* Hotkey Card */}
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            padding: '16px',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.88em', color: 'var(--text-muted)', fontWeight: 600 }}>
              <Keyboard size={15} style={{ color: 'var(--accent)' }} />
              {t(lang, 'autoclickerHotkey')}
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                className="custom-hotkey-input"
                value={localHotkey}
                readOnly
                onKeyDown={handleShortcutChange}
                placeholder={t(lang, 'hotkeysInstructions')}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 34px 10px 12px',
                  borderRadius: '10px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-main)',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              />
              {localHotkey && (
                <button
                  type="button"
                  onClick={() => { setLocalHotkey(''); updateSettings({ autoclickerHotkey: '' }); }}
                  title={t(lang, 'acClearHotkey')}
                  aria-label={t(lang, 'acClearHotkey')}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    padding: '2px'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Mouse Button Segmented Card */}
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: '14px',
            padding: '16px',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.88em', color: 'var(--text-muted)', fontWeight: 600 }}>
              <Mouse size={15} style={{ color: 'var(--accent)' }} />
              {t(lang, 'autoclickerButton')}
            </label>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '6px',
              background: 'var(--bg-main)',
              padding: '4px',
              borderRadius: '10px',
              border: '1px solid var(--glass-border)'
            }}>
              {(['left', 'right', 'middle'] as const).map((btn) => {
                const active = autoclickerButton === btn;
                const label = btn === 'left' ? t(lang, 'leftClick') : btn === 'right' ? t(lang, 'rightClick') : t(lang, 'middleClick');
                return (
                  <button
                    type="button"
                    key={btn}
                    onClick={() => updateSettings({ autoclickerButton: btn })}
                    style={{
                      padding: '8px 6px',
                      borderRadius: '7px',
                      border: 'none',
                      cursor: 'pointer',
                      background: active ? 'var(--accent)' : 'transparent',
                      color: active ? '#000' : 'var(--text-muted)',
                      fontWeight: active ? 700 : 500,
                      fontSize: '0.84em',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Interval & Presets Card */}
        <div style={{
          background: 'var(--bg-card)',
          borderRadius: '14px',
          padding: '16px',
          border: '1px solid var(--glass-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <label style={{ fontSize: '0.88em', color: 'var(--text-muted)', fontWeight: 600 }}>
              {t(lang, 'autoclickerInterval') || 'Delay'}
            </label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {DELAY_PRESETS.map((preset) => {
                const isSelected = autoclickerInterval === preset.value && autoclickerIntervalUnit === preset.unit;
                return (
                  <button
                    type="button"
                    key={preset.label}
                    onClick={() => {
                      setEditingInterval(null);
                      updateSettings({ autoclickerInterval: preset.value, autoclickerIntervalUnit: preset.unit });
                    }}
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      border: isSelected ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                      background: isSelected ? 'var(--accent)' : 'var(--bg-main)',
                      color: isSelected ? '#000' : 'var(--text-muted)',
                      fontSize: '0.76em',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="number"
              min={1}
              aria-label={t(lang, 'autoclickerInterval') || 'Delay'}
              className="settings-input"
              value={editingInterval !== null ? editingInterval : autoclickerInterval}
              onFocus={() => setEditingInterval(String(autoclickerInterval))}
              onChange={(e) => {
                const raw = e.target.value;
                setEditingInterval(raw);
                if (raw === '') return;
                const val = Number(raw);
                updateSettings({ autoclickerInterval: Number.isFinite(val) ? Math.max(1, Math.round(val)) : 1 });
              }}
              onBlur={() => setEditingInterval(null)}
              style={{
                flex: '1 1 120px',
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: '10px',
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-main)',
                fontFamily: 'monospace',
                fontSize: '1.05em',
                outline: 'none'
              }}
            />
            <div style={{
              display: 'flex',
              background: 'var(--bg-main)',
              border: '1px solid var(--glass-border)',
              borderRadius: '10px',
              overflow: 'hidden',
              padding: '3px',
              gap: '3px'
            }}>
              {(['ms', 's', 'm'] as const).map(unit => {
                const active = autoclickerIntervalUnit === unit;
                return (
                  <button
                    type="button"
                    key={unit}
                    onClick={() => updateSettings({ autoclickerIntervalUnit: unit })}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '7px',
                      background: active ? 'var(--accent)' : 'transparent',
                      color: active ? '#000' : 'var(--text-muted)',
                      border: 'none',
                      outline: 'none',
                      cursor: 'pointer',
                      fontWeight: active ? 700 : 500,
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {unit === 'ms' ? t(lang, 'unitMs') : unit === 's' ? t(lang, 'unitSec') : t(lang, 'min')}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sliders Card */}
        <div style={{
          background: 'var(--bg-card)',
          borderRadius: '14px',
          padding: '16px',
          border: '1px solid var(--glass-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}>
          <div>
            <label style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.88em', color: 'var(--text-muted)', fontWeight: 600 }}>
              <span>{t(lang, 'autoclickerRandomize')}</span>
              <span style={{
                color: 'var(--accent)',
                fontWeight: 700,
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                padding: '2px 10px',
                borderRadius: '999px',
                fontFamily: 'monospace'
              }}>±{autoclickerRandomize} {t(lang, 'unitMs')}</span>
            </label>
            <input
              type="range"
              min="0"
              max="200"
              step="5"
              value={autoclickerRandomize ?? 0}
              onChange={(e) => {
                const val = Number(e.target.value);
                updateSettings({ autoclickerRandomize: Number.isFinite(val) ? Math.max(0, Math.min(200, Math.round(val))) : 0 });
              }}
              style={{ width: '100%', accentColor: 'var(--accent)', height: '6px', borderRadius: '3px', cursor: 'pointer' }}
            />
          </div>

          <div>
            <label style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '0.88em', color: 'var(--text-muted)', fontWeight: 600 }}>
              <span>{t(lang, 'htClickDelay')}</span>
              <span style={{
                color: 'var(--accent)',
                fontWeight: 700,
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                padding: '2px 10px',
                borderRadius: '999px',
                fontFamily: 'monospace'
              }}>{autoclickerClickDelay ?? 10} {t(lang, 'unitMs')}</span>
            </label>
            <div style={{ fontSize: '0.78em', color: 'var(--text-muted)', marginBottom: '8px', opacity: 0.85 }}>
              {t(lang, 'htClickDelayDesc')}
            </div>
            <input
              type="range"
              min="1"
              max="200"
              step="1"
              value={autoclickerClickDelay ?? 10}
              onChange={(e) => {
                const val = Number(e.target.value);
                updateSettings({ autoclickerClickDelay: Number.isFinite(val) ? Math.max(1, Math.min(200, Math.round(val))) : 1 });
              }}
              style={{ width: '100%', accentColor: 'var(--accent)', height: '6px', borderRadius: '3px', cursor: 'pointer' }}
            />
          </div>
        </div>

        <style>{`
          @keyframes acPulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50% { transform: scale(1.35); opacity: 0.55; }
          }
          .custom-hotkey-input:focus {
            border-color: var(--accent) !important;
          }
        `}</style>
      </div>
    </div>
  );
}
