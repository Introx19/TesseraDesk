import { Plus, Search, Trash2 } from 'lucide-react';
import { t, type Lang } from '../../i18n/texts';
import type { NoteItem } from './notesUtils';

interface NotesSidebarProps {
  language: Lang;
  notes: NoteItem[];
  filteredNotes: NoteItem[];
  activeNoteId: string;
  activeNote: NoteItem | undefined;
  noteHTML: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNewNote: () => void;
  onSelectNote: (targetId: string) => void;
  onTitleChange: (newTitle: string) => void;
  onDeleteNote: () => void;
}

export default function NotesSidebar({
  language,
  notes,
  filteredNotes,
  activeNoteId,
  activeNote,
  noteHTML,
  searchQuery,
  onSearchChange,
  onNewNote,
  onSelectNote,
  onTitleChange,
  onDeleteNote,
}: NotesSidebarProps) {
  const isDeleteDisabled = notes.length <= 1 && !activeNote?.title.trim() && !noteHTML.trim();

  return (
    <div
      className="notes-switcher-bar"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        marginBottom: '10px',
        padding: '6px 8px',
        background: 'rgba(0,0,0,0.12)',
        borderRadius: '8px',
        border: '1px solid var(--glass-border)',
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        {/* New Note Button */}
        <button
          type="button"
          className="action-btn"
          onClick={onNewNote}
          title={t(language, 'notesNewNote')}
          aria-label={t(language, 'notesNewNote')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 10px',
            border: '1px solid var(--glass-border)',
            background: 'transparent',
            fontSize: '0.85em',
          }}
        >
          <Plus size={15} />
          <span>{t(language, 'notesNewNote')}</span>
        </button>

        {/* Search Notes Input */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            flex: '1 1 140px',
            minWidth: '120px',
          }}
        >
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: '8px',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder={t(language, 'notesSearchPlaceholder')}
            aria-label={t(language, 'notesSearchPlaceholder')}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            style={{
              width: '100%',
              padding: '4px 8px 4px 28px',
              fontSize: '0.85em',
              borderRadius: '6px',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              outline: 'none',
            }}
          />
        </div>

        {/* Active Note Title Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flex: '2 1 180px',
          }}
        >
          <input
            type="text"
            placeholder={t(language, 'notesUntitled')}
            aria-label={t(language, 'notesUntitled')}
            value={activeNote?.title || ''}
            onChange={(e) => onTitleChange(e.target.value)}
            style={{
              flex: 1,
              padding: '4px 8px',
              fontWeight: 600,
              fontSize: '0.85em',
              borderRadius: '6px',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              outline: 'none',
            }}
          />

          {/* Delete Note Button */}
          <button
            type="button"
            className="action-btn"
            onClick={onDeleteNote}
            disabled={isDeleteDisabled}
            title={t(language, 'notesDeleteNoteConfirm')}
            aria-label={t(language, 'notesDeleteNoteConfirm')}
            style={{
              padding: '4px 8px',
              color: isDeleteDisabled ? 'var(--text-muted)' : 'var(--status-danger)',
              border: '1px solid var(--glass-border)',
              background: 'transparent',
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {/* Notes Tabs / Pills row */}
      {notes.length > 1 && (
        <div
          style={{
            display: 'flex',
            gap: '6px',
            overflowX: 'auto',
            paddingTop: '2px',
            paddingBottom: '2px',
          }}
          className="custom-scrollbar"
        >
          {filteredNotes.map((note) => {
            const isCurrent = note.id === activeNoteId;
            const displayTitle = note.title.trim() || t(language, 'notesUntitled');
            return (
              <button
                key={note.id}
                type="button"
                className="action-btn"
                onClick={() => onSelectNote(note.id)}
                style={{
                  padding: '2px 10px',
                  fontSize: '0.8em',
                  whiteSpace: 'nowrap',
                  borderRadius: '12px',
                  border: isCurrent
                    ? '1px solid var(--accent)'
                    : '1px solid var(--glass-border)',
                  background: isCurrent ? 'var(--accent)' : 'transparent',
                  color: isCurrent ? '#000' : 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                {displayTitle}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
