import { t, type Lang } from '../../i18n/texts';
import { Eye, EyeOff, GripVertical, Keyboard, Lock, Plus, Unlock, X } from 'lucide-react';
import type { Layer } from './imageEditorTypes';

interface ImageEditorLayersPanelProps {
  language: string;
  layers: Layer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onAddLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onLayerDragStart: (id: string) => void;
  onLayerDrop: (targetId: string) => void;
}

export function ImageEditorLayersPanel({
  language,
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onDeleteLayer,
  onToggleVisible,
  onToggleLock,
  onRenameLayer,
  onLayerDragStart,
  onLayerDrop,
}: ImageEditorLayersPanelProps) {
  const lang = language as Lang;

  return (
    <div style={{
      width: 210, background: 'var(--bg-card)', borderLeft: '1px solid var(--glass-border)', zIndex: 100,
      display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0,
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 12px 8px', borderBottom: '1px solid var(--glass-border)',
      }}>
        <span style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-main)' }}>
          {t(lang, 'editorLayers')}
        </span>
        <button
          className="icon-btn"
          onClick={onAddLayer}
          title={t(lang, 'editorAddLayerTitle')}
          style={{ width: 24, height: 24, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}
        >
          <Plus size={13} />
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {[...layers].reverse().map(layer => (
          <div
            key={layer.id}
            draggable
            onDragStart={() => onLayerDragStart(layer.id)}
            onDragOver={e => e.preventDefault()}
            onDrop={() => onLayerDrop(layer.id)}
            onClick={() => onSelectLayer(layer.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 7px',
              borderRadius: 8, cursor: 'pointer', userSelect: 'none',
              background: activeLayerId === layer.id ? 'rgba(234,179,8,0.16)' : 'transparent',
              border: `1px solid ${activeLayerId === layer.id ? 'rgba(234,179,8,0.35)' : 'transparent'}`,
              opacity: layer.visible ? 1 : 0.55,
              transition: 'all 0.15s',
            }}
          >
            <GripVertical size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <button
              className="icon-btn"
              onClick={e => { e.stopPropagation(); onToggleVisible(layer.id); }}
              style={{
                padding: 2, background: 'transparent',
                color: layer.visible ? '#eab308' : 'var(--text-muted)', flexShrink: 0,
              }}
            >
              {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>
            <input
              value={layer.name}
              onChange={e => onRenameLayer(layer.id, e.target.value)}
              onClick={e => e.stopPropagation()}
              style={{
                flex: 1, background: 'transparent', border: 'none', outline: 'none',
                color: 'var(--text-main)', fontSize: 12, fontFamily: 'inherit', minWidth: 0,
              }}
            />
            {layer.id !== 'bg' && (
              <button
                className="icon-btn"
                onClick={e => { e.stopPropagation(); onToggleLock(layer.id); }}
                title={t(lang, layer.locked ? 'ieUnlockLayer' : 'ieLockLayer')}
                style={{
                  padding: 2, background: 'transparent',
                  color: layer.locked ? '#eab308' : 'var(--text-muted)', flexShrink: 0,
                }}
              >
                {layer.locked ? <Lock size={11} /> : <Unlock size={11} />}
              </button>
            )}
            {layer.id !== 'bg' && (
              <button
                className="icon-btn"
                onClick={e => { e.stopPropagation(); onDeleteLayer(layer.id); }}
                style={{ padding: 2, background: 'transparent', color: 'rgba(255,70,70,0.5)', flexShrink: 0 }}
              >
                <X size={11} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div style={{
        padding: '8px 12px', borderTop: '1px solid var(--glass-border)',
        fontSize: 10, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.5,
      }}>
        {t(lang, 'editorLayerHint1')}<br />{t(lang, 'editorLayerHint2')}
      </div>
    </div>
  );
}

interface ImageEditorCloseModalProps {
  language: string;
  onSaveAndClose: () => void;
  onCloseNoSave: () => void;
  onCancel: () => void;
}

export function ImageEditorCloseModal({
  language,
  onSaveAndClose,
  onCloseNoSave,
  onCancel,
}: ImageEditorCloseModalProps) {
  const lang = language as Lang;

  return (
    <div
      onClick={onCancel}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.75)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--glass-border)',
          borderRadius: 16, padding: '28px 32px', width: 360, boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-main)', marginBottom: 8 }}>
          {t(lang, 'editorSaveWork')}
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 24 }}>
          {t(lang, 'editorSaveDesc')}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn"
            onClick={onSaveAndClose}
            style={{
              flex: 1, padding: '9px 0', background: 'var(--accent,#eab308)',
              border: 'none', color: '#000', fontWeight: 700, fontSize: 13,
            }}
          >
            {t(lang, 'editorSaveBtn')}
          </button>
          <button
            className="btn"
            onClick={onCloseNoSave}
            style={{ flex: 1, padding: '9px 0', fontWeight: 600, fontSize: 13 }}
          >
            {t(lang, 'editorDontSaveBtn')}
          </button>
          <button
            onClick={onCancel}
            style={{
              padding: '9px 14px', borderRadius: 8, background: 'transparent',
              border: '1px solid var(--glass-border)', color: 'var(--text-muted)',
              cursor: 'pointer', fontSize: 13,
            }}
          >
            {t(lang, 'editorCancelBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ImageEditorShortcutsModalProps {
  language: string;
  onClose: () => void;
}

export function ImageEditorShortcutsModal({ language, onClose }: ImageEditorShortcutsModalProps) {
  const lang = language as Lang;

  const sections: { title: string; items: { keys: string; label: string }[] }[] = [
    {
      title: t(lang, 'ieShortcutsGroupTools'),
      items: [
        { keys: 'V', label: t(lang, 'toolSelect') },
        { keys: 'P', label: t(lang, 'toolPen') },
        { keys: 'H', label: t(lang, 'toolMarker') },
        { keys: 'E', label: t(lang, 'toolEraser') },
        { keys: 'R', label: t(lang, 'toolRect') },
        { keys: 'C', label: t(lang, 'toolCircle') },
        { keys: 'L', label: t(lang, 'toolLine') },
        { keys: 'A', label: t(lang, 'toolArrow') },
        { keys: 'T', label: t(lang, 'toolText') },
        { keys: 'B', label: t(lang, 'toolBlur') },
      ],
    },
    {
      title: t(lang, 'ieShortcutsGroupEdit'),
      items: [
        { keys: 'Ctrl + Z', label: t(lang, 'ieUndo') },
        { keys: 'Ctrl + Y / Ctrl + Shift + Z', label: t(lang, 'ieRedo') },
        { keys: 'Ctrl + D', label: t(lang, 'ieDuplicate') },
        { keys: 'Ctrl + C', label: t(lang, 'editorCopyTitle') },
        { keys: 'Ctrl + V', label: t(lang, 'ieShortcutPaste') },
        { keys: 'Del / Backspace', label: t(lang, 'editorDelTooltip') },
      ],
    },
    {
      title: t(lang, 'ieShortcutsGroupNav'),
      items: [
        { keys: 'Shift + Drag', label: t(lang, 'ieShortcutShift') },
        { keys: 'Space + Drag', label: t(lang, 'ieShortcutPan') },
        { keys: 'Ctrl + Scroll', label: t(lang, 'ieShortcutZoom') },
      ],
    },
  ];

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--bg-card)', border: '1px solid var(--glass-border)',
          borderRadius: 16, width: 'min(520px, 92vw)', maxHeight: '85vh', overflowY: 'auto',
          padding: '20px 22px', boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 700, color: 'var(--text-main)' }}>
            <Keyboard size={16} style={{ color: 'var(--accent)' }} />
            <span>{t(lang, 'ieShortcutsTitle')}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            style={{ width: 26, height: 26, padding: 0, background: 'transparent', color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {sections.map(sec => (
            <div key={sec.title}>
              <div style={{
                fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase',
                color: 'var(--text-muted)', marginBottom: 6,
              }}>
                {sec.title}
              </div>
              <div style={{
                display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6,
              }}>
                {sec.items.map(item => (
                  <div
                    key={item.keys}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
                      padding: '6px 9px', borderRadius: 8,
                      background: 'var(--bg-main)', border: '1px solid var(--glass-border)',
                    }}
                  >
                    <span style={{ fontSize: 11, color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.label}
                    </span>
                    <kbd style={{
                      background: 'var(--bg-card)', border: '1px solid var(--glass-border)',
                      borderRadius: 5, padding: '2px 6px', fontSize: 10, fontWeight: 600,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      color: 'var(--text-muted)', flexShrink: 0,
                    }}>
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
