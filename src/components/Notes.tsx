/* eslint-disable react-refresh/only-export-components */
import InfoButton from './InfoButton';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Trash2, Image as ImageIcon } from 'lucide-react';
import { useWindowSize } from '../hooks/useWindowSize';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { useModal } from '../contexts/ModalContext';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import NotesSidebar from './notes/NotesSidebar';
import NotesToolbar from './notes/NotesToolbar';
import NotesImportModal from './notes/NotesImportModal';
import {
  NOTES_LIST_KEY,
  NOTE_HTML_KEY,
  LEGACY_NOTE_KEY,
  RECENT_COLORS_KEY,
  SAVE_DEBOUNCE_MS,
  MAX_IMAGE_BASE64_LENGTH,
  type NoteItem,
  type PendingImport,
  type ActiveFormats,
  generateNoteId,
  getPlainText,
  getWordCount,
  getCharCount,
  htmlToMarkdown,
  loadInitialRecentColors,
  loadInitialNotes,
  compressImage,
} from './notes/notesUtils';

export {
  NOTES_LIST_KEY,
  NOTE_HTML_KEY,
  LEGACY_NOTE_KEY,
  type NoteItem,
  generateNoteId,
  getPlainText,
  getWordCount,
  getCharCount,
  htmlToMarkdown,
};

export default function Notes() {
  const { isXs, isSm } = useWindowSize();
  const { language } = useSettings();
  const modal = useModal();
  const editorRef = useRef<HTMLDivElement>(null);

  const [activeFormats, setActiveFormats] = useState<ActiveFormats>({
    bold: false,
    italic: false,
    strikeThrough: false,
    insertUnorderedList: false,
    insertOrderedList: false,
  });

  const [recentColors, setRecentColors] = useState<string[]>(loadInitialRecentColors);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const colorInputRef = useRef<HTMLInputElement>(null);

  // Initialize multiple notes list with migration from single-note storage
  const [notes, setNotes] = useState<NoteItem[]>(loadInitialNotes);
  const [activeNoteId, setActiveNoteId] = useState<string>(() => notes[0]?.id || 'initial-note');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [isToolsCollapsed, setIsToolsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tesseradesk-notes-tools-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleToolsCollapsed = useCallback(() => {
    setIsToolsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tesseradesk-notes-tools-collapsed', String(next));
      } catch {
        /* ignore storage error */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!pendingImport) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingImport(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingImport]);

  const activeNote = useMemo(() => {
    return notes.find((n) => n.id === activeNoteId) ?? notes[0];
  }, [notes, activeNoteId]);

  const [noteHTML, setNoteHTML] = useState(() => activeNote?.html ?? '');

  const notesRef = useRef(notes);
  const activeNoteIdRef = useRef(activeNoteId);
  useEffect(() => {
    notesRef.current = notes;
    activeNoteIdRef.current = activeNoteId;
  }, [notes, activeNoteId]);

  const initialLoadRef = useRef(false);
  const initialHtmlRef = useRef(noteHTML);

  const lastSavedHtmlRef = useRef(noteHTML);
  const latestHtmlRef = useRef(noteHTML);
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quotaWarnedRef = useRef(false);
  const lastSavedColorsRef = useRef(JSON.stringify(recentColors));
  const modalRef = useRef(modal);
  const languageRef = useRef(language);

  useEffect(() => {
    modalRef.current = modal;
    languageRef.current = language;
  }, [modal, language]);

  const persistNote = useCallback((html: string, updatedNotes?: NoteItem[]) => {
    try {
      const notesToSave =
        updatedNotes ??
        notesRef.current.map((n) =>
          n.id === activeNoteIdRef.current ? { ...n, html, updatedAt: Date.now() } : n
        );
      localStorage.setItem(NOTE_HTML_KEY, html);
      localStorage.setItem(NOTES_LIST_KEY, JSON.stringify(notesToSave));
      lastSavedHtmlRef.current = html;
      quotaWarnedRef.current = false;
    } catch (err) {
      console.error('Failed to save note to localStorage', err);
      if (!quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        void modalRef.current.confirm({
          message: t(languageRef.current as Lang, 'notesQuotaExceeded'),
          hideCancel: true,
        });
      }
    }
  }, []);

  useEffect(() => {
    if (editorRef.current && !initialLoadRef.current) {
      editorRef.current.innerHTML = sanitizeHtml(initialHtmlRef.current);
      initialLoadRef.current = true;
    }
  }, []);

  // Debounced save on editor content change
  useEffect(() => {
    latestHtmlRef.current = noteHTML;
    if (noteHTML === lastSavedHtmlRef.current) {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingSaveRef.current = false;
      return;
    }

    pendingSaveRef.current = true;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      pendingSaveRef.current = false;
      const updatedNotes = notesRef.current.map((n) =>
        n.id === activeNoteIdRef.current ? { ...n, html: latestHtmlRef.current, updatedAt: Date.now() } : n
      );
      notesRef.current = updatedNotes;
      setNotes(updatedNotes);
      persistNote(latestHtmlRef.current, updatedNotes);
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [noteHTML, persistNote]);

  // Flush pending save on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        const updatedNotes = notesRef.current.map((n) =>
          n.id === activeNoteIdRef.current ? { ...n, html: latestHtmlRef.current, updatedAt: Date.now() } : n
        );
        persistNote(latestHtmlRef.current, updatedNotes);
      }
    };
  }, [persistNote]);

  useEffect(() => {
    if (recentColors.length === 0) return;
    const serialized = JSON.stringify(recentColors);
    if (serialized === lastSavedColorsRef.current) return;
    try {
      localStorage.setItem(RECENT_COLORS_KEY, serialized);
      lastSavedColorsRef.current = serialized;
    } catch (err) {
      console.error('Failed to save recent colors', err);
    }
  }, [recentColors]);

  useEffect(() => {
    const handleSelectionChange = () => {
      if (document.activeElement === editorRef.current && typeof document.queryCommandState === 'function') {
        setActiveFormats({
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          strikeThrough: document.queryCommandState('strikeThrough'),
          insertUnorderedList: document.queryCommandState('insertUnorderedList'),
          insertOrderedList: document.queryCommandState('insertOrderedList'),
        });
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== null && e.key !== NOTES_LIST_KEY) return;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingSaveRef.current = false;
      const syncedNotes = loadInitialNotes();
      notesRef.current = syncedNotes;
      setNotes(syncedNotes);
      const currentActive =
        syncedNotes.find((n) => n.id === activeNoteIdRef.current) ?? syncedNotes[0];
      if (currentActive) {
        activeNoteIdRef.current = currentActive.id;
        setActiveNoteId(currentActive.id);
        setNoteHTML(currentActive.html);
        latestHtmlRef.current = currentActive.html;
        lastSavedHtmlRef.current = currentActive.html;
        if (editorRef.current) {
          editorRef.current.innerHTML = sanitizeHtml(currentActive.html);
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    setNoteHTML(e.currentTarget.innerHTML);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lowerKey = e.key.toLowerCase();
      let command: string | null = null;
      let value: string | undefined;

      if ((e.code === 'KeyB' || lowerKey === 'b') && !e.shiftKey) {
        command = 'bold';
      } else if ((e.code === 'KeyI' || lowerKey === 'i') && !e.shiftKey) {
        command = 'italic';
      } else if ((e.code === 'KeyS' || e.code === 'KeyX' || lowerKey === 's' || lowerKey === 'x') && e.shiftKey) {
        command = 'strikeThrough';
      } else if ((e.code === 'KeyH' || lowerKey === 'h') && e.shiftKey) {
        command = 'formatBlock';
        value = '<h2>';
      }

      if (command) {
        e.preventDefault();
        if (typeof document.execCommand === 'function') {
          document.execCommand(command, false, value);
        }
        if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
        if (command !== 'formatBlock' && typeof document.queryCommandState === 'function') {
          setActiveFormats((prev) => ({ ...prev, [command]: document.queryCommandState(command) }));
        }
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      let inserted = false;
      if (typeof document.execCommand === 'function') {
        inserted = document.execCommand('insertText', false, '  ');
      }
      if (!inserted) {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
          const range = sel.getRangeAt(0);
          range.deleteContents();
          const textNode = document.createTextNode('  ');
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.setEndAfter(textNode);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
      if (editorRef.current) {
        setNoteHTML(editorRef.current.innerHTML);
      }
    }
  };

  const clearNote = async () => {
    if (await modal.confirm(t(language as Lang, 'clearNoteConfirm'))) {
      setNoteHTML('');
      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }
      const updatedNotes = notesRef.current.map((n) =>
        n.id === activeNoteIdRef.current ? { ...n, html: '', updatedAt: Date.now() } : n
      );
      notesRef.current = updatedNotes;
      setNotes(updatedNotes);
      persistNote('', updatedNotes);
    }
  };

  const handleNewNote = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const currentHtml = editorRef.current ? editorRef.current.innerHTML : latestHtmlRef.current;
    const flushedNotes = notesRef.current.map((n) =>
      n.id === activeNoteIdRef.current ? { ...n, html: currentHtml, updatedAt: Date.now() } : n
    );
    pendingSaveRef.current = false;

    const newNote: NoteItem = {
      id: generateNoteId(),
      title: '',
      html: '',
      updatedAt: Date.now(),
    };
    const updatedNotes = [newNote, ...flushedNotes];

    notesRef.current = updatedNotes;
    setNotes(updatedNotes);
    setActiveNoteId(newNote.id);
    activeNoteIdRef.current = newNote.id;

    setNoteHTML('');
    latestHtmlRef.current = '';
    lastSavedHtmlRef.current = '';

    if (editorRef.current) {
      editorRef.current.innerHTML = '';
      editorRef.current.focus();
    }

    persistNote('', updatedNotes);
  };

  const handleSelectNote = (targetId: string) => {
    if (targetId === activeNoteId) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const currentHtml = editorRef.current ? editorRef.current.innerHTML : latestHtmlRef.current;
    const flushedNotes = notesRef.current.map((n) =>
      n.id === activeNoteIdRef.current ? { ...n, html: currentHtml, updatedAt: Date.now() } : n
    );
    pendingSaveRef.current = false;

    const targetNote = flushedNotes.find((n) => n.id === targetId);
    if (!targetNote) return;

    notesRef.current = flushedNotes;
    setNotes(flushedNotes);
    setActiveNoteId(targetId);
    activeNoteIdRef.current = targetId;

    setNoteHTML(targetNote.html);
    latestHtmlRef.current = targetNote.html;
    lastSavedHtmlRef.current = targetNote.html;

    if (editorRef.current) {
      editorRef.current.innerHTML = sanitizeHtml(targetNote.html);
    }

    persistNote(targetNote.html, flushedNotes);
  };

  const handleTitleChange = (newTitle: string) => {
    const currentHtml = editorRef.current ? editorRef.current.innerHTML : latestHtmlRef.current;
    const updatedNotes = notesRef.current.map((n) =>
      n.id === activeNoteIdRef.current ? { ...n, title: newTitle, html: currentHtml, updatedAt: Date.now() } : n
    );
    notesRef.current = updatedNotes;
    setNotes(updatedNotes);
    persistNote(currentHtml, updatedNotes);
  };

  const handleDeleteNote = async () => {
    const confirmed = await modal.confirm(t(language as Lang, 'notesDeleteNoteConfirm'));
    if (!confirmed) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = false;

    if (notesRef.current.length <= 1) {
      const freshNote: NoteItem = {
        id: generateNoteId(),
        title: '',
        html: '',
        updatedAt: Date.now(),
      };
      notesRef.current = [freshNote];
      setNotes([freshNote]);
      setActiveNoteId(freshNote.id);
      activeNoteIdRef.current = freshNote.id;

      setNoteHTML('');
      latestHtmlRef.current = '';
      lastSavedHtmlRef.current = '';

      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }

      persistNote('', [freshNote]);
    } else {
      const remaining = notesRef.current.filter((n) => n.id !== activeNoteIdRef.current);
      const nextActive = remaining[0];

      notesRef.current = remaining;
      setNotes(remaining);
      setActiveNoteId(nextActive.id);
      activeNoteIdRef.current = nextActive.id;

      setNoteHTML(nextActive.html);
      latestHtmlRef.current = nextActive.html;
      lastSavedHtmlRef.current = nextActive.html;

      if (editorRef.current) {
        editorRef.current.innerHTML = sanitizeHtml(nextActive.html);
      }

      persistNote(nextActive.html, remaining);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      const titleMatch = n.title.toLowerCase().includes(q);
      const text = getPlainText(n.html).toLowerCase();
      const contentMatch = text.includes(q);
      return titleMatch || contentMatch;
    });
  }, [notes, searchQuery]);

  const applyFormat = (e: React.MouseEvent, command: string, value: string = '') => {
    e.preventDefault();
    if (typeof document.execCommand === 'function') {
      document.execCommand(command, false, value);
    }
    if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
    if (
      command !== 'hiliteColor' &&
      command !== 'formatBlock' &&
      typeof document.queryCommandState === 'function'
    ) {
      setActiveFormats((prev) => ({ ...prev, [command]: document.queryCommandState(command) }));
    }
  };

  const applyHeading = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof document.execCommand === 'function') {
      document.execCommand('formatBlock', false, '<h2>');
    }
    if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
  };

  const insertCode = (e: React.MouseEvent) => {
    e.preventDefault();
    const sel = window.getSelection();
    const selectedText = sel ? sel.toString() : '';
    if (selectedText) {
      const escaped = selectedText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      if (selectedText.includes('\n')) {
        if (typeof document.execCommand === 'function') {
          document.execCommand('insertHTML', false, `<pre><code>${escaped}</code></pre>`);
        }
      } else {
        if (typeof document.execCommand === 'function') {
          document.execCommand('insertHTML', false, `<code>${escaped}</code>`);
        }
      }
    } else {
      if (typeof document.execCommand === 'function') {
        document.execCommand('insertHTML', false, '<code>&nbsp;</code>');
      }
    }
    editorRef.current?.focus();
    if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
  };

  const applyHighlight = (
    e: React.MouseEvent | React.ChangeEvent<HTMLInputElement>,
    color: string,
    closePicker: boolean = false
  ) => {
    e.preventDefault();
    if (typeof document.execCommand === 'function') {
      if (color === 'transparent') {
        document.execCommand('hiliteColor', false, 'transparent');
        document.execCommand('removeFormat', false);
      } else {
        document.execCommand('hiliteColor', false, color);
        document.execCommand('foreColor', false, '#000000');
      }
    }

    if (editorRef.current) {
      setNoteHTML(editorRef.current.innerHTML);
    }

    if (color !== 'transparent') {
      setRecentColors((prev) => {
        const filtered = prev.filter((c) => c !== color);
        return [color, ...filtered].slice(0, 5);
      });
    }
    if (closePicker) setShowColorPicker(false);
  };

  const exportNotes = () => {
    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>${noteHTML}</body></html>`;
    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TesseraDesk_Notes_${new Date().toISOString().split('T')[0]}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportMarkdown = () => {
    const md = htmlToMarkdown(noteHTML);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const titleSlug = (activeNote?.title?.trim() || 'Notes').replace(
      /[^a-zA-Z0-9_\u0400-\u04FF-]/g,
      '_'
    );
    a.download = `${titleSlug}_${new Date().toISOString().split('T')[0]}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importNotes = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.html,.txt,.md';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (loadEvent) => {
          const rawContent =
            typeof loadEvent.target?.result === 'string' ? loadEvent.target.result : '';
          const isPlainOrMd = /\.(txt|md)$/i.test(file.name);
          const cleanContent =
            isPlainOrMd && !/<[a-z][\s\S]*>/i.test(rawContent)
              ? rawContent
                  .replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/\r\n|\r|\n/g, '<br>')
              : sanitizeHtml(rawContent);
          const inferredTitle = file.name.replace(/\.(html|txt|md)$/i, '').trim();
          setPendingImport({
            fileName: file.name,
            title: inferredTitle,
            html: cleanContent,
          });
        };
        reader.onerror = () => {
          console.error('Failed to read imported note file', reader.error);
        };
        reader.readAsText(file);
      }
    };
    input.click();
  };

  const applyImportReplace = () => {
    if (!pendingImport) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = false;

    const cleanContent = pendingImport.html;
    setNoteHTML(cleanContent);
    latestHtmlRef.current = cleanContent;
    lastSavedHtmlRef.current = cleanContent;
    if (editorRef.current) editorRef.current.innerHTML = cleanContent;
    const updatedNotes = notesRef.current.map((n) =>
      n.id === activeNoteIdRef.current
        ? { ...n, html: cleanContent, updatedAt: Date.now() }
        : n
    );
    notesRef.current = updatedNotes;
    setNotes(updatedNotes);
    persistNote(cleanContent, updatedNotes);
    setPendingImport(null);
  };

  const applyImportNewTab = () => {
    if (!pendingImport) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const currentHtml = editorRef.current ? editorRef.current.innerHTML : latestHtmlRef.current;
    const flushedNotes = notesRef.current.map((n) =>
      n.id === activeNoteIdRef.current ? { ...n, html: currentHtml, updatedAt: Date.now() } : n
    );
    pendingSaveRef.current = false;

    const newId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newNote: NoteItem = {
      id: newId,
      title: pendingImport.title,
      html: pendingImport.html,
      updatedAt: Date.now(),
    };
    const updatedNotes = [newNote, ...flushedNotes];
    notesRef.current = updatedNotes;
    setNotes(updatedNotes);
    setActiveNoteId(newId);
    activeNoteIdRef.current = newId;
    setNoteHTML(pendingImport.html);
    latestHtmlRef.current = pendingImport.html;
    lastSavedHtmlRef.current = pendingImport.html;
    if (editorRef.current) editorRef.current.innerHTML = pendingImport.html;
    persistNote(pendingImport.html, updatedNotes);
    setPendingImport(null);
  };

  const insertCheckbox = () => {
    const html = `<input type="checkbox" style="margin-right: 8px; cursor: pointer;">&nbsp;`;
    if (typeof document.execCommand === 'function') {
      document.execCommand('insertHTML', false, html);
    }
    editorRef.current?.focus();
    if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
  };

  const handleEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'checkbox') {
      const checkbox = target as HTMLInputElement;
      if (checkbox.checked) {
        checkbox.setAttribute('checked', 'checked');
      } else {
        checkbox.removeAttribute('checked');
      }
      setTimeout(() => {
        if (editorRef.current) setNoteHTML(editorRef.current.innerHTML);
      }, 0);
    }
  };

  const insertCompressedImage = async (file: File) => {
    try {
      if (!file.type.startsWith('image/')) return;
      const base64 = await compressImage(file);

      if (base64.length > MAX_IMAGE_BASE64_LENGTH) {
        void modal.confirm({
          message: t(language as Lang, 'notesImageTooLarge'),
          hideCancel: true,
        });
        return;
      }

      if (editorRef.current && document.activeElement !== editorRef.current) {
        editorRef.current.focus();
      }

      if (typeof document.execCommand === 'function') {
        document.execCommand('insertImage', false, base64);
      }
      if (editorRef.current) {
        setNoteHTML(editorRef.current.innerHTML);
      }
    } catch (err) {
      console.error('Image compression failed', err);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      Array.from(e.clipboardData.files).forEach((file) => {
        void insertCompressedImage(file);
      });
      return;
    }

    const html = e.clipboardData?.getData('text/html');
    if (html) {
      e.preventDefault();
      const cleanHtml = sanitizeHtml(html);
      if (typeof document.execCommand === 'function') {
        document.execCommand('insertHTML', false, cleanHtml);
      }
      if (editorRef.current) {
        setNoteHTML(editorRef.current.innerHTML);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    editorRef.current?.focus();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      Array.from(e.dataTransfer.files).forEach((file) => {
        void insertCompressedImage(file);
      });
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const plainText = useMemo(() => getPlainText(noteHTML), [noteHTML]);
  const wordCount = useMemo(() => getWordCount(plainText), [plainText]);
  const charCount = useMemo(() => getCharCount(plainText), [plainText]);

  return (
    <div
      className="panel"
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: isXs || isSm ? '4px' : undefined,
      }}
    >
      <style>{`
        .rich-editor mark {
          background-color: #fef08a;
          color: #000000;
          padding: 0 2px;
          border-radius: 2px;
        }
        .rich-editor code {
          background: rgba(255, 255, 255, 0.1);
          padding: 2px 4px;
          border-radius: 4px;
          font-family: monospace;
          font-size: 0.9em;
        }
        .rich-editor pre {
          background: rgba(0, 0, 0, 0.3);
          padding: 8px 12px;
          border-radius: 6px;
          overflow-x: auto;
          font-family: monospace;
          font-size: 0.9em;
          margin: 8px 0;
        }
        .rich-editor pre code {
          background: transparent;
          padding: 0;
          border-radius: 0;
        }
        .rich-editor h2 {
          margin: 8px 0 4px 0;
          font-size: 1.3em;
        }
        .rich-editor ol {
          padding-left: 20px;
          margin: 4px 0;
        }
        .rich-editor ul {
          padding-left: 20px;
          margin: 4px 0;
        }
      `}</style>
      {!isXs && !isSm && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            <h2 style={{ margin: 0 }}>{t(language as Lang, 'notes')}</h2>
            <InfoButton text={t(language as Lang, 'notesShortInfo')} />
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <div
              style={{
                fontSize: '0.8em',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                marginLeft: '5px',
              }}
            >
              <ImageIcon size={14} /> {t(language as Lang, 'supportsImages')}
            </div>
            {noteHTML.trim() && (
              <button
                type="button"
                className="win-btn close"
                onClick={() => void clearNote()}
                title={t(language as Lang, 'clear')}
                aria-label={t(language as Lang, 'clear')}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      <NotesSidebar
        language={language as Lang}
        notes={notes}
        filteredNotes={filteredNotes}
        activeNoteId={activeNoteId}
        activeNote={activeNote}
        noteHTML={noteHTML}
        searchQuery={searchQuery}
        isToolsCollapsed={isToolsCollapsed}
        onToggleToolsCollapsed={toggleToolsCollapsed}
        onSearchChange={setSearchQuery}
        onNewNote={handleNewNote}
        onSelectNote={handleSelectNote}
        onTitleChange={handleTitleChange}
        onDeleteNote={() => void handleDeleteNote()}
      />

      {!isXs && !isSm && !isToolsCollapsed && (
        <NotesToolbar
          language={language as Lang}
          activeFormats={activeFormats}
          showColorPicker={showColorPicker}
          recentColors={recentColors}
          colorInputRef={colorInputRef}
          onToggleColorPicker={() => setShowColorPicker(!showColorPicker)}
          onCloseColorPicker={() => setShowColorPicker(false)}
          onApplyFormat={applyFormat}
          onApplyHeading={applyHeading}
          onInsertCheckbox={insertCheckbox}
          onInsertCode={insertCode}
          onApplyHighlight={applyHighlight}
          onImportNotes={importNotes}
          onExportNotes={exportNotes}
          onExportMarkdown={exportMarkdown}
        />
      )}

      <div
        ref={editorRef}
        className="task-input rich-editor custom-scrollbar"
        contentEditable
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onClick={handleEditorClick}
        onPaste={handlePaste}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        suppressContentEditableWarning={true}
        style={{
          flex: 1,
          padding: '15px',
          fontFamily: 'inherit',
          fontSize: '1em',
          lineHeight: '1.5',
          background: 'var(--bg-card)',
          color: 'var(--text-main)',
          border: '1px solid var(--glass-border)',
          borderRadius: '8px',
          outline: 'none',
          overflowY: 'auto',
          wordWrap: 'break-word',
        }}
        data-placeholder={t(language as Lang, 'notesPlaceholder')}
      />

      {/* Live Footer Bar with Word and Character Counts */}
      <div
        className="notes-footer-bar"
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: '12px',
          marginTop: '6px',
          padding: '2px 4px',
          fontSize: '0.8em',
          color: 'var(--text-muted)',
          userSelect: 'none',
        }}
      >
        <span>
          {wordCount} {t(language as Lang, 'notesWordCount')}
        </span>
        <span>
          {charCount} {t(language as Lang, 'notesCharCount')}
        </span>
      </div>

      {pendingImport && (
        <NotesImportModal
          language={language as Lang}
          pendingImport={pendingImport}
          onImportNewTab={applyImportNewTab}
          onImportReplace={applyImportReplace}
          onClose={() => setPendingImport(null)}
        />
      )}
    </div>
  );
}
