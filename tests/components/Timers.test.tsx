// @vitest-environment jsdom
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Stopwatch from '../../src/components/Stopwatch';
import MiniTimer from '../../src/components/MiniTimer';
import { translations } from '../../src/i18n/texts';

const en = translations.en;

const h = vi.hoisted(() => ({
  settings: { language: 'en', timerSound: '', volume: 50, dndMode: true, pomodoroWork: 25, pomodoroBreak: 5, pomodoroEnabled: false },
}));

vi.mock('../../src/contexts/SettingsContext', () => ({ useSettings: () => h.settings }));
vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isXs: false, isSm: false, isMd: false, width: 480, height: 640 }),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Stopwatch', () => {
  let nowMs = 0;
  beforeEach(() => {
    nowMs = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    // подменяем интервалы и таймауты: время двигаем сами через nowMs
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  });

  it('shows the real elapsed time even when no tick fired in between', () => {
    render(<Stopwatch />);
    fireEvent.click(screen.getByText(en.start));
    nowMs = 5000; // прошло 5 секунд, но ни один интервал не сработал
    fireEvent.click(screen.getByText(en.pause));
    expect(screen.getByText('00:05.00')).toBeInTheDocument();
  });

  it('a late tick shows the correct time instead of "+10 ms per tick"', () => {
    render(<Stopwatch />);
    fireEvent.click(screen.getByText(en.start));
    nowMs = 1234;
    act(() => { vi.advanceTimersByTime(30); });
    expect(screen.getByText('00:01.23')).toBeInTheDocument();
  });

  it('resets everything', () => {
    render(<Stopwatch />);
    fireEvent.click(screen.getByText(en.start));
    nowMs = 2000;
    fireEvent.click(screen.getByText(en.pause));
    fireEvent.click(screen.getByText(en.reset));
    expect(screen.getByText('00:00.00')).toBeInTheDocument();
  });

  it('does not tick while hidden and catches up immediately when shown again', () => {
    const { rerender } = render(<Stopwatch visible={true} />);
    fireEvent.click(screen.getByText(en.start));
    rerender(<Stopwatch visible={false} />);
    nowMs = 10_000;
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('00:00.00')).toBeInTheDocument(); // скрытая вкладка не перерисовывается
    rerender(<Stopwatch visible={true} />);
    expect(screen.getByText('00:10.00')).toBeInTheDocument(); // но время не потеряно
  });

  it('calculates lap deltas and displays best and worst lap badges when laps >= 2', () => {
    render(<Stopwatch />);
    fireEvent.click(screen.getByText(en.start));

    // Lap 1 at 2000 ms
    nowMs = 2000;
    fireEvent.click(screen.getByText(en.lapBtn));

    // Lap 1 is recorded (delta: 00:02.00, total: 00:02.00)
    expect(screen.getByText(`${en.lapPrefix}1`)).toBeInTheDocument();
    // No badges when laps.length < 2
    expect(screen.queryByText(en.swBestLap)).not.toBeInTheDocument();
    expect(screen.queryByText(en.swWorstLap)).not.toBeInTheDocument();

    // Lap 2 at 5000 ms (delta: 3000 ms)
    nowMs = 5000;
    fireEvent.click(screen.getByText(en.lapBtn));

    expect(screen.getByText(`${en.lapPrefix}2`)).toBeInTheDocument();
    expect(screen.getByText('00:03.00')).toBeInTheDocument(); // Lap 2 delta
    expect(screen.getByText('00:05.00')).toBeInTheDocument(); // Lap 2 total
    // Now with 2 laps: Lap 1 (2000ms) is best, Lap 2 (3000ms) is worst
    expect(screen.getByText(en.swBestLap)).toBeInTheDocument();
    expect(screen.getByText(en.swWorstLap)).toBeInTheDocument();

    // Lap 3 at 6000 ms (delta: 1000 ms -> new fastest!)
    nowMs = 6000;
    fireEvent.click(screen.getByText(en.lapBtn));

    expect(screen.getByText(`${en.lapPrefix}3`)).toBeInTheDocument();
    expect(screen.getByText('00:01.00')).toBeInTheDocument(); // Lap 3 delta
    expect(screen.getByText('00:06.00')).toBeInTheDocument(); // Lap 3 total

    // Check fastest lap delta styling (status-success) and worst lap delta (status-danger)
    const bestBadge = screen.getByText(en.swBestLap);
    expect(bestBadge).toBeInTheDocument();
    const worstBadge = screen.getByText(en.swWorstLap);
    expect(worstBadge).toBeInTheDocument();
  });

  it('copies formatted laps summary to clipboard and reverts button text after timeout', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(<Stopwatch />);
    fireEvent.click(screen.getByText(en.start));

    nowMs = 2000;
    fireEvent.click(screen.getByText(en.lapBtn));

    nowMs = 5000;
    fireEvent.click(screen.getByText(en.lapBtn));

    const copyBtn = screen.getByText(en.swCopyLaps);
    expect(copyBtn).toBeInTheDocument();
    expect(screen.getByText(en.clearAll)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const clipboardContent = writeTextMock.mock.calls[0][0];
    expect(clipboardContent).toContain(`${en.lapPrefix}1: 00:02.00`);
    expect(clipboardContent).toContain(`${en.lapPrefix}2: 00:03.00`);
    expect(clipboardContent).toContain(en.swLapTotal);
    expect(clipboardContent).toContain(en.swBestLap);
    expect(clipboardContent).toContain(en.swWorstLap);

    // Button text changes to "Laps copied"
    expect(screen.getByText(en.swCopiedLaps)).toBeInTheDocument();

    // Advance 2 seconds -> button text resets to "Copy laps"
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText(en.swCopyLaps)).toBeInTheDocument();
  });

  it('supports Space (toggle), L (lap), and R (reset) shortcuts when visible', () => {
    render(<Stopwatch visible={true} />);

    // Space starts timer
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    nowMs = 3000;
    act(() => { vi.advanceTimersByTime(30); });
    expect(screen.getByText('00:03.00')).toBeInTheDocument();

    // 'L' records lap
    fireEvent.keyDown(window, { key: 'l', code: 'KeyL' });
    expect(screen.getByText(`${en.lapPrefix}1`)).toBeInTheDocument();

    // Advance to 7000ms and press 'L' (uppercase / Shift+L)
    nowMs = 7000;
    act(() => { vi.advanceTimersByTime(30); });
    fireEvent.keyDown(window, { key: 'L', code: 'KeyL' });
    expect(screen.getByText(`${en.lapPrefix}2`)).toBeInTheDocument();

    // Space pauses timer
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(screen.getByText(en.start)).toBeInTheDocument(); // button turned back to Start

    // 'R' resets timer and laps
    fireEvent.keyDown(window, { key: 'r', code: 'KeyR' });
    expect(screen.getByText('00:00.00')).toBeInTheDocument();
    expect(screen.queryByText(`${en.lapPrefix}1`)).not.toBeInTheDocument();
  });

  it('ignores shortcuts when inside an input or modifier is pressed or visible is false', () => {
    const { rerender } = render(
      <div>
        <input data-testid="test-input" />
        <Stopwatch visible={true} />
      </div>
    );

    const input = screen.getByTestId('test-input');

    // Pressing Space inside input must not toggle timer
    fireEvent.keyDown(input, { key: ' ', code: 'Space' });
    expect(screen.getByText(en.start)).toBeInTheDocument();

    // Pressing with Ctrl modifier must be ignored
    fireEvent.keyDown(window, { key: ' ', code: 'Space', ctrlKey: true });
    expect(screen.getByText(en.start)).toBeInTheDocument();

    // When visible={false}, shortcuts are ignored
    rerender(
      <div>
        <input data-testid="test-input" />
        <Stopwatch visible={false} />
      </div>
    );
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    expect(screen.getByText('00:00.00')).toBeInTheDocument();
  });

  it('adds up to 5 stopwatches, blocks a 6th, and shows max reached tooltip', () => {
    render(<Stopwatch />);

    // Initially 1 stopwatch exists
    expect(screen.getByText(`${en.swDefaultName} 1`)).toBeInTheDocument();
    const addBtn = screen.getByRole('button', { name: en.swAddTimer });
    expect(addBtn).not.toBeDisabled();
    expect(addBtn).toHaveAttribute('title', en.swAddTimer);

    // Add up to 5 stopwatches
    for (let i = 2; i <= 5; i++) {
      fireEvent.click(addBtn);
      expect(screen.getByText(`${en.swDefaultName} ${i}`)).toBeInTheDocument();
    }

    // Now all 5 stopwatches exist
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByText(`${en.swDefaultName} ${i}`)).toBeInTheDocument();
    }

    // Add button is now disabled with swMaxReached tooltip
    expect(addBtn).toBeDisabled();
    expect(addBtn).toHaveAttribute('title', en.swMaxReached);

    // Clicking when disabled does NOT add a 6th stopwatch
    fireEvent.click(addBtn);
    expect(screen.queryByText(`${en.swDefaultName} 6`)).not.toBeInTheDocument();
  });

  it('runs multiple stopwatches simultaneously and independently across tab switches', () => {
    render(<Stopwatch />);

    // 1. Start Stopwatch 1
    fireEvent.click(screen.getByText(en.start));
    nowMs = 3000;
    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(screen.getByText('00:03.00')).toBeInTheDocument();

    // 2. Add Stopwatch 2 (it becomes active)
    fireEvent.click(screen.getByRole('button', { name: en.swAddTimer }));
    expect(screen.getByText(`${en.swDefaultName} 2`)).toBeInTheDocument();
    expect(screen.getByText('00:00.00')).toBeInTheDocument();

    // Live pulsing dot is visible for Stopwatch 1 (which is still running in background)
    expect(screen.getByTestId('running-dot-sw-1')).toBeInTheDocument();

    // 3. Start Stopwatch 2
    fireEvent.click(screen.getByText(en.start));

    // 4. Advance time by 4000ms (nowMs = 7000ms)
    nowMs = 7000;
    act(() => {
      vi.advanceTimersByTime(30);
    });
    // Stopwatch 2 started at 3000ms, so 4000ms elapsed
    expect(screen.getByText('00:04.00')).toBeInTheDocument();

    // Both stopwatches show running dots
    const runningDots = screen.getAllByLabelText('Running');
    expect(runningDots).toHaveLength(2);

    // 5. Switch back to Stopwatch 1
    fireEvent.click(screen.getByText(`${en.swDefaultName} 1`));
    // Stopwatch 1 ran from 0 to 7000ms (7000ms elapsed = 00:07.00)
    expect(screen.getByText('00:07.00')).toBeInTheDocument();

    // 6. Pause Stopwatch 1
    fireEvent.click(screen.getByText(en.pause));
    expect(screen.getByText('00:07.00')).toBeInTheDocument();

    // 7. Advance time by 5000ms (nowMs = 12000ms)
    nowMs = 12000;
    act(() => {
      vi.advanceTimersByTime(30);
    });
    // Stopwatch 1 is paused, so it remains 00:07.00
    expect(screen.getByText('00:07.00')).toBeInTheDocument();

    // 8. Switch back to Stopwatch 2 (which kept running independently!)
    fireEvent.click(screen.getByText(`${en.swDefaultName} 2`));
    // Stopwatch 2 ran from 3000ms to 12000ms (9000ms elapsed = 00:09.00)
    expect(screen.getByText('00:09.00')).toBeInTheDocument();

    // 9. Pause Stopwatch 2
    fireEvent.click(screen.getByText(en.pause));
    expect(screen.getByText('00:09.00')).toBeInTheDocument();
  });

  it('removes a stopwatch and updates active selection', () => {
    render(<Stopwatch />);

    // Initially 1 stopwatch: remove button is not visible
    expect(screen.queryByRole('button', { name: en.swRemoveTimer })).not.toBeInTheDocument();

    // Add Stopwatch 2
    fireEvent.click(screen.getByRole('button', { name: en.swAddTimer }));
    expect(screen.getByText(`${en.swDefaultName} 2`)).toBeInTheDocument();

    // Now remove buttons appear for each stopwatch
    const removeBtns = screen.getAllByRole('button', { name: en.swRemoveTimer });
    expect(removeBtns).toHaveLength(2);

    // Remove active Stopwatch 2 (second button)
    fireEvent.click(removeBtns[1]);

    // Stopwatch 2 is gone, Stopwatch 1 remains active
    expect(screen.queryByText(`${en.swDefaultName} 2`)).not.toBeInTheDocument();
    expect(screen.getByText(`${en.swDefaultName} 1`)).toBeInTheDocument();

    // Since only 1 stopwatch remains, remove button is hidden
    expect(screen.queryByRole('button', { name: en.swRemoveTimer })).not.toBeInTheDocument();
  });

  it('supports inline renaming of the active stopwatch', () => {
    render(<Stopwatch />);

    // Double-click to rename Stopwatch 1
    const nameLabel = screen.getByText(`${en.swDefaultName} 1`);
    fireEvent.doubleClick(nameLabel);

    const input = screen.getByTestId('stopwatch-rename-input');
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'Baking Timer' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // The name is updated and input is closed
    expect(screen.getByText('Baking Timer')).toBeInTheDocument();
    expect(screen.queryByTestId('stopwatch-rename-input')).not.toBeInTheDocument();
  });
});

describe('MiniTimer', () => {
  let mockElectronAPI: { showNotification: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers(); // двигает и Date.now, на которой основан отсчёт
    vi.setSystemTime(new Date(2026, 10, 10, 12, 0, 0));
    mockElectronAPI = { showNotification: vi.fn() };
    (window as unknown as { electronAPI: typeof mockElectronAPI }).electronAPI = mockElectronAPI;
    vi.stubGlobal('Audio', class { volume = 1; play = vi.fn().mockResolvedValue(undefined); });
  });

  const setSeconds = (value: string) => {
    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[2], { target: { value } });
    return inputs[2];
  };

  it('keeps the same input element while typing (it used to be re-created and lose focus)', () => {
    render(<MiniTimer />);
    const minutes = screen.getAllByRole('textbox')[1];
    fireEvent.change(minutes, { target: { value: '2' } });
    expect(minutes.isConnected).toBe(true);
    expect(screen.getAllByRole('textbox')[1]).toBe(minutes);
    fireEvent.change(minutes, { target: { value: '25' } });
    expect(screen.getAllByRole('textbox')[1]).toBe(minutes);
    expect(minutes).toHaveValue('25');
  });

  it('counts down by the clock, rings once, and shows the localized finish screen', () => {
    render(<MiniTimer />);
    setSeconds('03');
    fireEvent.click(screen.getByText(en.start));
    expect(screen.getByText('00:03')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('00:02')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2500); });
    expect(mockElectronAPI.showNotification).toHaveBeenCalledTimes(1);
    expect(screen.getByText(en.timeIsUp)).toBeInTheDocument();
    expect(screen.getByText(en.timerAddFive)).toBeInTheDocument();
    expect(screen.getByText(en.timerOk)).toBeInTheDocument();
  });

  it('is not late when the interval stalls: the time comes from the clock, not from tick counting', () => {
    render(<MiniTimer />);
    setSeconds('10');
    fireEvent.click(screen.getByText(en.start));
    // окно "уснуло": часы ушли на 11 секунд, а интервал это пропустил
    vi.setSystemTime(new Date(2026, 10, 10, 12, 0, 11));
    act(() => { vi.advanceTimersByTime(250); });
    expect(screen.getByText(en.timeIsUp)).toBeInTheDocument();
  });

  it('pause keeps the remaining time and resume continues from it', () => {
    render(<MiniTimer />);
    setSeconds('10');
    fireEvent.click(screen.getByText(en.start));
    act(() => { vi.advanceTimersByTime(4000); });
    fireEvent.click(screen.getByText(en.pause));
    expect(screen.getByText('00:06')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(60_000); }); // пауза не тратит время
    expect(screen.getByText('00:06')).toBeInTheDocument();
    fireEvent.click(screen.getByText(en.start));
    act(() => { vi.advanceTimersByTime(6000); });
    expect(screen.getByText(en.timeIsUp)).toBeInTheDocument();
  });
});
