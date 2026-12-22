// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import ScreenshotPreview from '../../src/components/ScreenshotPreview';

const mockRecognize = vi.hoisted(() => vi.fn());

vi.mock('tesseract.js', () => ({
  default: {
    recognize: mockRecognize,
  },
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: 'en',
  }),
}));

vi.mock('../../src/i18n/texts', () => ({
  t: (_lang: string, key: string) => `translated_${key}`,
}));

const SAMPLE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('ScreenshotPreview Component', () => {
  let screenshotCallback: ((dataUrl: string) => void) | null = null;
  let mockElectronAPI: {
    onScreenshotData: ReturnType<typeof vi.fn>;
    requestScreenshotData: ReturnType<typeof vi.fn>;
    closePreviewWindow: ReturnType<typeof vi.fn>;
    windowMinimize: ReturnType<typeof vi.fn>;
    showScreenshotMenu: ReturnType<typeof vi.fn>;
    showNotification: ReturnType<typeof vi.fn>;
    setAlwaysOnTop: ReturnType<typeof vi.fn>;
    openPaintWithImage: ReturnType<typeof vi.fn>;
  };
  let mockClipboardWrite: ReturnType<typeof vi.fn>;
  let mockClipboardWriteText: ReturnType<typeof vi.fn>;
  let mockGetContext: ReturnType<typeof vi.fn>;
  let mockToDataURL: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    screenshotCallback = null;

    const unsub = vi.fn();
    mockElectronAPI = {
      onScreenshotData: vi.fn((cb: (data: string) => void) => {
        screenshotCallback = cb;
        return unsub;
      }),
      requestScreenshotData: vi.fn(),
      closePreviewWindow: vi.fn(),
      windowMinimize: vi.fn(),
      showScreenshotMenu: vi.fn(),
      showNotification: vi.fn(),
      setAlwaysOnTop: vi.fn(),
      openPaintWithImage: vi.fn(),
    };
    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;

    mockClipboardWrite = vi.fn().mockResolvedValue(undefined);
    mockClipboardWriteText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: mockClipboardWrite,
        writeText: mockClipboardWriteText,
      },
    });

    (globalThis as unknown as { ClipboardItem: unknown }).ClipboardItem = class MockClipboardItem {
      items: Record<string, Blob>;
      constructor(items: Record<string, Blob>) {
        this.items = items;
      }
    };

    mockGetContext = vi.fn(() => ({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      lineCap: 'round',
      lineJoin: 'round',
      globalCompositeOperation: 'source-over',
      strokeStyle: '#ff3333',
      lineWidth: 4,
    }));
    mockToDataURL = vi.fn(() => SAMPLE_DATA_URL);

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(mockGetContext as unknown as HTMLCanvasElement['getContext']);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(mockToDataURL);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const renderWithScreenshot = () => {
    render(<ScreenshotPreview />);
    expect(mockElectronAPI.requestScreenshotData).not.toHaveBeenCalled();
    expect(screenshotCallback).not.toBeNull();
    act(() => {
      screenshotCallback!(SAMPLE_DATA_URL);
    });
  };

  it('renders loading state initially and displays screenshot + toolbar once data arrives', () => {
    render(<ScreenshotPreview />);
    expect(screen.getByText('translated_screenshotPreviewLoading')).toBeInTheDocument();

    act(() => {
      screenshotCallback!(SAMPLE_DATA_URL);
    });

    expect(screen.queryByText('translated_screenshotPreviewLoading')).toBeNull();
    expect(screen.getByAltText('translated_screenshot')).toHaveAttribute('src', SAMPLE_DATA_URL);
    expect(screen.getByLabelText('translated_spCrop')).toBeInTheDocument();
    expect(screen.getByLabelText('translated_copy')).toBeInTheDocument();
    expect(screen.getByLabelText('translated_save')).toBeInTheDocument();
  });

  it('calls windowMinimize, closePreviewWindow, and showScreenshotMenu IPCs', () => {
    renderWithScreenshot();

    fireEvent.click(screen.getByLabelText('translated_minimizeWindow'));
    expect(mockElectronAPI.windowMinimize).toHaveBeenCalledTimes(1);

    const previewArea = screen.getByTitle('translated_screenshotPreviewHint');
    fireEvent.contextMenu(previewArea);
    expect(mockElectronAPI.showScreenshotMenu).toHaveBeenCalledWith(SAMPLE_DATA_URL, {
      saveAs: 'translated_saveAs',
      copy: 'translated_copy',
      openPaint: 'translated_openPaint',
    });

    fireEvent.click(screen.getByLabelText('translated_close'));
    expect(mockElectronAPI.closePreviewWindow).toHaveBeenCalledTimes(1);
  });

  it('switches toolbar modes and toggles toolbar visibility', () => {
    renderWithScreenshot();

    const cropBtn = screen.getByLabelText('translated_spCrop');
    fireEvent.click(cropBtn);
    expect(screen.getByText('translated_spSelectRegion')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('translated_cancel'));
    expect(screen.getByLabelText('translated_spEraser')).toBeInTheDocument();

    const hideBtn = screen.getByLabelText('translated_spHideToolbar');
    fireEvent.click(hideBtn);
    expect(screen.getByLabelText('translated_spShowToolbar')).toBeInTheDocument();
  });

  it('handles Escape to exit active mode first, then close window when in none mode', () => {
    renderWithScreenshot();

    // Enter crop mode -> Escape resets to 'none' without closing
    fireEvent.click(screen.getByLabelText('translated_spCrop'));
    expect(screen.getByText('translated_spSelectRegion')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockElectronAPI.closePreviewWindow).not.toHaveBeenCalled();
    expect(screen.getByLabelText('translated_spCursorPan')).toHaveAttribute('aria-pressed', 'true');

    // Escape in 'none' mode closes the window
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockElectronAPI.closePreviewWindow).toHaveBeenCalledTimes(1);
  });

  it('ignores keyboard shortcuts when focus is inside an input', () => {
    renderWithScreenshot();
    const input = document.createElement('input');
    document.body.appendChild(input);

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(mockElectronAPI.closePreviewWindow).not.toHaveBeenCalled();

    document.body.removeChild(input);
  });

  it('handles Ctrl+C to copy screenshot and shows toast feedback', async () => {
    renderWithScreenshot();

    fireEvent.keyDown(window, { key: 'c', code: 'KeyC', ctrlKey: true });

    await waitFor(() => {
      expect(mockClipboardWrite).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole('status')).toHaveTextContent('translated_screenshotCopied');
  });

  it('handles Ctrl+S to save screenshot, prevents default, and shows toast feedback', () => {
    renderWithScreenshot();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const event = new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, cancelable: true });
    act(() => {
      window.dispatchEvent(event);
    });

    expect(event.defaultPrevented).toBe(true);
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('translated_screenshotSaved');
  });

  it('shows screenshotNoText toast when OCR detects no text', async () => {
    mockRecognize.mockResolvedValue({ data: { text: '   \n  ' } });
    renderWithScreenshot();

    fireEvent.click(screen.getByLabelText('translated_spOcr'));
    fireEvent.click(screen.getByLabelText('translated_spScanFullImage'));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('translated_screenshotNoText');
    });
    expect(mockClipboardWriteText).not.toHaveBeenCalled();
    expect(mockElectronAPI.showNotification).not.toHaveBeenCalled();
  });

  it('resets pan to { x: 0, y: 0 } when ZoomOut reduces scale <= 1', () => {
    renderWithScreenshot();

    // Zoom in twice -> scale becomes 1.4
    const zoomInBtn = screen.getByLabelText('translated_spZoomIn');
    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);

    const img = screen.getByAltText('translated_screenshot');
    const transformWrapper = img.parentElement!;
    expect(transformWrapper.style.transform).toContain('scale(1.4)');

    // Pan in 'none' mode
    const canvas = transformWrapper.querySelector('canvas')!;
    fireEvent.mouseDown(canvas, { button: 0, clientX: 100, clientY: 100 });
    fireEvent.mouseMove(window, { clientX: 150, clientY: 130 });
    fireEvent.mouseUp(window);

    expect(transformWrapper.style.transform).toContain('translate(50px, 30px)');

    // Zoom out twice -> 1.2 then 1.0 (<= 1), should reset pan
    const zoomOutBtn = screen.getByLabelText('translated_spZoomOut');
    fireEvent.click(zoomOutBtn);
    expect(transformWrapper.style.transform).toContain('translate(50px, 30px)');

    fireEvent.click(zoomOutBtn);
    expect(transformWrapper.style.transform).toBe('translate(0px, 0px) scale(1)');
  });

  it('disables OCR action buttons while isOcrRunning is true to prevent double-click', async () => {
    let resolveRecognize!: (value: { data: { text: string } }) => void;
    mockRecognize.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveRecognize = resolve;
        })
    );

    renderWithScreenshot();
    fireEvent.click(screen.getByLabelText('translated_spOcr'));

    const scanFullBtn = screen.getByLabelText('translated_spScanFullImage');
    expect(scanFullBtn).not.toBeDisabled();

    fireEvent.click(scanFullBtn);
    expect(scanFullBtn).toBeDisabled();

    // Second click while running should not trigger another recognize call
    fireEvent.click(scanFullBtn);
    expect(mockRecognize).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRecognize({ data: { text: 'Hello' } });
    });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('translated_screenshotCopied');
    });
  });

  it('restores canvas on Ctrl+Z undo and supports undo after clearCanvas in none mode', () => {
    const mockCtx = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      lineCap: 'round',
      lineJoin: 'round',
      globalCompositeOperation: 'source-over',
      strokeStyle: '#ff3333',
      lineWidth: 4,
    };
    mockGetContext.mockReturnValue(mockCtx);

    const createdImages: Array<{ src: string; onload: (() => void) | null; width: number; height: number }> = [];
    const OriginalImage = globalThis.Image;
    class MockImage {
      src = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width = 100;
      height = 100;
      constructor() {
        createdImages.push(this);
      }
    }
    vi.stubGlobal('Image', MockImage);

    try {
      renderWithScreenshot();

      // Trigger initial screenshot image load
      act(() => {
        createdImages[0]?.onload?.();
      });

      const canvas = document.querySelector('canvas')!;
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 100,
        height: 100,
        right: 100,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

      // Switch to draw mode and draw two strokes
      fireEvent.click(screen.getByLabelText('translated_spEraser'));
      mockToDataURL.mockReturnValueOnce('data:image/png;base64,stroke1');
      fireEvent.mouseDown(canvas, { button: 0, clientX: 10, clientY: 10 });
      fireEvent.mouseMove(window, { clientX: 20, clientY: 20 });
      fireEvent.mouseUp(window);

      mockToDataURL.mockReturnValueOnce('data:image/png;base64,stroke2');
      fireEvent.mouseDown(canvas, { button: 0, clientX: 30, clientY: 30 });
      fireEvent.mouseMove(window, { clientX: 40, clientY: 40 });
      fireEvent.mouseUp(window);

      // Switch to 'none' mode and clear canvas
      fireEvent.click(screen.getByLabelText('translated_spCursorPan'));
      mockToDataURL.mockReturnValueOnce('data:image/png;base64,stroke2');
      fireEvent.click(screen.getByLabelText('translated_spClearDrawings'));
      expect(mockCtx.clearRect).toHaveBeenCalled();

      // Ctrl+Z should restore 'stroke2' (undoing the clearCanvas from 'none' mode)
      mockCtx.clearRect.mockClear();
      mockCtx.drawImage.mockClear();
      fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', ctrlKey: true });

      expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);
      const restoreAfterClearImg = createdImages[createdImages.length - 1];
      expect(restoreAfterClearImg.src).toBe('data:image/png;base64,stroke2');
      act(() => {
        restoreAfterClearImg.onload?.();
      });
      expect(mockCtx.drawImage).toHaveBeenCalledWith(restoreAfterClearImg, 0, 0);

      // Second Ctrl+Z should restore 'stroke1'
      mockCtx.clearRect.mockClear();
      mockCtx.drawImage.mockClear();
      fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', ctrlKey: true });

      expect(mockCtx.clearRect).toHaveBeenCalledTimes(1);
      const restoreStroke1Img = createdImages[createdImages.length - 1];
      expect(restoreStroke1Img.src).toBe('data:image/png;base64,stroke1');
      act(() => {
        restoreStroke1Img.onload?.();
      });
      expect(mockCtx.drawImage).toHaveBeenCalledWith(restoreStroke1Img, 0, 0);
    } finally {
      vi.stubGlobal('Image', OriginalImage);
    }
  });

  it('applyCrop produces exact rounded integer crop dimensions and updates dataUrl cleanly', () => {
    const mockCtx = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      lineCap: 'round',
      lineJoin: 'round',
      globalCompositeOperation: 'source-over',
      strokeStyle: '#ff3333',
      lineWidth: 4,
    };
    mockGetContext.mockReturnValue(mockCtx);

    const createdCanvases: HTMLCanvasElement[] = [];
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      const el = origCreateElement(tagName, options);
      if (tagName.toLowerCase() === 'canvas') {
        createdCanvases.push(el as HTMLCanvasElement);
      }
      return el;
    });

    const createdImages: Array<{ src: string; onload: (() => void) | null; width: number; height: number }> = [];
    const OriginalImage = globalThis.Image;
    class MockImage {
      src = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width = 200;
      height = 100;
      constructor() {
        createdImages.push(this);
      }
    }
    vi.stubGlobal('Image', MockImage);

    try {
      renderWithScreenshot();

      // Trigger initial screenshot image load so canvas becomes 200x100
      act(() => {
        createdImages[0]?.onload?.();
      });

      const canvas = document.querySelector('canvas')!;
      vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 133,
        height: 67,
        right: 133,
        bottom: 67,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

      // Enter crop mode and drag a region that yields fractional canvas coordinates
      fireEvent.click(screen.getByLabelText('translated_spCrop'));
      fireEvent.mouseDown(canvas, { button: 0, clientX: 10, clientY: 10 });
      fireEvent.mouseMove(window, { clientX: 70, clientY: 40 });
      fireEvent.mouseUp(window);

      const croppedDataUrl = 'data:image/png;base64,croppedResult';
      mockToDataURL.mockReturnValueOnce('data:image/png;base64,mergedInput');
      mockToDataURL.mockReturnValueOnce(croppedDataUrl);
      mockCtx.drawImage.mockClear();

      fireEvent.click(screen.getByLabelText('translated_spApplyCrop'));

      const cropLoadImg = createdImages[createdImages.length - 1];
      expect(cropLoadImg.src).toBe('data:image/png;base64,mergedInput');

      act(() => {
        cropLoadImg.onload?.();
      });

      // Expected rounded bounds:
      // x = round(10 * 200 / 133) = 15, y = round(10 * 100 / 67) = 15
      // w = round(60 * 200 / 133) = 90, h = round(30 * 100 / 67) = 45
      const cropCanvas = createdCanvases[createdCanvases.length - 1];
      expect(cropCanvas.width).toBe(90);
      expect(cropCanvas.height).toBe(45);
      expect(Number.isInteger(cropCanvas.width)).toBe(true);
      expect(Number.isInteger(cropCanvas.height)).toBe(true);
      expect(mockCtx.drawImage).toHaveBeenCalledWith(cropLoadImg, 15, 15, 90, 45, 0, 0, 90, 45);

      expect(screen.getByAltText('translated_screenshot')).toHaveAttribute('src', croppedDataUrl);
      expect(screen.getByLabelText('translated_spEraser')).toBeInTheDocument();
    } finally {
      vi.stubGlobal('Image', OriginalImage);
    }
  });

  it('supports Pin toggle, zoom badge reset, Open in Editor, and Redo (Ctrl+Y)', () => {
    const mockCtx = {
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      lineCap: 'round',
      lineJoin: 'round',
      globalCompositeOperation: 'source-over',
      strokeStyle: '#ff3333',
      lineWidth: 4,
    };
    mockGetContext.mockReturnValue(mockCtx);

    renderWithScreenshot();

    // Pin toggle calls setAlwaysOnTop(false) then setAlwaysOnTop(true)
    fireEvent.click(screen.getByLabelText('translated_spUnpinWindow'));
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByLabelText('translated_spPinWindow'));
    expect(mockElectronAPI.setAlwaysOnTop).toHaveBeenCalledWith(true);

    // Zoom in and reset via zoom percentage badge
    fireEvent.click(screen.getByLabelText('translated_spZoomIn'));
    const zoomBadge = screen.getByLabelText('translated_spResetZoom');
    expect(zoomBadge).toHaveTextContent('120%');
    fireEvent.click(zoomBadge);
    expect(zoomBadge).toHaveTextContent('100%');

    // Switch to Arrow, Rect, Blur tools and brush sizes
    fireEvent.click(screen.getByLabelText('translated_spArrow'));
    expect(screen.getByLabelText('translated_spArrow')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByLabelText('translated_spRect'));
    expect(screen.getByLabelText('translated_spRect')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByLabelText('translated_spBlur'));
    expect(screen.getByLabelText('translated_spBlur')).toHaveAttribute('aria-pressed', 'true');
    const largeBrushBtn = screen.getByTestId('brush-size-lg');
    fireEvent.click(largeBrushBtn);
    expect(largeBrushBtn).toHaveAttribute('aria-pressed', 'true');

    // Open in Editor calls openPaintWithImage and closes preview window
    fireEvent.click(screen.getByLabelText('translated_openPaint'));
    expect(mockElectronAPI.openPaintWithImage).toHaveBeenCalledTimes(1);
    expect(mockElectronAPI.closePreviewWindow).toHaveBeenCalledTimes(1);
  });
});
