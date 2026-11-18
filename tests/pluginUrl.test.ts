// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { pluginFileUrl } from '../src/utils/pluginUrl';
import { resolvePluginRequestPath, getPluginMime } from '../electron/modules/pathGuards';

describe('pluginFileUrl', () => {
  it('builds the canonical URL', () => {
    expect(pluginFileUrl('C:\\Users\\Me\\AppData\\Roaming\\tesseradesk\\plugins\\p1\\index.js'))
      .toBe('plugin://localhost/C:/Users/Me/AppData/Roaming/tesseradesk/plugins/p1/index.js');
    expect(pluginFileUrl('C:\\Users\\Me\\plugins\\p1', 'style.css')).toBe('plugin://localhost/C:/Users/Me/plugins/p1/style.css');
  });

  it('encodes spaces and special characters, but keeps the drive colon', () => {
    const url = pluginFileUrl('C:\\Users\\My Name\\plugins\\p&1', 'a"b.js');
    expect(url).toBe('plugin://localhost/C:/Users/My%20Name/plugins/p%261/a%22b.js');
    expect(url).not.toMatch(/["<> ]/);
  });

  it('round-trips through the main process resolver', () => {
    const dir = 'C:\\Users\\Мой Пользователь\\AppData\\Roaming\\tesseradesk\\plugins\\plugin_123';
    const url = pluginFileUrl(dir, 'assets/icon.png');
    expect(resolvePluginRequestPath(url, 'win32')).toBe(dir + '\\assets\\icon.png');
    expect(getPluginMime(resolvePluginRequestPath(url, 'win32') as string, 'win32')).toBe('image/png');
  });

  it('does not let a relative part escape through encoding tricks (the guard is isInside in main.ts)', () => {
    const url = pluginFileUrl('C:\\plugins\\p1', '..\\..\\Windows\\win.ini');
    // сам адрес строится, но путь после разбора выходит за папку плагина, и это ловит isInside в main.ts
    expect(resolvePluginRequestPath(url, 'win32')).toBe('C:\\plugins\\p1\\..\\..\\Windows\\win.ini');
  });
});
