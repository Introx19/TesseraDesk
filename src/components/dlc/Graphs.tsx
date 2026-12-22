import InfoButton from '../InfoButton';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useWindowSize } from '../../hooks/useWindowSize';
import {
  Settings2,
  Maximize2,
  RotateCcw,
  Download,
  Table as TableIcon,
  LineChart
} from 'lucide-react';
import 'katex/dist/katex.min.css';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import {
  COLORS,
  extractParameters,
  parseInequality,
  computeSimpsonIntegral,
  colorToRgba,
  parseSavedEquations,
  saveEquations,
  compileEquations,
  generateTableRows,
  computeHoverInfo,
  type InequalityInfo,
  type EquationConfig,
  type CompiledEquation,
  type HoverPos,
  type HoverTangent
} from './graphs/graphsEngine';
import { renderGraphsCanvas } from './graphs/graphsCanvas';
import { GraphsSidebar, GraphsTableOverlay } from './graphs/GraphsSidebar';

export type { InequalityInfo };
// eslint-disable-next-line react-refresh/only-export-components
export { extractParameters, parseInequality, computeSimpsonIntegral, colorToRgba };

export default function Graphs() {
  const { isSm, width, height } = useWindowSize();
  const { language } = useSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [equations, setEquations] = useState<EquationConfig[]>(parseSavedEquations);
  const [scale, setScale] = useState(50); // pixels per unit
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [lastMouse, setLastMouse] = useState({ x: 0, y: 0 });
  const [showPanel, setShowPanel] = useState(!isSm);
  const [hoverPos, setHoverPos] = useState<HoverPos | null>(null);

  // Pro features state
  const [paramOverrides, setParamOverrides] = useState<Record<string, number>>({});
  const [animatingParams, setAnimatingParams] = useState<Record<string, boolean>>({});
  const animDirsRef = useRef<Record<string, number>>({});
  const [showTable, setShowTable] = useState(false);
  const [tableEqId, setTableEqId] = useState<string>('1');
  const [tableMin, setTableMin] = useState<number>(-5);
  const [tableMax, setTableMax] = useState<number>(5);
  const [tableStep, setTableStep] = useState<number>(1);
  const [showTangent, setShowTangent] = useState(false);
  const [hoverTangent, setHoverTangent] = useState<HoverTangent | null>(null);
  const [wrapperSize, setWrapperSize] = useState({ w: 0, h: 0 });

  const detectedParams = useMemo(() => {
    return extractParameters(equations.map(e => e.expr));
  }, [equations]);

  const params = useMemo(() => {
    const result: Record<string, number> = {};
    for (const p of detectedParams) {
      result[p] = paramOverrides[p] ?? 1;
    }
    return result;
  }, [detectedParams, paramOverrides]);

  // Parameter slider animation loop
  useEffect(() => {
    const activeParams = Object.keys(animatingParams).filter(k => animatingParams[k]);
    if (activeParams.length === 0) return;

    const interval = setInterval(() => {
      setParamOverrides(prev => {
        const next = { ...prev };
        for (const p of activeParams) {
          const current = next[p] ?? 1;
          const dir = animDirsRef.current[p] ?? 1;
          let val = current + dir * 0.1;
          if (val >= 10) {
            val = 10;
            animDirsRef.current[p] = -1;
          } else if (val <= -10) {
            val = -10;
            animDirsRef.current[p] = 1;
          }
          next[p] = Math.round(val * 10) / 10;
        }
        return next;
      });
    }, 50);

    return () => clearInterval(interval);
  }, [animatingParams]);

  const toggleAnimateParam = (p: string) => {
    setAnimatingParams(prev => {
      const next = { ...prev, [p]: !prev[p] };
      if (next[p] && animDirsRef.current[p] === undefined) {
        animDirsRef.current[p] = 1;
      }
      return next;
    });
  };

  const handleParamChange = (p: string, value: number) => {
    setParamOverrides(prev => ({ ...prev, [p]: value }));
  };

  useEffect(() => {
    saveEquations(equations);
  }, [equations]);

  const evalScope = useMemo(() => ({
    e: Math.E,
    pi: Math.PI,
    a: 1,
    b: 1,
    k: 1,
    m: 1,
    n: 1,
    ...params
  }), [params]);

  const compiledEquations = useMemo<CompiledEquation[]>(() => {
    return compileEquations(
      equations,
      t(language as Lang, 'graphsExprError'),
      t(language as Lang, 'graphsExprTooLong')
    );
  }, [equations, language]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        setWrapperSize({
          w: Math.round(entry.contentRect.width),
          h: Math.round(entry.contentRect.height)
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderGraphsCanvas({
      canvas,
      wrapper: wrapperRef.current,
      compiledEquations,
      scale,
      offsetX,
      offsetY,
      evalScope,
      showTangent,
      hoverTangent
    });
  }, [compiledEquations, scale, offsetX, offsetY, width, height, wrapperSize, showPanel, evalScope, showTangent, hoverTangent]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    setLastMouse({ x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isDragging) {
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      setOffsetX(prev => prev + dx);
      setOffsetY(prev => prev + dy);
      setLastMouse({ x: e.clientX, y: e.clientY });
      return;
    }

    if (!wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const result = computeHoverInfo({
      mouseX: e.clientX - rect.left,
      mouseY: e.clientY - rect.top,
      rectWidth: rect.width,
      rectHeight: rect.height,
      offsetX,
      offsetY,
      scale,
      compiledEquations,
      evalScope,
      showTangent
    });
    setHoverPos(result.hoverPos);
    setHoverTangent(result.hoverTangent);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handlePointerLeave = () => {
    setHoverPos(null);
    setHoverTangent(null);
  };

  const handlePointerCancel = (e: React.PointerEvent) => {
    setIsDragging(false);
    setHoverPos(null);
    setHoverTangent(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was not active
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;

    if (wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const w = rect.width;
      const h = rect.height;
      const centerX = w / 2 + offsetX;
      const centerY = h / 2 + offsetY;

      const mathX = (mouseX - centerX) / scale;
      const mathY = (centerY - mouseY) / scale;

      const newScale = Math.max(5, Math.min(1000, scale * zoomFactor));

      const newOffsetX = mouseX - w / 2 - mathX * newScale;
      const newOffsetY = mouseY - h / 2 + mathY * newScale;

      setScale(newScale);
      setOffsetX(newOffsetX);
      setOffsetY(newOffsetY);
    }
  };

  const addEq = () => {
    const id = Date.now().toString();
    const color = COLORS[equations.length % COLORS.length];
    setEquations([...equations, { id, expr: '', color }]);
  };

  const removeEq = (id: string) => {
    setEquations(equations.filter(e => e.id !== id));
  };

  const updateEq = (id: string, expr: string) => {
    setEquations(equations.map(e => e.id === id ? { ...e, expr } : e));
  };

  const toggleAnalysis = (id: string) => {
    setEquations(equations.map(e => e.id === id ? { ...e, showAnalysis: !e.showAnalysis } : e));
  };

  const toggleIntegral = (id: string) => {
    setEquations(equations.map(e => e.id === id ? { ...e, showIntegral: !e.showIntegral } : e));
  };

  const updateEqIntegral = (id: string, field: 'from' | 'to', value: string) => {
    setEquations(equations.map(e => {
      if (e.id !== id) return e;
      return field === 'from' ? { ...e, integralFrom: value } : { ...e, integralTo: value };
    }));
  };

  const handleResetView = useCallback(() => {
    setScale(50);
    setOffsetX(0);
    setOffsetY(0);
  }, []);

  const handleExportPng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL ? canvas.toDataURL('image/png') : '';
    const link = document.createElement('a');
    link.download = 'graph.png';
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const activeTableEq = useMemo(() => {
    return compiledEquations.find(e => e.id === tableEqId) || compiledEquations[0];
  }, [compiledEquations, tableEqId]);

  const tableRows = useMemo(() => {
    return generateTableRows(activeTableEq, tableMin, tableMax, tableStep, evalScope);
  }, [activeTableEq, tableMin, tableMax, tableStep, evalScope]);

  return (
    <div className="panel" style={{ height: '100%', padding: '0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <style>{`
        .graphs-pill-toolbar .win-btn.graphs-toolbar-btn {
          width: auto;
          height: auto;
          min-height: 28px;
          padding: 4px 8px;
          border-radius: var(--radius-md);
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.85em;
          font-weight: 500;
          line-height: 1.2;
          white-space: nowrap;
          border: 1px solid transparent;
          color: var(--text-main);
          background: transparent;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .graphs-pill-toolbar .win-btn.graphs-toolbar-btn:hover {
          background: var(--hover-bg);
          color: var(--text-main);
        }
        .graphs-pill-toolbar .win-btn.graphs-toolbar-btn.active {
          background: var(--accent);
          color: var(--on-accent);
          border-color: var(--accent);
          box-shadow: 0 0 10px var(--accent-glow);
        }
        .graphs-pill-toolbar .win-btn.graphs-toolbar-btn.active:hover {
          background: var(--accent-hover, var(--accent));
          color: var(--on-accent);
        }
        .graphs-param-btn {
          width: 22px;
          height: 22px;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-sm);
          border: 1px solid var(--glass-border);
          background: transparent;
          color: var(--text-main);
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .graphs-param-btn:hover {
          background: var(--hover-bg);
          color: var(--text-main);
        }
        .graphs-param-btn.active {
          background: var(--accent);
          color: var(--on-accent);
          border-color: var(--accent);
          box-shadow: 0 0 8px var(--accent-glow);
        }
        .graphs-param-btn.active:hover {
          background: var(--accent-hover, var(--accent));
          color: var(--on-accent);
        }
        .graphs-action-btn-small {
          width: 24px;
          height: 24px;
          padding: 0;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: var(--radius-sm);
          border: 1px solid transparent;
          background: transparent;
          color: var(--text-muted);
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .graphs-action-btn-small:hover {
          background: var(--hover-bg);
          color: var(--text-main);
        }
        .graphs-action-btn-small.active {
          background: var(--accent);
          color: var(--on-accent);
          border-color: var(--accent);
        }
        .graphs-action-btn-small.active:hover {
          background: var(--accent-hover, var(--accent));
          color: var(--on-accent);
        }
      `}</style>

      {/* Top Header / Toolbar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: isSm ? '8px 10px' : '10px 15px',
        flexWrap: 'wrap',
        gap: '8px',
        borderBottom: '1px solid var(--glass-border)',
        background: 'var(--bg-main)',
        zIndex: 20
      }}>
        <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: isSm ? '1.1em' : '1.3em' }}>
          {t(language as Lang, 'graphsTitle')}
          <InfoButton text={t(language as Lang, 'graphsInfo')} />
        </h2>
        <div
          className="graphs-pill-toolbar"
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '6px',
            background: 'var(--bg-card)',
            border: '1px solid var(--glass-border)',
            borderRadius: 'var(--radius-md)',
            padding: '4px 6px',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            boxShadow: '0 4px 14px rgba(0,0,0,0.22)'
          }}
        >
          <button
            className="win-btn graphs-toolbar-btn"
            onClick={handleResetView}
            title={t(language as Lang, 'graphsResetView')}
            aria-label={t(language as Lang, 'graphsResetView')}
          >
            <RotateCcw size={14} />
            <span>{t(language as Lang, 'graphsResetView')}</span>
          </button>
          <button
            className={`win-btn graphs-toolbar-btn ${showTangent ? 'active' : ''}`}
            onClick={() => setShowTangent(!showTangent)}
            title={t(language as Lang, 'graphsTangentToggle')}
            aria-label={t(language as Lang, 'graphsTangentToggle')}
          >
            <LineChart size={14} />
            <span>{t(language as Lang, 'graphsTangentToggle')}</span>
          </button>
          <button
            className={`win-btn graphs-toolbar-btn ${showTable ? 'active' : ''}`}
            onClick={() => setShowTable(!showTable)}
            title={t(language as Lang, 'graphsTableToggle')}
            aria-label={t(language as Lang, 'graphsTableToggle')}
          >
            <TableIcon size={14} />
            <span>{t(language as Lang, 'graphsTableToggle')}</span>
          </button>
          <button
            className="win-btn graphs-toolbar-btn"
            onClick={handleExportPng}
            title={t(language as Lang, 'graphsExportPng')}
            aria-label={t(language as Lang, 'graphsExportPng')}
          >
            <Download size={14} />
            <span>{t(language as Lang, 'graphsExportPng')}</span>
          </button>
          <button
            className="win-btn graphs-toolbar-btn"
            onClick={() => setShowPanel(!showPanel)}
            title={t(language as Lang, 'graphsTogglePanel')}
            aria-label={t(language as Lang, 'graphsTogglePanel')}
            style={{ padding: '4px 8px' }}
          >
            {showPanel ? <Maximize2 size={14} /> : <Settings2 size={14} />}
          </button>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: isSm ? 'column' : 'row', overflow: 'hidden', position: 'relative' }}>

        {showPanel && (
          <GraphsSidebar
            isSm={isSm}
            language={language}
            detectedParams={detectedParams}
            params={params}
            animatingParams={animatingParams}
            onToggleAnimateParam={toggleAnimateParam}
            onParamChange={handleParamChange}
            equations={equations}
            compiledEquations={compiledEquations}
            evalScope={evalScope}
            onAddEq={addEq}
            onRemoveEq={removeEq}
            onUpdateEq={updateEq}
            onToggleAnalysis={toggleAnalysis}
            onToggleIntegral={toggleIntegral}
            onUpdateEqIntegral={updateEqIntegral}
          />
        )}

        {/* Canvas Area */}
        <div
          ref={wrapperRef}
          style={{ flex: 1, position: 'relative', cursor: isDragging ? 'grabbing' : 'grab' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onPointerCancel={handlePointerCancel}
          onWheel={handleWheel}
        >
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', display: 'block' }}
          />

          {/* Hover Tooltip */}
          {hoverPos && (
            <div style={{
              position: 'absolute',
              left: hoverPos.px,
              top: hoverPos.py - 30,
              transform: 'translateX(-50%)',
              background: 'var(--bg-main)',
              color: 'var(--text-main)',
              padding: '4px 8px',
              borderRadius: 'var(--radius-sm)',
              border: `1px solid ${hoverPos.color}`,
              pointerEvents: 'none',
              fontSize: '0.85em',
              fontWeight: 'bold',
              whiteSpace: 'nowrap',
              boxShadow: `0 0 10px ${hoverPos.color}44`,
              zIndex: 25
            }}>
              {hoverPos.text}
            </div>
          )}

          {/* Table of Values Modal / Overlay */}
          {showTable && (
            <GraphsTableOverlay
              isSm={isSm}
              language={language}
              equations={equations}
              tableEqId={tableEqId}
              tableMin={tableMin}
              tableMax={tableMax}
              tableStep={tableStep}
              tableRows={tableRows}
              onClose={() => setShowTable(false)}
              onChangeTableEqId={setTableEqId}
              onChangeTableMin={setTableMin}
              onChangeTableMax={setTableMax}
              onChangeTableStep={setTableStep}
            />
          )}

        </div>

      </div>
    </div>
  );
}
