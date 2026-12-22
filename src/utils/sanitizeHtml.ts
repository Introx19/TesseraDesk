const DANGEROUS_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'link',
  'meta',
  'base',
  'form',
  'frame',
  'frameset',
  'applet',
  'template',
  'noscript',
]);

const ALLOWED_TAGS = new Set([
  'div',
  'span',
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'ul',
  'ol',
  'li',
  'input',
  'mark',
  'font',
  'img',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'pre',
  'code',
  'hr',
]);

const ALLOWED_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'background',
  'font-weight',
  'font-style',
  'text-decoration',
  'margin-right',
  'cursor',
  'text-align',
]);

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i;
const UNSAFE_CSS_VALUE_RE =
  /url\s*\(|image-set\s*\(|cross-fade\s*\(|element\s*\(|expression\s*\(|javascript\s*:|data\s*:|https?\s*:|-moz-binding|behavior\s*:/i;
const SAFE_FONT_COLOR_RE = /^[#a-z0-9(),.\s%-]+$/i;
const SAFE_FONT_SIZE_RE = /^[+-]?[a-z0-9.%\s]+$/i;
const SAFE_FONT_FACE_RE = /^[a-z0-9\s,'"-]+$/i;
const SAFE_DIMENSION_RE = /^(\d+(\.\d+)?(px|%)?|auto)$/i;

function isSafeCssValue(rawValue: string): boolean {
  const trimmed = rawValue.trim();
  if (!trimmed) return false;
  // Block CSS escapes and comments that could hide dangerous directives
  if (trimmed.includes('\\') || trimmed.includes('/*') || trimmed.includes('*/')) {
    return false;
  }
  const normalized = trimmed.replace(/\s+/g, '');
  return !UNSAFE_CSS_VALUE_RE.test(trimmed) && !UNSAFE_CSS_VALUE_RE.test(normalized);
}

function sanitizeStyleAttribute(styleValue: string): string | null {
  const safeDeclarations: string[] = [];
  for (const declaration of styleValue.split(';')) {
    const trimmed = declaration.trim();
    if (!trimmed) continue;
    const colonIndex = trimmed.indexOf(':');
    if (colonIndex <= 0) continue;
    const prop = trimmed.slice(0, colonIndex).trim().toLowerCase();
    const val = trimmed.slice(colonIndex + 1).trim();
    if (!ALLOWED_STYLE_PROPERTIES.has(prop)) continue;
    if (!isSafeCssValue(val)) continue;
    safeDeclarations.push(`${prop}: ${val}`);
  }
  return safeDeclarations.length > 0 ? safeDeclarations.join('; ') : null;
}

function applySanitizedStyle(el: Element): void {
  const rawStyle = el.getAttribute('style');
  if (rawStyle === null) return;
  const cleanStyle = sanitizeStyleAttribute(rawStyle);
  if (cleanStyle) {
    el.setAttribute('style', cleanStyle);
  } else {
    el.removeAttribute('style');
  }
}

function stripAttributesExcept(el: Element, allowedAttrs: Set<string>): void {
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || !allowedAttrs.has(name)) {
      el.removeAttribute(attr.name);
    }
  }
}

function sanitizeInputElement(el: Element): boolean {
  const inputType = el.getAttribute('type')?.trim().toLowerCase();
  if (inputType !== 'checkbox') {
    return false;
  }
  stripAttributesExcept(el, new Set(['type', 'checked', 'style']));
  el.setAttribute('type', 'checkbox');
  applySanitizedStyle(el);
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
  return true;
}

function sanitizeImageElement(el: Element): boolean {
  const src = (el.getAttribute('src') ?? '').trim();
  if (!SAFE_DATA_IMAGE_RE.test(src)) {
    return false;
  }
  stripAttributesExcept(el, new Set(['src', 'alt', 'width', 'height', 'style']));
  el.setAttribute('src', src);

  for (const dimAttr of ['width', 'height']) {
    const val = el.getAttribute(dimAttr);
    if (val !== null && !SAFE_DIMENSION_RE.test(val.trim())) {
      el.removeAttribute(dimAttr);
    }
  }

  applySanitizedStyle(el);
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
  return true;
}

function sanitizeFontElement(el: Element): void {
  stripAttributesExcept(el, new Set(['color', 'size', 'face', 'style']));

  const color = el.getAttribute('color');
  if (color !== null) {
    const trimmed = color.trim();
    if (!trimmed || !SAFE_FONT_COLOR_RE.test(trimmed) || UNSAFE_CSS_VALUE_RE.test(trimmed)) {
      el.removeAttribute('color');
    } else {
      el.setAttribute('color', trimmed);
    }
  }

  const size = el.getAttribute('size');
  if (size !== null) {
    const trimmed = size.trim();
    if (!trimmed || !SAFE_FONT_SIZE_RE.test(trimmed)) {
      el.removeAttribute('size');
    } else {
      el.setAttribute('size', trimmed);
    }
  }

  const face = el.getAttribute('face');
  if (face !== null) {
    const trimmed = face.trim();
    if (!trimmed || !SAFE_FONT_FACE_RE.test(trimmed)) {
      el.removeAttribute('face');
    } else {
      el.setAttribute('face', trimmed);
    }
  }

  applySanitizedStyle(el);
}

function sanitizeChildren(parent: Node): void {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      parent.removeChild(child);
      continue;
    }

    const el = child as Element;
    const tag = el.tagName.toLowerCase();

    if (DANGEROUS_TAGS.has(tag)) {
      parent.removeChild(el);
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      sanitizeChildren(el);
      for (const grandChild of Array.from(el.childNodes)) {
        parent.insertBefore(grandChild, el);
      }
      parent.removeChild(el);
      continue;
    }

    if (tag === 'input') {
      if (!sanitizeInputElement(el)) {
        parent.removeChild(el);
      }
      continue;
    }

    if (tag === 'img') {
      if (!sanitizeImageElement(el)) {
        parent.removeChild(el);
      }
      continue;
    }

    if (tag === 'font') {
      sanitizeFontElement(el);
      sanitizeChildren(el);
      continue;
    }

    stripAttributesExcept(el, new Set(['style']));
    applySanitizedStyle(el);
    sanitizeChildren(el);
  }
}

export function sanitizeHtml(dirty: string): string {
  if (!dirty || typeof dirty !== 'string') {
    return '';
  }
  const doc = new DOMParser().parseFromString(dirty, 'text/html');
  sanitizeChildren(doc.body);
  return doc.body.innerHTML;
}
