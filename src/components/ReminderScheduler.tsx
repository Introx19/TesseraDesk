import { useEffect, useRef } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import {
  loadReminders,
  updateReminders,
  isReminderDue,
  computeNextOccurrence,
} from '../utils/reminderStore';
import { playSoundEffect } from '../utils/sounds';

const CHECK_INTERVAL_MS = 5000;
// Если после долгого простоя накопилось много просроченных напоминаний, не заваливаем экран окнами
const MAX_SEPARATE_POPUPS = 5;

/**
 * Невидимый компонент: проверяет напоминания, пока открыто главное окно (в том числе свёрнутое в трей
 * и в режиме виджета), и не зависит от того, какая вкладка сейчас показана.
 * Должен быть смонтирован ровно один раз, в главном окне.
 */
export default function ReminderScheduler() {
  const settings = useSettings();
  // Интервал создаётся один раз, поэтому актуальные настройки (звук, громкость, "не беспокоить", язык)
  // читаем через ref, а не из замыкания первого рендера.
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const due = loadReminders().filter((r) => isReminderDue(r, now));
      if (due.length === 0) return;

      // Сначала помечаем как сработавшие и сохраняем, и только потом показываем:
      // даже если дальше что-то упадёт, напоминание не будет повторяться каждые 5 секунд.
      const dueIds = new Set(due.map((r) => r.id));
      updateReminders((cur) =>
        cur
          .map((r) => {
            if (!dueIds.has(r.id)) return r;
            if (r.repeat && r.repeat !== 'none') {
              const nextTime = computeNextOccurrence(r.time, r.repeat, now);
              if (nextTime) {
                return { ...r, time: nextTime, notified: false };
              }
            }
            return { ...r, notified: true };
          })
          .sort((a, b) => a.time.localeCompare(b.time))
      );

      const { language, timerSound, volume, dndMode } = settingsRef.current;
      const title = t(language as Lang, 'reminderAlertTitle');
      const show = window.electronAPI?.showNotification;

      if (show) {
        due.slice(0, MAX_SEPARATE_POPUPS).forEach((r) => show(title, r.text));
        const rest = due.slice(MAX_SEPARATE_POPUPS);
        if (rest.length > 0) show(title, rest.map((r) => r.text).join('\n'));
      }
      playSoundEffect(timerSound, volume, dndMode); // один раз на пачку, а не по звуку на каждое напоминание
    };

    tick(); // сразу при запуске: напоминания, время которых прошло, пока приложение было закрыто
    const id = setInterval(tick, CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  return null;
}
