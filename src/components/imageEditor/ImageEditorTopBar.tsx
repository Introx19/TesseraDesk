import type { RefObject } from 'react';
import { t, type Lang } from '../../i18n/texts';
import {
  Bold, Check, Copy, Download, ImagePlus, Italic, Keyboard,
  Layers as LayersIcon, Maximize2, Minus, Plus, Underline, X,
} from 'lucide-react';
import { clampNumber, FONTS, type ExportFormat } from './imageEditorTypes';

interface ImageEditorTextBarProps {
  language: string;
  textFont: string;
  onTextFontChange: (font: string) => void;
  textSize: number;
  onTextSizeChange: (size: number) => void;
  textBold: boolean;
  onToggleBold: () => void;
  textItalic: boolean;
  onToggleItalic: () => void;
  textUnderline: boolean;
  onToggleUnderline: () => void;
  color: string;
  onColorChange: (color: string) => void;
  onColorPreview?: (color: string) => void;
  onColorCommit?: () => void;
}

export function ImageEditorTextBar({
  language,
  textFont,
  onTextFontChange,
  textSize,
  onTextSizeChange,
  textBold,
  onToggleBold,
  textItalic,
  onToggleItalic,
  textUnderline,
  onToggleUnderline,
  color,
  onColorChange,
  onColorPreview,
  onColorCommit,
}: ImageEditorTextBarProps) {
  const lang = language as Lang;
  const styleButtons = [
    { label: 'B', on: textBold, toggle: onToggleBold, icon: <Bold size={14} /> },
    { label: 'I', on: textItalic, toggle: onToggleItalic, icon: <Italic size={14} /> },
    { label: 'U', on: textUnderline, toggle: onToggleUnderline, icon: <Underline size={14} /> },
  ];

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px',
      background: 'var(--bg-card)', borderBottom: '1px solid var(--glass-border)',
      zIndex: 900, flexShrink: 0,
    }}>
      <select
        value={textFont}
        onChange={e => onTextFontChange(e.target.value)}
        style={{
          background: 'var(--bg-main)', border: '1px solid var(--glass-border)',
          color: 'var(--text-main)', borderRadius: 6, padding: '4px 8px', fontSize: 12,
        }}
      >
        {FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>
      <input
        type="number"
        min={8}
        max={200}
        value={textSize}
        onChange={e => onTextSizeChange(clampNumber(Number(e.target.value), 8, 200, 32))}
        style={{
          width: 52, background: 'var(--bg-main)', border: '1px solid var(--glass-border)',
          color: 'var(--text-main)', borderRadius: 6, padding: '4px 8px', fontSize: 12,
        }}
      />
      {styleButtons.map(({ label, on, toggle, icon }) => (
        <button
          key={label}
          onClick={toggle}
          style={{
            padding: '4px 8px', borderRadius: 6,
            background: on ? 'rgba(234,179,8,0.3)' : 'transparent',
            border: on ? '1px solid rgba(234,179,8,0.4)' : '1px solid var(--glass-border)',
            color: 'var(--text-main)', cursor: 'pointer',
          }}
        >
          {icon}
        </button>
      ))}
      <div style={{ width: 1, height: 20, background: 'var(--glass-border)', margin: '0 4px' }} />
      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t(lang, 'editorColor')}:</span>
      <input
        type="color"
        value={color}
        onChange={e => (onColorPreview ?? onColorChange)(e.target.value)}
        onBlur={() => onColorCommit?.()}
        style={{ width: 26, height: 26, border: 'none', borderRadius: 4, background: 'transparent', cursor: 'pointer' }}
      />
    </div>
  );
}

interface ImageEditorTopBarProps {
  language: string;
  cropReady: boolean;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onImportImage: (src: string) => void;
  zoom: number;
  zoomPct: number;
  onApplyZoom: (nextZoom: number) => void;
  onFitToScreen: () => void;
  showLayers: boolean;
  onToggleLayers: () => void;
  showShortcuts: boolean;
  onToggleShortcuts: () => void;
  copiedFlash: boolean;
  onCopyToClipboard: () => void;
  exportFormat: ExportFormat;
  onCycleExportFormat: () => void;
  onSaveToDisk: () => void;
}

export function ImageEditorTopBar({
  language,
  cropReady,
  onApplyCrop,
  onCancelCrop,
  fileInputRef,
  onImportImage,
  zoom,
  zoomPct,
  onApplyZoom,
  onFitToScreen,
  showLayers,
  onToggleLayers,
  showShortcuts,
  onToggleShortcuts,
  copiedFlash,
  onCopyToClipboard,
  exportFormat,
  onCycleExportFormat,
  onSaveToDisk,
}: ImageEditorTopBarProps) {
  const lang = language as Lang;

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0, zIndex: 500, display: 'flex',
      justifyContent: cropReady ? 'space-between' : 'flex-end',
      alignItems: 'center', gap: 8, padding: '10px', pointerEvents: 'none',
    }}>
      {cropReady && (
        <div style={{
          pointerEvents: 'all', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
          background: 'var(--bg-card)', backdropFilter: 'blur(12px)',
          borderRadius: 12, border: '1px solid rgba(234,179,8,0.45)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
        }}>
          <button
            type="button"
            onClick={onApplyCrop}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 8,
              border: 'none', background: 'var(--accent, #eab308)', color: 'var(--on-accent, #000)',
              fontSize: 12, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Check size={13} />
            {t(lang, 'ieCropApply')}
          </button>
          <button
            type="button"
            onClick={onCancelCrop}
            style={{
              display: 'flex', alignItems: 'center', gap: 4, padding: '5px 9px', borderRadius: 8,
              border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-muted)',
              fontSize: 12, fontWeight: 600, cursor: 'pointer',
            }}
          >
            <X size={13} />
            {t(lang, 'ieCropCancel')}
          </button>
        </div>
      )}
      <div style={{
        pointerEvents: 'all', display: 'flex', alignItems: 'center', gap: 5, padding: '7px 10px',
        background: 'var(--bg-card)', backdropFilter: 'blur(12px)',
        borderRadius: 12, border: '1px solid var(--glass-border)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
      }}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
              const src = ev.target?.result as string;
              if (src) onImportImage(src);
            };
            reader.readAsDataURL(file);
            e.target.value = '';
          }}
        />
        <button className="icon-btn" onClick={() => onApplyZoom(zoom - 0.1)} title="-10%" style={{ width: 24, height: 24, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}>
          <Minus size={12} />
        </button>
        <button
          type="button"
          onClick={() => onApplyZoom(1)}
          title="100%"
          style={{
            fontSize: 11, color: 'var(--text-muted)', background: 'transparent',
            border: 'none', cursor: 'pointer', padding: '0 4px', minWidth: 38, textAlign: 'center',
          }}
        >
          {zoomPct}%
        </button>
        <button className="icon-btn" onClick={() => onApplyZoom(zoom + 0.1)} title="+10%" style={{ width: 24, height: 24, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}>
          <Plus size={12} />
        </button>
        <button className="icon-btn" onClick={onFitToScreen} title={t(lang, 'ieFitScreen')} style={{ width: 26, height: 26, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}>
          <Maximize2 size={13} />
        </button>
        <div style={{ width: 1, height: 18, background: 'var(--glass-border)', margin: '0 2px' }} />
        <button className="icon-btn" onClick={() => fileInputRef.current?.click()} title={t(lang, 'ieImportImage')} style={{ width: 30, height: 30, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}>
          <ImagePlus size={16} />
        </button>
        <button
          className={`icon-btn ${showLayers ? 'active' : ''}`}
          onClick={onToggleLayers}
          title={t(lang, 'editorLayersTitle')}
          style={{
            width: 30, height: 30, padding: 0,
            background: showLayers ? 'var(--accent)' : 'transparent',
            color: showLayers ? 'var(--on-accent, #000)' : 'var(--text-muted)',
          }}
        >
          <LayersIcon size={16} />
        </button>
        <button
          type="button"
          className={`icon-btn ${showShortcuts ? 'active' : ''}`}
          onClick={onToggleShortcuts}
          title={t(lang, 'ieShortcutsTitle')}
          style={{
            width: 30, height: 30, padding: 0,
            background: showShortcuts ? 'var(--accent)' : 'transparent',
            color: showShortcuts ? 'var(--on-accent, #000)' : 'var(--text-muted)',
          }}
        >
          <Keyboard size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={onCopyToClipboard}
          title={t(lang, 'editorCopyTitle')}
          style={{
            width: 30, height: 30, padding: 0, background: 'transparent',
            color: copiedFlash ? 'var(--status-success)' : 'var(--text-muted)',
          }}
        >
          {copiedFlash ? <Check size={16} /> : <Copy size={16} />}
        </button>
        <button
          type="button"
          onClick={onCycleExportFormat}
          title={`${t(lang, 'ieExportFormat')}: ${exportFormat === 'jpeg' ? 'JPG' : exportFormat.toUpperCase()}`}
          style={{
            height: 24, padding: '0 7px', borderRadius: 6, border: '1px solid var(--glass-border)',
            background: 'transparent', color: 'var(--text-muted)', fontSize: 10, fontWeight: 700,
            cursor: 'pointer', letterSpacing: 0.4,
          }}
        >
          {exportFormat === 'jpeg' ? 'JPG' : exportFormat.toUpperCase()}
        </button>
        <button className="icon-btn" onClick={onSaveToDisk} title={t(lang, 'editorSavePngTitle')} style={{ width: 30, height: 30, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}>
          <Download size={16} />
        </button>
      </div>
    </div>
  );
}
