import { describe, it, expect, beforeEach } from 'vitest';
import { CURRENT_VERSION, checkWhatsNew } from '../../src/utils/whatsNew';

describe('whatsNew', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('exports CURRENT_VERSION as a non-empty semver string', () => {
    expect(typeof CURRENT_VERSION).toBe('string');
    expect(CURRENT_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('returns true on first run and stores lastSeenVersion, then returns false on subsequent runs', () => {
    expect(localStorage.getItem('lastSeenVersion')).toBeNull();

    const firstResult = checkWhatsNew();
    expect(firstResult).toBe(true);
    expect(localStorage.getItem('lastSeenVersion')).toBe(CURRENT_VERSION);

    const secondResult = checkWhatsNew();
    expect(secondResult).toBe(false);
    expect(localStorage.getItem('lastSeenVersion')).toBe(CURRENT_VERSION);
  });

  it('returns true and updates lastSeenVersion when stored version differs from CURRENT_VERSION', () => {
    localStorage.setItem('lastSeenVersion', '0.0.1');

    expect(checkWhatsNew()).toBe(true);
    expect(localStorage.getItem('lastSeenVersion')).toBe(CURRENT_VERSION);
    expect(checkWhatsNew()).toBe(false);
  });
});
