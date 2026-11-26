// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import App from '../../src/App';

// Mock contexts
vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: 'en',
    activeTools: { stopwatch: true, calc: true, library: true },
    pinnedTools: { stopwatch: true },
    pinnedOrder: ['stopwatch'],
    updateSettings: vi.fn(),
  })
}));

vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({
    showModal: vi.fn(),
  })
}));

// Mock hooks
vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isSm: false })
}));

// Mock child components
vi.mock('../../src/components/Sidebar', () => ({
  default: ({ openToolOption, toggleCompact }: { openToolOption: (tool: string) => void; toggleCompact: () => void }) => (
    <div data-testid="sidebar">
      Sidebar
      <button data-testid="btn-library" onClick={() => openToolOption('library')}>Library</button>
      <button data-testid="btn-compact" onClick={() => toggleCompact()}>Compact</button>
      <button data-testid="btn-window-plugin" onClick={() => openToolOption('plugin-com.test.windowed')}>WindowedPlugin</button>
    </div>
  )
}));

vi.mock('../../src/components/Stopwatch', () => ({ default: () => <div data-testid="stopwatch">Stopwatch Content</div> }));
vi.mock('../../src/components/Library', () => ({ default: () => <div data-testid="library">Library Content</div> }));
vi.mock('../../src/components/WhatsNewModal', () => ({ 
  default: () => <div data-testid="whatsnew">WhatsNew</div>,
}));
vi.mock('../../src/utils/whatsNew', () => ({
  checkWhatsNew: () => false
}));
vi.mock('../../src/components/Onboarding', () => ({ default: () => <div data-testid="onboarding">Onboarding</div> }));
vi.mock('../../src/components/SplashAnimation', () => ({ default: () => null })); // skip splash
vi.mock('../../src/components/ReminderScheduler', () => ({ default: () => null })); // scheduler has its own tests

type MockElectronAPI = {
  getPlugins: ReturnType<typeof vi.fn>;
  openToolWindow: ReturnType<typeof vi.fn>;
  setCompactMode: ReturnType<typeof vi.fn>;
  setMiniMode: ReturnType<typeof vi.fn>;
  setAlwaysOnTop: ReturnType<typeof vi.fn>;
  windowMinimize: ReturnType<typeof vi.fn>;
  windowClose: ReturnType<typeof vi.fn>;
  windowToggleMaximize: ReturnType<typeof vi.fn>;
  ensureMinimumSize: ReturnType<typeof vi.fn>;
  onUpdateAvailable: ReturnType<typeof vi.fn>;
  onUpdateDownloaded: ReturnType<typeof vi.fn>;
  onUpdateStatus: ReturnType<typeof vi.fn>;
  onUpdaterError: ReturnType<typeof vi.fn>;
};

let mockElectronAPI: MockElectronAPI;
let pluginsPromise: Promise<unknown[]>;

const renderApp = async () => {
  render(<App />);
  await act(async () => {
    await pluginsPromise;
  });
};

// Define missing globals
beforeEach(() => {
  vi.clearAllMocks();
  pluginsPromise = Promise.resolve([]);
  mockElectronAPI = {
    getPlugins: vi.fn().mockReturnValue(pluginsPromise),
    openToolWindow: vi.fn(),
    setCompactMode: vi.fn(),
    setMiniMode: vi.fn(),
    setAlwaysOnTop: vi.fn(),
    windowMinimize: vi.fn(),
    windowClose: vi.fn(),
    windowToggleMaximize: vi.fn(),
    ensureMinimumSize: vi.fn(),
    onUpdateAvailable: vi.fn().mockReturnValue(vi.fn()),
    onUpdateDownloaded: vi.fn().mockReturnValue(vi.fn()),
    onUpdateStatus: vi.fn().mockReturnValue(vi.fn()),
    onUpdaterError: vi.fn().mockReturnValue(vi.fn()),
  };
  (window as unknown as { electronAPI: MockElectronAPI }).electronAPI = mockElectronAPI;
});

describe('App Shell Component', () => {
  it('renders Sidebar and Stopwatch by default', async () => {
    await renderApp();
    
    // Sidebar should be in the document
    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    
    // Default active tab is stopwatch
    expect(screen.getByTestId('stopwatch')).toBeInTheDocument();
    
    // Library content should not be present initially
    expect(screen.queryByTestId('library')).not.toBeInTheDocument();
  });

  it('switches to Library tab when clicked in Sidebar', async () => {
    await renderApp();
    
    // Click library button in the mocked sidebar
    fireEvent.click(screen.getByTestId('btn-library'));
    
    // Library should now be rendered
    await waitFor(() => {
      expect(screen.getByTestId('library')).toBeInTheDocument();
    });
    
    // Секундомер остаётся в памяти (прячется), чтобы не терять время и круги при смене вкладки
    expect(screen.getByTestId('stopwatch').parentElement).toHaveStyle({ display: 'none' });
  });

  it('toggles compact mode and calls electronAPI', async () => {
    await renderApp();
    
    // It should not be in compact mode initially
    // If it's not in compact mode, we see main-content
    expect(document.querySelector('.main-content')).toBeInTheDocument();
    
    // Click compact toggle
    fireEvent.click(screen.getByTestId('btn-compact'));
    
    // Compact mode is toggled
    await waitFor(() => {
      expect(mockElectronAPI.setCompactMode).toHaveBeenCalledWith(true, expect.any(Number));
    });
    
    // В компактном режиме главная область только прячется и не размонтируется:
    // иначе уход в виджет убивал бы идущий таймер и секундомер
    expect(document.querySelector('.main-content')).toBeInTheDocument();
    expect(document.querySelector('.main-content')).toHaveStyle({ display: 'none' });
    expect(screen.getByTestId('stopwatch')).toBeInTheDocument();
  });

  it('opens a plugin with openInWindow in a separate tool window instead of inline tab', async () => {
    pluginsPromise = Promise.resolve([
      {
        id: 'com.test.windowed',
        name: 'Windowed Plugin',
        absolutePath: 'C:/plugins/windowed',
        folderName: 'windowed',
        openInWindow: true,
        windowSize: { width: 1200, height: 800, minWidth: 820, minHeight: 560 },
      },
    ]);
    mockElectronAPI.getPlugins.mockReturnValue(pluginsPromise);
    await renderApp();

    fireEvent.click(screen.getByTestId('btn-window-plugin'));

    expect(mockElectronAPI.openToolWindow).toHaveBeenCalledWith('plugin-com.test.windowed');
    expect(screen.getByTestId('stopwatch')).toBeInTheDocument();
  });
});
