import { t, type Lang } from '../../i18n/texts';
import {
  AlignCenter, ArrowDownToLine, ArrowRight, ArrowUpToLine,
  Circle, CopyPlus, Crop, Diamond, Eraser, FlipHorizontal2, Grid3X3, Hash,
  Highlighter, Minus, MousePointer2, PaintBucket, Pen, Pentagon, Pipette,
  Redo2, RotateCw, Square, Star, Trash2, Triangle, Type, Undo2, Wind, X,
} from 'lucide-react';
import { clampNumber, PALETTE, SIDEBAR_W, type DrawMode } from './imageEditorTypes';

interface ImageEditorLeftBarProps {
  language: string;
  mode: DrawMode;
  onSelectMode: (mode: DrawMode) => void;
  color: string;
  onColorChange: (color: string) => void;
  onColorPreview?: (color: string) => void;
  onColorCommit?: () => void;
  strokeW: number;
  onStrokeWChange: (strokeW: number) => void;
  onStrokeWCommit?: () => void;
  opacityPct: number;
  onOpacityChange: (opacityPct: number) => void;
  onOpacityCommit?: () => void;
  fillShapes: boolean;
  onFillShapesChange: (fillShapes: boolean) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDuplicateSelected: () => void;
  onFlipHorizontal: () => void;
  onRotate90: () => void;
  onDeleteSelected: () => void;
  onClearCanvas: () => void;
}

export function ImageEditorLeftBar({
  language,
  mode,
  onSelectMode,
  color,
  onColorChange,
  onColorPreview,
  onColorCommit,
  strokeW,
  onStrokeWChange,
  onStrokeWCommit,
  opacityPct,
  onOpacityChange,
  onOpacityCommit,
  fillShapes,
  onFillShapesChange,
  onBringForward,
  onSendBackward,
  onUndo,
  onRedo,
  onDuplicateSelected,
  onFlipHorizontal,
  onRotate90,
  onDeleteSelected,
  onClearCanvas,
}: ImageEditorLeftBarProps) {
  const lang = language as Lang;

  const toolGroups = [
    {
      label: '',
      tools: [
        { id: 'select' as DrawMode, icon: <MousePointer2 size={16} />, title: t(lang, 'toolSelect') },
      ],
    },
    {
      label: t(lang, 'groupBrushes'),
      tools: [
        { id: 'draw' as DrawMode, icon: <Pen size={16} />, title: t(lang, 'toolPen') },
        { id: 'marker' as DrawMode, icon: <Highlighter size={16} />, title: t(lang, 'toolMarker') },
        { id: 'chalk' as DrawMode, icon: <AlignCenter size={16} />, title: t(lang, 'toolChalk') },
        { id: 'spray' as DrawMode, icon: <Wind size={16} />, title: t(lang, 'toolSpray') },
        { id: 'eraser' as DrawMode, icon: <Eraser size={16} />, title: t(lang, 'toolEraser') },
      ],
    },
    {
      label: t(lang, 'groupShapes'),
      tools: [
        { id: 'rect' as DrawMode, icon: <Square size={16} />, title: t(lang, 'toolRect') },
        {
          id: 'roundrect' as DrawMode,
          icon: (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="6" ry="6" />
            </svg>
          ),
          title: t(lang, 'toolRoundRect'),
        },
        { id: 'circle' as DrawMode, icon: <Circle size={16} />, title: t(lang, 'toolCircle') },
        { id: 'triangle' as DrawMode, icon: <Triangle size={16} />, title: t(lang, 'toolTriangle') },
        { id: 'diamond' as DrawMode, icon: <Diamond size={16} />, title: t(lang, 'toolDiamond') },
        { id: 'pentagon' as DrawMode, icon: <Pentagon size={16} />, title: t(lang, 'toolPentagon') },
        { id: 'star' as DrawMode, icon: <Star size={16} />, title: t(lang, 'toolStar') },
        { id: 'line' as DrawMode, icon: <Minus size={16} />, title: t(lang, 'toolLine') },
        { id: 'arrow' as DrawMode, icon: <ArrowRight size={16} />, title: t(lang, 'toolArrow') },
      ],
    },
    {
      label: t(lang, 'groupText'),
      tools: [
        { id: 'text' as DrawMode, icon: <Type size={16} />, title: t(lang, 'toolText') },
        { id: 'step' as DrawMode, icon: <Hash size={16} />, title: t(lang, 'toolStep') },
      ],
    },
    {
      label: t(lang, 'groupTools'),
      tools: [
        { id: 'pipette' as DrawMode, icon: <Pipette size={16} />, title: t(lang, 'toolPipette') },
        { id: 'fill' as DrawMode, icon: <PaintBucket size={16} />, title: t(lang, 'toolFill') },
        { id: 'blur' as DrawMode, icon: <Grid3X3 size={16} />, title: t(lang, 'toolBlur') },
        { id: 'crop' as DrawMode, icon: <Crop size={16} />, title: t(lang, 'ieCrop') },
      ],
    },
  ];

  return (
    <div style={{
      width: SIDEBAR_W, background: 'var(--bg-card)', zIndex: 100,
      borderRight: '1px solid var(--glass-border)', display: 'flex',
      flexDirection: 'column', overflowY: 'auto', flexShrink: 0,
    }}>
      <div style={{ padding: '10px 8px 4px' }}>
        {toolGroups.map(group => (
          <div key={group.label} style={{ marginBottom: 6 }}>
            {group.label && (
              <div style={{
                fontSize: 9, fontWeight: 700, color: 'var(--text-muted)',
                letterSpacing: 1, textTransform: 'uppercase', margin: '6px 0 4px 2px',
              }}>
                {group.label}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>
              {group.tools.map(tool => (
                <button
                  key={tool.id}
                  onClick={() => onSelectMode(tool.id)}
                  title={tool.title}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: '7px', borderRadius: 7, border: 'none', cursor: 'pointer', transition: 'all 0.15s',
                    background: mode === tool.id ? 'var(--accent)' : 'transparent',
                    color: mode === tool.id ? 'var(--on-accent, #000)' : 'var(--text-muted)',
                  }}
                >
                  {tool.icon}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div style={{ height: 1, background: 'var(--glass-border)', margin: '4px 0' }} />

      {/* Arrange / Transform / Utility */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 3, padding: '4px 8px' }}>
        <button className="icon-btn" onClick={onBringForward} title={t(lang, 'ieBringForward')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <ArrowUpToLine size={14} />
        </button>
        <button className="icon-btn" onClick={onSendBackward} title={t(lang, 'ieSendBackward')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <ArrowDownToLine size={14} />
        </button>
        <button className="icon-btn" onClick={onUndo} title={t(lang, 'ieUndo')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <Undo2 size={14} />
        </button>
        <button className="icon-btn" onClick={onRedo} title={t(lang, 'ieRedo')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <Redo2 size={14} />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr', gap: 3, padding: '2px 8px 4px' }}>
        <button className="icon-btn" onClick={onDuplicateSelected} title={t(lang, 'ieDuplicate')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <CopyPlus size={14} />
        </button>
        <button className="icon-btn" onClick={onFlipHorizontal} title={t(lang, 'ieFlipH')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <FlipHorizontal2 size={14} />
        </button>
        <button className="icon-btn" onClick={onRotate90} title={t(lang, 'ieRotate90')} style={{ padding: '6px', background: 'transparent', color: 'var(--text-muted)' }}>
          <RotateCw size={14} />
        </button>
        <button className="icon-btn" onClick={onDeleteSelected} title={t(lang, 'editorDelTooltip')} style={{ padding: '6px', background: 'transparent', color: 'rgba(255,150,150,0.8)' }}>
          <Trash2 size={14} />
        </button>
        <button className="icon-btn" onClick={onClearCanvas} title={t(lang, 'editorClearTooltip')} style={{ padding: '6px', background: 'transparent', color: 'rgba(255,70,70,0.75)' }}>
          <X size={14} />
        </button>
      </div>

      <div style={{ height: 1, background: 'var(--glass-border)', margin: '2px 0 6px' }} />

      {/* Fill shape toggle + Opacity + Brush size */}
      <div style={{ padding: '0 10px 8px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}>
          <span>{t(lang, 'ieFillShape')}</span>
          <input
            type="checkbox"
            checked={fillShapes}
            onChange={e => onFillShapesChange(e.target.checked)}
            style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
          />
        </label>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 3, fontWeight: 600, letterSpacing: 0.5 }}>
            {t(lang, 'ieOpacity')} {opacityPct}%
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={opacityPct}
            onChange={e => onOpacityChange(clampNumber(Number(e.target.value), 10, 100, 100))}
            onPointerUp={() => onOpacityCommit?.()}
            onKeyUp={() => onOpacityCommit?.()}
            style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
          />
        </div>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4, fontWeight: 600, letterSpacing: 0.5 }}>
            {t(lang, 'editorSize')} {strokeW}px
          </div>
          <input
            type="range"
            min={1}
            max={80}
            value={strokeW}
            onChange={e => onStrokeWChange(clampNumber(Number(e.target.value), 1, 80, 5))}
            onPointerUp={() => onStrokeWCommit?.()}
            onKeyUp={() => onStrokeWCommit?.()}
            style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
            {mode === 'eraser' ? (
              <div style={{
                width: Math.min(strokeW * 3, 60), height: Math.min(strokeW * 3, 60), borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.16)', border: '1.5px dashed var(--text-muted)',
                boxShadow: 'none', transition: 'all 0.1s',
              }} />
            ) : (
              <div style={{
                width: Math.min(strokeW, 60), height: Math.min(strokeW, 60), borderRadius: '50%',
                background: color, opacity: opacityPct / 100, boxShadow: `0 0 6px ${color}66`, transition: 'all 0.1s',
              }} />
            )}
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--glass-border)', margin: '2px 0 6px' }} />

      {/* Active color */}
      <div style={{ padding: '0 10px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          width: 34, height: 34, borderRadius: 8, background: color,
          border: '2px solid var(--glass-border)', flexShrink: 0, boxShadow: `0 0 10px ${color}55`,
        }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', marginBottom: 3 }}>{t(lang, 'editorColor')}</div>
          <input
            type="color"
            value={color}
            onChange={e => (onColorPreview ?? onColorChange)(e.target.value)}
            onBlur={() => onColorCommit?.()}
            style={{ width: '100%', height: 20, border: 'none', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}
          />
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--glass-border)', margin: '0 0 6px' }} />

      {/* Color palette */}
      <div style={{ padding: '0 8px 10px' }}>
        <div style={{
          fontSize: 9, fontWeight: 700, color: 'var(--text-muted)',
          letterSpacing: 1, textTransform: 'uppercase', marginBottom: 6,
        }}>
          {t(lang, 'iePalette')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10,1fr)', gap: 2 }}>
          {PALETTE.map((c, i) => (
            <div
              key={i}
              onClick={() => onColorChange(c)}
              title={c}
              style={{
                width: '100%', aspectRatio: '1', borderRadius: 3, background: c, cursor: 'pointer',
                border: color === c ? '2px solid white' : '1px solid var(--glass-border)',
                boxShadow: color === c ? `0 0 6px ${c}` : 'none',
                transition: 'transform 0.1s',
              }}
              onMouseEnter={e => (e.currentTarget.style.transform = 'scale(1.3)')}
              onMouseLeave={e => (e.currentTarget.style.transform = 'scale(1)')}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
