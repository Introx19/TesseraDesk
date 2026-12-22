import React from 'react';
import {
  Plus,
  Trash2,
  Activity,
  Table as TableIcon,
  Sliders,
  Play,
  Pause
} from 'lucide-react';
import katex from 'katex';
import { t, type Lang } from '../../../i18n/texts';
import {
  computeSimpsonIntegral,
  type CompiledEquation,
  type EquationConfig,
  type TableRow
} from './graphsEngine';

export interface GraphsSidebarProps {
  isSm: boolean;
  language: string;
  detectedParams: string[];
  params: Record<string, number>;
  animatingParams: Record<string, boolean>;
  onToggleAnimateParam: (p: string) => void;
  onParamChange: (p: string, value: number) => void;
  equations: EquationConfig[];
  compiledEquations: CompiledEquation[];
  evalScope: Record<string, number>;
  onAddEq: () => void;
  onRemoveEq: (id: string) => void;
  onUpdateEq: (id: string, expr: string) => void;
  onToggleAnalysis: (id: string) => void;
  onToggleIntegral: (id: string) => void;
  onUpdateEqIntegral: (id: string, field: 'from' | 'to', value: string) => void;
}

function IntegralAreaReadout({
  eq,
  evalScope,
  language
}: {
  eq: CompiledEquation;
  evalScope: Record<string, number>;
  language: string;
}) {
  const a = parseFloat(eq.integralFrom ?? '');
  const b = parseFloat(eq.integralTo ?? '');
  if (isNaN(a) || isNaN(b) || !eq.compiled) return null;

  const compiledFn = eq.compiled;
  const area = computeSimpsonIntegral(
    xVal => {
      try {
        return compiledFn.evaluate({ ...evalScope, x: xVal });
      } catch {
        return 0;
      }
    },
    a,
    b
  );

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '4px 8px',
      background: 'rgba(255, 255, 255, 0.03)',
      borderRadius: 'var(--radius-sm)',
      border: '1px solid rgba(255, 255, 255, 0.05)',
      color: 'var(--text-main)',
      fontWeight: 500
    }}>
      <span>{t(language as Lang, 'graphsAreaLabel')}:</span>
      <span style={{ fontFamily: 'monospace', fontWeight: 600, color: eq.color }}>
        {area.toFixed(4)}
      </span>
    </div>
  );
}

export const GraphsSidebar: React.FC<GraphsSidebarProps> = ({
  isSm,
  language,
  detectedParams,
  params,
  animatingParams,
  onToggleAnimateParam,
  onParamChange,
  equations,
  compiledEquations,
  evalScope,
  onAddEq,
  onRemoveEq,
  onUpdateEq,
  onToggleAnalysis,
  onToggleIntegral,
  onUpdateEqIntegral
}) => {
  return (
    <div style={{
      width: isSm ? '100%' : '320px',
      background: 'var(--bg-card)',
      borderRight: isSm ? 'none' : '1px solid var(--glass-border)',
      borderBottom: isSm ? '1px solid var(--glass-border)' : 'none',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 10
    }}>
      <div style={{ padding: '15px', display: 'flex', flexDirection: 'column', gap: '15px', overflowY: 'auto', flex: 1 }}>

        {/* Dynamic Parameters Panel */}
        {detectedParams.length > 0 && (
          <div style={{
            padding: '12px 14px',
            background: 'var(--bg-main)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)'
          }}>
            <div style={{ fontWeight: 600, fontSize: '0.85em', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sliders size={14} style={{ color: 'var(--accent)' }} />
              <span>{t(language as Lang, 'graphsParamsTitle')}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {detectedParams.map(p => (
                <div
                  key={p}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '0.85em',
                    padding: '4px 6px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid rgba(255, 255, 255, 0.04)'
                  }}
                >
                  <button
                    className={`win-btn graphs-param-btn ${animatingParams[p] ? 'active' : ''}`}
                    onClick={() => onToggleAnimateParam(p)}
                    title={t(language as Lang, animatingParams[p] ? 'graphsPause' : 'graphsPlay')}
                    aria-label={`${t(language as Lang, animatingParams[p] ? 'graphsPause' : 'graphsPlay')} ${p}`}
                  >
                    {animatingParams[p] ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                  <span style={{ fontWeight: 600, minWidth: '16px', color: 'var(--text-main)' }}>{p}:</span>
                  <input
                    type="range"
                    min="-10"
                    max="10"
                    step="0.1"
                    value={params[p] ?? 1}
                    onChange={e => onParamChange(p, parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
                    aria-label={`Parameter ${p}`}
                  />
                  <span style={{ minWidth: '36px', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-main)' }}>
                    {(params[p] ?? 1).toFixed(1)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Equation List */}
        {compiledEquations.map((eq) => (
          <div key={eq.id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: eq.color, flexShrink: 0 }} />
              <span style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>
                {/^\s*(?:y\s*)?(?:>=|<=|>|<|=)/i.test(eq.expr) ? '' : 'y = '}
              </span>
              <input
                className="input"
                value={eq.expr}
                onChange={e => onUpdateEq(eq.id, e.target.value)}
                placeholder="x^2 - 4"
                style={{ flex: 1, padding: '4px 8px', fontSize: '0.9em', borderRadius: 'var(--radius-sm)' }}
              />
              <button
                className={`win-btn graphs-action-btn-small ${eq.showIntegral ? 'active' : ''}`}
                onClick={() => onToggleIntegral(eq.id)}
                title={t(language as Lang, 'graphsIntegral')}
                aria-label={t(language as Lang, 'graphsIntegral')}
                style={{ fontSize: '13px', fontWeight: 'bold' }}
              >
                ∫
              </button>
              <button
                className={`win-btn graphs-action-btn-small ${eq.showAnalysis ? 'active' : ''}`}
                onClick={() => onToggleAnalysis(eq.id)}
                title={t(language as Lang, 'graphsAnalyticsTitle')}
                aria-label={t(language as Lang, 'graphsAnalyticsTitle')}
              >
                <Activity size={14} />
              </button>
              {equations.length > 1 && (
                <button
                  className="win-btn graphs-action-btn-small"
                  onClick={() => onRemoveEq(eq.id)}
                  title={t(language as Lang, 'remove')}
                  aria-label={t(language as Lang, 'remove')}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            {eq.error && <div className="selectable" style={{ fontSize: '0.75em', color: '#ef4444', paddingLeft: '35px' }}>{eq.error}</div>}

            {/* Definite Integral Controls & Area Readout */}
            {eq.showIntegral && (
              <div style={{
                marginLeft: '28px',
                marginRight: '2px',
                padding: '10px 12px',
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82em',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <span style={{ fontWeight: 'bold', fontSize: '1.1em', color: eq.color }}>∫</span>
                  <span style={{ fontWeight: 500 }}>{t(language as Lang, 'graphsIntegralFrom')}:</span>
                  <input
                    className="input"
                    placeholder={t(language as Lang, 'graphsIntegralFrom')}
                    value={eq.integralFrom ?? ''}
                    onChange={e => onUpdateEqIntegral(eq.id, 'from', e.target.value)}
                    style={{ width: '48px', padding: '3px 6px', fontSize: '0.9em', borderRadius: 'var(--radius-sm)' }}
                    aria-label={t(language as Lang, 'graphsIntegralFrom')}
                  />
                  <span style={{ fontWeight: 500 }}>{t(language as Lang, 'graphsIntegralTo')}:</span>
                  <input
                    className="input"
                    placeholder={t(language as Lang, 'graphsIntegralTo')}
                    value={eq.integralTo ?? ''}
                    onChange={e => onUpdateEqIntegral(eq.id, 'to', e.target.value)}
                    style={{ width: '48px', padding: '3px 6px', fontSize: '0.9em', borderRadius: 'var(--radius-sm)' }}
                    aria-label={t(language as Lang, 'graphsIntegralTo')}
                  />
                </div>
                <IntegralAreaReadout eq={eq} evalScope={evalScope} language={language} />
              </div>
            )}

            {/* G-Solve Analysis */}
            {eq.showAnalysis && eq.analysis && (
              <div className="selectable" style={{
                marginLeft: '28px',
                marginRight: '2px',
                padding: '10px 12px',
                background: 'var(--bg-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: 'var(--radius-md)',
                fontSize: '0.82em',
                color: 'var(--text-secondary)',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
              }}>
                {eq.analysis.error ? (
                  <div style={{ color: '#f59e0b' }}>{eq.analysis.error}</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <strong style={{ color: 'var(--text-main)', marginBottom: '2px' }}>{t(language as Lang, 'gsolveAnalysis')}</strong>
                    <div><span style={{ color: '#3b82f6' }}>{t(language as Lang, 'gsolveYint')}</span> {eq.analysis.yInt}</div>
                    <div><span style={{ color: '#10b981' }}>{t(language as Lang, 'gsolveRoots')}</span> {eq.analysis.roots?.length ? eq.analysis.roots.join(', ') : t(language as Lang, 'gsolveNone')}</div>
                    <div><span style={{ color: '#8b5cf6' }}>{t(language as Lang, 'gsolveExtrema')}</span> {eq.analysis.mins?.length ? eq.analysis.mins.join(', ') : t(language as Lang, 'gsolveNone')}</div>
                    <div><span style={{ color: '#ec4899' }}>{t(language as Lang, 'gsolveMaxs')}</span> {eq.analysis.maxs?.length ? eq.analysis.maxs.join(', ') : t(language as Lang, 'gsolveNone')}</div>
                    {eq.analysis.intersectionsTex && eq.analysis.intersectionsTex.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '5px' }}>
                        <span style={{ color: '#f59e0b' }}>{t(language as Lang, 'gsolveIntersections')}</span>
                        <span dangerouslySetInnerHTML={{ __html: katex.renderToString(eq.analysis.intersectionsTex.join(', '), { displayMode: false, throwOnError: false }) }} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          </div>
        ))}

        <button className="action-btn outline" onClick={onAddEq} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '6px', marginTop: '5px' }}>
          <Plus size={16} /> {t(language as Lang, 'graphsAdd')}
        </button>
      </div>
      <div style={{ padding: '15px', fontSize: '0.8em', color: 'var(--text-muted)', borderTop: '1px solid rgba(255,255,255,0.05)', whiteSpace: 'pre-wrap' }}>
        {t(language as Lang, 'graphsHelp')}
      </div>
    </div>
  );
};

export interface GraphsTableOverlayProps {
  isSm: boolean;
  language: string;
  equations: EquationConfig[];
  tableEqId: string;
  tableMin: number;
  tableMax: number;
  tableStep: number;
  tableRows: TableRow[];
  onClose: () => void;
  onChangeTableEqId: (id: string) => void;
  onChangeTableMin: (val: number) => void;
  onChangeTableMax: (val: number) => void;
  onChangeTableStep: (val: number) => void;
}

export const GraphsTableOverlay: React.FC<GraphsTableOverlayProps> = ({
  isSm,
  language,
  equations,
  tableEqId,
  tableMin,
  tableMax,
  tableStep,
  tableRows,
  onClose,
  onChangeTableEqId,
  onChangeTableMin,
  onChangeTableMax,
  onChangeTableStep
}) => {
  return (
    <div
      role="dialog"
      aria-label={t(language as Lang, 'graphsTableTitle')}
      onPointerDown={e => e.stopPropagation()}
      style={{
        position: 'absolute',
        top: '15px',
        left: '15px',
        width: isSm ? 'calc(100% - 30px)' : '320px',
        maxHeight: 'calc(100% - 90px)',
        background: 'var(--bg-card)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid var(--glass-border)',
        borderRadius: 'var(--radius-md)',
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 30,
        overflow: 'hidden'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: '1px solid var(--glass-border)' }}>
        <h3 style={{ margin: 0, fontSize: '0.95em', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <TableIcon size={14} style={{ color: 'var(--accent)' }} />
          <span>{t(language as Lang, 'graphsTableTitle')}</span>
        </h3>
        <button
          className="win-btn close"
          onClick={onClose}
          aria-label="Close"
          style={{ width: '26px', height: '26px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-sm)' }}
        >
          ✕
        </button>
      </div>

      {equations.length > 1 && (
        <div style={{ padding: '8px 14px', display: 'flex', gap: '8px', alignItems: 'center', borderBottom: '1px solid var(--glass-border)' }}>
          <span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>{t(language as Lang, 'graphsEqShort')}</span>
          <select
            className="input"
            value={tableEqId}
            onChange={e => onChangeTableEqId(e.target.value)}
            style={{ flex: 1, padding: '3px 8px', fontSize: '0.85em', borderRadius: 'var(--radius-sm)' }}
          >
            {equations.map(eq => (
              <option key={eq.id} value={eq.id}>
                {eq.expr ? `y = ${eq.expr}` : `Eq ${eq.id}`}
              </option>
            ))}
          </select>
        </div>
      )}

      <div style={{ padding: '8px 14px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '0.82em', color: 'var(--text-secondary)', borderBottom: '1px solid var(--glass-border)' }}>
        <span style={{ fontWeight: 500 }}>x:</span>
        <input
          className="input"
          type="number"
          value={tableMin}
          onChange={e => onChangeTableMin(Number(e.target.value))}
          style={{ width: '52px', padding: '3px 6px', borderRadius: 'var(--radius-sm)' }}
          aria-label="Table min x"
        />
        <span style={{ fontWeight: 500 }}>{t(language as Lang, 'graphsTo')}</span>
        <input
          className="input"
          type="number"
          value={tableMax}
          onChange={e => onChangeTableMax(Number(e.target.value))}
          style={{ width: '52px', padding: '3px 6px', borderRadius: 'var(--radius-sm)' }}
          aria-label="Table max x"
        />
        <span style={{ fontWeight: 500 }}>{t(language as Lang, 'graphsStep')}</span>
        <input
          className="input"
          type="number"
          step="0.5"
          min="0.1"
          value={tableStep}
          onChange={e => onChangeTableStep(Math.max(0.1, Number(e.target.value)))}
          style={{ width: '52px', padding: '3px 6px', borderRadius: 'var(--radius-sm)' }}
          aria-label="Table step x"
        />
      </div>

      <div style={{ overflowY: 'auto', flex: 1, maxHeight: '300px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85em', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--glass-border)', background: 'rgba(255,255,255,0.03)' }}>
              <th style={{ padding: '8px 14px', color: 'var(--text-secondary)', fontWeight: 600 }}>x</th>
              <th style={{ padding: '8px 14px', color: 'var(--text-secondary)', fontWeight: 600 }}>y</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((row, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                <td style={{ padding: '6px 14px', fontFamily: 'monospace', color: 'var(--text-main)' }}>{row.x}</td>
                <td style={{ padding: '6px 14px', fontFamily: 'monospace', color: row.color, fontWeight: 500 }}>{row.y}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
