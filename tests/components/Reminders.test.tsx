// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import Reminders from '../../src/components/Reminders';
import { translations } from '../../src/i18n/texts';
import { loadReminders, saveReminders } from '../../src/utils/reminderStore';

const en = translations.en;

const confirmMock = vi.fn<(options: unknown) => Promise<boolean>>();

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: 'en' }),
}));

vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({ confirm: confirmMock }),
}));

describe('Reminders Component', () => {
  const fixedNow = new Date(2026, 9, 17, 12, 0, 0).getTime();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(Date, 'now').mockReturnValue(fixedNow);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const fillInputs = (time: string, text: string) => {
    const timeInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    const textInput = screen.getByPlaceholderText(en.eventPlaceholder) as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: time } });
    fireEvent.change(textInput, { target: { value: text } });
    return { timeInput, textInput };
  };

  it('asks confirmation for past time and aborts adding when cancelled', async () => {
    confirmMock.mockResolvedValueOnce(false);
    render(<Reminders />);

    const { timeInput, textInput } = fillInputs('2026-10-17T11:30', 'Past meeting');
    fireEvent.click(screen.getByTitle(en.add));

    await waitFor(() => {
      expect(confirmMock).toHaveBeenCalledTimes(1);
    });
    expect(confirmMock).toHaveBeenCalledWith(en.reminderInPastConfirm);
    expect(loadReminders()).toEqual([]);
    expect(screen.queryByText('Past meeting')).not.toBeInTheDocument();
    expect(timeInput.value).toBe('2026-10-17T11:30');
    expect(textInput.value).toBe('Past meeting');
  });

  it('adds reminder for past time when user confirms', async () => {
    confirmMock.mockResolvedValueOnce(true);
    render(<Reminders />);

    const { timeInput, textInput } = fillInputs('2026-10-17T11:30', 'Past confirmed');
    fireEvent.click(screen.getByTitle(en.add));

    await waitFor(() => {
      expect(screen.getByText('Past confirmed')).toBeInTheDocument();
    });
    expect(confirmMock).toHaveBeenCalledWith(en.reminderInPastConfirm);
    expect(loadReminders()).toEqual([
      {
        id: fixedNow,
        text: 'Past confirmed',
        time: '2026-10-17T11:30',
        notified: false,
      },
    ]);
    expect(timeInput.value).toBe('');
    expect(textInput.value).toBe('');
  });

  it('adds reminder for future time without confirmation', async () => {
    render(<Reminders />);

    const { textInput } = fillInputs('2026-10-17T13:00', 'Future meeting');
    fireEvent.keyDown(textInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Future meeting')).toBeInTheDocument();
    });
    expect(confirmMock).not.toHaveBeenCalled();
    expect(loadReminders()).toHaveLength(1);
  });

  it('ignores Enter keydown during IME composition', () => {
    render(<Reminders />);

    const { textInput } = fillInputs('2026-10-17T13:00', 'Composing');
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    textInput.dispatchEvent(event);

    expect(confirmMock).not.toHaveBeenCalled();
    expect(loadReminders()).toEqual([]);
    expect(screen.queryByText('Composing')).not.toBeInTheDocument();
  });

  it('uses localized remindersInfo text for InfoButton', () => {
    render(<Reminders />);
    const infoBtn = document.querySelector('button[title]') as HTMLButtonElement | null;
    expect(infoBtn).not.toBeNull();
    if (infoBtn) {
      fireEvent.click(infoBtn);
      expect(screen.getByText(en.remindersInfo)).toBeInTheDocument();
    }
  });

  it('sets quick time chips (+15m, +1h, tomorrow 09:00)', () => {
    render(<Reminders />);
    const timeInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;

    fireEvent.click(screen.getByText(en.remQuick15m));
    expect(timeInput.value).toBe('2026-10-17T12:15');

    fireEvent.click(screen.getByText(en.remQuick1h));
    expect(timeInput.value).toBe('2026-10-17T13:00');

    fireEvent.click(screen.getByText(en.remQuickTomorrow9));
    expect(timeInput.value).toBe('2026-10-18T09:00');
  });

  it('adds reminder with repeating schedule and renders repeat label', async () => {
    render(<Reminders />);
    const repeatSelect = screen.getByLabelText(en.remRepeatNone) as HTMLSelectElement;
    fireEvent.change(repeatSelect, { target: { value: 'weekdays' } });

    fillInputs('2026-10-17T13:00', 'Weekday Standup');
    fireEvent.click(screen.getByTitle(en.add));

    await waitFor(() => {
      expect(screen.getByText('Weekday Standup')).toBeInTheDocument();
    });

    const stored = loadReminders();
    expect(stored).toHaveLength(1);
    expect(stored[0].repeat).toBe('weekdays');
    expect(screen.getAllByText(en.remRepeatWeekdays).length).toBeGreaterThanOrEqual(2);
  });

  it('snoozes reminder by +5m, +15m, +1h and resets notified flag', () => {
    saveReminders([
      {
        id: 1,
        text: 'Drink water',
        time: '2026-10-17T11:00',
        notified: true,
      },
    ]);

    render(<Reminders />);
    const snooze5Btn = screen.getByRole('button', { name: `${en.remSnoozeTitle} ${en.remSnooze5}` });
    fireEvent.click(snooze5Btn);

    let stored = loadReminders();
    expect(stored[0].time).toBe('2026-10-17T12:05');
    expect(stored[0].notified).toBe(false);

    const snooze15Btn = screen.getByRole('button', { name: `${en.remSnoozeTitle} ${en.remSnooze15}` });
    fireEvent.click(snooze15Btn);
    stored = loadReminders();
    expect(stored[0].time).toBe('2026-10-17T12:15');

    const snooze60Btn = screen.getByRole('button', { name: `${en.remSnoozeTitle} ${en.remSnooze60}` });
    fireEvent.click(snooze60Btn);
    stored = loadReminders();
    expect(stored[0].time).toBe('2026-10-17T13:00');
  });

  it('allows inline editing of reminder text, time, and repeat', async () => {
    saveReminders([
      {
        id: 10,
        text: 'Initial Reminder',
        time: '2026-10-17T14:00',
        notified: true,
      },
    ]);

    render(<Reminders />);
    expect(screen.getByText('Initial Reminder')).toBeInTheDocument();

    // Click edit button
    const editBtn = screen.getByRole('button', { name: en.remEdit });
    fireEvent.click(editBtn);

    // Cancel edit does not change reminder
    const cancelBtn = screen.getByRole('button', { name: en.cancel });
    fireEvent.click(cancelBtn);
    expect(loadReminders()[0].text).toBe('Initial Reminder');

    // Open edit mode again
    fireEvent.click(screen.getByRole('button', { name: en.remEdit }));

    const editTextInput = screen.getByLabelText(en.remEdit) as HTMLInputElement;
    fireEvent.change(editTextInput, { target: { value: 'Updated Reminder' } });

    const editInputs = document.querySelectorAll('input[type="datetime-local"]');
    const editTimeInput = editInputs[editInputs.length - 1] as HTMLInputElement;
    fireEvent.change(editTimeInput, { target: { value: '2026-10-17T16:00' } });

    const editSelects = document.querySelectorAll('select');
    const editRepeatSelect = editSelects[editSelects.length - 1] as HTMLSelectElement;
    fireEvent.change(editRepeatSelect, { target: { value: 'weekly' } });

    // Click Save
    const saveBtn = screen.getByRole('button', { name: en.save });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText('Updated Reminder')).toBeInTheDocument();
    });

    const stored = loadReminders();
    expect(stored[0]).toEqual({
      id: 10,
      text: 'Updated Reminder',
      time: '2026-10-17T16:00',
      repeat: 'weekly',
      notified: false,
    });
  });

  it('has aria-label attributes on icon-only buttons', () => {
    saveReminders([
      {
        id: 20,
        text: 'Check aria',
        time: '2026-10-17T15:00',
        notified: false,
      },
    ]);

    render(<Reminders />);

    expect(screen.getByRole('button', { name: en.add })).toHaveAttribute('aria-label', en.add);
    expect(screen.getByRole('button', { name: en.clear })).toHaveAttribute('aria-label', en.clear);
    expect(screen.getByRole('button', { name: en.remEdit })).toHaveAttribute('aria-label', en.remEdit);
    expect(screen.getByRole('button', { name: en.remove })).toHaveAttribute('aria-label', en.remove);
  });

  it('opens custom DatePicker in datetime mode, selects day, adjusts hour and minute, and confirms with Done', async () => {
    render(<Reminders />);

    // Click DatePicker trigger to open calendar
    const trigger = screen.getAllByTestId('datepicker-trigger')[0];
    fireEvent.click(trigger);
    expect(screen.getByTestId('datepicker-popover')).toBeInTheDocument();

    // Pick day 20
    const day20Btn = document.querySelector('button[data-day="20"]') as HTMLButtonElement;
    expect(day20Btn).not.toBeNull();
    fireEvent.click(day20Btn);

    // Adjust hour and minute
    const hourSelect = screen.getByLabelText('Hour') as HTMLSelectElement;
    const minSelect = screen.getByLabelText('Minute') as HTMLSelectElement;
    fireEvent.change(hourSelect, { target: { value: '15' } });
    fireEvent.change(minSelect, { target: { value: '45' } });

    // Popover remains open in datetime mode until Done is clicked
    expect(screen.getByTestId('datepicker-popover')).toBeInTheDocument();

    // Click Done button
    const doneBtn = screen.getByRole('button', { name: en.dpDone });
    fireEvent.click(doneBtn);
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();

    const timeInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    expect(timeInput.value).toContain('20T15:45');
  });

  it('handles Today and Clear actions in DatePicker datetime mode', () => {
    render(<Reminders />);

    const trigger = screen.getAllByTestId('datepicker-trigger')[0];
    fireEvent.click(trigger);

    // Click Today in datetime mode
    const todayBtn = screen.getByRole('button', { name: en.dpToday });
    fireEvent.click(todayBtn);

    const timeInput = document.querySelector('input[type="datetime-local"]') as HTMLInputElement;
    expect(timeInput.value).toContain('2026-10-17T');

    // Click Clear
    const clearBtn = screen.getByRole('button', { name: en.dpClear });
    fireEvent.click(clearBtn);
    expect(timeInput.value).toBe('');
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();
  });

  it('allows picking datetime via custom DatePicker in inline edit mode', async () => {
    saveReminders([
      {
        id: 30,
        text: 'Editable reminder',
        time: '2026-10-17T10:00',
        notified: false,
      },
    ]);

    render(<Reminders />);
    const editBtn = screen.getByRole('button', { name: en.remEdit });
    fireEvent.click(editBtn);

    // Find all triggers, second one is in edit mode
    const triggers = screen.getAllByTestId('datepicker-trigger');
    const editTrigger = triggers[triggers.length - 1];
    fireEvent.click(editTrigger);

    const hourSelect = screen.getByLabelText('Hour');
    fireEvent.change(hourSelect, { target: { value: '18' } });

    const doneBtn = screen.getByRole('button', { name: en.dpDone });
    fireEvent.click(doneBtn);

    const saveBtn = screen.getByRole('button', { name: en.save });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      const stored = loadReminders();
      expect(stored[0].time).toBe('2026-10-17T18:00');
    });
  });

  it('adjusts Hour and Minute smoothly via mouse wheel scrolling with wrap-around', () => {
    render(<Reminders />);
    const trigger = screen.getByTestId('datepicker-trigger');
    fireEvent.click(trigger);

    const hourInput = screen.getByLabelText('Hour') as HTMLInputElement;
    const minInput = screen.getByLabelText('Minute') as HTMLInputElement;

    expect(hourInput.value).toBe('12');
    expect(minInput.value).toBe('00');

    // Scroll up (+1) on Hour, scroll down (-1) on Minute (wraps 00 -> 59)
    fireEvent.wheel(hourInput, { deltaY: -100 });
    fireEvent.wheel(minInput, { deltaY: 100 });

    expect(hourInput.value).toBe('13');
    expect(minInput.value).toBe('59');
  });
});
