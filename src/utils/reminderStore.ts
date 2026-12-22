// Единое место работы с напоминаниями. Им пользуются и планировщик (всегда запущен в главном окне),
// и экран Reminders (может быть открыт во вкладке и/или в отдельном окне).

export type ReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface Reminder {
  id: number;
  text: string;
  time: string; // YYYY-MM-DDTHH:MM (локальное время)
  notified: boolean;
  repeat?: ReminderRepeat;
}

export const REMINDERS_KEY = 'tesseradesk-reminders';
export const REMINDERS_EVENT = 'tesseradesk-reminders-changed';

const VALID_REPEATS = new Set<ReminderRepeat>(['none', 'daily', 'weekdays', 'weekly', 'monthly']);

const pad = (n: number) => String(n).padStart(2, '0');

/** Возвращает YYYY-MM-DDTHH:MM в локальном времени. */
export function formatLocalDateTimeInput(date: Date): string {
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

/** Возвращает время откладывания напоминания в формате YYYY-MM-DDTHH:MM. */
export function snoozeReminderTime(minutes: number, baseMs?: number): string {
  const base = baseMs ?? Date.now();
  return formatLocalDateTimeInput(new Date(base + minutes * 60_000));
}

function advanceReminderDate(d: Date, repeat: ReminderRepeat): void {
  switch (repeat) {
    case 'daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'weekdays': {
      const day = d.getDay();
      if (day === 5) {
        // Пятница -> Понедельник (+3 дня)
        d.setDate(d.getDate() + 3);
      } else if (day === 6) {
        // Суббота -> Понедельник (+2 дня)
        d.setDate(d.getDate() + 2);
      } else {
        // Воскресенье (0) -> Понедельник (+1 день), Пн-Чт -> следующий день (+1 день)
        d.setDate(d.getDate() + 1);
      }
      break;
    }
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'monthly': {
      const origDay = d.getDate();
      d.setMonth(d.getMonth() + 1);
      if (d.getDate() !== origDay) {
        // Если месяц короче (например, 31 января -> конец февраля), сдвигаем на последний день месяца
        d.setDate(0);
      }
      break;
    }
  }
}

/**
 * Продвигает timeStr по правилу repeat (daily +1 день, weekdays следующий Пн–Пт,
 * weekly +7 дней, monthly +1 месяц), пока оно не окажется строго позже nowMs (по умолчанию Date.now()).
 * Возвращает null при 'none' или невалидной дате.
 */
export function computeNextOccurrence(
  timeStr: string,
  repeat: ReminderRepeat,
  nowMs?: number
): string | null {
  if (!timeStr || repeat === 'none') return null;
  if (repeat !== 'daily' && repeat !== 'weekdays' && repeat !== 'weekly' && repeat !== 'monthly') {
    return null;
  }
  const d = new Date(timeStr);
  if (Number.isNaN(d.getTime())) return null;

  const cutoff = nowMs ?? Date.now();
  let iterations = 0;
  do {
    advanceReminderDate(d, repeat);
    iterations++;
  } while (d.getTime() <= cutoff && iterations < 10000);

  if (d.getTime() <= cutoff) return null;
  return formatLocalDateTimeInput(d);
}

/** Безопасное чтение: битый JSON или чужой формат не роняют приложение, а дают пустой список. */
export function loadReminders(): Reminder[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(REMINDERS_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r) => r && typeof r.id === 'number' && typeof r.text === 'string' && typeof r.time === 'string')
      .map((r) => {
        const item: Reminder = { id: r.id, text: r.text, time: r.time, notified: !!r.notified };
        if (typeof r.repeat === 'string' && VALID_REPEATS.has(r.repeat as ReminderRepeat)) {
          item.repeat = r.repeat as ReminderRepeat;
        }
        return item;
      });
  } catch {
    return [];
  }
}

/** Записывает список и оповещает все подписанные компоненты в этом окне. В других окнах сработает событие `storage`. */
export function saveReminders(list: Reminder[]): void {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(REMINDERS_EVENT));
  } catch (err) {
    console.error('Failed to save reminders:', err);
  }
}

/** Читает свежий список, применяет изменение и сразу сохраняет (без устаревшего состояния из замыканий). */
export function updateReminders(change: (current: Reminder[]) => Reminder[]): Reminder[] {
  const next = change(loadReminders());
  saveReminders(next);
  return next;
}

/** Подписка на любые изменения списка (из этого окна и из других). Возвращает функцию отписки. */
export function subscribeReminders(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === REMINDERS_KEY || e.key === null) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(REMINDERS_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(REMINDERS_EVENT, onChange);
  };
}

export function isReminderDue(r: Reminder, nowMs: number): boolean {
  if (r.notified || !r.time) return false;
  const ts = new Date(r.time).getTime();
  return !Number.isNaN(ts) && nowMs >= ts;
}
