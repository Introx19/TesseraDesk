// @vitest-environment jsdom
import { render, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import ReminderScheduler from '../../src/components/ReminderScheduler';
import {
  REMINDERS_KEY,
  loadReminders,
  saveReminders,
  isReminderDue,
  formatLocalDateTimeInput,
  snoozeReminderTime,
  computeNextOccurrence,
  type Reminder,
} from '../../src/utils/reminderStore';

const h = vi.hoisted(() => ({
  settings: { language: 'en', timerSound: 'bell', volume: 50, dndMode: false },
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => h.settings,
}));

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

interface MockAudioInstance {
  src: string;
  volume: number;
  play: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
}

interface MockCtxInstance {
  gains: MockGainNode[];
}

const audioInstances: MockAudioInstance[] = [];
const audioCtxInstances: MockCtxInstance[] = [];
const showNotification = vi.fn();

const make = (id: number, text: string, time: Date, notified = false): Reminder => ({
  id,
  text,
  time: local(time),
  notified,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 17, 12, 0, 0));
  localStorage.clear();
  audioInstances.length = 0;
  audioCtxInstances.length = 0;
  showNotification.mockClear();
  h.settings = { language: 'en', timerSound: 'bell', volume: 50, dndMode: false };
  (window as unknown as { electronAPI: { showNotification: typeof showNotification } }).electronAPI = {
    showNotification,
  };
  vi.stubGlobal(
    'AudioContext',
    class MockAudioContext {
      currentTime = 0;
      state: AudioContextState = 'running';
      destination = {};
      close = vi.fn().mockResolvedValue(undefined);
      resume = vi.fn().mockResolvedValue(undefined);
      private record: MockCtxInstance = { gains: [] };

      constructor() {
        audioCtxInstances.push(this.record);
      }

      createOscillator() {
        return {
          type: 'sine' as OscillatorType,
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }

      createGain(): MockGainNode {
        const gain: MockGainNode = {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
        this.record.gains.push(gain);
        return gain;
      }
    }
  );
  vi.stubGlobal(
    'Audio',
    class MockAudio {
      src: string;
      volume = 1;
      play = vi.fn().mockResolvedValue(undefined);
      constructor(src: string) {
        this.src = src;
        audioInstances.push(this);
      }
    }
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ReminderScheduler', () => {
  it('fires an overdue reminder once, marks it as notified and leaves future ones alone', () => {
    saveReminders([
      make(1, 'Past', new Date(2026, 9, 17, 11, 59)),
      make(2, 'Future', new Date(2026, 9, 17, 13, 0)),
    ]);

    render(<ReminderScheduler />);

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(expect.any(String), 'Past');
    const stored = loadReminders();
    expect(stored.find((r) => r.id === 1)?.notified).toBe(true);
    expect(stored.find((r) => r.id === 2)?.notified).toBe(false);

    // не повторяется на следующих проверках
    vi.advanceTimersByTime(30000);
    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('fires when the time arrives later, without any UI being open', () => {
    saveReminders([make(1, 'Later', new Date(2026, 9, 17, 13, 0))]);
    render(<ReminderScheduler />);
    expect(showNotification).not.toHaveBeenCalled();

    vi.setSystemTime(new Date(2026, 9, 17, 13, 0, 10));
    vi.advanceTimersByTime(5000);

    expect(showNotification).toHaveBeenCalledWith(expect.any(String), 'Later');
  });

  it('advances repeating reminder to next occurrence with notified: false instead of disabling it', () => {
    const overdueTime = new Date(2026, 9, 17, 11, 0);
    saveReminders([
      {
        id: 1,
        text: 'Daily standup',
        time: local(overdueTime),
        notified: false,
        repeat: 'daily',
      },
    ]);

    render(<ReminderScheduler />);

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(expect.any(String), 'Daily standup');

    const stored = loadReminders();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(1);
    expect(stored[0].notified).toBe(false);
    expect(stored[0].time).toBe('2026-10-18T11:00');

    // На следующей проверке не повторяется, так как время в будущем
    vi.advanceTimersByTime(30000);
    expect(showNotification).toHaveBeenCalledTimes(1);

    // При наступлении времени следующего дня срабатывает снова
    vi.setSystemTime(new Date(2026, 9, 18, 11, 0, 5));
    vi.advanceTimersByTime(5000);
    expect(showNotification).toHaveBeenCalledTimes(2);

    const storedAfter = loadReminders();
    expect(storedAfter[0].notified).toBe(false);
    expect(storedAfter[0].time).toBe('2026-10-19T11:00');
  });

  it('falls back to notified: true if repeat is none', () => {
    saveReminders([
      {
        id: 2,
        text: 'None repeat',
        time: '2026-10-17T11:00',
        notified: false,
        repeat: 'none',
      },
    ]);
    render(<ReminderScheduler />);
    expect(loadReminders().find((r) => r.id === 2)?.notified).toBe(true);
  });

  it('plays the built-in alarm once for a batch of reminders', () => {
    saveReminders([
      make(1, 'A', new Date(2026, 9, 17, 11, 50)),
      make(2, 'B', new Date(2026, 9, 17, 11, 55)),
      make(3, 'C', new Date(2026, 9, 17, 11, 58)),
    ]);
    render(<ReminderScheduler />);
    expect(showNotification).toHaveBeenCalledTimes(3);
    expect(audioCtxInstances).toHaveLength(0);
    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0].src).toContain('bell.mp3');
    expect(audioInstances[0].volume).toBeCloseTo(0.5);
  });

  it('plays custom file sound via media:/// when timerSound is a local path', () => {
    h.settings.timerSound = 'C:\\sounds\\alarm.mp3';
    saveReminders([make(1, 'Custom', new Date(2026, 9, 17, 11, 59))]);
    render(<ReminderScheduler />);
    expect(audioCtxInstances).toHaveLength(0);
    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0].src).toBe('media:///C:/sounds/alarm.mp3');
    expect(audioInstances[0].volume).toBeCloseTo(0.5);
  });

  it('respects do-not-disturb for sound but still shows the notification', () => {
    h.settings.dndMode = true;
    saveReminders([make(1, 'Quiet', new Date(2026, 9, 17, 11, 59))]);
    render(<ReminderScheduler />);
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(audioCtxInstances).toHaveLength(0);
    expect(audioInstances).toHaveLength(0);
  });

  it('does not flood the screen after a long downtime', () => {
    const many = Array.from({ length: 8 }, (_, i) =>
      make(i + 1, `R${i + 1}`, new Date(2026, 9, 17, 11, 0 + i))
    );
    saveReminders(many);
    render(<ReminderScheduler />);
    // 5 отдельных окон + 1 сводное
    expect(showNotification).toHaveBeenCalledTimes(6);
    expect(showNotification.mock.calls[5][1]).toContain('\n');
    expect(loadReminders().every((r) => r.notified)).toBe(true);
  });

  it('survives corrupted storage', () => {
    localStorage.setItem(REMINDERS_KEY, '{not json');
    expect(() => render(<ReminderScheduler />)).not.toThrow();
    vi.advanceTimersByTime(10000);
    expect(showNotification).not.toHaveBeenCalled();
  });
});

describe('reminderStore', () => {
  it('returns an empty list for invalid data', () => {
    localStorage.setItem(REMINDERS_KEY, '"hello"');
    expect(loadReminders()).toEqual([]);
    localStorage.setItem(REMINDERS_KEY, '[1, null, {"id": "x"}]');
    expect(loadReminders()).toEqual([]);
  });

  it('keeps only well-formed reminders and normalizes notified', () => {
    localStorage.setItem(
      REMINDERS_KEY,
      JSON.stringify([{ id: 1, text: 'ok', time: '2026-10-17T12:00' }, { id: 'bad' }])
    );
    expect(loadReminders()).toEqual([{ id: 1, text: 'ok', time: '2026-10-17T12:00', notified: false }]);
  });

  it('preserves valid repeat field in loadReminders', () => {
    localStorage.setItem(
      REMINDERS_KEY,
      JSON.stringify([
        { id: 1, text: 'A', time: '2026-10-17T12:00', repeat: 'daily' },
        { id: 2, text: 'B', time: '2026-10-17T12:00', repeat: 'invalid' },
      ])
    );
    const loaded = loadReminders();
    expect(loaded[0].repeat).toBe('daily');
    expect(loaded[1].repeat).toBeUndefined();
  });

  it('detects due reminders and ignores invalid dates', () => {
    const now = new Date(2026, 9, 17, 12, 0, 0).getTime();
    expect(isReminderDue({ id: 1, text: 'x', time: '2026-10-17T11:59', notified: false }, now)).toBe(true);
    expect(isReminderDue({ id: 1, text: 'x', time: '2026-10-17T12:01', notified: false }, now)).toBe(false);
    expect(isReminderDue({ id: 1, text: 'x', time: '2026-10-17T11:59', notified: true }, now)).toBe(false);
    expect(isReminderDue({ id: 1, text: 'x', time: 'garbage', notified: false }, now)).toBe(false);
  });

  it('formatLocalDateTimeInput formats date as YYYY-MM-DDTHH:MM in local time', () => {
    const d = new Date(2026, 3, 5, 9, 7); // 2026-04-05 09:07
    expect(formatLocalDateTimeInput(d)).toBe('2026-04-05T09:07');
  });

  it('snoozeReminderTime calculates future time in minutes', () => {
    const base = new Date(2026, 9, 17, 12, 0, 0).getTime();
    expect(snoozeReminderTime(5, base)).toBe('2026-10-17T12:05');
    expect(snoozeReminderTime(15, base)).toBe('2026-10-17T12:15');
    expect(snoozeReminderTime(60, base)).toBe('2026-10-17T13:00');
  });

  describe('computeNextOccurrence', () => {
    const now = new Date(2026, 9, 17, 12, 0, 0).getTime(); // Saturday Oct 17 2026 12:00

    it('returns null for none or invalid date or invalid repeat', () => {
      expect(computeNextOccurrence('2026-10-17T11:00', 'none', now)).toBeNull();
      expect(computeNextOccurrence('invalid', 'daily', now)).toBeNull();
      expect(computeNextOccurrence('', 'daily', now)).toBeNull();
      expect(computeNextOccurrence('2026-10-17T11:00', 'invalid' as unknown as 'daily', now)).toBeNull();
    });

    it('advances daily by +1 day until after nowMs', () => {
      // Due 1 hour ago -> advances to tomorrow 11:00
      expect(computeNextOccurrence('2026-10-17T11:00', 'daily', now)).toBe('2026-10-18T11:00');
      // Missed 3 days ago -> advances until strictly after nowMs
      expect(computeNextOccurrence('2026-10-14T11:00', 'daily', now)).toBe('2026-10-18T11:00');
    });

    it('advances weekdays skipping Sat and Sun', () => {
      // Thursday Oct 15 -> Friday Oct 16
      const thu = new Date(2026, 9, 15, 9, 0).getTime();
      expect(computeNextOccurrence('2026-10-15T09:00', 'weekdays', thu)).toBe('2026-10-16T09:00');

      // Friday Oct 16 -> Monday Oct 19 (skips Sat Oct 17, Sun Oct 18)
      const fri = new Date(2026, 9, 16, 9, 0).getTime();
      expect(computeNextOccurrence('2026-10-16T09:00', 'weekdays', fri)).toBe('2026-10-19T09:00');

      // Saturday Oct 17 -> Monday Oct 19
      expect(computeNextOccurrence('2026-10-17T09:00', 'weekdays', now)).toBe('2026-10-19T09:00');

      // Sunday Oct 18 -> Monday Oct 19
      const sun = new Date(2026, 9, 18, 9, 0).getTime();
      expect(computeNextOccurrence('2026-10-18T09:00', 'weekdays', sun)).toBe('2026-10-19T09:00');
    });

    it('advances weekly by +7 days until after nowMs', () => {
      expect(computeNextOccurrence('2026-10-17T10:00', 'weekly', now)).toBe('2026-10-24T10:00');
      // 2 weeks ago
      expect(computeNextOccurrence('2026-10-03T10:00', 'weekly', now)).toBe('2026-10-24T10:00');
    });

    it('advances monthly by +1 month and handles month end clamping', () => {
      expect(computeNextOccurrence('2026-10-17T10:00', 'monthly', now)).toBe('2026-11-17T10:00');
      // Jan 31 -> Feb 28 in 2026 (non-leap)
      const jan31 = new Date(2026, 0, 31, 10, 0).getTime();
      expect(computeNextOccurrence('2026-01-31T10:00', 'monthly', jan31)).toBe('2026-02-28T10:00');
    });
  });
});
