import InfoButton from '../InfoButton';
import { useState, useEffect, useMemo, useRef } from 'react';
import elementsData from './elements.json';
import { useWindowSize } from '../../hooks/useWindowSize';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import { elementNamesRu } from './elementTranslations';
import { Search, X, ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';

type TranslationKey = Parameters<typeof t>[1];

const categoryKeys: Record<string, TranslationKey> = {
  'noble gas': 'ptCatNobleGas',
  'alkali metal': 'ptCatAlkaliMetal',
  'alkaline earth metal': 'ptCatAlkalineEarth',
  'transition metal': 'ptCatTransitionMetal',
  'post-transition metal': 'ptCatPostTransitionMetal',
  'metalloid': 'ptCatMetalloid',
  'nonmetal': 'ptCategoryNonmetal',
  'diatomic nonmetal': 'ptCatDiatomicNonmetal',
  'polyatomic nonmetal': 'ptCatPolyatomicNonmetal',
  'halogen': 'ptCatHalogen',
  'lanthanide': 'ptCatLanthanide',
  'actinide': 'ptCatActinide',
  'unknown, probably transition metal': 'ptCatUnknownTransition',
  'unknown, probably post-transition metal': 'ptCatUnknownPostTransition',
  'unknown, probably metalloid': 'ptCatUnknownMetalloid',
  'unknown, predicted to be noble gas': 'ptCatUnknownNobleGas',
};

const HALOGEN_NUMS = new Set([9, 17, 35, 53, 85, 117]);

const matchesCategoryFilter = (
  el: typeof elementsData[number],
  activeCategory: string | null
): boolean => {
  if (!activeCategory) return true;
  if (activeCategory === 'nonmetal') return el.cat.includes('nonmetal');
  if (activeCategory === 'transition metal') {
    return el.cat.includes('transition metal') && !el.cat.includes('post-transition metal');
  }
  if (activeCategory === 'halogen') {
    return el.cat.includes('halogen') || HALOGEN_NUMS.has(el.num);
  }
  return el.cat.includes(activeCategory);
};

const translateCategory = (cat: string, lang: Lang): string => {
  const key = categoryKeys[cat];
  return key ? t(lang, key) : cat;
};

const translatePhase = (phase: string, lang: Lang) => {
  if (!phase) return phase;
  const p = phase.toLowerCase();
  if (p.includes('solid')) return phase.replace(/Solid/i, t(lang, 'ptPhaseSolid'));
  if (p.includes('liquid')) return phase.replace(/Liquid/i, t(lang, 'ptPhaseLiquid'));
  if (p.includes('gas')) return phase.replace(/Gas/i, t(lang, 'ptPhaseGas'));
  if (p.includes('expected')) return phase.replace(/Expected to be/i, t(lang, 'ptPhaseExpected'));
  return phase;
};

const shortenEConfig = (config: string) => {
  if (!config) return config;
  const nobleGases = [
    { sym: 'Rn', config: '1s2 2s2 2p6 3s2 3p6 4s2 3d10 4p6 5s2 4d10 5p6 6s2 4f14 5d10 6p6' },
    { sym: 'Xe', config: '1s2 2s2 2p6 3s2 3p6 4s2 3d10 4p6 5s2 4d10 5p6' },
    { sym: 'Kr', config: '1s2 2s2 2p6 3s2 3p6 4s2 3d10 4p6' },
    { sym: 'Ar', config: '1s2 2s2 2p6 3s2 3p6' },
    { sym: 'Ne', config: '1s2 2s2 2p6' },
    { sym: 'He', config: '1s2' }
  ];
  for (const gas of nobleGases) {
    if (config.startsWith(gas.config) && config !== gas.config) {
      return `[${gas.sym}] ` + config.substring(gas.config.length).trim();
    }
  }
  return config;
};

const formatTempKC = (kelvin: number) => `${kelvin} K (${(kelvin - 273.15).toFixed(1)} °C)`;

const LEGEND_CATEGORIES: ReadonlyArray<[string, string]> = [
  ['alkali metal', 'rgba(244, 67, 54, 0.6)'],
  ['alkaline earth metal', 'rgba(255, 152, 0, 0.6)'],
  ['transition metal', 'rgba(63, 81, 181, 0.6)'],
  ['post-transition metal', 'rgba(0, 150, 136, 0.6)'],
  ['metalloid', 'rgba(76, 175, 80, 0.6)'],
  ['nonmetal', 'rgba(33, 150, 243, 0.6)'],
  ['halogen', 'rgba(0, 188, 212, 0.6)'],
  ['noble gas', 'rgba(156, 39, 176, 0.6)'],
  ['lanthanide', 'rgba(121, 85, 72, 0.6)'],
  ['actinide', 'rgba(96, 125, 139, 0.6)']
];

export default function PeriodicTable() {
  const { isSm } = useWindowSize();
  const { language } = useSettings();
  const lang = language as Lang;
  const [selected, setSelected] = useState<typeof elementsData[number] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [hoveredPreview, setHoveredPreview] = useState<{
    el: typeof elementsData[number];
    left: number;
    top: number;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const clearHoverPreview = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredPreview(null);
  };

  const startHoverPreview = (el: typeof elementsData[number], target: HTMLElement) => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
    }
    const rect = target.getBoundingClientRect();
    const cardW = 166;
    const cardH = 148;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - cardW / 2, vw - cardW - 8));
    const top = Math.max(8, Math.min(rect.top + rect.height / 2 - cardH / 2, vh - cardH - 8));
    hoverTimerRef.current = window.setTimeout(() => {
      setHoveredPreview({ el, left, top });
    }, 420);
  };

  const selectedIndex = useMemo(
    () => (selected ? elementsData.findIndex((el) => el.num === selected.num) : -1),
    [selected]
  );

  useEffect(() => {
    if (!selected) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelected(null);
      } else if (e.key === 'ArrowLeft' && selectedIndex > 0) {
        setSelected(elementsData[selectedIndex - 1]);
      } else if (e.key === 'ArrowRight' && selectedIndex >= 0 && selectedIndex < elementsData.length - 1) {
        setSelected(elementsData[selectedIndex + 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selected, selectedIndex]);

  const matchesElement = (el: typeof elementsData[number]) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      String(el.num) === q ||
      el.sym.toLowerCase().includes(q) ||
      el.name.toLowerCase().includes(q) ||
      (elementNamesRu[el.num] || '').toLowerCase().includes(q);
    const matchesCategory = matchesCategoryFilter(el, activeCategory);
    return matchesSearch && matchesCategory;
  };

  const hasActiveFilter = searchQuery.trim().length > 0 || activeCategory !== null;
  const matchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return elementsData.filter((el) => {
      const matchesSearch =
        !q ||
        String(el.num) === q ||
        el.sym.toLowerCase().includes(q) ||
        el.name.toLowerCase().includes(q) ||
        (elementNamesRu[el.num] || '').toLowerCase().includes(q);
      return matchesSearch && matchesCategoryFilter(el, activeCategory);
    }).length;
  }, [searchQuery, activeCategory]);

  const handleCopyConfig = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedConfig(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedConfig(false), 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  // Group colors
  const getColor = (cat: string) => {
    if (cat.includes('noble gas')) return 'rgba(156, 39, 176, 0.6)';
    if (cat.includes('alkali metal')) return 'rgba(244, 67, 54, 0.6)';
    if (cat.includes('alkaline earth metal')) return 'rgba(255, 152, 0, 0.6)';
    if (cat.includes('post-transition metal')) return 'rgba(0, 150, 136, 0.6)';
    if (cat.includes('transition metal')) return 'rgba(63, 81, 181, 0.6)';
    if (cat.includes('metalloid')) return 'rgba(76, 175, 80, 0.6)';
    if (cat.includes('nonmetal')) return 'rgba(33, 150, 243, 0.6)';
    if (cat.includes('halogen')) return 'rgba(0, 188, 212, 0.6)';
    if (cat.includes('lanthanide')) return 'rgba(121, 85, 72, 0.6)';
    if (cat.includes('actinide')) return 'rgba(96, 125, 139, 0.6)';
    return 'rgba(158, 158, 158, 0.6)';
  };

  return (
    <div className="panel" style={{ position: 'relative', height: '100%', padding: '0', display: 'flex', flexDirection: 'column', background: 'var(--bg-main)' }}>
      <div style={{
        padding: isSm ? '10px 14px' : '12px 20px',
        borderBottom: '1px solid var(--glass-border)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px'
      }}>
        {!isSm && (
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            {t(lang, 'periodicTableTitle')}
            <InfoButton text={t(lang, 'ptInfo')} />
          </h2>
        )}
        <div style={{ position: 'relative', flex: isSm ? '1 1 100%' : '0 1 280px', minWidth: '180px' }}>
          <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
          <input
            type="text"
            className="task-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(lang, 'ptSearchPlaceholder')}
            aria-label={t(lang, 'ptSearchPlaceholder')}
            style={{
              width: '100%',
              paddingLeft: '32px',
              paddingRight: searchQuery ? '30px' : '10px',
              paddingTop: '7px',
              paddingBottom: '7px',
              fontSize: '0.88em',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              border: '1px solid var(--glass-border)',
              borderRadius: 'var(--radius-md)'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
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

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Modal Overlay for Details */}
        {selected && (
          <div
            role="dialog"
            aria-modal="true"
            style={{
              position: 'absolute', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              animation: 'fadeIn 0.2s ease-out'
            }}
            onClick={() => setSelected(null)}
          >
            <div style={{
              background: 'var(--bg-main)', width: '400px', maxWidth: '90%', borderRadius: '12px',
              border: '1px solid var(--accent)', boxShadow: '0 10px 40px rgba(0,0,0,0.5)', overflow: 'hidden'
            }} onClick={e => e.stopPropagation()}>
              <div style={{ display: 'flex', padding: '20px', background: 'var(--hover-bg)', borderBottom: '1px solid var(--glass-border)' }}>
                <div style={{
                  background: getColor(selected.cat), width: '80px', height: '80px', borderRadius: '8px',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.2)', flexShrink: 0
                }}>
                  <span style={{ fontSize: '0.8em', opacity: 0.8, alignSelf: 'flex-start', paddingLeft: '4px', marginTop: '-10px' }}>{selected.num}</span>
                  <span style={{ fontSize: '2em', fontWeight: 'bold' }}>{selected.sym}</span>
                </div>
                <div style={{ paddingLeft: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <h2 style={{ margin: '0 0 5px 0', fontSize: '1.5em', color: 'var(--text-main)' }}>
                    {language === 'ru' ? elementNamesRu[selected.num] || selected.name : selected.name}
                  </h2>
                  {language === 'ru' && <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', marginBottom: '5px' }}>{selected.name}</div>}
                  <div style={{ fontSize: '0.95em', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                    {translateCategory(selected.cat, language as Lang)}
                  </div>
                </div>
              </div>
              <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '50vh', overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>{t(language as Lang, 'ptAtomicMass')}</span>
                  <span style={{ fontWeight: 'bold' }}>{typeof selected.mass === 'number' ? selected.mass.toFixed(4) : selected.mass} u</span>
                </div>
                {selected.phase && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(language as Lang, 'ptStandardState')}</span>
                    <span style={{ fontWeight: 'bold' }}>{translatePhase(selected.phase, language as Lang)}</span>
                  </div>
                )}
                {selected.econfig && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptElectronConfig')}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold' }}>
                      <span>{shortenEConfig(selected.econfig)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyConfig(shortenEConfig(selected.econfig))}
                        title={copiedConfig ? t(lang, 'ptCopied') : t(lang, 'ptCopyConfig')}
                        aria-label={t(lang, 'ptCopyConfig')}
                        style={{
                          background: 'transparent',
                          border: '1px solid var(--glass-border)',
                          borderRadius: '4px',
                          padding: '2px 5px',
                          cursor: 'pointer',
                          color: copiedConfig ? 'var(--status-success)' : 'var(--text-muted)',
                          display: 'inline-flex',
                          alignItems: 'center'
                        }}
                      >
                        {copiedConfig ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    </span>
                  </div>
                )}
                {selected.electro != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptElectronegativity')}</span>
                    <span style={{ fontWeight: 'bold' }}>{selected.electro}</span>
                  </div>
                )}
                {selected.ion != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptIonizationEnergy')}</span>
                    <span style={{ fontWeight: 'bold' }}>{selected.ion} kJ/mol</span>
                  </div>
                )}
                {selected.affinity != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptElectronAffinity')}</span>
                    <span style={{ fontWeight: 'bold' }}>{selected.affinity} kJ/mol</span>
                  </div>
                )}
                {selected.melt != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptMeltingPoint')}</span>
                    <span style={{ fontWeight: 'bold' }}>{formatTempKC(selected.melt)}</span>
                  </div>
                )}
                {selected.boil != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptBoilingPoint')}</span>
                    <span style={{ fontWeight: 'bold' }}>{formatTempKC(selected.boil)}</span>
                  </div>
                )}
                {selected.density != null && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptDensity')}</span>
                    <span style={{ fontWeight: 'bold' }}>{selected.density} {selected.phase?.toLowerCase() === 'gas' ? 'g/L' : 'g/cm³'}</span>
                  </div>
                )}
                {selected.discoverer && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--glass-border)', paddingBottom: '4px' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{t(lang, 'ptDiscoveredBy')}</span>
                    <span style={{ fontWeight: 'bold', textAlign: 'right', maxWidth: '200px' }}>{selected.discoverer}</span>
                  </div>
                )}
              </div>
              <div style={{ background: 'rgba(0,0,0,0.2)', padding: '10px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="action-btn outline"
                    disabled={selectedIndex <= 0}
                    onClick={() => selectedIndex > 0 && setSelected(elementsData[selectedIndex - 1])}
                    title={t(lang, 'ptPrevElement')}
                    aria-label={t(lang, 'ptPrevElement')}
                    style={{ padding: '6px 10px', opacity: selectedIndex <= 0 ? 0.4 : 1 }}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="action-btn outline"
                    disabled={selectedIndex < 0 || selectedIndex >= elementsData.length - 1}
                    onClick={() => selectedIndex < elementsData.length - 1 && setSelected(elementsData[selectedIndex + 1])}
                    title={t(lang, 'ptNextElement')}
                    aria-label={t(lang, 'ptNextElement')}
                    style={{ padding: '6px 10px', opacity: selectedIndex >= elementsData.length - 1 ? 0.4 : 1 }}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
                <button className="btn" onClick={() => setSelected(null)}>{t(lang, 'ptClose')}</button>
              </div>
            </div>
          </div>
        )}

        {/* Table Grid */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px', position: 'relative' }}>
          {hasActiveFilter && matchCount === 0 && (
            <div style={{
              marginBottom: '12px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              color: 'var(--text-muted)',
              fontSize: '0.88em',
              display: 'inline-block'
            }}>
              {t(lang, 'ptNoMatches')}
            </div>
          )}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '30px repeat(18, 1fr)',
            gridTemplateRows: '20px repeat(7, 1fr)',
            gap: '4px',
            minWidth: '700px'
          }}>
            {/* Headers X */}
            {Array.from({ length: 18 }).map((_, i) => (
              <div key={`col-${i}`} style={{ gridColumn: i + 2, gridRow: 1, textAlign: 'center', fontSize: '0.8em', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                {i + 1}
              </div>
            ))}
            {/* Headers Y */}
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={`row-${i}`} style={{ gridColumn: 1, gridRow: i + 2, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8em', color: 'var(--text-muted)', fontWeight: 'bold' }}>
                {i + 1}
              </div>
            ))}

            {elementsData.map((el) => {
              const isMatch = matchesElement(el);
              return (
                <button
                  type="button"
                  key={el.num}
                  onClick={() => {
                    clearHoverPreview();
                    setSelected(el);
                  }}
                  style={{
                    gridColumn: el.col + 1,
                    gridRow: el.row + 1,
                    aspectRatio: '1',
                    background: getColor(el.cat),
                    border: selected?.num === el.num ? '2px solid white' : '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '4px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0,
                    color: 'var(--text-main)',
                    font: 'inherit',
                    transition: 'transform 0.1s, opacity 0.15s',
                    transform: selected?.num === el.num ? 'scale(1.1)' : 'scale(1)',
                    zIndex: selected?.num === el.num ? 10 : 1,
                    opacity: hasActiveFilter && !isMatch ? 0.2 : 1,
                    boxShadow: selected?.num === el.num ? '0 0 10px rgba(255,255,255,0.3)' : 'none'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.filter = 'brightness(1.2)';
                    if (!selected) {
                      startHoverPreview(el, e.currentTarget);
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.filter = 'brightness(1)';
                    clearHoverPreview();
                  }}
                >
                  <span style={{ fontSize: '0.6em', opacity: 0.8, alignSelf: 'flex-start', paddingLeft: '3px', marginTop: '-4px' }}>{el.num}</span>
                  <span style={{ fontSize: '1.2em', fontWeight: 'bold' }}>{el.sym}</span>
                </button>
              );
            })}
          </div>
        </div>

        {hoveredPreview && !selected && (
          <>
            <style>{`
              @keyframes ptTileExpand {
                from { opacity: 0; transform: scale(0.76); }
                to { opacity: 1; transform: scale(1); }
              }
            `}</style>
            <div
              data-testid="element-hover-card"
              style={{
                position: 'fixed',
                left: hoveredPreview.left,
                top: hoveredPreview.top,
                width: '166px',
                minHeight: '148px',
                zIndex: 90,
                pointerEvents: 'none',
                borderRadius: '12px',
                background: 'var(--bg-main)',
                border: '1px solid var(--accent)',
                boxShadow: '0 14px 36px rgba(0, 0, 0, 0.55)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                animation: 'ptTileExpand 0.16s cubic-bezier(0.22, 1, 0.36, 1) forwards'
              }}
            >
              <div style={{
                background: getColor(hoveredPreview.el.cat),
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                borderBottom: '1px solid rgba(255, 255, 255, 0.15)'
              }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72em', opacity: 0.9 }}>
                  <span style={{ fontWeight: 700 }}>#{hoveredPreview.el.num}</span>
                  <span>{typeof hoveredPreview.el.mass === 'number' ? hoveredPreview.el.mass.toFixed(2) : hoveredPreview.el.mass} u</span>
                </div>
                <div style={{ fontSize: '2.1em', fontWeight: 800, lineHeight: 1.1, marginTop: '2px' }}>
                  {hoveredPreview.el.sym}
                </div>
                <div style={{ fontSize: '0.88em', fontWeight: 600, textAlign: 'center', marginTop: '2px' }}>
                  {lang === 'ru' ? elementNamesRu[hoveredPreview.el.num] || hoveredPreview.el.name : hoveredPreview.el.name}
                </div>
              </div>
              <div style={{
                padding: '8px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
                fontSize: '0.74em',
                color: 'var(--text-muted)',
                textAlign: 'center'
              }}>
                <div style={{ color: 'var(--text-main)', fontWeight: 500, textTransform: 'capitalize' }}>
                  {translateCategory(hoveredPreview.el.cat, lang)}
                </div>
                {(hoveredPreview.el.phase || hoveredPreview.el.electro != null) && (
                  <div>
                    {[
                      hoveredPreview.el.phase ? translatePhase(hoveredPreview.el.phase, lang) : null,
                      hoveredPreview.el.electro != null ? `χ ${hoveredPreview.el.electro}` : null
                    ].filter(Boolean).join(' • ')}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Legend (interactive filter) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', padding: '10px 20px', background: 'rgba(0,0,0,0.1)', borderTop: '1px solid var(--glass-border)', fontSize: '0.8em' }}>
          {activeCategory && (
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              style={{
                padding: '3px 8px',
                borderRadius: '999px',
                border: '1px solid var(--accent)',
                background: 'var(--accent)',
                color: '#000',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.9em'
              }}
            >
              {t(lang, 'ptResetFilter')}
            </button>
          )}
          {LEGEND_CATEGORIES.map(([key, color]) => {
            const isActive = activeCategory === key;
            return (
              <button
                type="button"
                key={key}
                onClick={() => setActiveCategory((prev) => (prev === key ? null : key))}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 7px',
                  borderRadius: '6px',
                  border: isActive ? '1px solid var(--accent)' : '1px solid transparent',
                  background: isActive ? 'var(--bg-card)' : 'transparent',
                  cursor: 'pointer',
                  font: 'inherit',
                  opacity: activeCategory && !isActive ? 0.55 : 1
                }}
              >
                <span style={{ width: '12px', height: '12px', background: color, borderRadius: '2px', display: 'inline-block' }} />
                <span style={{ color: isActive ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: isActive ? 600 : 400 }}>
                  {translateCategory(key, lang)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
