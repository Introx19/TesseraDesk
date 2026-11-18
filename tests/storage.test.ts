// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadJSON, saveJSON, subscribeKey, STORAGE_EVENT } from '../src/utils/storage';

describe('storage utilities', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadJSON', () => {
    it('returns fallback when key is missing or empty', () => {
      expect(loadJSON('missing-key', ['default'])).toEqual(['default']);

      localStorage.setItem('empty-key', '');
      expect(loadJSON('empty-key', { ok: false })).toEqual({ ok: false });
    });

    it('parses and returns valid JSON without a validator', () => {
      localStorage.setItem('valid-key', JSON.stringify({ count: 3, items: ['a', 'b'] }));
      expect(loadJSON('valid-key', { count: 0, items: [] as string[] })).toEqual({
        count: 3,
        items: ['a', 'b'],
      });
    });

    it('returns fallback on broken JSON', () => {
      localStorage.setItem('broken-key', '{not valid json');
      expect(loadJSON('broken-key', [1, 2])).toEqual([1, 2]);
    });

    it('uses validator and rejects invalid shapes', () => {
      const isNumberArray = (val: unknown): val is number[] =>
        Array.isArray(val) && val.every((item) => typeof item === 'number');

      localStorage.setItem('numbers', JSON.stringify([1, 2, 3]));
      expect(loadJSON('numbers', [], isNumberArray)).toEqual([1, 2, 3]);

      localStorage.setItem('wrong-shape-obj', JSON.stringify({ a: 1 }));
      expect(loadJSON('wrong-shape-obj', [99], isNumberArray)).toEqual([99]);

      localStorage.setItem('wrong-shape-el', JSON.stringify([1, 'two', 3]));
      expect(loadJSON('wrong-shape-el', [99], isNumberArray)).toEqual([99]);
    });

    it('returns fallback if localStorage.getItem throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('Blocked', 'SecurityError');
      });

      expect(loadJSON('any-key', 'safe')).toBe('safe');
    });
  });

  describe('saveJSON', () => {
    it('saves JSON to localStorage, dispatches custom event, and returns true', () => {
      const listener = vi.fn();
      window.addEventListener(STORAGE_EVENT, listener);

      const ok = saveJSON('my-key', { hello: 'world' });

      expect(ok).toBe(true);
      expect(localStorage.getItem('my-key')).toBe(JSON.stringify({ hello: 'world' }));
      expect(listener).toHaveBeenCalledTimes(1);
      const event = listener.mock.calls[0][0] as CustomEvent<{ key?: string }>;
      expect(event.detail?.key).toBe('my-key');

      window.removeEventListener(STORAGE_EVENT, listener);
    });

    it('returns false and does not dispatch event on QuotaExceededError', () => {
      const listener = vi.fn();
      window.addEventListener(STORAGE_EVENT, listener);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      });

      const ok = saveJSON('my-key', { big: 'payload' });

      expect(ok).toBe(false);
      expect(listener).not.toHaveBeenCalled();

      window.removeEventListener(STORAGE_EVENT, listener);
    });

    it('returns false if value cannot be serialized to JSON', () => {
      const circular: Record<string, unknown> = {};
      circular.self = circular;

      expect(saveJSON('circ', circular)).toBe(false);
      expect(localStorage.getItem('circ')).toBeNull();
    });
  });

  describe('subscribeKey', () => {
    it('triggers onChange on cross-window StorageEvent for matching key or null key', () => {
      const onChange = vi.fn();
      const unsubscribe = subscribeKey('target-key', onChange);

      window.dispatchEvent(new StorageEvent('storage', { key: 'other-key' }));
      expect(onChange).not.toHaveBeenCalled();

      window.dispatchEvent(new StorageEvent('storage', { key: 'target-key' }));
      expect(onChange).toHaveBeenCalledTimes(1);

      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      expect(onChange).toHaveBeenCalledTimes(2);

      unsubscribe();
    });

    it('triggers onChange on same-window tesseradesk-storage event for matching key only', () => {
      const onChange = vi.fn();
      const unsubscribe = subscribeKey('target-key', onChange);

      saveJSON('other-key', [1]);
      expect(onChange).not.toHaveBeenCalled();

      saveJSON('target-key', [2]);
      expect(onChange).toHaveBeenCalledTimes(1);

      unsubscribe();
    });

    it('stops notifying after unsubscribe is called', () => {
      const onChange = vi.fn();
      const unsubscribe = subscribeKey('target-key', onChange);

      unsubscribe();

      window.dispatchEvent(new StorageEvent('storage', { key: 'target-key' }));
      saveJSON('target-key', [1]);
      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
