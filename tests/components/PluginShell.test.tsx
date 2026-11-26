// @vitest-environment jsdom
import { render, screen, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import PluginShell, { buildPluginBootstrapHtml } from '../../src/components/dlc/PluginShell';
import type { PluginManifest } from '../../src/types/global';

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    theme: 'dark',
    language: 'en',
  }),
}));

describe('PluginShell CSP & error handling', () => {
  it('includes strict CSP meta tag in buildPluginBootstrapHtml', () => {
    const html = buildPluginBootstrapHtml('plugin://localhost/C:/plugins/p1/index.js', null);
    expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'unsafe-inline' plugin:");
    expect(html).toContain("style-src 'unsafe-inline' plugin:");
    expect(html).toContain('img-src data: blob: plugin:');
    expect(html).toContain('font-src data: plugin:');
    expect(html).toContain("connect-src 'none'");
  });

  it('passes full merged context to mod.onContextUpdate on context updates', () => {
    const html = buildPluginBootstrapHtml('plugin://localhost/C:/plugins/p1/index.js', null);
    expect(html).toContain('mod.onContextUpdate(context)');
    expect(html).not.toContain('mod.onContextUpdate(data.context)');
  });

  it('shows friendly localized error instead of raw dynamic import error message', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const plugin: PluginManifest = {
        id: 'sample-plugin',
        name: 'Sample Plugin',
        absolutePath: 'C:/plugins/sample',
        folderName: 'sample',
        mainPath: 'C:/plugins/sample/index.js',
        isVerified: true,
      };

      render(<PluginShell plugin={plugin} />);
      const iframe = screen.getByTitle('Sample Plugin') as HTMLIFrameElement;
      expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
      expect(iframe.getAttribute('srcdoc')).toContain("connect-src 'none'");

      const rawError = 'Failed to fetch dynamically imported module: plugin://localhost/C:/plugins/sample/index.js';
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: iframe.contentWindow,
            data: { __tesseraError: true, message: rawError },
          })
        );
      });

      expect(
        screen.getByText('Failed to load plugin module. Check that its entry file exists and is valid.')
      ).toBeInTheDocument();
      expect(screen.queryByText(rawError)).not.toBeInTheDocument();
    } finally {
      errSpy.mockRestore();
    }
  });

  it('validates open-external postMessage URLs and rejects unsafe payloads with result=false', async () => {
    const win = window as unknown as { electronAPI?: { openExternal: (url: string) => void } };
    const prevElectronAPI = win.electronAPI;
    const openExternalMock = vi.fn();
    win.electronAPI = { openExternal: openExternalMock };

    try {
      const plugin: PluginManifest = {
        id: 'link-plugin',
        name: 'Link Plugin',
        absolutePath: 'C:/plugins/link',
        folderName: 'link',
        mainPath: 'C:/plugins/link/index.js',
        isVerified: true,
      };

      render(<PluginShell plugin={plugin} />);
      const iframe = screen.getByTitle('Link Plugin') as HTMLIFrameElement;
      expect(iframe.getAttribute('srcdoc')).toContain("connect-src 'none'");

      const postMessageSpy = vi.spyOn(iframe.contentWindow!, 'postMessage');

      const unsafePayloads: unknown[] = [
        'file:///C:/Windows/System32/calc.exe',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'plugin://localhost/C:/plugins/link/index.js',
        'ms-msdt:/id PCWDiagnostic /skip force',
        'myapp://launch',
        'https://example.com/\n',
        'https://example.com/' + 'a'.repeat(2030),
        123,
        null,
      ];

      for (let i = 0; i < unsafePayloads.length; i++) {
        await act(async () => {
          window.dispatchEvent(
            new MessageEvent('message', {
              source: iframe.contentWindow,
              data: { __tesseraCall: true, id: i + 1, type: 'open-external', payload: unsafePayloads[i] },
            })
          );
          await Promise.resolve();
        });
        expect(postMessageSpy).toHaveBeenLastCalledWith(
          { __tesseraReply: true, id: i + 1, result: false },
          '*'
        );
      }
      expect(openExternalMock).not.toHaveBeenCalled();

      await act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: iframe.contentWindow,
            data: { __tesseraCall: true, id: 100, type: 'open-external', payload: 'https://example.com/docs' },
          })
        );
        await Promise.resolve();
      });
      expect(openExternalMock).toHaveBeenCalledTimes(1);
      expect(openExternalMock).toHaveBeenCalledWith('https://example.com/docs');
      expect(postMessageSpy).toHaveBeenLastCalledWith(
        { __tesseraReply: true, id: 100, result: true },
        '*'
      );

      await act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: iframe.contentWindow,
            data: { __tesseraCall: true, id: 101, type: 'open-external', payload: 'http://localhost:3000' },
          })
        );
        await Promise.resolve();
      });
      expect(openExternalMock).toHaveBeenCalledTimes(2);
      expect(openExternalMock).toHaveBeenLastCalledWith('http://localhost:3000');
      expect(postMessageSpy).toHaveBeenLastCalledWith(
        { __tesseraReply: true, id: 101, result: true },
        '*'
      );
    } finally {
      win.electronAPI = prevElectronAPI;
    }
  });
});

describe('PluginShell bridge: report-bug and storage', () => {
  const plugin: PluginManifest = {
    id: 'bridge-plugin',
    name: 'Bridge Plugin',
    version: '2.3.4',
    absolutePath: 'C:/plugins/bridge',
    folderName: 'bridge',
    mainPath: 'C:/plugins/bridge/index.js',
    isVerified: true,
  } as PluginManifest;
  const BUG_URL = 'https://tesseradesk-backend.vercel.app/api/bug-report';
  const PREFIX = 'tesseradesk-plugin-storage:bridge-plugin:';

  let iframe: HTMLIFrameElement;
  let postSpy: ReturnType<typeof vi.spyOn>;
  let nextId = 0;

  const call = async (type: string, payload?: unknown) => {
    const id = ++nextId;
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { __tesseraCall: true, id, type, payload },
        })
      );
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    const replies = postSpy.mock.calls
      .map((c) => c[0] as { __tesseraReply?: boolean; id: number; result: unknown })
      .filter((m) => m && m.__tesseraReply && m.id === id);
    expect(replies).toHaveLength(1);
    expect(postSpy.mock.calls.some((c) => c[1] === '*')).toBe(true);
    return replies[0].result;
  };

  beforeEach(() => {
    localStorage.clear();
    nextId = 0;
    render(<PluginShell plugin={plugin} />);
    iframe = screen.getByTitle('Bridge Plugin') as HTMLIFrameElement;
    postSpy = vi.spyOn(iframe.contentWindow!, 'postMessage');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('keeps CSP connect-src none and sandbox exactly allow-scripts', () => {
    expect(iframe.getAttribute('srcdoc')).toContain("connect-src 'none'");
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts');
    const html = buildPluginBootstrapHtml('plugin://localhost/x.js', null);
    expect(html).toContain('isFullscreen');
    expect(html).toContain("callHost('report-bug'");
    expect(html).toContain("callHost('storage-get'");
  });

  it('rejects invalid bug descriptions without calling fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const bad: unknown[] = ['', '   ', 123, null, { a: 1 }, 'x'.repeat(2001)];
    for (const p of bad) {
      expect(await call('report-bug', p)).toEqual({ ok: false, error: 'Invalid bug description' });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts a valid bug report, sanitizes mentions and enforces a 15s cooldown', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);

    expect(await call('report-bug', '  it broke @everyone and @HERE  ')).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(BUG_URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    const body = JSON.parse(init.body);
    expect(body.content).toContain('Bridge Plugin');
    expect(body.content).toContain('v2.3.4');
    expect(body.content).toContain('it broke @\u200beveryone and @\u200bHERE');
    expect(body.content).not.toContain('@everyone');

    now += 5000;
    expect(await call('report-bug', 'again')).toEqual({
      ok: false,
      error: 'Please wait before sending another report',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    now += 10001;
    expect(await call('report-bug', 'again')).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reports HTTP and network errors without starting the cooldown', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchMock);
    expect(await call('report-bug', 'a')).toEqual({ ok: false, error: 'HTTP 500' });
    expect(await call('report-bug', 'b')).toEqual({ ok: false, error: 'Network error' });
    expect(await call('report-bug', 'c')).toEqual({ ok: true });
  });

  it('storage set/get/remove with per-plugin prefix isolation', async () => {
    expect(await call('storage-set', { key: 'a.b-c_1', value: 'hello' })).toBe(true);
    expect(localStorage.getItem(PREFIX + 'a.b-c_1')).toBe('hello');
    expect(await call('storage-get', 'a.b-c_1')).toBe('hello');
    expect(await call('storage-get', 'missing')).toBeNull();
    expect(await call('storage-remove', 'a.b-c_1')).toBe(true);
    expect(localStorage.getItem(PREFIX + 'a.b-c_1')).toBeNull();
  });

  it('storage rejects bad keys, bad values and cannot read host keys', async () => {
    localStorage.setItem('tesseradesk-agreed-unverified-plugins', '["secret"]');
    for (const key of ['../x', '', 'a b', 'a:b', 'x'.repeat(65), 5 as unknown as string]) {
      expect(await call('storage-set', { key, value: 'v' })).toBe(false);
      expect(await call('storage-get', key)).toBeNull();
      expect(await call('storage-remove', key)).toBe(false);
    }
    expect(await call('storage-get', 'tesseradesk-agreed-unverified-plugins')).toBeNull();
    expect(await call('storage-remove', 'tesseradesk-agreed-unverified-plugins')).toBe(true);
    expect(localStorage.getItem('tesseradesk-agreed-unverified-plugins')).toBe('["secret"]');
    expect(await call('storage-set', { key: 'k', value: 5 })).toBe(false);
    expect(await call('storage-set', 'nope')).toBe(false);
    expect(await call('storage-set', { key: 'big', value: 'x'.repeat(16385) })).toBe(false);
    expect(await call('storage-set', { key: 'ok', value: 'x'.repeat(16384) })).toBe(true);
  });

  it('storage limits keys to 32 per plugin but allows overwriting existing keys', async () => {
    localStorage.setItem('other-plugin-key', 'unrelated');
    for (let i = 0; i < 32; i++) {
      expect(await call('storage-set', { key: 'k' + i, value: 'v' })).toBe(true);
    }
    expect(await call('storage-set', { key: 'k32', value: 'v' })).toBe(false);
    expect(localStorage.getItem(PREFIX + 'k32')).toBeNull();
    expect(await call('storage-set', { key: 'k0', value: 'new' })).toBe(true);
    expect(await call('storage-remove', 'k1')).toBe(true);
    expect(await call('storage-set', { key: 'k32', value: 'v' })).toBe(true);
  });
});
