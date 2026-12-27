import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockState = vi.hoisted(() => ({
  dwmSetWindowAttribute: vi.fn(() => 0),
  getSystemMetrics: vi.fn((idx: number) => {
    if (idx === 76) return -1080; // SM_XVIRTUALSCREEN
    if (idx === 77) return 0;     // SM_YVIRTUALSCREEN
    if (idx === 78) return 4;     // SM_CXVIRTUALSCREEN (small test width)
    if (idx === 79) return 3;     // SM_CYVIRTUALSCREEN (small test height)
    return 0;
  }),
  getDC: vi.fn(() => 101),
  releaseDC: vi.fn(() => 1),
  createCompatibleDC: vi.fn(() => 202),
  createCompatibleBitmap: vi.fn(() => 303),
  selectObject: vi.fn(() => 404),
  bitBlt: vi.fn(() => 1),
  getDIBits: vi.fn((_hdc: unknown, _hbm: unknown, _start: number, cLines: number, pixelBuf: Buffer) => {
    // Fill BGRA with alpha=0 to verify captureWin32VirtualDesktop forces alpha=255
    for (let i = 0; i < pixelBuf.length; i += 4) {
      pixelBuf[i] = 10;
      pixelBuf[i + 1] = 20;
      pixelBuf[i + 2] = 30;
      pixelBuf[i + 3] = 0;
    }
    return cLines;
  }),
  deleteObject: vi.fn(() => 1),
  deleteDC: vi.fn(() => 1),
  createFromBitmap: vi.fn((buf: Buffer, size: { width: number; height: number }) => ({
    isEmpty: () => false,
    toDataURL: () => `data:image/png;base64,w=${size.width},h=${size.height},a0=${buf[3]}`,
  })),
}));

vi.mock('electron', () => ({
  nativeImage: {
    createFromBitmap: mockState.createFromBitmap,
  },
}));

vi.mock('koffi', () => ({
  default: {
    load: (dll: string) => ({
      func: (sig: string) => {
        if (dll === 'dwmapi.dll' && sig.includes('DwmSetWindowAttribute')) return mockState.dwmSetWindowAttribute;
        if (dll === 'user32.dll' && sig.includes('GetSystemMetrics')) return mockState.getSystemMetrics;
        if (dll === 'user32.dll' && sig.includes('GetDC')) return mockState.getDC;
        if (dll === 'user32.dll' && sig.includes('ReleaseDC')) return mockState.releaseDC;
        if (dll === 'gdi32.dll' && sig.includes('CreateCompatibleDC')) return mockState.createCompatibleDC;
        if (dll === 'gdi32.dll' && sig.includes('CreateCompatibleBitmap')) return mockState.createCompatibleBitmap;
        if (dll === 'gdi32.dll' && sig.includes('SelectObject')) return mockState.selectObject;
        if (dll === 'gdi32.dll' && sig.includes('BitBlt')) return mockState.bitBlt;
        if (dll === 'gdi32.dll' && sig.includes('GetDIBits')) return mockState.getDIBits;
        if (dll === 'gdi32.dll' && sig.includes('DeleteObject')) return mockState.deleteObject;
        if (dll === 'gdi32.dll' && sig.includes('DeleteDC')) return mockState.deleteDC;
        throw new Error(`Unexpected Win32 binding: ${dll} -> ${sig}`);
      },
    }),
  },
}));

import {
  disableDwmTransitions,
  captureWin32VirtualDesktop,
  _resetWin32CaptureCacheForTests,
  _setKoffiLoaderForTests,
} from '../electron/modules/win32Capture';

describe('win32Capture', () => {
  const origPlatform = process.platform;

  beforeEach(() => {
    vi.clearAllMocks();
    _resetWin32CaptureCacheForTests();
    _setKoffiLoaderForTests(() => ({
      load: (dll: string) => ({
        func: (sig: string) => {
          if (dll === 'dwmapi.dll' && sig.includes('DwmSetWindowAttribute')) return mockState.dwmSetWindowAttribute;
          if (dll === 'user32.dll' && sig.includes('GetSystemMetrics')) return mockState.getSystemMetrics;
          if (dll === 'user32.dll' && sig.includes('GetDC')) return mockState.getDC;
          if (dll === 'user32.dll' && sig.includes('ReleaseDC')) return mockState.releaseDC;
          if (dll === 'gdi32.dll' && sig.includes('CreateCompatibleDC')) return mockState.createCompatibleDC;
          if (dll === 'gdi32.dll' && sig.includes('CreateCompatibleBitmap')) return mockState.createCompatibleBitmap;
          if (dll === 'gdi32.dll' && sig.includes('SelectObject')) return mockState.selectObject;
          if (dll === 'gdi32.dll' && sig.includes('BitBlt')) return mockState.bitBlt;
          if (dll === 'gdi32.dll' && sig.includes('GetDIBits')) return mockState.getDIBits;
          if (dll === 'gdi32.dll' && sig.includes('DeleteObject')) return mockState.deleteObject;
          if (dll === 'gdi32.dll' && sig.includes('DeleteDC')) return mockState.deleteDC;
          throw new Error(`Unexpected Win32 binding: ${dll} -> ${sig}`);
        },
      }),
    }) as unknown as typeof import('koffi'));
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  });

  afterEach(() => {
    _resetWin32CaptureCacheForTests();
    Object.defineProperty(process, 'platform', { value: origPlatform, configurable: true });
  });

  it('disableDwmTransitions sets DWMWA_TRANSITIONS_FORCEDISABLED=1 for valid BrowserWindow', () => {
    const hwndBuf = Buffer.alloc(8);
    hwndBuf.writeBigUInt64LE(0x123456n, 0);
    const fakeWin = {
      isDestroyed: () => false,
      getNativeWindowHandle: () => hwndBuf,
    } as unknown as import('electron').BrowserWindow;

    const ok = disableDwmTransitions(fakeWin);
    expect(ok).toBe(true);
    expect(mockState.dwmSetWindowAttribute).toHaveBeenCalledTimes(1);
    const [hwnd, attr, valArr, cb] = mockState.dwmSetWindowAttribute.mock.calls[0];
    expect(hwnd).toBe(0x123456n);
    expect(attr).toBe(3);
    expect(valArr[0]).toBe(1);
    expect(cb).toBe(4);
  });

  it('disableDwmTransitions returns false on non-win32 or destroyed window', () => {
    Object.defineProperty(process, 'platform', { value: 'linux', configurable: true });
    expect(disableDwmTransitions(null)).toBe(false);
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    expect(disableDwmTransitions({ isDestroyed: () => true } as unknown as import('electron').BrowserWindow)).toBe(false);
  });

  it('captureWin32VirtualDesktop captures virtual bounds, forces alpha=255, and cleans up GDI handles', () => {
    const res = captureWin32VirtualDesktop();
    expect(res).toEqual({
      dataUrl: 'data:image/png;base64,w=4,h=3,a0=255',
      bounds: { x: -1080, y: 0, width: 4, height: 3 },
    });
    expect(mockState.bitBlt).toHaveBeenCalledWith(202, 0, 0, 4, 3, 101, -1080, 0, 0x00cc0020);
    expect(mockState.getDIBits).toHaveBeenCalledTimes(1);
    const bmiBuf = mockState.getDIBits.mock.calls[0][5] as Buffer;
    expect(bmiBuf.readUInt32LE(0)).toBe(40);
    expect(bmiBuf.readInt32LE(4)).toBe(4);
    expect(bmiBuf.readInt32LE(8)).toBe(-3); // top-down DIB

    // Cleanup verified
    expect(mockState.selectObject).toHaveBeenCalledWith(202, 404);
    expect(mockState.deleteObject).toHaveBeenCalledWith(303);
    expect(mockState.deleteDC).toHaveBeenCalledWith(202);
    expect(mockState.releaseDC).toHaveBeenCalledWith(0, 101);
  });
});
