import type React from 'react';
import {
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Heading,
  Code,
  CheckSquare,
  Download,
  Upload,
  Highlighter,
  Eraser,
  FileText,
} from 'lucide-react';
import { t, type Lang } from '../../i18n/texts';
import type { ActiveFormats } from './notesUtils';

interface NotesToolbarProps {
  language: Lang;
  activeFormats: ActiveFormats;
  showColorPicker: boolean;
  recentColors: string[];
  colorInputRef: React.RefObject<HTMLInputElement | null>;
  onToggleColorPicker: () => void;
  onCloseColorPicker: () => void;
  onApplyFormat: (e: React.MouseEvent, command: string, value?: string) => void;
  onApplyHeading: (e: React.MouseEvent) => void;
  onInsertCheckbox: () => void;
  onInsertCode: (e: React.MouseEvent) => void;
  onApplyHighlight: (
    e: React.MouseEvent | React.ChangeEvent<HTMLInputElement>,
    color: string,
    closePicker?: boolean
  ) => void;
  onImportNotes: () => void;
  onExportNotes: () => void;
  onExportMarkdown: () => void;
}

export default function NotesToolbar({
  language,
  activeFormats,
  showColorPicker,
  recentColors,
  colorInputRef,
  onToggleColorPicker,
  onCloseColorPicker,
  onApplyFormat,
  onApplyHeading,
  onInsertCheckbox,
  onInsertCode,
  onApplyHighlight,
  onImportNotes,
  onExportNotes,
  onExportMarkdown,
}: NotesToolbarProps) {
  return (
    <div
      style={{
        display: 'flex',
        gap: '5px',
        marginBottom: '10px',
        padding: '5px',
        background: 'rgba(0,0,0,0.1)',
        borderRadius: '6px',
        position: 'relative',
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          background: activeFormats.bold ? 'var(--accent)' : 'transparent',
          color: activeFormats.bold ? '#000' : 'var(--text-main)',
          border: activeFormats.bold
            ? '1px solid var(--accent)'
            : '1px solid var(--glass-border)',
        }}
        onMouseDown={(e) => onApplyFormat(e, 'bold')}
        title={t(language, 'notesBold')}
        aria-label={t(language, 'notesBold')}
      >
        <Bold size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          background: activeFormats.italic ? 'var(--accent)' : 'transparent',
          color: activeFormats.italic ? '#000' : 'var(--text-main)',
          border: activeFormats.italic
            ? '1px solid var(--accent)'
            : '1px solid var(--glass-border)',
        }}
        onMouseDown={(e) => onApplyFormat(e, 'italic')}
        title={t(language, 'notesItalic')}
        aria-label={t(language, 'notesItalic')}
      >
        <Italic size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          background: activeFormats.strikeThrough ? 'var(--accent)' : 'transparent',
          color: activeFormats.strikeThrough ? '#000' : 'var(--text-main)',
          border: activeFormats.strikeThrough
            ? '1px solid var(--accent)'
            : '1px solid var(--glass-border)',
        }}
        onMouseDown={(e) => onApplyFormat(e, 'strikeThrough')}
        title={t(language, 'notesStrikethrough')}
        aria-label={t(language, 'notesStrikethrough')}
      >
        <Strikethrough size={16} />
      </button>

      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onMouseDown={(e) => onApplyHeading(e)}
        title={t(language, 'notesHeading')}
        aria-label={t(language, 'notesHeading')}
      >
        <Heading size={16} />
      </button>

      <div
        style={{ width: '1px', background: 'var(--glass-border)', margin: '0 4px', height: '18px' }}
      />

      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          background: activeFormats.insertUnorderedList ? 'var(--accent)' : 'transparent',
          color: activeFormats.insertUnorderedList ? '#000' : 'var(--text-main)',
          border: activeFormats.insertUnorderedList
            ? '1px solid var(--accent)'
            : '1px solid var(--glass-border)',
        }}
        onMouseDown={(e) => onApplyFormat(e, 'insertUnorderedList')}
        title={t(language, 'notesList')}
        aria-label={t(language, 'notesList')}
      >
        <List size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          background: activeFormats.insertOrderedList ? 'var(--accent)' : 'transparent',
          color: activeFormats.insertOrderedList ? '#000' : 'var(--text-main)',
          border: activeFormats.insertOrderedList
            ? '1px solid var(--accent)'
            : '1px solid var(--glass-border)',
        }}
        onMouseDown={(e) => onApplyFormat(e, 'insertOrderedList')}
        title={t(language, 'notesOrderedList')}
        aria-label={t(language, 'notesOrderedList')}
      >
        <ListOrdered size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onInsertCheckbox}
        title={t(language, 'notesCheckbox')}
        aria-label={t(language, 'notesCheckbox')}
      >
        <CheckSquare size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onMouseDown={(e) => onInsertCode(e)}
        title={t(language, 'notesCode')}
        aria-label={t(language, 'notesCode')}
      >
        <Code size={16} />
      </button>

      <div
        style={{ width: '1px', background: 'var(--glass-border)', margin: '0 4px', height: '18px' }}
      />

      <div style={{ position: 'relative' }}>
        <button
          type="button"
          className="action-btn"
          style={{
            padding: '4px 8px',
            border: showColorPicker
              ? '1px solid var(--accent)'
              : '1px solid var(--glass-border)',
            background: showColorPicker ? 'rgba(255,255,255,0.05)' : 'transparent',
          }}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleColorPicker}
          title={t(language, 'notesHighlight')}
          aria-label={t(language, 'notesHighlight')}
        >
          <Highlighter size={16} />
        </button>

        {showColorPicker && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              marginTop: '8px',
              zIndex: 100,
              background: 'var(--bg-card)',
              border: '1px solid var(--glass-border)',
              borderRadius: '8px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
              backdropFilter: 'blur(10px)',
            }}
          >
            <div style={{ display: 'flex', gap: '5px' }}>
              {recentColors.map((color, i) => (
                <button
                  key={`${color}-${i}`}
                  type="button"
                  onMouseDown={(e) => onApplyHighlight(e, color, true)}
                  style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '4px',
                    background: color,
                    border: '1px solid rgba(255,255,255,0.2)',
                    cursor: 'pointer',
                  }}
                  title={color}
                  aria-label={color}
                />
              ))}
              <button
                type="button"
                onMouseDown={(e) => onApplyHighlight(e, 'transparent', true)}
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '4px',
                  background: 'transparent',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-muted)',
                }}
                title={t(language, 'notesRemoveHighlight')}
                aria-label={t(language, 'notesRemoveHighlight')}
              >
                <Eraser size={14} />
              </button>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                marginTop: '5px',
              }}
            >
              <input
                ref={colorInputRef}
                type="color"
                onChange={(e) => onApplyHighlight(e, e.target.value, false)}
                onBlur={onCloseColorPicker}
                title={t(language, 'notesCustomColor')}
                aria-label={t(language, 'notesCustomColor')}
                style={{
                  width: '24px',
                  height: '24px',
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                }}
              />
              <span style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>
                {t(language, 'notesCustomColor')}
              </span>
            </div>
          </div>
        )}
      </div>

      <div
        style={{ width: '1px', background: 'var(--glass-border)', margin: '0 4px', height: '18px' }}
      />

      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onClick={onImportNotes}
        title={t(language, 'import')}
        aria-label={t(language, 'import')}
      >
        <Download size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onClick={onExportNotes}
        title={t(language, 'export')}
        aria-label={t(language, 'export')}
      >
        <Upload size={16} />
      </button>
      <button
        type="button"
        className="action-btn"
        style={{
          padding: '4px 8px',
          border: '1px solid var(--glass-border)',
          background: 'transparent',
        }}
        onClick={onExportMarkdown}
        title={t(language, 'notesExportMd')}
        aria-label={t(language, 'notesExportMd')}
      >
        <FileText size={16} />
      </button>
    </div>
  );
}
