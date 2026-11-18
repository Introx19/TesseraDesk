// @vitest-environment jsdom
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import MiniTimer from '../../src/components/MiniTimer';
import { translations } from '../../src/i18n/texts';

const en = translations.en;

const h = vi.hoisted(() => ({
  settings: {
    language: 'en',
    timerSound: '',
    volume: 50,
    dndMode: false,
    pomodoroWork: 25,
    pomodoroBreak: 5,
    pomodoroEnabled: true,
  },
  windowSize: {
    isXs: false,
    isSm: false,
    isMd: false,
    width: 480,
    height: 640,
  },
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => h.settings,
}));

vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => h.windowSize,
}));

describe('MiniTimerPro', () => {
  let mockElectronAPI: { showNotification: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 10, 12, 0, 0));
    mockElectronAPI = { showNotification: vi.fn() };
    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;
    vi.stubGlobal('Audio', class { volume = 1; play = vi.fn().mockResolvedValue(undefined); });

    h.settings = {
      language: 'en',
      timerSound: '',
      volume: 50,
      dndMode: false,
      pomodoroWork: 25,
      pomodoroBreak: 5,
      pomodoroEnabled: true,
    };
    h.windowSize = {
      isXs: false,
      isSm: false,
      isMd: false,
      width: 480,
      height: 640,
    };
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  const setSeconds = (value: string) => {
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[2], { target: { value } });
    return inputs[2];
  };

  const setMinutes = (value: string) => {
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[1], { target: { value } });
    return inputs[1];
  };

  describe('Timer Label & Notifications', () => {
    it('renders optional label input with correct placeholder and includes label in notification on finish', () => {
      render(<MiniTimer />);
      const labelInput = screen.getByPlaceholderText(en.timerLabelPlaceholder);
      expect(labelInput).toBeInTheDocument();

      fireEvent.change(labelInput, { target: { value: 'Focus Sprint' } });
      expect(labelInput).toHaveValue('Focus Sprint');

      setSeconds('04');
      fireEvent.click(screen.getByText(en.start));

      // Label is shown while running
      expect(screen.getByText('Focus Sprint')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(4000);
      });

      expect(mockElectronAPI.showNotification).toHaveBeenCalledTimes(1);
      const [title, body] = mockElectronAPI.showNotification.mock.calls[0];
      expect(title).toBe(en.timerFinishedTitle);
      expect(body).toContain('Focus Sprint');
      expect(body).toContain(en.timeIsUp);
    });

    it('uses standard timeIsUp notification body when label is empty or whitespace only', () => {
      render(<MiniTimer />);
      const labelInput = screen.getByPlaceholderText(en.timerLabelPlaceholder);
      fireEvent.change(labelInput, { target: { value: '   ' } });

      setSeconds('02');
      fireEvent.click(screen.getByText(en.start));

      act(() => {
        vi.advanceTimersByTime(2000);
      });

      expect(mockElectronAPI.showNotification).toHaveBeenCalledWith(en.timerFinishedTitle, en.timeIsUp);
    });
  });

  describe('Progress Bar', () => {
    it('renders progress bar tracking 0% -> 50% -> 100% in FULL mode', () => {
      render(<MiniTimer />);
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

      setSeconds('10');
      fireEvent.click(screen.getByText(en.start));

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toBeInTheDocument();
      expect(progressBar).toHaveAttribute('aria-valuenow', '0');

      // Advance 5 seconds (50% progress)
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(progressBar).toHaveAttribute('aria-valuenow', '50');

      // Finish timer (100% progress)
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(progressBar).toHaveAttribute('aria-valuenow', '100');

      // Reset removes progress bar
      fireEvent.click(screen.getByText(en.timerOk));
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    it('renders progress bar below clock in MD mode when time is added', () => {
      h.windowSize = { isXs: false, isSm: false, isMd: true, width: 360, height: 400 };
      render(<MiniTimer />);

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText(en.add1m));

      const progressBar = screen.getByRole('progressbar');
      expect(progressBar).toBeInTheDocument();
      expect(progressBar).toHaveAttribute('aria-valuenow', '0');

      fireEvent.click(screen.getByText(en.start));
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(progressBar).toHaveAttribute('aria-valuenow', '50');
    });
  });

  describe('Pomodoro Cycle & Long Break', () => {
    it('loads session count from localStorage and renders 🍅 count and Long Break button', () => {
      localStorage.setItem('tesseradesk-pomodoro-sessions', '3');
      render(<MiniTimer />);

      expect(screen.getByTestId('pomodoro-sessions-count')).toHaveTextContent('🍅 3');
      expect(screen.getByTestId('pomodoro-sessions-count')).toHaveTextContent(en.timerSessionsCount);

      // Long break should be pomodoroBreak * 3 = 15 min
      const longBreakBtn = screen.getByText(new RegExp(en.timerLongBreakBtn));
      expect(longBreakBtn).toBeInTheDocument();
      expect(longBreakBtn).toHaveTextContent('15');

      // Click Long Break -> starts 15:00
      fireEvent.click(longBreakBtn);
      expect(screen.getByText('15:00')).toBeInTheDocument();
    });

    it('increments focus session count on finish and updates localStorage', () => {
      render(<MiniTimer />);
      expect(screen.getByTestId('pomodoro-sessions-count')).toHaveTextContent('🍅 0');

      // Start focus session (25m)
      const focusBtn = screen.getByText(new RegExp(en.focusBtn));
      fireEvent.click(focusBtn);

      expect(screen.getByText('25:00')).toBeInTheDocument();

      // Fast-forward 25 minutes
      act(() => {
        vi.advanceTimersByTime(25 * 60 * 1000);
      });

      expect(localStorage.getItem('tesseradesk-pomodoro-sessions')).toBe('1');
      expect(mockElectronAPI.showNotification).toHaveBeenCalledTimes(1);

      // Reset to setup view and check session count
      fireEvent.click(screen.getByText(en.timerOk));
      expect(screen.getByTestId('pomodoro-sessions-count')).toHaveTextContent('🍅 1');
    });

    it('auto-cycles: focus finishes -> auto starts break; break finishes -> auto starts focus', () => {
      render(<MiniTimer />);
      const autoCycleCheckbox = screen.getByRole('checkbox', { name: new RegExp(en.timerAutoCycle) });
      fireEvent.click(autoCycleCheckbox);
      expect(autoCycleCheckbox).toBeChecked();
      expect(localStorage.getItem('tesseradesk-pomodoro-autocycle')).toBe('true');

      // Start Focus (25m)
      fireEvent.click(screen.getByText(new RegExp(en.focusBtn)));
      expect(screen.getByText('25:00')).toBeInTheDocument();

      // Advance 25 mins: Focus finishes, auto-cycle automatically starts Break (05:00)
      act(() => {
        vi.advanceTimersByTime(25 * 60 * 1000);
      });

      expect(localStorage.getItem('tesseradesk-pomodoro-sessions')).toBe('1');
      expect(mockElectronAPI.showNotification).toHaveBeenCalledTimes(1);
      expect(screen.getByText('05:00')).toBeInTheDocument();

      // Advance 5 mins: Break finishes, auto-cycle automatically starts Focus (25:00)
      act(() => {
        vi.advanceTimersByTime(5 * 60 * 1000);
      });

      expect(mockElectronAPI.showNotification).toHaveBeenCalledTimes(2);
      expect(screen.getByText('25:00')).toBeInTheDocument();
    });

    it('auto-cycles to Long Break on the 4th completed focus session', () => {
      localStorage.setItem('tesseradesk-pomodoro-sessions', '3');
      render(<MiniTimer />);

      const autoCycleCheckbox = screen.getByRole('checkbox', { name: new RegExp(en.timerAutoCycle) });
      fireEvent.click(autoCycleCheckbox);

      // Start 4th focus session
      fireEvent.click(screen.getByText(new RegExp(en.focusBtn)));
      act(() => {
        vi.advanceTimersByTime(25 * 60 * 1000);
      });

      // Session count became 4, so Long Break (15:00) starts!
      expect(localStorage.getItem('tesseradesk-pomodoro-sessions')).toBe('4');
      expect(screen.getByText('15:00')).toBeInTheDocument();
    });
  });

  describe('Custom Presets', () => {
    it('saves entered HH:MM:SS as custom preset and persists to localStorage', () => {
      render(<MiniTimer />);
      const saveBtn = screen.getByRole('button', { name: en.timerSavePreset });
      expect(saveBtn).toBeDisabled();

      setMinutes('10');
      expect(saveBtn).not.toBeDisabled();

      fireEvent.click(saveBtn);

      // Preset chip appears
      expect(screen.getByText('10:00')).toBeInTheDocument();

      const stored = JSON.parse(localStorage.getItem('tesseradesk-timer-presets') || '[]');
      expect(stored).toHaveLength(1);
      expect(stored[0].seconds).toBe(600);
    });

    it('saves preset with custom label when label input is filled', () => {
      render(<MiniTimer />);
      const labelInput = screen.getByPlaceholderText(en.timerLabelPlaceholder);
      fireEvent.change(labelInput, { target: { value: 'Green Tea' } });
      setMinutes('03');

      fireEvent.click(screen.getByRole('button', { name: en.timerSavePreset }));

      expect(screen.getByText('Green Tea (03:00)')).toBeInTheDocument();
    });

    it('runs preset on click and removes preset when × button is clicked', () => {
      localStorage.setItem(
        'tesseradesk-timer-presets',
        JSON.stringify([{ id: 'p1', seconds: 120, label: 'Noodles' }])
      );
      render(<MiniTimer />);

      const presetBtn = screen.getByText('Noodles (02:00)');
      expect(presetBtn).toBeInTheDocument();

      // Click to start preset
      fireEvent.click(presetBtn);
      expect(screen.getByText('02:00')).toBeInTheDocument();
      expect(screen.getByText('Noodles')).toBeInTheDocument();

      // Reset
      fireEvent.click(screen.getByText(en.reset));

      // Remove preset with ×
      const removeBtn = screen.getByRole('button', { name: /Remove preset Noodles/i });
      fireEvent.click(removeBtn);

      expect(screen.queryByText('Noodles (02:00)')).not.toBeInTheDocument();
      const stored = JSON.parse(localStorage.getItem('tesseradesk-timer-presets') || '[]');
      expect(stored).toHaveLength(0);
    });

    it('limits custom presets to at most 4 items', () => {
      render(<MiniTimer />);
      const saveBtn = screen.getByRole('button', { name: en.timerSavePreset });

      // Add 4 presets
      for (let i = 1; i <= 4; i++) {
        setMinutes(`0${i}`);
        fireEvent.click(saveBtn);
      }

      const stored = JSON.parse(localStorage.getItem('tesseradesk-timer-presets') || '[]');
      expect(stored).toHaveLength(4);
      expect(saveBtn).toBeDisabled();

      // Attempting to add 5th does not exceed 4
      setMinutes('05');
      fireEvent.click(saveBtn);
      const after = JSON.parse(localStorage.getItem('tesseradesk-timer-presets') || '[]');
      expect(after).toHaveLength(4);
    });
  });
});
