import { sanitizeHtml } from '../../utils/sanitizeHtml';

export const NOTES_LIST_KEY = 'tesseradesk-notes-list';
export const NOTE_HTML_KEY = 'tesseradesk-note-html';
export const LEGACY_NOTE_KEY = 'tesseradesk-note';
export const RECENT_COLORS_KEY = 'tesseradesk-recent-colors';
export const DEFAULT_COLORS = ['#fef08a', '#bbf7d0', '#fbcfe8', '#bfdbfe', '#e9d5ff'];
export const SAVE_DEBOUNCE_MS = 500;
export const MAX_IMAGE_BASE64_LENGTH = 500_000;

export interface NoteItem {
  id: string;
  title: string;
  html: string;
  updatedAt: number;
}

export interface PendingImport {
  fileName: string;
  title: string;
  html: string;
}

export interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  strikeThrough: boolean;
  insertUnorderedList: boolean;
  insertOrderedList: boolean;
}

export function generateNoteId(): string {
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getPlainText(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.body.textContent ?? '';
}

export function getWordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function getCharCount(text: string): number {
  return text.length;
}

export function htmlToMarkdown(html: string): string {
  if (!html || typeof html !== 'string') return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const body = doc.body;

  function walk(node: Node, insidePre: boolean = false): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? '';
      return insidePre ? text : text.replace(/\u00A0/g, ' ');
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'input') {
      const isChecked = el.getAttribute('checked') !== null || (el as HTMLInputElement).checked;
      return isChecked ? '[x] ' : '[ ] ';
    }

    if (tag === 'br') {
      return '\n';
    }

    if (tag === 'hr') {
      return '\n\n---\n\n';
    }

    if (tag === 'pre') {
      const codeEl = el.querySelector('code');
      const codeContent = codeEl ? codeEl.textContent ?? '' : el.textContent ?? '';
      return `\n\n\`\`\`\n${codeContent.trim()}\n\`\`\`\n\n`;
    }

    if (tag === 'code') {
      if (insidePre) {
        return el.textContent ?? '';
      }
      return `\`${el.textContent ?? ''}\``;
    }

    const childrenStr = Array.from(el.childNodes)
      .map((child) => walk(child, insidePre || tag === 'pre'))
      .join('');

    switch (tag) {
      case 'h1':
        return `\n\n# ${childrenStr.trim()}\n\n`;
      case 'h2':
        return `\n\n## ${childrenStr.trim()}\n\n`;
      case 'h3':
        return `\n\n### ${childrenStr.trim()}\n\n`;
      case 'h4':
        return `\n\n#### ${childrenStr.trim()}\n\n`;
      case 'h5':
        return `\n\n##### ${childrenStr.trim()}\n\n`;
      case 'h6':
        return `\n\n###### ${childrenStr.trim()}\n\n`;
      case 'b':
      case 'strong':
        return childrenStr.trim() ? `**${childrenStr}**` : '';
      case 'i':
      case 'em':
        return childrenStr.trim() ? `*${childrenStr}*` : '';
      case 's':
      case 'strike':
      case 'del':
        return childrenStr.trim() ? `~~${childrenStr}~~` : '';
      case 'mark':
        return childrenStr.trim() ? `==${childrenStr}==` : '';
      case 'blockquote':
        return `\n\n> ${childrenStr.trim()}\n\n`;
      case 'ul': {
        const items: string[] = [];
        for (const child of Array.from(el.children)) {
          if (child.tagName.toLowerCase() === 'li') {
            const itemText = walk(child, false).trim();
            if (itemText.startsWith('[x]') || itemText.startsWith('[ ]')) {
              const normalized = itemText.replace(/^\[([ x])\]\s*/, '[$1] ');
              items.push(`- ${normalized}`);
            } else {
              items.push(`- ${itemText}`);
            }
          }
        }
        return `\n\n${items.join('\n')}\n\n`;
      }
      case 'ol': {
        const items: string[] = [];
        let index = 1;
        for (const child of Array.from(el.children)) {
          if (child.tagName.toLowerCase() === 'li') {
            const itemText = walk(child, false).trim();
            items.push(`${index}. ${itemText}`);
            index++;
          }
        }
        return `\n\n${items.join('\n')}\n\n`;
      }
      case 'li':
        return childrenStr;
      case 'p':
      case 'div': {
        const trimmed = childrenStr.trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('[x]') || trimmed.startsWith('[ ]')) {
          const normalized = trimmed.replace(/^\[([ x])\]\s*/, '[$1] ');
          return `\n- ${normalized}\n`;
        }
        return `\n\n${trimmed}\n\n`;
      }
      default:
        return childrenStr;
    }
  }

  const raw = walk(body, false);
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function loadInitialRecentColors(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return DEFAULT_COLORS;
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every((item): item is string => typeof item === 'string' && item.trim().length > 0)
    ) {
      return parsed;
    }
    return DEFAULT_COLORS;
  } catch {
    return DEFAULT_COLORS;
  }
}

export function loadInitialNotes(): NoteItem[] {
  try {
    const rawList = localStorage.getItem(NOTES_LIST_KEY);
    if (rawList) {
      const parsed: unknown = JSON.parse(rawList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validated: NoteItem[] = [];
        for (let i = 0; i < parsed.length; i++) {
          const item = parsed[i];
          if (item && typeof item === 'object') {
            const record = item as Record<string, unknown>;
            const id = typeof record.id === 'string' && record.id ? record.id : `note-${Date.now()}-${i}`;
            const title = typeof record.title === 'string' ? record.title : '';
            const html = typeof record.html === 'string' ? sanitizeHtml(record.html) : '';
            const updatedAt = typeof record.updatedAt === 'number' ? record.updatedAt : Date.now();
            validated.push({ id, title, html, updatedAt });
          }
        }
        if (validated.length > 0) {
          return validated;
        }
      }
    }
  } catch {
    // Fallback on json parse failure
  }

  // Migrate from legacy single-note storage
  try {
    const oldHtml = localStorage.getItem(NOTE_HTML_KEY);
    if (oldHtml !== null) {
      return [{
        id: 'initial-note',
        title: '',
        html: sanitizeHtml(oldHtml),
        updatedAt: Date.now(),
      }];
    }

    const oldText = localStorage.getItem(LEGACY_NOTE_KEY);
    if (oldText !== null) {
      return [{
        id: 'initial-note',
        title: '',
        html: sanitizeHtml(oldText),
        updatedAt: Date.now(),
      }];
    }
  } catch {
    // Ignore read failure on initial mount
  }

  return [{
    id: 'initial-note',
    title: '',
    html: '',
    updatedAt: Date.now(),
  }];
}

export function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        const MAX_DIM = 800;
        if (width > MAX_DIM || height > MAX_DIM) {
          const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No 2D canvas context'));

        if (typeof ctx.fillRect === 'function') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      };
      img.onerror = reject;
      if (typeof e.target?.result === 'string') {
        img.src = e.target.result;
      } else {
        reject(new Error('No image data result'));
      }
    };
    reader.readAsDataURL(file);
  });
}
