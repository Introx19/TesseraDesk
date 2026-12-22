// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import ScreenshotCountdown from '../../src/components/ScreenshotCountdown';

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: 'en',
  }),
}));

describe('ScreenshotCountdown Component', () => {
  let tickCallback: ((sec: number) => void) | null = null;
  let cancelMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    tickCallback = null;
    cancelMock = vi.fn();
    window.location.hash = '#/screenshot-countdown?sec=5';

    (window as unknown as { electronAPI: unknown }).electronAPI = {
      onScreenshotCountdownTick: vi.fn((cb: (sec: number) => void) => {
        tickCallback = cb;
        return () => {};
      }),
      cancelScreenshotCountdown: cancelMock,
    };
  });

  it('displays initial countdown from hash, updates on IPC ticks, and cancels on click', () => {
    render(<ScreenshotCountdown />);
    expect(screen.getByText('Shot in 5s')).toBeInTheDocument();
    expect(tickCallback).not.toBeNull();

    act(() => {
      tickCallback!(3);
    });
    expect(screen.getByText('Shot in 3s')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Cancel'));
    expect(cancelMock).toHaveBeenCalledTimes(1);
  });
});
