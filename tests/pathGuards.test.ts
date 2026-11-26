// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  isInside,
  isSafeFolderName,
  isSafePluginSubpath,
  getPluginMime,
  getPluginResponseHeaders,
  isSafeExternalUrl,
  resolvePluginRequestPath,
  resolveMediaRequestPath,
  isAllowedMediaPath,
  allowMediaFilePath,
  loadAllowedMediaPaths,
  isAllowedMediaFileRequest,
  validateZipEntries,
  findManifestEntry,
  isAllowedUploadUrl,
  validateUploadFile,
} from '../electron/modules/pathGuards';

const PLUGINS = 'C:\\Users\\Me\\AppData\\Roaming\\tesseradesk\\plugins';

describe('isInside', () => {
  it('accepts files inside the root and rejects everything else (windows)', () => {
    expect(isInside(PLUGINS, PLUGINS + '\\p1\\index.js', 'win32')).toBe(true);
    expect(isInside(PLUGINS, PLUGINS.toLowerCase() + '\\p1\\index.js', 'win32')).toBe(true); // регистр не важен
    expect(isInside(PLUGINS, PLUGINS, 'win32')).toBe(false); // сам корень не считается
    expect(isInside(PLUGINS, PLUGINS + '\\..\\secret.txt', 'win32')).toBe(false);
    expect(isInside(PLUGINS, 'C:\\Windows\\win.ini', 'win32')).toBe(false);
    expect(isInside(PLUGINS, 'D:\\plugins\\p1\\index.js', 'win32')).toBe(false);
    expect(isInside(PLUGINS, PLUGINS + '-evil\\x.js', 'win32')).toBe(false); // тот же префикс, другая папка
  });

  it('works for posix paths', () => {
    expect(isInside('/home/u/plugins', '/home/u/plugins/p1/index.js', 'posix')).toBe(true);
    expect(isInside('/home/u/plugins', '/home/u/plugins/../x', 'posix')).toBe(false);
    expect(isInside('/home/u/plugins', '/home/u/plugins-evil/x', 'posix')).toBe(false);
  });
});

describe('isSafeFolderName', () => {
  it('accepts plain names', () => {
    expect(isSafeFolderName('plugin_123', 'win32')).toBe(true);
    expect(isSafeFolderName('my plugin', 'win32')).toBe(true);
  });
  it('rejects traversal and separators', () => {
    for (const bad of ['..', '.', '../x', '..\\x', 'a/b', 'a\\b', '', 'x\0y', 'C:\\Windows', '/etc'] as unknown[]) {
      expect(isSafeFolderName(bad, 'win32')).toBe(false);
    }
    expect(isSafeFolderName(123, 'win32')).toBe(false);
    expect(isSafeFolderName(undefined, 'win32')).toBe(false);
    expect(isSafeFolderName('x'.repeat(201), 'win32')).toBe(false);
  });
});

describe('plugin:// requests', () => {
  it('maps the canonical URL to a windows path', () => {
    expect(resolvePluginRequestPath('plugin://localhost/C:/Users/Me/plugins/p1/index.js', 'win32')).toBe('C:\\Users\\Me\\plugins\\p1\\index.js');
    expect(resolvePluginRequestPath('plugin://localhost/C:/Users/My%20Name/p1/style.css', 'win32')).toBe('C:\\Users\\My Name\\p1\\style.css');
    expect(resolvePluginRequestPath('plugin://localhost/C%3A/Users/Me/p1/a.js?x=1#y', 'win32')).toBe('C:\\Users\\Me\\p1\\a.js');
  });

  it('rejects UNC paths, paths without a drive, bad encoding and NUL bytes', () => {
    expect(resolvePluginRequestPath('plugin://localhost//server/share/x.js', 'win32')).toBeNull();
    expect(resolvePluginRequestPath('plugin://localhost/Users/Me/x.js', 'win32')).toBeNull();
    expect(resolvePluginRequestPath('plugin://localhost/C/Users/Me/x.js', 'win32')).toBeNull();
    expect(resolvePluginRequestPath('plugin://localhost/C:/x%E0%A4%A.js', 'win32')).toBeNull();
    expect(resolvePluginRequestPath('plugin://localhost/C:/x%00.js', 'win32')).toBeNull();
  });

  it('works for posix', () => {
    expect(resolvePluginRequestPath('plugin://localhost/home/u/plugins/p1/index.js', 'posix')).toBe('/home/u/plugins/p1/index.js');
  });

  it('only serves known file types', () => {
    expect(getPluginMime('C:\\p\\index.js', 'win32')).toBe('application/javascript');
    expect(getPluginMime('C:\\p\\STYLE.CSS', 'win32')).toBe('text/css');
    expect(getPluginMime('C:\\p\\icon.png', 'win32')).toBe('image/png');
    expect(getPluginMime('C:\\p\\secrets.txt', 'win32')).toBeNull();
    expect(getPluginMime('C:\\p\\id_rsa', 'win32')).toBeNull();
    expect(getPluginMime('C:\\p\\a.js::$DATA', 'win32')).toBeNull(); // альтернативный поток NTFS
    expect(getPluginMime('C:\\p\\constructor', 'win32')).toBeNull(); // не путаем с Object.prototype
  });

  it('a request escaping the plugins folder is caught by isInside', () => {
    const p = resolvePluginRequestPath('plugin://localhost/C:/Users/Me/AppData/Roaming/tesseradesk/plugins/../../../../Windows/win.ini', 'win32');
    expect(p).not.toBeNull();
    expect(isInside(PLUGINS, p as string, 'win32')).toBe(false);
  });
});

describe('media:// requests', () => {
  it('accepts audio files by absolute drive path', () => {
    expect(resolveMediaRequestPath('media:///C:/Music/alarm.mp3', 'win32')).toBe('C:\\Music\\alarm.mp3');
    expect(resolveMediaRequestPath('media:///D:/Мои звуки/сигнал.WAV', 'win32')).toBe('D:\\Мои звуки\\сигнал.WAV');
    expect(resolveMediaRequestPath('media:///C:/My%20Music/a.ogg', 'win32')).toBe('C:\\My Music\\a.ogg');
  });

  it('rejects non-audio files (the old handler served anything)', () => {
    expect(resolveMediaRequestPath('media:///C:/Windows/win.ini', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///C:/Users/Me/Documents/passwords.txt', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///C:/Users/Me/.ssh/id_rsa', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///C:/x/sound.mp3.exe', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///C:/x/sound.mp3::$DATA', 'win32')).toBeNull();
  });

  it('rejects network (UNC) and drive-less paths', () => {
    expect(resolveMediaRequestPath('media://///server/share/a.mp3', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///\\\\server\\share\\a.mp3', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:////server/share/a.mp3', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///Users/Me/a.mp3', 'win32')).toBeNull();
  });

  it('rejects bad encoding and NUL bytes; posix needs an absolute path', () => {
    expect(resolveMediaRequestPath('media:///C:/x/%E0%A4%A.mp3', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:///C:/x/a%00.mp3', 'win32')).toBeNull();
    expect(resolveMediaRequestPath('media:////home/u/a.mp3', 'posix')).toBe('/home/u/a.mp3');
    expect(resolveMediaRequestPath('media:///relative/a.mp3', 'posix')).toBeNull();
    expect(resolveMediaRequestPath('media://////server/a.mp3', 'posix')).toBeNull();
  });
});

describe('plugin ZIP validation', () => {
  const root = PLUGINS + '\\plugin_1';
  const e = (entryName: string, size = 10) => ({ entryName, header: { size } });

  it('accepts a normal plugin', () => {
    expect(validateZipEntries([e('manifest.json'), e('index.js'), e('assets/icon.png')], root, 'win32').ok).toBe(true);
    expect(validateZipEntries([e('myplugin/'), e('myplugin/manifest.json')], root, 'win32').ok).toBe(true);
  });

  it('rejects Zip Slip entries', () => {
    for (const bad of ['../evil.js', '..\\evil.js', 'a/../../evil.js', '/etc/passwd', '\\Windows\\x', 'C:\\Windows\\x.dll', 'C:/x']) {
      expect(validateZipEntries([e('manifest.json'), e(bad)], root, 'win32').ok).toBe(false);
    }
  });

  it('rejects archives that are too big or have too many files', () => {
    expect(validateZipEntries([e('a.bin', 60 * 1024 * 1024)], root, 'win32').ok).toBe(false);
    const many = Array.from({ length: 501 }, (_, i) => e(`f${i}.js`));
    expect(validateZipEntries(many, root, 'win32').ok).toBe(false);
  });

  it('finds the manifest only at the root or one folder deep', () => {
    expect(findManifestEntry([{ entryName: 'index.js' }, { entryName: 'manifest.json' }])?.entryName).toBe('manifest.json');
    expect(findManifestEntry([{ entryName: 'plug/manifest.json' }])?.entryName).toBe('plug/manifest.json');
    expect(findManifestEntry([{ entryName: 'plug\\manifest.json' }])?.entryName).toBe('plug\\manifest.json');
    expect(findManifestEntry([{ entryName: 'a/b/manifest.json' }])).toBeUndefined();
    expect(findManifestEntry([{ entryName: 'evil_manifest.json' }])).toBeUndefined();
    expect(findManifestEntry([{ entryName: 'plug/x_manifest.json' }])).toBeUndefined();
  });
});

describe('upload (webhook) validation', () => {
  it('allows only the project backend over https', () => {
    expect(isAllowedUploadUrl('https://tesseradesk-backend.vercel.app/api/plugin-submit')).toBe(true);
    expect(isAllowedUploadUrl('https://tesseradesk-backend.vercel.app/api/plugin-submit?x=1')).toBe(true);
    for (const bad of [
      'http://tesseradesk-backend.vercel.app/api/plugin-submit',
      'https://evil.example/api/plugin-submit',
      'https://tesseradesk-backend.vercel.app.evil.example/api/plugin-submit',
      'https://tesseradesk-backend.vercel.app/api/other',
      'https://user:pw@tesseradesk-backend.vercel.app/api/plugin-submit',
      'file:///C:/x',
      'not a url',
      '',
    ]) {
      expect(isAllowedUploadUrl(bad)).toBe(false);
    }
    expect(isAllowedUploadUrl(undefined)).toBe(false);
  });

  it('allows only real zip files of sane size', () => {
    const PK = new Uint8Array([0x50, 0x4b, 3, 4]);
    expect(validateUploadFile('C:\\x\\plugin.zip', 1000, PK, 'win32').ok).toBe(true);
    expect(validateUploadFile('C:\\x\\plugin.ZIP', 1000, PK, 'win32').ok).toBe(true);
    expect(validateUploadFile('C:\\Users\\Me\\.ssh\\id_rsa', 1000, PK, 'win32').ok).toBe(false);
    expect(validateUploadFile('C:\\x\\plugin.zip', 0, PK, 'win32').ok).toBe(false);
    expect(validateUploadFile('C:\\x\\plugin.zip', 26 * 1024 * 1024, PK, 'win32').ok).toBe(false);
    expect(validateUploadFile('C:\\x\\plugin.zip', 1000, new Uint8Array([1, 2, 3]), 'win32').ok).toBe(false);
    expect(validateUploadFile('C:\\x\\plugin.zip', 1000, new Uint8Array([]), 'win32').ok).toBe(false);
    expect(validateUploadFile(42, 1000, PK, 'win32').ok).toBe(false);
  });
});

describe('media:// explicit allowlist', () => {
  it('validates media paths safely across platforms', () => {
    expect(isAllowedMediaPath('C:\\Music\\alarm.mp3', 'win32')).toBe(true);
    expect(isAllowedMediaPath('/home/user/alarm.ogg', 'posix')).toBe(true);
    expect(isAllowedMediaPath('C:\\Plugins\\p.zip', 'win32')).toBe(false);
    expect(isAllowedMediaPath('\\\\server\\share\\alarm.mp3', 'win32')).toBe(false);
    expect(isAllowedMediaPath('relative\\alarm.mp3', 'win32')).toBe(false);
    expect(isAllowedMediaPath('C:\\Music\\a\0.mp3', 'win32')).toBe(false);
  });

  it('rejects un-allowlisted audio when requireExplicitAllowlist=true and allows allowlisted files', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-media-allow-'));
    try {
      const unlisted = path.join(tmpDir, 'unlisted-track.mp3');
      const listed = path.join(tmpDir, 'Custom-Bell.WAV');
      const nonAudio = path.join(tmpDir, 'secret.txt');

      expect(isAllowedMediaFileRequest(unlisted, true)).toBe(false);
      expect(isAllowedMediaFileRequest(unlisted, false)).toBe(true);

      allowMediaFilePath(listed);
      expect(isAllowedMediaFileRequest(listed, true)).toBe(true);
      expect(isAllowedMediaFileRequest(listed.replace(/\\/g, '/').toLowerCase(), true)).toBe(true);
      expect(isAllowedMediaFileRequest(unlisted, true)).toBe(false);

      allowMediaFilePath(nonAudio);
      expect(isAllowedMediaFileRequest(nonAudio, true)).toBe(false);
      expect(isAllowedMediaFileRequest(nonAudio, false)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('persists and loads allowed media paths cleanly and handles corrupt JSON gracefully', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-media-persist-'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const persistFile = path.join(tmpDir, 'allowed-media.json');
      const savedAudio = path.join(tmpDir, 'persisted-tone.ogg');
      const loadedAudio = path.join(tmpDir, 'loaded-from-disk.flac');

      // Missing persist file is ignored cleanly
      loadAllowedMediaPaths(persistFile);
      expect(isAllowedMediaFileRequest(savedAudio, true)).toBe(false);

      allowMediaFilePath(savedAudio, persistFile);
      expect(fs.existsSync(persistFile)).toBe(true);
      const written = JSON.parse(fs.readFileSync(persistFile, 'utf-8')) as unknown;
      expect(Array.isArray(written)).toBe(true);
      expect(written).toContain(path.resolve(savedAudio).toLowerCase());

      // Simulate loading an entry persisted from a prior session
      const diskFile = path.join(tmpDir, 'prior-session.json');
      fs.writeFileSync(diskFile, JSON.stringify([loadedAudio, '\\\\server\\share\\bad.mp3', 123]), 'utf-8');
      loadAllowedMediaPaths(diskFile);
      expect(isAllowedMediaFileRequest(loadedAudio, true)).toBe(true);

      // Corrupt JSON does not throw
      const corruptFile = path.join(tmpDir, 'corrupt.json');
      fs.writeFileSync(corruptFile, '{not-valid-json', 'utf-8');
      loadAllowedMediaPaths(corruptFile);
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('isSafePluginSubpath', () => {
  it('allows relative subpaths strictly inside the plugin folder', () => {
    expect(isSafePluginSubpath(PLUGINS + '\\p1', 'index.js', 'win32')).toBe(true);
    expect(isSafePluginSubpath(PLUGINS + '\\p1', 'dist/main.mjs', 'win32')).toBe(true);
    expect(isSafePluginSubpath(PLUGINS + '\\p1', './index.js', 'win32')).toBe(true);
    expect(isSafePluginSubpath('/home/u/plugins/p1', 'dist/index.js', 'posix')).toBe(true);
  });

  it('rejects traversal, absolute paths, empty strings, and NUL bytes', () => {
    for (const bad of ['../../evil.js', '../p2/index.js', 'sub/../../evil.js', '/etc/passwd', 'C:\\Windows\\evil.js', '', '.', 'a\0b.js']) {
      expect(isSafePluginSubpath(PLUGINS + '\\p1', bad, 'win32')).toBe(false);
    }
    expect(isSafePluginSubpath(PLUGINS + '\\p1', 123, 'win32')).toBe(false);
    expect(isSafePluginSubpath(PLUGINS + '\\p1', undefined, 'win32')).toBe(false);
  });
});

describe('isSafeExternalUrl', () => {
  it('accepts valid http and https URLs within length bounds', () => {
    expect(isSafeExternalUrl('https://example.com')).toBe(true);
    expect(isSafeExternalUrl('https://example.com/docs?page=1#top')).toBe(true);
    expect(isSafeExternalUrl('http://localhost:3000/status')).toBe(true);
    expect(isSafeExternalUrl('HTTPS://EXAMPLE.COM/Path')).toBe(true);

    const exact2048 = 'https://example.com/' + 'a'.repeat(2048 - 'https://example.com/'.length);
    expect(exact2048.length).toBe(2048);
    expect(isSafeExternalUrl(exact2048)).toBe(true);
  });

  it('rejects dangerous protocols, custom URIs, malformed URLs, control characters, and oversized strings', () => {
    const rejected: unknown[] = [
      'file:///C:/Windows/System32/calc.exe',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'plugin://localhost/C:/plugins/p1/index.js',
      'ms-msdt:/id PCWDiagnostic /skip force',
      'customapp://open/something',
      'mailto:user@example.com',
      'vbscript:msgbox(1)',
      'https://example.com/\x00',
      'https://example.com/\n',
      'https://example.com/\r\n',
      'https://example.com/\tfoo',
      'https://example.com/\x1f',
      'https://example.com/\x7f',
      'java\tscript:alert(1)',
      'https://example.com/' + 'a'.repeat(2029), // 2049 chars
      '',
      'not a url',
      '//example.com/path',
      'https://',
      'http://',
      null,
      undefined,
      12345,
      { url: 'https://example.com' },
    ];

    for (const bad of rejected) {
      expect(isSafeExternalUrl(bad)).toBe(false);
    }
  });
});

describe('getPluginResponseHeaders', () => {
  it('sets Access-Control-Allow-Origin: * only for image/* MIME types', () => {
    for (const imageMime of ['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/x-icon']) {
      expect(getPluginResponseHeaders(imageMime)).toEqual({
        'Content-Type': imageMime,
        'X-Content-Type-Options': 'nosniff',
        'Access-Control-Allow-Origin': '*',
      });
    }
  });

  it('omits Access-Control-Allow-Origin for non-image MIME types', () => {
    for (const nonImageMime of ['application/javascript', 'application/json', 'text/css', 'font/woff', 'font/woff2', 'font/ttf']) {
      const headers = getPluginResponseHeaders(nonImageMime);
      expect(headers).toEqual({
        'Content-Type': nonImageMime,
        'X-Content-Type-Options': 'nosniff',
      });
      expect(headers).not.toHaveProperty('Access-Control-Allow-Origin');
    }
  });
});
