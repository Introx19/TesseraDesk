import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Code, Copy, Pencil, Trash2, X } from 'lucide-react';
import { t, type Lang } from '../../../i18n/texts';
import type { Snippet } from './devtoolsHelpers';

interface SnippetsTabProps {
  language: Lang;
  snippets: Snippet[];
  saveSnippets: (data: Snippet[]) => void;
  newSnippetTitle: string;
  setNewSnippetTitle: (val: string) => void;
  newSnippetContent: string;
  setNewSnippetContent: (val: string) => void;
  expandedSnippets: Record<string, boolean>;
  setExpandedSnippets: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  copiedKey: string;
  onCopy: (text: string, key?: string) => void;
}

export default function SnippetsTab({
  language,
  snippets,
  saveSnippets,
  newSnippetTitle,
  setNewSnippetTitle,
  newSnippetContent,
  setNewSnippetContent,
  expandedSnippets,
  setExpandedSnippets,
  copiedKey,
  onCopy,
}: SnippetsTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

  const createSnippetId = (): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  };

  const handleStartEdit = (snip: Snippet) => {
    setEditingId(snip.id);
    setEditTitle(snip.title);
    setEditContent(snip.content);
    setExpandedSnippets((prev) => ({ ...prev, [snip.id]: true }));
  };

  const handleSaveEdit = (id: string) => {
    const trimmedTitle = editTitle.trim();
    const trimmedContent = editContent.trim();
    if (!trimmedTitle || !trimmedContent) return;
    saveSnippets(
      snippets.map((s) => (s.id === id ? { ...s, title: trimmedTitle, content: trimmedContent } : s)),
    );
    setEditingId(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', height: '100%' }}>
      <div style={{ display: 'flex', gap: '10px' }}>
        <input
          className="task-input"
          placeholder={t(language, 'devTools_snippetTitle')}
          value={newSnippetTitle}
          onChange={(e) => setNewSnippetTitle(e.target.value)}
          style={{ flex: 1 }}
        />
        <button
          className="btn"
          onClick={() => {
            const trimmedTitle = newSnippetTitle.trim();
            const trimmedContent = newSnippetContent.trim();
            if (trimmedTitle && trimmedContent) {
              saveSnippets([
                ...snippets,
                { id: createSnippetId(), title: trimmedTitle, content: trimmedContent },
              ]);
              setNewSnippetTitle('');
              setNewSnippetContent('');
            }
          }}
        >
          {t(language, 'devTools_snippetAdd')}
        </button>
      </div>
      <textarea
        className="task-input"
        placeholder={t(language, 'devTools_snippetContent')}
        value={newSnippetContent}
        onChange={(e) => setNewSnippetContent(e.target.value)}
        style={{ minHeight: '80px', resize: 'vertical', fontFamily: 'monospace' }}
      />

      <div style={{ borderTop: '1px solid var(--glass-border)', margin: '10px 0' }}></div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          overflowY: 'auto',
          flex: 1,
          minHeight: 0,
        }}
      >
        {snippets.length === 0 && (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px' }}>
            {t(language, 'dtNoSnippets')}
          </div>
        )}
        {snippets.map((snip) => {
          const isExpanded = expandedSnippets[snip.id] === true;
          const isEditing = editingId === snip.id;
          return (
            <div
              key={snip.id}
              style={{
                flexShrink: 0,
                background: 'var(--bg-card)',
                borderRadius: '8px',
                border: '1px solid var(--glass-border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  padding: '10px 15px',
                  background: 'rgba(0,0,0,0.2)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  borderBottom: isExpanded || isEditing ? '1px solid var(--glass-border)' : 'none',
                }}
              >
                {isEditing ? (
                  <input
                    className="task-input"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    style={{ flex: 1, padding: '4px 8px' }}
                  />
                ) : (
                  <strong
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flex: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Code size={16} color="var(--accent)" /> {snip.title}
                  </strong>
                )}
                <div style={{ display: 'flex', gap: '5px' }}>
                  {isEditing ? (
                    <>
                      <button
                        className="icon-btn"
                        onClick={() => handleSaveEdit(snip.id)}
                        title={t(language, 'save')}
                        aria-label={t(language, 'save')}
                        style={{ color: 'var(--accent)' }}
                      >
                        <Check size={16} />
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => setEditingId(null)}
                        title={t(language, 'cancel')}
                        aria-label={t(language, 'cancel')}
                      >
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="icon-btn"
                        onClick={() => onCopy(snip.content, snip.id)}
                        title={t(language, 'copy')}
                        aria-label={t(language, 'copy')}
                      >
                        {copiedKey === snip.id ? <Check size={16} color="var(--accent)" /> : <Copy size={16} />}
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => handleStartEdit(snip)}
                        title={t(language, 'editTask')}
                        aria-label={t(language, 'editTask')}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() =>
                          setExpandedSnippets((prev) => ({
                            ...prev,
                            [snip.id]: !isExpanded,
                          }))
                        }
                        title={t(language, 'dtToggleSnippet')}
                        aria-label={t(language, 'dtToggleSnippet')}
                      >
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => {
                          saveSnippets(snippets.filter((s) => s.id !== snip.id));
                          setExpandedSnippets((prev) => {
                            if (!(snip.id in prev)) return prev;
                            const next = { ...prev };
                            delete next[snip.id];
                            return next;
                          });
                        }}
                        title={t(language, 'dlcDeleteTitle')}
                        aria-label={t(language, 'dlcDeleteTitle')}
                        style={{ color: '#ff5252' }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
              {isEditing ? (
                <div style={{ padding: '12px' }}>
                  <textarea
                    className="task-input"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    style={{ width: '100%', minHeight: '100px', resize: 'vertical', fontFamily: 'monospace' }}
                  />
                </div>
              ) : (
                isExpanded && (
                  <div
                    className="selectable"
                    style={{
                      padding: '15px',
                      fontFamily: 'monospace',
                      fontSize: '0.9em',
                      whiteSpace: 'pre-wrap',
                      maxHeight: '150px',
                      overflowY: 'auto',
                    }}
                  >
                    {snip.content}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
