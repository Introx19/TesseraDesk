// @vitest-environment jsdom
import { render, screen, fireEvent, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import ToolWindowShell from '../../src/components/ToolWindowShell';

vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({
    width: 1024,
    height: 768,
    isXs: false,
    isSm: false,
    isMd: false,
    isFull: true,
  }),
}));

describe('ToolWindowShell', () => {
  let maxCallback: ((isMaximized: boolean) => void) | null = null;
  let fullCallback: ((isFullscreen: boolean) => void) | null = null;
  let unsubMax: ReturnType<typeof vi.fn>;
  let unsubFull: ReturnType<typeof vi.fn>;
  let mockAPI: {
    windowMinimize: ReturnType<typeof vi.fn>;
    windowToggleMaximize: ReturnType<typeof vi.fn>;
    windowToggleFullscreen: ReturnType<typeof vi.fn>;
    windowClose: ReturnType<typeof vi.fn>;
    onWindowMaximized: ReturnType<typeof vi.fn>;
    onWindowFullscreen: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    maxCallback = null;
    fullCallback = null;
    unsubMax = vi.fn();
    unsubFull = vi.fn();

    mockAPI = {
      windowMinimize: vi.fn(),
      windowToggleMaximize: vi.fn(),
      windowToggleFullscreen: vi.fn(),
      windowClose: vi.fn(),
      onWindowMaximized: vi.fn((cb: (v: boolean) => void) => {
        maxCallback = cb;
        return unsubMax;
      }),
      onWindowFullscreen: vi.fn((cb: (v: boolean) => void) => {
        fullCallback = cb;
        return unsubFull;
      }),
    };

    (window as unknown as { electronAPI: typeof mockAPI }).electronAPI = mockAPI;
  });

  it('renders Minimize, Maximize, Fullscreen, and Close buttons and calls electronAPI', () => {
    const { unmount } = render(
      <ToolWindowShell>
        <div>Tool Content</div>
      </ToolWindowShell>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Minimize' }));
    expect(mockAPI.windowMinimize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Maximize' }));
    expect(mockAPI.windowToggleMaximize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Fullscreen (F11)' }));
    expect(mockAPI.windowToggleFullscreen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(mockAPI.windowClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(unsubMax).toHaveBeenCalledTimes(1);
    expect(unsubFull).toHaveBeenCalledTimes(1);
  });

  it('toggles maximize on titlebar double-click (ignoring clicks on buttons) and toggles fullscreen on F11', () => {
    render(
      <ToolWindowShell>
        <div>Tool Content</div>
      </ToolWindowShell>
    );

    const dragRegion = document.querySelector('.titlebar-drag-region') as HTMLElement;
    expect(dragRegion).toBeInTheDocument();

    fireEvent.doubleClick(screen.getByRole('button', { name: 'Minimize' }));
    expect(mockAPI.windowToggleMaximize).not.toHaveBeenCalled();

    fireEvent.doubleClick(dragRegion);
    expect(mockAPI.windowToggleMaximize).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'F11' });
    expect(mockAPI.windowToggleFullscreen).toHaveBeenCalledTimes(1);
  });

  it('removes app-container borderRadius when maximized or fullscreen', () => {
    render(
      <ToolWindowShell>
        <div>Tool Content</div>
      </ToolWindowShell>
    );

    const container = document.querySelector('.app-container') as HTMLElement;
    expect(container.style.borderRadius).toBe('');

    act(() => {
      maxCallback?.(true);
    });
    expect(container.style.borderRadius).toBe('0px');

    act(() => {
      maxCallback?.(false);
    });
    expect(container.style.borderRadius).toBe('');

    act(() => {
      fullCallback?.(true);
    });
    expect(container.style.borderRadius).toBe('0px');
  });

  it('supports edgeToEdge padding in windowed/maximized mode and floats compact controls in fullscreen', () => {
    render(
      <ToolWindowShell edgeToEdge>
        <div>Canvas Content</div>
      </ToolWindowShell>
    );

    const mainContent = document.querySelector('.main-content') as HTMLElement;
    expect(mainContent).toHaveStyle({ padding: '36px 0px 0px 0px' });
    expect(document.querySelector('.titlebar-drag-region')).toBeInTheDocument();

    act(() => {
      maxCallback?.(true);
    });
    expect(mainContent).toHaveStyle({ padding: '36px 0px 0px 0px' });

    act(() => {
      fullCallback?.(true);
    });

    expect(mainContent).toHaveStyle({ padding: '0px' });
    expect(document.querySelector('.titlebar-drag-region')).not.toBeInTheDocument();

    const floatingControls = document.querySelector('.titlebar-controls') as HTMLElement;
    expect(floatingControls).toHaveStyle({
      position: 'absolute',
      top: '8px',
      right: '8px',
      zIndex: '50',
    });

    const exitBtn = screen.getByRole('button', { name: 'Exit Fullscreen (F11)' });
    const closeBtn = screen.getByRole('button', { name: 'Close' });
    expect(screen.queryByRole('button', { name: 'Minimize' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Maximize' })).not.toBeInTheDocument();

    fireEvent.click(exitBtn);
    expect(mockAPI.windowToggleFullscreen).toHaveBeenCalledTimes(1);

    fireEvent.click(closeBtn);
    expect(mockAPI.windowClose).toHaveBeenCalledTimes(1);
  });

  it('edgeToEdge: zero borderRadius immediately, no Maximize button, double-click toggles fullscreen', () => {
    render(
      <ToolWindowShell edgeToEdge>
        <div>Canvas Content</div>
      </ToolWindowShell>
    );

    const container = document.querySelector('.app-container') as HTMLElement;
    expect(container.style.borderRadius).toBe('0px');
    expect(container.style.boxShadow).toBe('none');

    expect(screen.queryByRole('button', { name: 'Maximize' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Minimize' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fullscreen (F11)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();

    const dragRegion = document.querySelector('.titlebar-drag-region') as HTMLElement;
    fireEvent.doubleClick(dragRegion);
    expect(mockAPI.windowToggleFullscreen).toHaveBeenCalledTimes(1);
    expect(mockAPI.windowToggleMaximize).not.toHaveBeenCalled();
  });
});
