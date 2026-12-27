// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import ScreenshotSelect from '../../src/components/ScreenshotSelect';

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: 'en',
  }),
}));

vi.mock('../../src/i18n/texts', () => ({
  t: (_lang: string, key: string) => `translated_${key}`,
}));

const SAMPLE_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SECOND_DATA_URL = 'data:image/png;base64,secondScreenshotData';
const CROPPED_DATA_URL = 'data:image/png;base64,croppedResult';

describe('ScreenshotSelect Component', () => {
  let screenshotCallback: ((dataUrl: string) => void) | null = null;
  let displaysCallback: ((bundle: unknown) => void) | null = null;
  let mockElectronAPI: {
    onScreenshotData: ReturnType<typeof vi.fn>;
    onScreenshotDisplays: ReturnType<typeof vi.fn>;
    requestScreenshotData: ReturnType<typeof vi.fn>;
    sendCroppedScreenshot: ReturnType<typeof vi.fn>;
    closePreviewWindow: ReturnType<typeof vi.fn>;
    getDisplays: ReturnType<typeof vi.fn>;
    captureAllDisplays: ReturnType<typeof vi.fn>;
    recaptureScreenshotWithDelay: ReturnType<typeof vi.fn>;
  };
  let mockDrawImage: ReturnType<typeof vi.fn>;
  let mockGetContext: ReturnType<typeof vi.fn>;
  let mockToDataURL: ReturnType<typeof vi.fn>;
  let mockImageNaturalWidth: number;
  let mockImageNaturalHeight: number;
  let mockImageShouldError: boolean;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    screenshotCallback = null;
    displaysCallback = null;
    mockImageNaturalWidth = 1000;
    mockImageNaturalHeight = 800;
    mockImageShouldError = false;

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 });

    const unsub = vi.fn();
    mockElectronAPI = {
      onScreenshotData: vi.fn((cb: (data: string) => void) => {
        screenshotCallback = cb;
        return unsub;
      }),
      onScreenshotDisplays: vi.fn((cb: (bundle: unknown) => void) => {
        displaysCallback = cb;
        return unsub;
      }),
      requestScreenshotData: vi.fn(),
      sendCroppedScreenshot: vi.fn(),
      closePreviewWindow: vi.fn(),
      getDisplays: vi.fn().mockResolvedValue([{ id: 1, label: 'Display 1', bounds: { x: 0, y: 0, width: 1000, height: 800 }, isPrimary: true }]),
      captureAllDisplays: vi.fn(),
      recaptureScreenshotWithDelay: vi.fn(),
    };
    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;

    mockDrawImage = vi.fn();
    mockGetContext = vi.fn(() => ({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: mockDrawImage,
    }));
    mockToDataURL = vi.fn(() => CROPPED_DATA_URL);

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      mockGetContext as unknown as HTMLCanvasElement['getContext']
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(mockToDataURL);

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      get naturalWidth() {
        return mockImageNaturalWidth;
      }
      get naturalHeight() {
        return mockImageNaturalHeight;
      }
      set src(_value: string) {
        queueMicrotask(() => {
          if (mockImageShouldError) {
            this.onerror?.();
          } else {
            this.onload?.();
          }
        });
      }
    }
    vi.stubGlobal('Image', MockImage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const renderWithScreenshot = (dataUrl = SAMPLE_DATA_URL) => {
    const view = render(<ScreenshotSelect />);
    expect(mockElectronAPI.requestScreenshotData).not.toHaveBeenCalled();
    expect(screenshotCallback).not.toBeNull();
    act(() => {
      screenshotCallback!(dataUrl);
    });
    return view;
  };

  it('crops using mouseup coordinates directly during a fast drag without intermediate mousemove', async () => {
    const { container } = renderWithScreenshot();
    const overlay = container.firstElementChild as HTMLElement;
    expect(overlay).not.toBeNull();

    fireEvent.mouseDown(overlay, { clientX: 100, clientY: 120 });
    // Skip mousemove at the final point; fire mouseup directly on window at new coordinates
    fireEvent.mouseUp(window, { clientX: 350, clientY: 420 });

    // Confirm finalized adjustable selection with Enter
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => {
      expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledWith(CROPPED_DATA_URL, false, undefined);
    });

    expect(mockDrawImage).toHaveBeenCalledWith(
      expect.anything(),
      100,
      120,
      250,
      300,
      0,
      0,
      250,
      300
    );
  });

  it('resets in-progress isDrawing state when new onScreenshotData arrives', async () => {
    const { container } = renderWithScreenshot();
    const overlay = container.firstElementChild as HTMLElement;

    // Start dragging
    fireEvent.mouseDown(overlay, { clientX: 50, clientY: 60 });
    fireEvent.mouseMove(window, { clientX: 200, clientY: 220 });
    expect(screen.getByText('150 x 160')).toBeInTheDocument();

    // Update viewport size and send new screenshot data while still drawing
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 900 });

    act(() => {
      screenshotCallback!(SECOND_DATA_URL);
    });

    // Selection dimension badge should be gone because isDrawing was reset
    expect(screen.queryByText('150 x 160')).toBeNull();

    // Releasing mouse after reset should not trigger a crop
    fireEvent.mouseUp(window, { clientX: 300, clientY: 320 });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockElectronAPI.sendCroppedScreenshot).not.toHaveBeenCalled();
  });

  it('scales crop coordinates accurately on HiDPI displays (naturalWidth = 2 * innerWidth)', async () => {
    mockImageNaturalWidth = 2000;
    mockImageNaturalHeight = 1600;

    const { container } = renderWithScreenshot();
    const overlay = container.firstElementChild as HTMLElement;

    fireEvent.mouseDown(overlay, { clientX: 100, clientY: 150 });
    // Release outside viewport bounds to verify clamping as well
    fireEvent.mouseUp(window, { clientX: 1200, clientY: 550 });

    fireEvent.click(screen.getByLabelText('translated_ssConfirmPreview'));

    await waitFor(() => {
      expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledWith(CROPPED_DATA_URL, false, undefined);
    });

    // cssX=100 -> 200, cssY=150 -> 300
    // endX clamped to innerWidth=1000 -> cssWidth=900 -> 1800, cssHeight=400 -> 800
    expect(mockDrawImage).toHaveBeenCalledWith(
      expect.anything(),
      200,
      300,
      1800,
      800,
      0,
      0,
      1800,
      800
    );
  });

  it('sends full-resolution dataUrl directly in fullscreen mode', () => {
    mockImageNaturalWidth = 2000;
    mockImageNaturalHeight = 1600;
    const { container } = renderWithScreenshot();

    fireEvent.click(screen.getByLabelText('translated_screenshotFullScreen'));
    const overlay = container.firstElementChild as HTMLElement;
    fireEvent.mouseDown(overlay, { clientX: 10, clientY: 10 });

    expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledWith(SAMPLE_DATA_URL, false, undefined);
    expect(mockDrawImage).not.toHaveBeenCalled();
  });

  it('handles image load errors without hanging or sending a screenshot', async () => {
    mockImageShouldError = true;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = renderWithScreenshot();
    const overlay = container.firstElementChild as HTMLElement;

    fireEvent.mouseDown(overlay, { clientX: 50, clientY: 50 });
    fireEvent.mouseUp(window, { clientX: 250, clientY: 250 });
    fireEvent.keyDown(window, { key: 'Enter' });

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalled();
    });
    expect(mockElectronAPI.sendCroppedScreenshot).not.toHaveBeenCalled();
  });

  it('supports Escape clearing adjustable selection, quick Copy button, and Instant Copy mode', async () => {
    const { container } = renderWithScreenshot();
    const overlay = container.firstElementChild as HTMLElement;

    // Draw selection -> Escape clears selection without closing overlay
    fireEvent.mouseDown(overlay, { clientX: 40, clientY: 40 });
    fireEvent.mouseUp(window, { clientX: 240, clientY: 240 });
    expect(screen.getByLabelText('translated_ssConfirmPreview')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockElectronAPI.closePreviewWindow).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('translated_ssConfirmPreview')).toBeNull();

    // Draw again and use quick Copy button
    fireEvent.mouseDown(overlay, { clientX: 40, clientY: 40 });
    fireEvent.mouseUp(window, { clientX: 240, clientY: 240 });
    fireEvent.click(screen.getByLabelText('translated_copy'));

    await waitFor(() => {
      expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledWith(CROPPED_DATA_URL, false, 'copy');
    });

    // Enable Instant Copy toggle -> release immediately sends 'copy'
    fireEvent.click(screen.getByLabelText('translated_ssInstantCopy'));
    fireEvent.mouseDown(overlay, { clientX: 20, clientY: 20 });
    fireEvent.mouseUp(window, { clientX: 120, clientY: 120 });

    await waitFor(() => {
      expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledTimes(2);
    });
  });

  it('stitches multi-monitor display bundles via onScreenshotDisplays', async () => {
    render(<ScreenshotSelect />);
    expect(displaysCallback).not.toBeNull();

    act(() => {
      displaysCallback!({
        virtualBounds: { x: 0, y: 0, width: 2000, height: 800 },
        displays: [
          { id: 1, bounds: { x: 0, y: 0, width: 1000, height: 800 }, scaleFactor: 1, dataUrl: SAMPLE_DATA_URL },
          { id: 2, bounds: { x: 1000, y: 0, width: 1000, height: 800 }, scaleFactor: 1, dataUrl: SECOND_DATA_URL },
        ],
        autoCapture: true,
      });
    });

    await waitFor(() => {
      expect(mockElectronAPI.sendCroppedScreenshot).toHaveBeenCalledWith(CROPPED_DATA_URL, false, undefined);
    });
  });

  it('opens delayed recapture menu and triggers recaptureScreenshotWithDelay', () => {
    renderWithScreenshot();

    const delayToggle = screen.getByLabelText('translated_ssDelayCapture');
    fireEvent.click(delayToggle);
    expect(delayToggle).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByTestId('delay-sec-5'));
    expect(mockElectronAPI.recaptureScreenshotWithDelay).toHaveBeenCalledWith(5, false);
  });
});
