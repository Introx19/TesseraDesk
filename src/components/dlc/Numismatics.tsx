import InfoButton from '../InfoButton';
import { useState, useEffect, useRef } from 'react';
import { useSettings } from '../../contexts/SettingsContext';
import { useModal } from '../../contexts/ModalContext';
import { Coins, Settings2, ChevronDown, RotateCcw, Copy, Check } from 'lucide-react';
import { t, type Lang } from '../../i18n/texts';

const CURRENCIES = [
  { id: 'sun', name: 'Sun', defaultMultiplier: 32768, color: '#A020F0' },
  { id: 'crown', name: 'Crown', defaultMultiplier: 512, color: '#FFD700' },
  { id: 'cog', name: 'Cog', defaultMultiplier: 64, color: '#DAA520' },
  { id: 'sprocket', name: 'Sprocket', defaultMultiplier: 16, color: '#B0C4DE' },
  { id: 'bevel', name: 'Bevel', defaultMultiplier: 8, color: '#D3D3D3' },
  { id: 'spur', name: 'Spur', defaultMultiplier: 1, color: '#CD7F32' }
] as const;

const DEFAULT_MULTIPLIERS: Record<string, number> = {
  sun: 32768,
  crown: 512,
  cog: 64,
  sprocket: 16,
  bevel: 8,
  spur: 1
};

interface CustomPreset {
  id: string;
  name: string;
  multipliers: Record<string, number>;
}

const DEFAULT_PRESETS: CustomPreset[] = [
  { id: 'custom-1', name: 'Custom 1', multipliers: { ...DEFAULT_MULTIPLIERS } }
];

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function parseValidRatesRecord(val: unknown): Record<string, number> | null {
  if (!isPlainObject(val)) return null;
  const entries = Object.entries(val);
  if (entries.length === 0) return null;
  const clean: Record<string, number> = {};
  for (const [k, v] of entries) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) {
      return null;
    }
    clean[k] = v;
  }
  return { ...DEFAULT_MULTIPLIERS, ...clean };
}

function parseSavedPresets(): CustomPreset[] {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('numismatics-custom-presets');
  } catch (err) {
    console.warn('Failed to read saved numismatics presets:', err);
    return DEFAULT_PRESETS;
  }

  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const valid: CustomPreset[] = [];
        for (const item of parsed) {
          if (!isPlainObject(item)) continue;
          const { id, name, multipliers, rates } = item;
          if (typeof id !== 'string' || id.trim().length === 0) continue;
          if (typeof name !== 'string' || name.trim().length === 0) continue;
          const parsedRates = parseValidRatesRecord(multipliers ?? rates);
          if (!parsedRates) continue;
          valid.push({ id, name, multipliers: parsedRates });
        }
        if (parsed.length === 0) return [];
        if (valid.length > 0) return valid;
      }
      return DEFAULT_PRESETS;
    } catch (err) {
      console.warn('Failed to parse saved numismatics presets:', err);
      return DEFAULT_PRESETS;
    }
  }

  // Migrate old format if exists
  let oldSaved: string | null = null;
  try {
    oldSaved = localStorage.getItem('numismatics-custom');
  } catch (err) {
    console.warn('Failed to read legacy numismatics preset:', err);
    return DEFAULT_PRESETS;
  }
  if (oldSaved) {
    try {
      const oldMults: unknown = JSON.parse(oldSaved);
      const parsedRates = parseValidRatesRecord(oldMults);
      if (parsedRates) {
        return [{ id: 'custom-1', name: 'Custom 1', multipliers: parsedRates }];
      }
    } catch (err) {
      console.warn('Failed to migrate legacy numismatics preset:', err);
    }
  }
  return DEFAULT_PRESETS;
}

const ACTIVE_PRESET_KEY = 'numismatics-active-preset';

function readInitialPresetId(presets: CustomPreset[]): string {
  try {
    const saved = localStorage.getItem(ACTIVE_PRESET_KEY);
    if (saved && (saved === 'classic' || presets.some((p) => p.id === saved))) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'classic';
}

export default function Numismatics() {
  const { language } = useSettings();
  const lang = language as Lang;
  const modal = useModal();
  const [credits, setCredits] = useState<number>(0);
  const [editingInput, setEditingInput] = useState<{ key: string; raw: string } | null>(null);
  const [editingMult, setEditingMult] = useState<{ key: string; raw: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(parseSavedPresets);

  const [activePresetId, setActivePresetId] = useState<string>(() => readInitialPresetId(customPresets));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDropdownOpen]);

  useEffect(() => {
    try {
      localStorage.setItem('numismatics-custom-presets', JSON.stringify(customPresets));
    } catch (err) {
      console.warn('Failed to save numismatics presets:', err);
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_PRESET_KEY, activePresetId);
    } catch {
      // Ignore storage write errors
    }
  }, [activePresetId]);

  const activeCustomPreset = customPresets.find(p => p.id === activePresetId);

  const getMultiplier = (id: string) => {
    if (activePresetId === 'classic' || !activeCustomPreset) {
      return CURRENCIES.find(c => c.id === id)?.defaultMultiplier || 1;
    }
    return activeCustomPreset.multipliers[id] || 1;
  };

  const handleInputChange = (id: string, value: string) => {
    const cleanValue = value.replace(/,/g, '');
    if (cleanValue.trim() === '') {
      setEditingInput({ key: id, raw: value });
      setCredits(0);
      return;
    }
    if (!/^\d*\.?\d*$/.test(cleanValue)) {
      return;
    }
    if (cleanValue === '.') {
      setEditingInput({ key: id, raw: value });
      setCredits(0);
      return;
    }
    const num = Number(cleanValue);
    const total = num * getMultiplier(id);
    if (!Number.isFinite(num) || !Number.isFinite(total) || total > 1e15) return;

    setEditingInput({ key: id, raw: value });
    setCredits(total);
  };

  const handleSaveRename = () => {
    const trimmed = renameValue.trim();
    if (!renamingId || !trimmed) return;
    setCustomPresets(prev => prev.map(p => (p.id === renamingId ? { ...p, name: trimmed } : p)));
    setRenamingId(null);
  };

  const handleCancelRename = () => {
    setRenamingId(null);
    setRenameValue('');
  };

  const formatValue = (creditsAmount: number, multiplier: number) => {
    if (creditsAmount === 0) return '';
    const val = creditsAmount / multiplier;
    if (val > 0 && val < 0.0001) {
      return val.toExponential(2);
    }
    const str = Number.isInteger(val) ? val.toString() : val.toFixed(4).replace(/\.?0+$/, '');
    const parts = str.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join('.');
  };

  const optimalBreakdown = (() => {
    if (credits <= 0) return [];
    let remaining = Math.floor(credits + 1e-9);
    const ordered = [...CURRENCIES]
      .map((curr) => {
        const mult =
          activePresetId === 'classic' || !activeCustomPreset
            ? curr.defaultMultiplier
            : activeCustomPreset.multipliers[curr.id] || 1;
        return { ...curr, mult };
      })
      .sort((a, b) => b.mult - a.mult);
    const result: Array<{ id: string; name: string; color: string; count: number }> = [];
    for (const curr of ordered) {
      if (curr.mult <= 0) continue;
      const count = Math.floor((remaining + 1e-9) / curr.mult);
      if (count > 0) {
        result.push({
          id: curr.id,
          name: t(lang, `numismatics_${curr.id}`) || curr.name,
          color: curr.color,
          count,
        });
        remaining -= count * curr.mult;
      }
    }
    return result;
  })();

  const handleCopyCurrency = async (id: string, val: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="tool-container" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="tool-header" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <Coins size={20} />
        <span className="tool-title">{t(lang, 'numismatics_title')}</span>
        <InfoButton text={t(lang, 'numInfo')} />
      </div>
      <style>{`
        .numismatics-input::-webkit-outer-spin-button,
        .numismatics-input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .numismatics-input {
          -moz-appearance: textfield;
        }
      `}</style>

      <div className="tool-content" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px', flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>
            {t(lang, 'dlc_numismatics_desc')}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {credits > 0 && (
              <button
                type="button"
                className="action-btn outline"
                onClick={() => { setCredits(0); setEditingInput(null); }}
                style={{ padding: '6px 10px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.85em' }}
                title={t(lang, 'numClear')}
              >
                <RotateCcw size={13} />
                <span>{t(lang, 'numClear')}</span>
              </button>
            )}
            <div style={{ position: 'relative' }}>
              <div
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-main)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minWidth: '120px'
                }}
              >
                <span style={{ flex: 1, textAlign: 'left' }}>{activePresetId === 'classic' ? t(lang, 'numClassic') : activeCustomPreset?.name || t(lang, 'dlcUnknownAuthor')}</span>
                <ChevronDown size={14} style={{ opacity: 0.6 }} />
              </div>

              {isDropdownOpen && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 98 }} onClick={(e) => { e.stopPropagation(); setIsDropdownOpen(false); }} />
                  <div style={{
                    position: 'absolute',
                    top: '100%',
                    right: 0,
                    marginTop: '4px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '8px',
                    padding: '4px',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.2)',
                    zIndex: 99,
                    minWidth: '150px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px'
                  }}>
                    <div
                      onClick={() => { setActivePresetId('classic'); setIsDropdownOpen(false); setRenamingId(null); setEditingInput(null); setEditingMult(null); }}
                      style={{ padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', background: activePresetId === 'classic' ? 'var(--accent)' : 'transparent', color: activePresetId === 'classic' ? 'var(--on-accent)' : 'var(--text-main)', textAlign: 'left' }}
                    >
                      {t(lang, 'numClassic')}
                    </div>
                    {customPresets.map(p => (
                      <div
                        key={p.id}
                        onClick={() => { setActivePresetId(p.id); setIsDropdownOpen(false); setRenamingId(null); setEditingInput(null); setEditingMult(null); }}
                        style={{ padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', background: activePresetId === p.id ? 'var(--accent)' : 'transparent', color: activePresetId === p.id ? 'var(--on-accent)' : 'var(--text-main)', textAlign: 'left' }}
                      >
                        {p.name}
                      </div>
                    ))}
                    <div style={{ height: '1px', background: 'var(--glass-border)', margin: '4px 0' }} />
                    <div
                      onClick={() => {
                        const id = 'custom-' + Date.now();
                        setCustomPresets([...customPresets, { id, name: `Custom ${customPresets.length + 1}`, multipliers: { ...DEFAULT_MULTIPLIERS } }]);
                        setActivePresetId(id);
                        setIsDropdownOpen(false);
                        setRenamingId(null);
                        setEditingInput(null);
                        setEditingMult(null);
                      }}
                      style={{ padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', color: 'var(--accent)', fontWeight: 'bold', textAlign: 'left' }}
                    >
                      + {t(lang, 'numAddNew')}
                    </div>
                  </div>
                </>
              )}
            </div>

            {activePresetId !== 'classic' && activeCustomPreset && (
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ padding: '6px', background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', color: 'var(--text-muted)' }}
                  onClick={() => {
                    if (renamingId === activePresetId) {
                      handleCancelRename();
                    } else {
                      setRenamingId(activePresetId);
                      setRenameValue(activeCustomPreset.name);
                    }
                  }}
                  title={t(lang, 'numRenameBtn')}
                  aria-label={t(lang, 'numRenameBtn')}
                >
                  <Settings2 size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ padding: '6px', background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', color: '#ef4444' }}
                  onClick={async () => {
                    const confirmed = await modal.confirm({
                      message: t(lang, 'numDeleteConfirm'),
                      okText: t(lang, 'remove') || 'Remove',
                      cancelText: t(lang, 'numCancel')
                    });
                    if (confirmed) {
                      setCustomPresets(prev => prev.filter(p => p.id !== activePresetId));
                      setActivePresetId('classic');
                      setRenamingId(null);
                      setEditingInput(null);
                      setEditingMult(null);
                    }
                  }}
                  title={t(lang, 'remove') || 'Delete'}
                  aria-label={t(lang, 'remove') || 'Delete'}
                >
                  <span style={{ fontSize: '14px', lineHeight: '14px' }}>×</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {renamingId !== null && renamingId === activePresetId && activeCustomPreset && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', background: 'var(--bg-card)', padding: '8px 12px', borderRadius: '10px', border: '1px solid var(--glass-border)' }}>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSaveRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  handleCancelRename();
                }
              }}
              placeholder={t(lang, 'numRenamePrompt')}
              aria-label={t(lang, 'numRenamePrompt')}
              autoFocus
              style={{
                flex: 1,
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-main)',
                color: 'var(--text-main)',
                outline: 'none'
              }}
            />
            <button
              type="button"
              className="btn"
              onClick={handleSaveRename}
              disabled={!renameValue.trim()}
              style={{ padding: '6px 12px', borderRadius: '6px' }}
            >
              {t(lang, 'numSave')}
            </button>
            <button
              type="button"
              className="action-btn outline"
              onClick={handleCancelRename}
              style={{ padding: '6px 12px', borderRadius: '6px' }}
            >
              {t(lang, 'numCancel')}
            </button>
          </div>
        )}

        {CURRENCIES.map(curr => {
          const displayValue = editingInput?.key === curr.id ? editingInput.raw : formatValue(credits, getMultiplier(curr.id));
          const multValue = editingMult?.key === curr.id
            ? editingMult.raw
            : String(activeCustomPreset?.multipliers?.[curr.id] ?? '');
          return (
            <div key={curr.id} style={{
              display: 'flex',
              alignItems: 'center',
              background: 'var(--bg-card)',
              padding: '12px 16px',
              borderRadius: '12px',
              border: '1px solid var(--glass-border)',
              gap: '12px',
              boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
            }}>
              <div style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                background: curr.color,
                flexShrink: 0,
                boxShadow: `0 0 10px ${curr.color}80`
              }} />
              <div style={{ flex: 1, fontWeight: 500, fontSize: '1.1em', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span>{t(lang, `numismatics_${curr.id}`) || curr.name}</span>
                {activePresetId !== 'classic' && curr.id !== 'spur' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7em', color: 'var(--text-muted)' }}>
                    <span>=</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="numismatics-input"
                      value={multValue}
                      onFocus={() => setEditingMult({ key: curr.id, raw: String(activeCustomPreset?.multipliers?.[curr.id] ?? '') })}
                      onChange={e => {
                        const raw = e.target.value;
                        if (!/^\d*$/.test(raw)) return;
                        setEditingMult({ key: curr.id, raw });
                        if (raw === '') return;
                        const val = parseInt(raw, 10);
                        if (!isNaN(val) && val >= 1) {
                          setCustomPresets(prev => prev.map(p => (
                            p.id === activePresetId
                              ? { ...p, multipliers: { ...p.multipliers, [curr.id]: val } }
                              : p
                          )));
                        }
                      }}
                      onBlur={() => setEditingMult(prev => (prev?.key === curr.id ? null : prev))}
                      style={{ width: '65px', padding: '4px', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', borderRadius: '6px', color: 'var(--text-main)', textAlign: 'center', fontFamily: 'monospace' }}
                    />
                    <span>{t(lang, 'numismatics_spur')}</span>
                  </div>
                )}
              </div>
              <input
                type="text"
                className="numismatics-input"
                aria-label={t(lang, `numismatics_${curr.id}`) || curr.name}
                value={displayValue}
                onChange={(e) => handleInputChange(curr.id, e.target.value)}
                placeholder="0"
                style={{
                  width: '120px',
                  textAlign: 'right',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-main)',
                  outline: 'none',
                  fontFamily: 'monospace',
                  fontSize: '1.1em',
                  transition: 'border-color 0.2s, box-shadow 0.2s'
                }}
                onFocus={(e) => {
                  setEditingInput({ key: curr.id, raw: formatValue(credits, getMultiplier(curr.id)) });
                  e.currentTarget.style.borderColor = 'var(--accent)';
                  e.currentTarget.style.boxShadow = '0 0 0 2px rgba(255, 255, 255, 0.08)';
                }}
                onBlur={(e) => {
                  setEditingInput(prev => (prev?.key === curr.id ? null : prev));
                  e.currentTarget.style.borderColor = 'var(--glass-border)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => handleCopyCurrency(curr.id, formatValue(credits, getMultiplier(curr.id)))}
                disabled={!credits}
                title={copiedId === curr.id ? t(lang, 'numCopied') : t(lang, 'numCopy')}
                aria-label={`${t(lang, 'numCopy')} ${t(lang, `numismatics_${curr.id}`) || curr.name}`}
                style={{
                  padding: '8px',
                  borderRadius: '8px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--glass-border)',
                  color: copiedId === curr.id ? 'var(--status-success)' : 'var(--text-muted)',
                  opacity: credits ? 1 : 0.4,
                  cursor: credits ? 'pointer' : 'default'
                }}
              >
                {copiedId === curr.id ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          );
        })}

        {optimalBreakdown.length > 0 && (
          <div style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: 'var(--bg-card)',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <span style={{ fontSize: '0.82em', color: 'var(--text-muted)', fontWeight: 600 }}>
              {t(lang, 'numBreakdown')}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {optimalBreakdown.map(item => (
                <span
                  key={item.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'var(--bg-main)',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.88em',
                    fontFamily: 'monospace'
                  }}
                >
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: item.color }} />
                  <span>{item.count.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US')} {item.name}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
