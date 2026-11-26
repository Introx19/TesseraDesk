// @vitest-environment jsdom
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Notes, {
  NOTES_LIST_KEY,
  NOTE_HTML_KEY,
  htmlToMarkdown,
  getWordCount,
  getCharCount,
} from '../../src/components/Notes';
import { translations } from '../../src/i18n/texts';

const h = vi.hoisted(() => ({
  language: 'en' as 'en' | 'ru',
  confirmMock: vi.fn(),
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: h.language }),
}));

vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({ confirm: h.confirmMock }),
}));

vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isXs: false, isSm: false }),
}));

const DEFAULT_COLORS = ['#fef08a', '#bbf7d0', '#fbcfe8', '#bfdbfe', '#e9d5ff'];

function getEditor(container: HTMLElement): HTMLElement {
  const editor = container.querySelector('.rich-editor');
  if (!(editor instanceof HTMLElement)) {
    throw new Error('Rich editor element not found');
  }
  return editor;
}

describe('Notes Component', () => {
  const execCommandMock = vi.fn().mockReturnValue(true);
  const queryCommandStateMock = vi.fn().mockReturnValue(false);

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    h.language = 'en';
    h.confirmMock.mockResolvedValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(document, 'queryCommandState', {
      value: queryCommandStateMock,
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('initializes default recentColors palette when storage is missing, empty, invalid JSON, or wrong shape', () => {
    const cases = [null, '', '[]', '{bad json', '"not-an-array"', '[123, null]'];

    for (const storedValue of cases) {
      localStorage.clear();
      if (storedValue !== null) {
        localStorage.setItem('tesseradesk-recent-colors', storedValue);
      }

      const { unmount } = render(<Notes />);
      fireEvent.click(screen.getByTitle(translations.en.notesHighlight));

      for (const color of DEFAULT_COLORS) {
        expect(screen.getByTitle(color)).toBeInTheDocument();
      }
      unmount();
    }
  });

  it('sanitizes stored HTML on mount and legacy plain text fallback without overwriting on mount', () => {
    localStorage.setItem(
      'tesseradesk-note-html',
      '<p>Hello <b>World</b></p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">click</a>'
    );
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    expect(editor.innerHTML).toContain('<p>Hello <b>World</b></p>');
    expect(editor.innerHTML).toContain('click');
    expect(editor.querySelector('script')).toBeNull();
    expect(editor.querySelector('img')).toBeNull();
    expect(editor.querySelector('a')).toBeNull();
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('debounces localStorage saves by 500ms and flushes pending save on unmount', () => {
    vi.useFakeTimers();
    const { container, unmount } = render(<Notes />);
    const editor = getEditor(container);

    editor.innerHTML = '<p>First</p>';
    fireEvent.input(editor);

    expect(localStorage.getItem('tesseradesk-note-html')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(localStorage.getItem('tesseradesk-note-html')).toBeNull();

    editor.innerHTML = '<p>Second</p>';
    fireEvent.input(editor);

    act(() => {
      vi.advanceTimersByTime(499);
    });
    expect(localStorage.getItem('tesseradesk-note-html')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(localStorage.getItem('tesseradesk-note-html')).toBe('<p>Second</p>');

    editor.innerHTML = '<p>Unsaved Before Unmount</p>';
    fireEvent.input(editor);
    expect(localStorage.getItem('tesseradesk-note-html')).toBe('<p>Second</p>');

    unmount();
    expect(localStorage.getItem('tesseradesk-note-html')).toBe('<p>Unsaved Before Unmount</p>');
  });

  it('shows modal warning on QuotaExceededError without spamming repeated alerts', () => {
    vi.useFakeTimers();
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {
      // Silence expected error log in quota test
    });

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    editor.innerHTML = '<p>Attempt 1</p>';
    fireEvent.input(editor);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(h.confirmMock).toHaveBeenCalledTimes(1);
    expect(h.confirmMock).toHaveBeenCalledWith({
      message: translations.en.notesQuotaExceeded,
      hideCancel: true,
    });

    editor.innerHTML = '<p>Attempt 2</p>';
    fireEvent.input(editor);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(setItemSpy).toHaveBeenCalledTimes(2);
    expect(h.confirmMock).toHaveBeenCalledTimes(1);
  });

  it('sanitizes HTML on paste and updates noteHTML', () => {
    vi.useFakeTimers();
    const { container } = render(<Notes />);
    const editor = getEditor(container);

    execCommandMock.mockImplementation((cmd: string, _ui: boolean, value?: string) => {
      if (cmd === 'insertHTML' && typeof value === 'string') {
        editor.innerHTML = value;
      }
      return true;
    });

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: {
        files: File[];
        getData: (type: string) => string;
      };
    };
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        files: [],
        getData: (type: string) =>
          type === 'text/html'
            ? '<svg onload=alert(1)></svg><b>Safe Paste</b><a href="javascript:alert(1)">Link</a>'
            : '',
      },
    });

    let notCanceled = true;
    act(() => {
      notCanceled = editor.dispatchEvent(pasteEvent);
    });
    expect(notCanceled).toBe(false);
    expect(execCommandMock).toHaveBeenCalledWith('insertHTML', false, '<b>Safe Paste</b>Link');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(localStorage.getItem('tesseradesk-note-html')).toBe('<b>Safe Paste</b>Link');
  });

  it('sanitizes HTML on file import', () => {
    let createdInput: HTMLInputElement | null = null;
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'input') {
        createdInput = el as HTMLInputElement;
        createdInput.click = vi.fn();
      }
      return el;
    });

    class MockFileReader {
      result: string | null = null;
      error: DOMException | null = null;
      onload: ((ev: ProgressEvent<FileReader>) => void) | null = null;
      onerror: (() => void) | null = null;
      readAsText() {
        this.result = '<script>evil()</script><i>Imported</i><iframe src="https://evil"></iframe>';
        if (this.onload) {
          this.onload({ target: this } as unknown as ProgressEvent<FileReader>);
        }
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    fireEvent.click(screen.getByTitle(translations.en.import));
    expect(createdInput).not.toBeNull();

    const file = new File(['dummy'], 'note.html', { type: 'text/html' });
    Object.defineProperty(createdInput as HTMLInputElement, 'files', {
      value: [file],
      configurable: true,
    });
    fireEvent.change(createdInput as HTMLInputElement);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: translations.en.notesImportReplace }));

    expect(editor.innerHTML).toBe('<i>Imported</i>');
  });

  it('creates a new note tab when choosing Create new note on file import', () => {
    let createdInput: HTMLInputElement | null = null;
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'input') {
        createdInput = el as HTMLInputElement;
        createdInput.click = vi.fn();
      }
      return el;
    });

    class MockFileReader {
      result: string | null = null;
      onload: ((ev: ProgressEvent<FileReader>) => void) | null = null;
      readAsText() {
        this.result = '<p>Fresh Tab Content</p>';
        this.onload?.({ target: this } as unknown as ProgressEvent<FileReader>);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    const { container } = render(<Notes />);
    const editor = getEditor(container);
    editor.innerHTML = '<p>Original Note</p>';

    fireEvent.click(screen.getByTitle(translations.en.import));
    const file = new File(['dummy'], 'shared-ideas.md', { type: 'text/markdown' });
    Object.defineProperty(createdInput as HTMLInputElement, 'files', {
      value: [file],
      configurable: true,
    });
    fireEvent.change(createdInput as HTMLInputElement);

    fireEvent.click(screen.getByRole('button', { name: translations.en.notesImportNewTab }));
    expect(editor.innerHTML).toBe('<p>Fresh Tab Content</p>');
    expect(screen.getByText('shared-ideas')).toBeInTheDocument();
  });

  it('preserves unsaved edits in the 400ms debounce window when importing into a new tab', () => {
    vi.useFakeTimers();
    let createdInput: HTMLInputElement | null = null;
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === 'input') {
        createdInput = el as HTMLInputElement;
        createdInput.click = vi.fn();
      }
      return el;
    });

    class MockFileReader {
      result: string | null = null;
      onload: ((ev: ProgressEvent<FileReader>) => void) | null = null;
      readAsText() {
        this.result = '<p>Imported Tab</p>';
        this.onload?.({ target: this } as unknown as ProgressEvent<FileReader>);
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    // Edit active note without waiting for the 400ms debounce timer to fire
    editor.innerHTML = '<p>Unsaved Draft Content</p>';
    fireEvent.input(editor);

    fireEvent.click(screen.getByTitle(translations.en.import));
    const file = new File(['dummy'], 'imported-note.md', { type: 'text/markdown' });
    Object.defineProperty(createdInput as HTMLInputElement, 'files', {
      value: [file],
      configurable: true,
    });
    fireEvent.change(createdInput as HTMLInputElement);

    fireEvent.click(screen.getByRole('button', { name: translations.en.notesImportNewTab }));

    // Advance timers past the debounce window to ensure no stale timer overwrites anything
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(editor.innerHTML).toBe('<p>Imported Tab</p>');
    const savedList = JSON.parse(localStorage.getItem(NOTES_LIST_KEY) || '[]');
    expect(savedList).toHaveLength(2);
    expect(savedList[0].title).toBe('imported-note');
    expect(savedList[0].html).toBe('<p>Imported Tab</p>');
    expect(savedList[1].html).toBe('<p>Unsaved Draft Content</p>');
  });

  it('applies dark foreground text color on highlight and syncs noteHTML immediately', () => {
    vi.useFakeTimers();
    const { container } = render(<Notes />);
    const editor = getEditor(container);

    execCommandMock.mockImplementation((cmd: string, _ui: boolean, value?: string) => {
      if (cmd === 'hiliteColor' && value !== 'transparent') {
        editor.innerHTML = `<span style="background-color: ${value}; color: #000000;">text</span>`;
      } else if (cmd === 'removeFormat') {
        editor.innerHTML = 'text';
      }
      return true;
    });

    fireEvent.click(screen.getByTitle(translations.en.notesHighlight));
    fireEvent.mouseDown(screen.getByTitle('#fef08a'));

    expect(execCommandMock).toHaveBeenCalledWith('hiliteColor', false, '#fef08a');
    expect(execCommandMock).toHaveBeenCalledWith('foreColor', false, '#000000');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(localStorage.getItem('tesseradesk-note-html')).toContain('color: #000000');

    fireEvent.click(screen.getByTitle(translations.en.notesHighlight));
    fireEvent.mouseDown(screen.getByTitle(translations.en.notesRemoveHighlight));
    expect(execCommandMock).toHaveBeenCalledWith('removeFormat', false);
  });

  it('uses swapped Upload/Download icons and localized titles with matching aria-labels', () => {
    render(<Notes />);

    const importBtn = screen.getByTitle(translations.en.import);
    const exportBtn = screen.getByTitle(translations.en.export);

    expect(importBtn).toHaveAttribute('aria-label', translations.en.import);
    expect(exportBtn).toHaveAttribute('aria-label', translations.en.export);
    expect(importBtn.querySelector('svg')).toHaveClass('lucide-download');
    expect(exportBtn.querySelector('svg')).toHaveClass('lucide-upload');

    const toolbarKeys = [
      'notesBold',
      'notesItalic',
      'notesStrikethrough',
      'notesList',
      'notesCheckbox',
      'notesHighlight',
    ] as const;

    for (const key of toolbarKeys) {
      const label = translations.en[key];
      const btn = screen.getByTitle(label);
      expect(btn).toHaveAttribute('aria-label', label);
    }

    fireEvent.click(screen.getByTitle(translations.en.notesHighlight));
    const removeHighlightBtn = screen.getByTitle(translations.en.notesRemoveHighlight);
    expect(removeHighlightBtn).toHaveAttribute('aria-label', translations.en.notesRemoveHighlight);
    expect(screen.getByText(translations.en.notesCustomColor)).toBeInTheDocument();

    fireEvent.click(screen.getByTitle(translations.en.infoTooltip));
    expect(screen.getByText(translations.en.notesShortInfo)).toBeInTheDocument();
  });

  it('revokes export object URL after 1000ms delay', () => {
    vi.useFakeTimers();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      // Prevent jsdom navigation warning on anchor click
    });
    const createObjectURLMock = vi.fn().mockReturnValue('blob:mock-note-url');
    const revokeObjectURLMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURLMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURLMock,
      writable: true,
      configurable: true,
    });

    render(<Notes />);
    fireEvent.click(screen.getByTitle(translations.en.export));

    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(revokeObjectURLMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-note-url');
  });

  it('sanitizes legacy tesseradesk-note fallback and renders Russian labels when language is ru', () => {
    localStorage.setItem('tesseradesk-note', '<script>x</script>Legacy <b>Note</b>');
    h.language = 'ru';

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    expect(editor.innerHTML).toBe('Legacy <b>Note</b>');
    expect(screen.getByTitle(translations.ru.notesBold)).toBeInTheDocument();
    expect(screen.getByTitle(translations.ru.import)).toBeInTheDocument();
    expect(screen.getByTitle(translations.ru.export)).toBeInTheDocument();
  });

  it('warns user via modal when dropped/compressed image exceeds 500_000 chars', async () => {
    class MockFileReader {
      result: string | null = null;
      onload: ((ev: ProgressEvent<FileReader>) => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL() {
        this.result = 'data:image/png;base64,AAAA';
        if (this.onload) {
          this.onload({ target: this } as unknown as ProgressEvent<FileReader>);
        }
      }
    }
    class MockImage {
      width = 100;
      height = 100;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        if (this.onload) this.onload();
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal('Image', MockImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      `data:image/jpeg;base64,${'A'.repeat(500_005)}`
    );

    const { container } = render(<Notes />);
    const editor = getEditor(container);
    const bigFile = new File(['img'], 'huge.png', { type: 'image/png' });

    await act(async () => {
      fireEvent.drop(editor, {
        dataTransfer: {
          files: [bigFile],
          dropEffect: 'none',
        },
      });
      await Promise.resolve();
    });

    expect(h.confirmMock).toHaveBeenCalledWith({
      message: translations.en.notesImageTooLarge,
      hideCancel: true,
    });
    expect(execCommandMock).not.toHaveBeenCalled();
  });

  it('supports creating multiple notes, editing title, switching between notes, and saving to storage', () => {
    vi.useFakeTimers();
    const { container } = render(<Notes />);
    const editor = getEditor(container);

    // Initial note: set title and content
    const titleInput = screen.getByPlaceholderText(translations.en.notesUntitled);
    fireEvent.change(titleInput, { target: { value: 'First Note' } });
    editor.innerHTML = '<p>Content of Note 1</p>';
    fireEvent.input(editor);

    act(() => {
      vi.advanceTimersByTime(500);
    });

    const listRaw1 = localStorage.getItem(NOTES_LIST_KEY);
    expect(listRaw1).not.toBeNull();
    const list1 = JSON.parse(listRaw1!);
    expect(list1).toHaveLength(1);
    expect(list1[0].title).toBe('First Note');
    expect(list1[0].html).toBe('<p>Content of Note 1</p>');
    expect(localStorage.getItem(NOTE_HTML_KEY)).toBe('<p>Content of Note 1</p>');

    // Create a new note
    fireEvent.click(screen.getByTitle(translations.en.notesNewNote));
    expect(editor.innerHTML).toBe('');
    expect(titleInput).toHaveValue('');

    // Fill second note
    fireEvent.change(titleInput, { target: { value: 'Second Note' } });
    editor.innerHTML = '<p>Content of Note 2</p>';
    fireEvent.input(editor);

    act(() => {
      vi.advanceTimersByTime(500);
    });

    const listRaw2 = localStorage.getItem(NOTES_LIST_KEY);
    const list2 = JSON.parse(listRaw2!);
    expect(list2).toHaveLength(2);
    expect(localStorage.getItem(NOTE_HTML_KEY)).toBe('<p>Content of Note 2</p>');

    // Switch back to "First Note" using tab button
    fireEvent.click(screen.getByRole('button', { name: 'First Note' }));
    expect(editor.innerHTML).toBe('<p>Content of Note 1</p>');
    expect(titleInput).toHaveValue('First Note');
    expect(localStorage.getItem(NOTE_HTML_KEY)).toBe('<p>Content of Note 1</p>');

    // Switch back to "Second Note"
    fireEvent.click(screen.getByRole('button', { name: 'Second Note' }));
    expect(editor.innerHTML).toBe('<p>Content of Note 2</p>');
    expect(titleInput).toHaveValue('Second Note');
    expect(localStorage.getItem(NOTE_HTML_KEY)).toBe('<p>Content of Note 2</p>');
  });

  it('filters notes list when searching by title or content', () => {
    const mockNotes = [
      { id: 'n1', title: 'Work Project', html: '<p>Meeting notes</p>', updatedAt: 1 },
      { id: 'n2', title: 'Shopping', html: '<p>Buy milk and eggs</p>', updatedAt: 2 },
      { id: 'n3', title: 'Travel', html: '<p>Flight to Tokyo</p>', updatedAt: 3 },
    ];
    localStorage.setItem(NOTES_LIST_KEY, JSON.stringify(mockNotes));

    render(<Notes />);

    const searchInput = screen.getByPlaceholderText(translations.en.notesSearchPlaceholder);

    // All 3 tabs initially rendered
    expect(screen.getByRole('button', { name: 'Work Project' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shopping' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Travel' })).toBeInTheDocument();

    // Search by title match
    fireEvent.change(searchInput, { target: { value: 'Travel' } });
    expect(screen.queryByRole('button', { name: 'Work Project' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Shopping' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Travel' })).toBeInTheDocument();

    // Search by content match
    fireEvent.change(searchInput, { target: { value: 'milk' } });
    expect(screen.queryByRole('button', { name: 'Work Project' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Shopping' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Travel' })).toBeNull();

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Work Project' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Shopping' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Travel' })).toBeInTheDocument();
  });

  it('deletes notes with confirmation and recreates a blank note if deleting the last note', async () => {
    const mockNotes = [
      { id: 'n1', title: 'Note 1', html: '<p>Content 1</p>', updatedAt: 1 },
      { id: 'n2', title: 'Note 2', html: '<p>Content 2</p>', updatedAt: 2 },
    ];
    localStorage.setItem(NOTES_LIST_KEY, JSON.stringify(mockNotes));

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    // Initial active note is n1
    expect(editor.innerHTML).toBe('<p>Content 1</p>');

    // Delete n1
    const deleteBtn = screen.getByTitle(translations.en.notesDeleteNoteConfirm);
    await act(async () => {
      fireEvent.click(deleteBtn);
    });

    expect(h.confirmMock).toHaveBeenCalledWith(translations.en.notesDeleteNoteConfirm);

    // Remaining note n2 is now active
    const listRaw = localStorage.getItem(NOTES_LIST_KEY);
    const list = JSON.parse(listRaw!);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('n2');
    expect(editor.innerHTML).toBe('<p>Content 2</p>');

    // Delete the last remaining note
    await act(async () => {
      fireEvent.click(deleteBtn);
    });

    // Recreates a fresh empty note
    const listRawAfterLast = localStorage.getItem(NOTES_LIST_KEY);
    const listAfterLast = JSON.parse(listRawAfterLast!);
    expect(listAfterLast).toHaveLength(1);
    expect(listAfterLast[0].title).toBe('');
    expect(listAfterLast[0].html).toBe('');
    expect(editor.innerHTML).toBe('');
  });

  it('migrates from tesseradesk-note-html seamlessly when tesseradesk-notes-list does not exist', () => {
    localStorage.setItem('tesseradesk-note-html', '<p>Existing user note</p>');

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    expect(editor.innerHTML).toBe('<p>Existing user note</p>');
    expect(screen.getByPlaceholderText(translations.en.notesUntitled)).toHaveValue('');
  });

  it('handles Tab key indentation inside editor without moving focus', () => {
    const { container } = render(<Notes />);
    const editor = getEditor(container);

    let defaultPrevented = false;
    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(tabEvent, 'preventDefault', {
      value: () => {
        defaultPrevented = true;
      },
    });

    act(() => {
      editor.dispatchEvent(tabEvent);
    });

    expect(defaultPrevented).toBe(true);
    expect(execCommandMock).toHaveBeenCalledWith('insertText', false, '  ');
  });

  it('triggers Heading, Ordered list, and Code formatting tools', () => {
    render(<Notes />);

    // Heading (h2)
    const headingBtn = screen.getByTitle(translations.en.notesHeading);
    expect(headingBtn).toHaveAttribute('aria-label', translations.en.notesHeading);
    fireEvent.mouseDown(headingBtn);
    expect(execCommandMock).toHaveBeenCalledWith('formatBlock', false, '<h2>');

    // Numbered list
    const orderedListBtn = screen.getByTitle(translations.en.notesOrderedList);
    expect(orderedListBtn).toHaveAttribute('aria-label', translations.en.notesOrderedList);
    fireEvent.mouseDown(orderedListBtn);
    expect(execCommandMock).toHaveBeenCalledWith('insertOrderedList', false, '');

    // Code
    const codeBtn = screen.getByTitle(translations.en.notesCode);
    expect(codeBtn).toHaveAttribute('aria-label', translations.en.notesCode);
    fireEvent.mouseDown(codeBtn);
    expect(execCommandMock).toHaveBeenCalledWith('insertHTML', false, '<code>&nbsp;</code>');
  });

  it('displays live word and character counts in English and Russian', () => {
    const { container, rerender } = render(<Notes />);
    const editor = getEditor(container);

    // Initial empty note
    expect(screen.getByText(`0 ${translations.en.notesWordCount}`)).toBeInTheDocument();
    expect(screen.getByText(`0 ${translations.en.notesCharCount}`)).toBeInTheDocument();

    // Input text
    editor.innerHTML = '<p>Flowdesk is great</p>';
    fireEvent.input(editor);

    expect(screen.getByText(`3 ${translations.en.notesWordCount}`)).toBeInTheDocument();
    expect(screen.getByText(`17 ${translations.en.notesCharCount}`)).toBeInTheDocument();

    // Helper functions verification
    expect(getWordCount('One two three four')).toBe(4);
    expect(getWordCount('   ')).toBe(0);
    expect(getCharCount('Hello')).toBe(5);

    // Switch language to Russian
    h.language = 'ru';
    rerender(<Notes />);
    expect(screen.getByText(`3 ${translations.ru.notesWordCount}`)).toBeInTheDocument();
    expect(screen.getByText(`17 ${translations.ru.notesCharCount}`)).toBeInTheDocument();
  });

  it('converts rich HTML to Markdown accurately via htmlToMarkdown helper', () => {
    expect(htmlToMarkdown('')).toBe('');

    const htmlInput = [
      '<h1>Main Title</h1>',
      '<h2>Sub Title</h2>',
      '<h3>Section</h3>',
      '<p><b>Bold</b> <strong>Strong</strong> <i>Italic</i> <em>Em</em> <s>Strikethrough</s> <del>Deleted</del></p>',
      '<ul><li>Bulleted A</li><li>Bulleted B</li></ul>',
      '<ol><li>First</li><li>Second</li></ol>',
      '<p>Inline <code>const x = 10;</code> test</p>',
      '<pre><code>function test() {\n  return true;\n}</code></pre>',
      '<p><input type="checkbox" checked>&nbsp;Completed task</p>',
      '<p><input type="checkbox">&nbsp;Incomplete task</p>',
      '<hr>',
      '<blockquote>A wise quote</blockquote>',
    ].join('');

    const md = htmlToMarkdown(htmlInput);

    expect(md).toContain('# Main Title');
    expect(md).toContain('## Sub Title');
    expect(md).toContain('### Section');
    expect(md).toContain('**Bold**');
    expect(md).toContain('**Strong**');
    expect(md).toContain('*Italic*');
    expect(md).toContain('*Em*');
    expect(md).toContain('~~Strikethrough~~');
    expect(md).toContain('~~Deleted~~');
    expect(md).toContain('- Bulleted A\n- Bulleted B');
    expect(md).toContain('1. First\n2. Second');
    expect(md).toContain('`const x = 10;`');
    expect(md).toContain('```\nfunction test() {\n  return true;\n}\n```');
    expect(md).toContain('- [x] Completed task');
    expect(md).toContain('- [ ] Incomplete task');
    expect(md).toContain('---');
    expect(md).toContain('> A wise quote');
  });

  it('exports active note as Markdown file and revokes object URL after 1000ms delay', () => {
    vi.useFakeTimers();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const createObjectURLMock = vi.fn().mockReturnValue('blob:mock-md-url');
    const revokeObjectURLMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURLMock,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURLMock,
      writable: true,
      configurable: true,
    });

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    const titleInput = screen.getByPlaceholderText(translations.en.notesUntitled);
    fireEvent.change(titleInput, { target: { value: 'Project Plan' } });
    editor.innerHTML = '<h2>Phase 1</h2><p>Kickoff meeting</p>';
    fireEvent.input(editor);

    const exportMdBtn = screen.getByTitle(translations.en.notesExportMd);
    expect(exportMdBtn).toHaveAttribute('aria-label', translations.en.notesExportMd);
    fireEvent.click(exportMdBtn);

    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(revokeObjectURLMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-md-url');
  });

  it('collapses tools into a compact tab strip with + button and keeps editor shortcuts working', () => {
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      writable: true,
      configurable: true,
    });

    localStorage.setItem(
      NOTES_LIST_KEY,
      JSON.stringify([
        { id: 'n1', title: 'Alpha', html: '<p>First</p>', updatedAt: 1 },
        { id: 'n2', title: 'Beta', html: '<p>Second</p>', updatedAt: 2 },
      ])
    );

    const { container } = render(<Notes />);
    const editor = getEditor(container);

    // Collapse tools
    fireEvent.click(screen.getByRole('button', { name: translations.en.notesCollapseTools }));
    expect(localStorage.getItem('tesseradesk-notes-tools-collapsed')).toBe('true');

    // Search, title input, and formatting toolbar are hidden
    expect(screen.queryByPlaceholderText(translations.en.notesSearchPlaceholder)).toBeNull();
    expect(screen.queryByPlaceholderText(translations.en.notesUntitled)).toBeNull();
    expect(screen.queryByTitle(translations.en.notesExportMd)).toBeNull();

    // Note tabs and small '+' new note button remain visible
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Beta' })).toBeInTheDocument();
    const newNotePlusBtn = screen.getByRole('button', { name: translations.en.notesNewNote });
    expect(newNotePlusBtn).toBeInTheDocument();

    // Creating a new note via '+' still works
    fireEvent.click(newNotePlusBtn);
    expect(JSON.parse(localStorage.getItem(NOTES_LIST_KEY)!)).toHaveLength(3);

    // Editor keyboard shortcut (Ctrl+B) still works while toolbar is collapsed
    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
    expect(execCommandMock).toHaveBeenCalledWith('bold', false, undefined);

    // Expand tools back
    fireEvent.click(screen.getByRole('button', { name: translations.en.notesExpandTools }));
    expect(localStorage.getItem('tesseradesk-notes-tools-collapsed')).toBe('false');
    expect(screen.getByPlaceholderText(translations.en.notesUntitled)).toBeInTheDocument();
    expect(screen.getByTitle(translations.en.notesExportMd)).toBeInTheDocument();
  });
});
