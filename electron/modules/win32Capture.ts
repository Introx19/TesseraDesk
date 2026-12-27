import { createRequire } from 'node:module';
import { nativeImage, type BrowserWindow } from 'electron';

const SM_XVIRTUALSCREEN = 76;
const SM_YVIRTUALSCREEN = 77;
const SM_CXVIRTUALSCREEN = 78;
const SM_CYVIRTUALSCREEN = 79;

const SRCCOPY = 0x00cc0020;
const DIB_RGB_COLORS = 0;
const DWMWA_TRANSITIONS_FORCEDISABLED = 3;

export interface VirtualDesktopCapture {
  dataUrl: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

interface Win32Bindings {
  DwmSetWindowAttribute: (hwnd: number | bigint, attr: number, pvAttr: Int32Array, cbAttr: number) => number;
  GetSystemMetrics: (nIndex: number) => number;
  GetDC: (hWnd: number) => number | bigint;
  ReleaseDC: (hWnd: number, hDC: number | bigint) => number;
  CreateCompatibleDC: (hdc: number | bigint) => number | bigint;
  CreateCompatibleBitmap: (hdc: number | bigint, cx: number, cy: number) => number | bigint;
  SelectObject: (hdc: number | bigint, h: number | bigint) => number | bigint;
  BitBlt: (
    hdc: number | bigint,
    x: number,
    y: number,
    cx: number,
    cy: number,
    hdcSrc: number | bigint,
    x1: number,
    y1: number,
    rop: number,
  ) => number;
  GetDIBits: (
    hdc: number | bigint,
    hbm: number | bigint,
    start: number,
    cLines: number,
    lpvBits: Buffer,
    lpbmi: Buffer,
    usage: number,
  ) => number;
  DeleteObject: (ho: number | bigint) => number;
  DeleteDC: (hdc: number | bigint) => number;
}

let cachedBindings: Win32Bindings | null = null;
let customKoffiLoader: (() => typeof import('koffi')) | null = null;

function getBindings(): Win32Bindings | null {
  if (process.platform !== 'win32') return null;
  if (cachedBindings) return cachedBindings;

  try {
    const koffi = customKoffiLoader
      ? customKoffiLoader()
      : (createRequire(import.meta.url)('koffi') as typeof import('koffi'));

    const dwmapi = koffi.load('dwmapi.dll');
    const user32 = koffi.load('user32.dll');
    const gdi32 = koffi.load('gdi32.dll');

    cachedBindings = {
      DwmSetWindowAttribute: dwmapi.func(
        'long __stdcall DwmSetWindowAttribute(uintptr_t hwnd, uint32_t dwAttribute, const int32_t *pvAttribute, uint32_t cbAttribute)',
      ),
      GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int nIndex)'),
      GetDC: user32.func('uintptr_t __stdcall GetDC(uintptr_t hWnd)'),
      ReleaseDC: user32.func('int __stdcall ReleaseDC(uintptr_t hWnd, uintptr_t hDC)'),
      CreateCompatibleDC: gdi32.func('uintptr_t __stdcall CreateCompatibleDC(uintptr_t hdc)'),
      CreateCompatibleBitmap: gdi32.func('uintptr_t __stdcall CreateCompatibleBitmap(uintptr_t hdc, int cx, int cy)'),
      SelectObject: gdi32.func('uintptr_t __stdcall SelectObject(uintptr_t hdc, uintptr_t h)'),
      BitBlt: gdi32.func(
        'int __stdcall BitBlt(uintptr_t hdc, int x, int y, int cx, int cy, uintptr_t hdcSrc, int x1, int y1, uint32_t rop)',
      ),
      GetDIBits: gdi32.func(
        'int __stdcall GetDIBits(uintptr_t hdc, uintptr_t hbm, uint32_t start, uint32_t cLines, uint8_t *lpvBits, uint8_t *lpbmi, uint32_t usage)',
      ),
      DeleteObject: gdi32.func('int __stdcall DeleteObject(uintptr_t ho)'),
      DeleteDC: gdi32.func('int __stdcall DeleteDC(uintptr_t hdc)'),
    };

    return cachedBindings;
  } catch {
    return null;
  }
}

export function _resetWin32CaptureCacheForTests(): void {
  cachedBindings = null;
  customKoffiLoader = null;
}

export function _setKoffiLoaderForTests(loader: (() => typeof import('koffi')) | null): void {
  customKoffiLoader = loader;
  cachedBindings = null;
}

/**
 * Disables DWM minimize/restore/show/hide transition animations on a BrowserWindow.
 * Prevents Windhawk "Windows Animations" or DWM from fading/animating overlay windows.
 */
export function disableDwmTransitions(win: BrowserWindow | null | undefined): boolean {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) return false;
  const bindings = getBindings();
  if (!bindings) return false;

  try {
    const hwndBuf = win.getNativeWindowHandle();
    const hwnd = hwndBuf.length >= 8 ? hwndBuf.readBigUInt64LE(0) : hwndBuf.readUInt32LE(0);
    const value = new Int32Array([1]);
    const hr = bindings.DwmSetWindowAttribute(hwnd, DWMWA_TRANSITIONS_FORCEDISABLED, value, 4);
    return hr === 0;
  } catch {
    return false;
  }
}

/**
 * Captures the entire Windows virtual desktop (all monitors in their exact layout)
 * using Win32 GDI BitBlt + GetDIBits, bypassing Electron desktopCapturer quirks.
 */
export function captureWin32VirtualDesktop(): VirtualDesktopCapture | null {
  if (process.platform !== 'win32') return null;
  const bindings = getBindings();
  if (!bindings) return null;

  let screenDC: number | bigint = 0;
  let memDC: number | bigint = 0;
  let hBitmap: number | bigint = 0;
  let oldObj: number | bigint = 0;

  try {
    const x = bindings.GetSystemMetrics(SM_XVIRTUALSCREEN);
    const y = bindings.GetSystemMetrics(SM_YVIRTUALSCREEN);
    const width = bindings.GetSystemMetrics(SM_CXVIRTUALSCREEN);
    const height = bindings.GetSystemMetrics(SM_CYVIRTUALSCREEN);

    if (width <= 0 || height <= 0) return null;

    screenDC = bindings.GetDC(0);
    if (!screenDC) return null;

    memDC = bindings.CreateCompatibleDC(screenDC);
    if (!memDC) return null;

    hBitmap = bindings.CreateCompatibleBitmap(screenDC, width, height);
    if (!hBitmap) return null;

    oldObj = bindings.SelectObject(memDC, hBitmap);
    const bltOk = bindings.BitBlt(memDC, 0, 0, width, height, screenDC, x, y, SRCCOPY);
    if (!bltOk) return null;

    const bmi = Buffer.alloc(40);
    bmi.writeUInt32LE(40, 0); // biSize
    bmi.writeInt32LE(width, 4); // biWidth
    bmi.writeInt32LE(-height, 8); // biHeight (negative = top-down DIB)
    bmi.writeUInt16LE(1, 12); // biPlanes
    bmi.writeUInt16LE(32, 14); // biBitCount (BGRA)
    bmi.writeUInt32LE(0, 16); // biCompression (BI_RGB)

    const pixelBuf = Buffer.allocUnsafe(width * height * 4);
    const scanLines = bindings.GetDIBits(memDC, hBitmap, 0, height, pixelBuf, bmi, DIB_RGB_COLORS);
    if (scanLines <= 0) return null;

    // Force opaque alpha channel so dead zones / composited pixels never render transparent/white
    for (let i = 3; i < pixelBuf.length; i += 4) {
      pixelBuf[i] = 255;
    }

    const image = nativeImage.createFromBitmap(pixelBuf, { width, height });
    if (image.isEmpty()) return null;

    return {
      dataUrl: image.toDataURL(),
      bounds: { x, y, width, height },
    };
  } catch {
    return null;
  } finally {
    try {
      if (memDC && oldObj) bindings.SelectObject(memDC, oldObj);
    } catch {
      // ignore cleanup error
    }
    try {
      if (hBitmap) bindings.DeleteObject(hBitmap);
    } catch {
      // ignore cleanup error
    }
    try {
      if (memDC) bindings.DeleteDC(memDC);
    } catch {
      // ignore cleanup error
    }
    try {
      if (screenDC) bindings.ReleaseDC(0, screenDC);
    } catch {
      // ignore cleanup error
    }
  }
}
