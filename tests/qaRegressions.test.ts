// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type React from 'react';
import { hexToHsl, evaluateRegex, decodeJwtToken } from '../src/components/dlc/devtools/devtoolsHelpers';
import { sanitizeHtml } from '../src/utils/sanitizeHtml';
import { createBackup } from '../src/utils/backup';
import { evaluateMath } from '../src/utils/calcHelpers';
import { computeNextOccurrence } from '../src/utils/reminderStore';
import { keyEventToAccelerator } from '../src/utils/hotkeys';

describe('QA Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hexToHsl converts pure green (#00ff00) and primary colors accurately', () => {
    expect(hexToHsl('#00ff00')).toBe('120°, 100%, 50%');
    expect(hexToHsl('#ff0000')).toBe('0°, 100%, 50%');
    expect(hexToHsl('#0000ff')).toBe('240°, 100%, 50%');
  });

  it('evaluateRegex returns structured error instead of throwing on invalid pattern', () => {
    const res = evaluateRegex('[unclosed', 'g', 'abc');
    expect(res.matches).toEqual([]);
    expect(res.capped).toBe(false);
    expect(typeof res.error).toBe('string');
    expect(res.error!.length).toBeGreaterThan(0);
  });

  it('decodeJwtToken strips Bearer prefix and decodes header and payload', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=+$/, '');
    const payload = btoa(JSON.stringify({ sub: '123', name: 'Alice' })).replace(/=+$/, '');
    const decoded = JSON.parse(decodeJwtToken(`Bearer ${header}.${payload}.sig`));
    expect(decoded.header).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(decoded.payload).toEqual({ sub: '123', name: 'Alice' });
  });

  it('sanitizeHtml blocks CSS image-set(), cross-fade(), element(), data:, and http(s): values', () => {
    const dirty = [
      '<div style="background-image: image-set(url(x.png) 1x)">a</div>',
      '<div style="background: cross-fade(url(a.png), url(b.png), 50%)">b</div>',
      '<div style="background: element(#target)">c</div>',
      '<div style="color: red; background: https://evil.example/a.png">d</div>',
      '<div style="background: data:image/png;base64,AAAA">e</div>',
    ].join('');
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toMatch(/image-set\(/i);
    expect(clean).not.toMatch(/cross-fade\(/i);
    expect(clean).not.toMatch(/element\(/i);
    expect(clean).not.toMatch(/https:/i);
    expect(clean).not.toMatch(/data:/i);
    expect(clean).toContain('color: red');
  });

  it('createBackup includes numismatics-active-preset and strips discordWebhookUrl', () => {
    localStorage.setItem('numismatics-active-preset', 'preset-1');
    localStorage.setItem(
      'tesseradesk-settings',
      JSON.stringify({
        language: 'en',
        geminiApiKey: 'secret-key',
        discordWebhookUrl: 'https://discord.com/api/webhooks/secret',
      })
    );
    const backup = createBackup(localStorage, '1.9.3');
    expect(backup.data['numismatics-active-preset']).toBe('preset-1');
    const savedSettings = JSON.parse(backup.data['tesseradesk-settings']);
    expect(savedSettings.language).toBe('en');
    expect(savedSettings.geminiApiKey).toBeUndefined();
    expect(savedSettings.discordWebhookUrl).toBeUndefined();
  });

  it('calcHelpers enforces RAD trig clamps/asymptotes and blocks matrix/factorial DoS', () => {
    expect(evaluateMath('sin(pi)', true)).toMatchObject({ rawResult: '0', isError: false });
    expect(evaluateMath('tan(pi/2)', true).isError).toBe(true);
    expect(evaluateMath('asin(2)', true).isError).toBe(true);
    expect(evaluateMath('zeros(1000000)', true).isError).toBe(true);
    expect(evaluateMath('(5)!', true).isError).toBe(true);
  });

  it('computeNextOccurrence returns null instead of stale past date after 10000 iterations', () => {
    const result = computeNextOccurrence('1900-01-01T00:00', 'daily', new Date('2026-10-17T12:00:00'));
    expect(result).toBeNull();
  });

  it('keyEventToAccelerator uses physical e.code for non-Latin layouts and ignores Tab/Escape', () => {
    const preventDefault = vi.fn();
    const ruCtrlA = {
      key: 'ф',
      code: 'KeyA',
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      preventDefault,
    } as unknown as React.KeyboardEvent;
    expect(keyEventToAccelerator(ruCtrlA)).toBe('CommandOrControl+A');
    expect(preventDefault).toHaveBeenCalledTimes(1);

    const tabPrevent = vi.fn();
    const tabEvent = {
      key: 'Tab',
      code: 'Tab',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      preventDefault: tabPrevent,
    } as unknown as React.KeyboardEvent;
    expect(keyEventToAccelerator(tabEvent)).toBeNull();
    expect(tabPrevent).not.toHaveBeenCalled();
  });
});
