// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  userDataDir: '',
  ipcHandlers: new Map<string, (...args: unknown[]) => unknown>(),
}));

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn((name: string) => {
      if (name === 'userData') return mocks.userDataDir;
      return os.tmpdir();
    }),
  },
  BrowserWindow: {
    getAllWindows: vi.fn(() => []),
  },
  ipcMain: {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      mocks.ipcHandlers.set(channel, handler);
    }),
  },
}));

import {
  isAllowedDlcUrl,
  parseDlcCatalog,
  compareVersions,
  installPluginFromZipPath,
  initPluginManager,
  getPluginsDir,
  MAX_DLC_BYTES,
} from '../electron/modules/pluginManager';

function createTempPluginZip(
  zipPath: string,
  manifest: Record<string, unknown>,
  files: Record<string, string> = { 'index.js': 'console.log("ok");' },
  nestedFolder?: string
): void {
  const zip = new AdmZip();
  const prefix = nestedFolder ? `${nestedFolder}/` : '';
  zip.addFile(`${prefix}manifest.json`, Buffer.from(JSON.stringify(manifest), 'utf-8'));
  for (const [name, content] of Object.entries(files)) {
    zip.addFile(`${prefix}${name}`, Buffer.from(content, 'utf-8'));
  }
  zip.writeZip(zipPath);
}

describe('isAllowedDlcUrl', () => {
  it('accepts valid github.com and raw.githubusercontent.com URLs for Introx19/Tessera-Desk-dlc', () => {
    expect(
      isAllowedDlcUrl('https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/plugin.zip')
    ).toBe(true);
    expect(
      isAllowedDlcUrl('https://raw.githubusercontent.com/Introx19/Tessera-Desk-dlc/main/plugins/demo.zip')
    ).toBe(true);
  });

  it('rejects non-https, wrong host, wrong repo, traversal, credentials, ports, and empty paths', () => {
    expect(isAllowedDlcUrl('http://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://evil.com/Introx19/Tessera-Desk-dlc/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://objects.githubusercontent.com/Introx19/Tessera-Desk-dlc/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://github.com/other/Tessera-Desk-dlc/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://github.com/Introx19/Tessera-Desk-dlc-evil/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://github.com/Introx19/Tessera-Desk-dlc/../other/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://user:pass@github.com/Introx19/Tessera-Desk-dlc/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://github.com:8443/Introx19/Tessera-Desk-dlc/a.zip')).toBe(false);
    expect(isAllowedDlcUrl('https://github.com/Introx19/Tessera-Desk-dlc/')).toBe(false);
    expect(isAllowedDlcUrl(null)).toBe(false);
    expect(isAllowedDlcUrl('not-a-url')).toBe(false);
  });
});

describe('parseDlcCatalog', () => {
  it('parses valid catalog items and normalizes optional fields', () => {
    const validHash = 'A'.repeat(64);
    const items = parseDlcCatalog([
      {
        id: 'demo-plugin',
        name: 'Demo Plugin',
        nameRu: 'Демо плагин',
        version: '1.2.0',
        downloadUrl: 'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.2.0/demo.zip',
        description: 'A demo plugin',
        descriptionRu: 'Описание',
        minAppVersion: '1.9.0',
        sha256: validHash,
        sizeBytes: 12345,
        tag: 'utility',
      },
    ]);

    expect(items).toEqual([
      {
        id: 'demo-plugin',
        name: 'Demo Plugin',
        nameRu: 'Демо плагин',
        version: '1.2.0',
        downloadUrl: 'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.2.0/demo.zip',
        description: 'A demo plugin',
        descriptionRu: 'Описание',
        minAppVersion: '1.9.0',
        sha256: validHash.toLowerCase(),
        sizeBytes: 12345,
        tag: 'utility',
      },
    ]);
  });

  it('filters out malformed entries, disallowed URLs, and invalid sha256 values', () => {
    const items = parseDlcCatalog([
      null,
      'string',
      { id: '', name: 'No ID', version: '1.0.0', downloadUrl: 'https://github.com/Introx19/Tessera-Desk-dlc/a.zip' },
      { id: 'bad-url', name: 'Bad URL', version: '1.0.0', downloadUrl: 'https://evil.com/a.zip' },
      {
        id: 'bad-sha',
        name: 'Bad SHA',
        version: '1.0.0',
        downloadUrl: 'https://github.com/Introx19/Tessera-Desk-dlc/a.zip',
        sha256: 'not-hex',
      },
      {
        id: 'good',
        name: 'Good',
        version: '1.0.0',
        downloadUrl: 'https://raw.githubusercontent.com/Introx19/Tessera-Desk-dlc/main/good.zip',
      },
    ]);

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('good');
  });

  it('returns an empty array for non-array inputs', () => {
    expect(parseDlcCatalog(null)).toEqual([]);
    expect(parseDlcCatalog({})).toEqual([]);
    expect(parseDlcCatalog('[]')).toEqual([]);
  });
});

describe('compareVersions', () => {
  it('compares numeric semver versions properly', () => {
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('v1.2', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.10.0')).toBe(-1);
    expect(compareVersions('2.0.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareVersions('1.0.0-alpha.1', '1.0.0-alpha.2')).toBe(-1);
  });
});

describe('installPluginFromZipPath & DLC IPC handlers', () => {
  let workDir: string;

  beforeEach(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tesseradesk-dlc-test-'));
    mocks.userDataDir = path.join(workDir, 'userData');
    mocks.ipcHandlers.clear();
    initPluginManager();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (fs.existsSync(workDir)) {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  it('installs a valid plugin and safely replaces it on update', () => {
    const zip1 = path.join(workDir, 'p1-v1.zip');
    createTempPluginZip(
      zip1,
      { id: 'my-dlc', name: 'My DLC', version: '1.0.0', main: 'index.js' },
      { 'index.js': 'window.v = 1;' },
      'my-dlc-folder'
    );

    const res1 = installPluginFromZipPath(zip1);
    expect(res1.success).toBe(true);
    expect(res1.pluginId).toBe('my-dlc');
    expect(res1.isVerified).toBe(false);

    const pluginsDir = getPluginsDir();
    const dirsAfterInstall = fs.readdirSync(pluginsDir);
    expect(dirsAfterInstall).toHaveLength(1);
    const installedPath = path.join(pluginsDir, dirsAfterInstall[0]);
    expect(fs.readFileSync(path.join(installedPath, 'index.js'), 'utf-8')).toBe('window.v = 1;');

    const zip2 = path.join(workDir, 'p1-v2.zip');
    createTempPluginZip(
      zip2,
      { id: 'my-dlc', name: 'My DLC', version: '2.0.0', main: 'index.js' },
      { 'index.js': 'window.v = 2;', 'extra.txt': 'new' }
    );

    const res2 = installPluginFromZipPath(zip2);
    expect(res2.success).toBe(true);
    expect(res2.pluginId).toBe('my-dlc');

    const dirsAfterUpdate = fs.readdirSync(pluginsDir);
    expect(dirsAfterUpdate).toEqual(dirsAfterInstall);
    expect(fs.readFileSync(path.join(installedPath, 'index.js'), 'utf-8')).toBe('window.v = 2;');
    expect(fs.existsSync(path.join(installedPath, 'extra.txt'))).toBe(true);
  });

  it('rejects zip archives with unsafe manifest.main traversal', () => {
    const badZip = path.join(workDir, 'bad-main.zip');
    createTempPluginZip(badZip, { id: 'evil', name: 'Evil', version: '1.0.0', main: '../outside.js' });

    const res = installPluginFromZipPath(badZip);
    expect(res.success).toBe(false);
    expect(res.error).toBeDefined();
    expect(fs.readdirSync(getPluginsDir())).toEqual([]);
  });

  it('fetch-dlc-catalog returns validated items or failure state', async () => {
    const handler = mocks.ipcHandlers.get('fetch-dlc-catalog');
    expect(handler).toBeDefined();

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 'calc-ext',
            name: 'Calc Ext',
            version: '1.0.0',
            downloadUrl: 'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/calc.zip',
          },
          {
            id: 'bad',
            name: 'Bad',
            version: '1.0.0',
            downloadUrl: 'https://evil.com/bad.zip',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const okResult = (await handler!({})) as { success: boolean; items: unknown[] };
    expect(okResult.success).toBe(true);
    expect(okResult.items).toHaveLength(1);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
    const errResult = (await handler!({})) as { success: boolean; items: unknown[]; error?: string };
    expect(errResult.success).toBe(false);
    expect(errResult.items).toEqual([]);
    expect(errResult.error).toContain('404');
  });

  it('install-dlc-from-url follows allowed redirects, verifies sha256, and installs plugin', async () => {
    const handler = mocks.ipcHandlers.get('install-dlc-from-url');
    expect(handler).toBeDefined();

    const sourceZip = path.join(workDir, 'remote.zip');
    createTempPluginZip(sourceZip, { id: 'remote-dlc', name: 'Remote', version: '1.0.0' });
    const zipBytes = fs.readFileSync(sourceZip);
    const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: 'https://objects.githubusercontent.com/github-production-release-asset/remote.zip' },
        })
      )
      .mockResolvedValueOnce(
        new Response(zipBytes, {
          status: 200,
          headers: { 'content-length': String(zipBytes.byteLength) },
        })
      );

    const res = (await handler!(
      {},
      'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/remote.zip',
      sha256
    )) as { success: boolean; pluginId?: string };

    expect(res.success).toBe(true);
    expect(res.pluginId).toBe('remote-dlc');
  });

  it('install-dlc-from-url rejects disallowed URLs, disallowed redirects, oversized files, and sha256 mismatches', async () => {
    const handler = mocks.ipcHandlers.get('install-dlc-from-url');
    expect(handler).toBeDefined();

    const disallowed = (await handler!({}, 'https://evil.com/plugin.zip')) as { success: boolean; error?: string };
    expect(disallowed.success).toBe(false);

    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: 'https://evil.com/malware.zip' } })
    );
    const badRedirect = (await handler!(
      {},
      'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/remote.zip'
    )) as { success: boolean; error?: string };
    expect(badRedirect.success).toBe(false);
    expect(badRedirect.error).toContain('Redirect');

    fetchMock.mockResolvedValueOnce(
      new Response(Buffer.from('small'), {
        status: 200,
        headers: { 'content-length': String(MAX_DLC_BYTES + 1) },
      })
    );
    const tooLarge = (await handler!(
      {},
      'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/huge.zip'
    )) as { success: boolean; error?: string };
    expect(tooLarge.success).toBe(false);
    expect(tooLarge.error).toContain('25 MB');

    const sourceZip = path.join(workDir, 'mismatch.zip');
    createTempPluginZip(sourceZip, { id: 'remote-dlc', name: 'Remote', version: '1.0.0' });
    const zipBytes = fs.readFileSync(sourceZip);
    fetchMock.mockResolvedValueOnce(new Response(zipBytes, { status: 200 }));

    const badHash = (await handler!(
      {},
      'https://github.com/Introx19/Tessera-Desk-dlc/releases/download/v1.0.0/remote.zip',
      '0'.repeat(64)
    )) as { success: boolean; error?: string };
    expect(badHash.success).toBe(false);
    expect(badHash.error).toContain('SHA-256');
  });
});
