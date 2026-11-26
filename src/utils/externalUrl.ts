const MAX_EXTERNAL_URL_LENGTH = 2048;

function hasAsciiControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether an untrusted value is a safe external HTTP(S) URL.
 * Rejects non-strings, empty or oversized strings (> 2048), ASCII control characters,
 * malformed URLs, and non-HTTP(S) schemes (e.g. file:, javascript:, data:, plugin:, ms-msdt:).
 */
export function isSafeExternalUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length === 0 || url.length > MAX_EXTERNAL_URL_LENGTH) {
    return false;
  }
  if (hasAsciiControlChars(url)) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
