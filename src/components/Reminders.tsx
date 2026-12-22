import InfoButton from './InfoButton';
import { useState, useEffect } from 'react';
import { Trash2, Plus, Pencil } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { useModal } from '../contexts/ModalContext';
import DatePicker from './ui/DatePicker';
import {
  loadReminders,
  updateReminders,
  subscribeReminders,
  formatLocalDateTimeInput,
  snoozeReminderTime,
  type Reminder,
  type ReminderRepeat,
} from '../utils/reminderStore';

function isPastReminderTime(timeStr: string): boolean {
  const ts = new Date(timeStr).getTime();
  return !Number.isNaN(ts) && ts < Date.now();
}

// Срабатыванием напоминаний занимается ReminderScheduler (он всегда запущен в главном окне),
// поэтому этот компонент только отображает список и редактирует его.
export default function Reminders() {
  const { language } = useSettings();
  const modal = useModal();
  const [reminders, setReminders] = useState<Reminder[]>(loadReminders);

  const [newText, setNewText] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newRepeat, setNewRepeat] = useState<ReminderRepeat>('none');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editRepeat, setEditRepeat] = useState<ReminderRepeat>('none');

  // Список обновляется, когда его меняет планировщик (напоминание сработало) или другое окно
  useEffect(() => {
    return subscribeReminders(() => {
      const next = loadReminders();
      setReminders(next);
      setEditingId((prev) => (prev !== null && !next.some((r) => r.id === prev) ? null : prev));
    });
  }, []);

  const addReminder = async () => {
    const text = newText.trim();
    const time = newTime;
    if (!text || !time) return;
    if (isPastReminderTime(time)) {
      const ok = await modal.confirm(t(language as Lang, 'reminderInPastConfirm'));
      if (!ok) return;
    }
    updateReminders((cur) => {
      const nextId = Math.max(Date.now(), cur.reduce((max, r) => Math.max(max, r.id + 1), 0));
      const item: Reminder = {
        id: nextId,
        text,
        time,
        notified: false,
      };
      if (newRepeat && newRepeat !== 'none') {
        item.repeat = newRepeat;
      }
      return [...cur, item].sort((a, b) => a.time.localeCompare(b.time));
    });
    setNewText('');
    setNewTime('');
    setNewRepeat('none');
  };

  const removeReminder = (id: number) => {
    updateReminders((cur) => cur.filter((r) => r.id !== id));
  };

  const snoozeReminder = (id: number, minutes: number) => {
    updateReminders((cur) =>
      cur
        .map((r) => {
          if (r.id !== id) return r;
          const remMs = new Date(r.time).getTime();
          const baseMs = Number.isNaN(remMs) ? Date.now() : Math.max(Date.now(), remMs);
          return { ...r, time: snoozeReminderTime(minutes, baseMs), notified: false };
        })
        .sort((a, b) => a.time.localeCompare(b.time))
    );
  };

  const startEditing = (rem: Reminder) => {
    setEditingId(rem.id);
    setEditText(rem.text);
    setEditTime(rem.time);
    setEditRepeat(rem.repeat ?? 'none');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditText('');
    setEditTime('');
    setEditRepeat('none');
  };

  const saveEditing = async () => {
    if (editingId === null) return;
    const text = editText.trim();
    const time = editTime;
    if (!text || !time) return;

    if (isPastReminderTime(time)) {
      const ok = await modal.confirm(t(language as Lang, 'reminderInPastConfirm'));
      if (!ok) return;
    }

    const targetId = editingId;
    updateReminders((cur) =>
      cur
        .map((r) => {
          if (r.id !== targetId) return r;
          const updated: Reminder = {
            ...r,
            text,
            time,
            notified: false,
          };
          if (editRepeat && editRepeat !== 'none') {
            updated.repeat = editRepeat;
          } else {
            delete updated.repeat;
          }
          return updated;
        })
        .sort((a, b) => a.time.localeCompare(b.time))
    );
    cancelEditing();
  };

  const renderDate = (timeStr: string) => {
    if (!timeStr) return '';
    if (!timeStr.includes('T')) return timeStr; // Legacy fallback

    const d = new Date(timeStr);
    const now = new Date();
    const isToday = now.toDateString() === d.toDateString();
    const time = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
    if (isToday) return `${t(language as Lang, 'todayAt')}${time}`;
    const dd = d.getDate().toString().padStart(2, '0');
    const mm = (d.getMonth() + 1).toString().padStart(2, '0');
    const yearSuffix = d.getFullYear() !== now.getFullYear() ? `.${d.getFullYear()}` : '';
    return `${dd}.${mm}${yearSuffix} ${time}`;
  };

  const getRepeatLabel = (repeat?: ReminderRepeat) => {
    switch (repeat) {
      case 'daily':
        return t(language as Lang, 'remRepeatDaily');
      case 'weekdays':
        return t(language as Lang, 'remRepeatWeekdays');
      case 'weekly':
        return t(language as Lang, 'remRepeatWeekly');
      case 'monthly':
        return t(language as Lang, 'remRepeatMonthly');
      default:
        return '';
    }
  };

  return (
    <div className="panel" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="panel-header" style={{ marginBottom: '15px' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>{t(language as Lang, 'reminders')}</h2>
          <InfoButton text={t(language as Lang, 'remindersInfo')} />
        </div>
        {reminders.length > 0 && (
          <button
            className="win-btn close"
            onClick={async () => {
              if (await modal.confirm(t(language as Lang, 'clearRemindersConfirm'))) {
                updateReminders(() => []);
              }
            }}
            title={t(language as Lang, 'clear')}
            aria-label={t(language as Lang, 'clear')}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn"
          style={{ fontSize: '12px', padding: '4px 8px' }}
          onClick={() => setNewTime(formatLocalDateTimeInput(new Date(Date.now() + 15 * 60_000)))}
        >
          {t(language as Lang, 'remQuick15m')}
        </button>
        <button
          type="button"
          className="btn"
          style={{ fontSize: '12px', padding: '4px 8px' }}
          onClick={() => setNewTime(formatLocalDateTimeInput(new Date(Date.now() + 60 * 60_000)))}
        >
          {t(language as Lang, 'remQuick1h')}
        </button>
        <button
          type="button"
          className="btn"
          style={{ fontSize: '12px', padding: '4px 8px' }}
          onClick={() => {
            const d = new Date(Date.now());
            d.setDate(d.getDate() + 1);
            d.setHours(9, 0, 0, 0);
            setNewTime(formatLocalDateTimeInput(d));
          }}
        >
          {t(language as Lang, 'remQuickTomorrow9')}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' }}>
        <DatePicker
          mode="datetime"
          value={newTime}
          onChange={setNewTime}
          ariaLabel={t(language as Lang, 'reminders')}
        />
        <select
          className="task-input"
          value={newRepeat}
          onChange={(e) => setNewRepeat(e.target.value as ReminderRepeat)}
          style={{ width: 'auto' }}
          aria-label={t(language as Lang, 'remRepeatNone')}
        >
          <option value="none">{t(language as Lang, 'remRepeatNone')}</option>
          <option value="daily">{t(language as Lang, 'remRepeatDaily')}</option>
          <option value="weekdays">{t(language as Lang, 'remRepeatWeekdays')}</option>
          <option value="weekly">{t(language as Lang, 'remRepeatWeekly')}</option>
          <option value="monthly">{t(language as Lang, 'remRepeatMonthly')}</option>
        </select>
        <input
          type="text"
          className="task-input"
          style={{ flex: 1, minWidth: '140px' }}
          placeholder={t(language as Lang, 'eventPlaceholder')}
          value={newText}
          onChange={(e) => setNewText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) void addReminder();
          }}
        />
        <button
          className="btn btn-primary"
          onClick={() => {
            void addReminder();
          }}
          style={{ padding: '8px', flexShrink: 0 }}
          title={t(language as Lang, 'add')}
          aria-label={t(language as Lang, 'add')}
        >
          <Plus size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '5px' }}>
        {reminders.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '20px' }}>
            {t(language as Lang, 'noReminders')}
          </div>
        ) : (
          reminders.map((rem) => {
            const isEditing = editingId === rem.id;
            if (isEditing) {
              return (
                <div
                  key={rem.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    background: 'var(--bg-card)',
                    padding: '12px',
                    borderRadius: '8px',
                    border: '1px solid var(--accent)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <DatePicker
                      mode="datetime"
                      value={editTime}
                      onChange={setEditTime}
                      ariaLabel={t(language as Lang, 'reminders')}
                    />
                    <select
                      className="task-input"
                      value={editRepeat}
                      onChange={(e) => setEditRepeat(e.target.value as ReminderRepeat)}
                      style={{ width: 'auto' }}
                      aria-label={t(language as Lang, 'remRepeatNone')}
                    >
                      <option value="none">{t(language as Lang, 'remRepeatNone')}</option>
                      <option value="daily">{t(language as Lang, 'remRepeatDaily')}</option>
                      <option value="weekdays">{t(language as Lang, 'remRepeatWeekdays')}</option>
                      <option value="weekly">{t(language as Lang, 'remRepeatWeekly')}</option>
                      <option value="monthly">{t(language as Lang, 'remRepeatMonthly')}</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      className="task-input"
                      style={{ flex: 1 }}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) void saveEditing();
                        if (e.key === 'Escape') cancelEditing();
                      }}
                      placeholder={t(language as Lang, 'eventPlaceholder')}
                      aria-label={t(language as Lang, 'remEdit')}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        void saveEditing();
                      }}
                      style={{ padding: '6px 12px' }}
                      title={t(language as Lang, 'save')}
                      aria-label={t(language as Lang, 'save')}
                    >
                      {t(language as Lang, 'save')}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={cancelEditing}
                      style={{ padding: '6px 12px' }}
                      title={t(language as Lang, 'cancel')}
                      aria-label={t(language as Lang, 'cancel')}
                    >
                      {t(language as Lang, 'cancel')}
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={rem.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'var(--bg-card)',
                  padding: '12px',
                  borderRadius: '8px',
                  opacity: rem.notified ? 0.5 : 1,
                  gap: '10px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontWeight: 'bold', color: 'var(--accent)', minWidth: '90px' }}>
                  {renderDate(rem.time)}
                  {rem.repeat && rem.repeat !== 'none' && (
                    <span style={{ fontSize: '11px', display: 'block', opacity: 0.85, fontWeight: 'normal' }}>
                      {getRepeatLabel(rem.repeat)}
                    </span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: '120px', textDecoration: rem.notified ? 'line-through' : 'none' }}>
                  {rem.text}
                </div>
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: '11px', padding: '2px 6px' }}
                    onClick={() => snoozeReminder(rem.id, 5)}
                    title={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze5')}`}
                    aria-label={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze5')}`}
                  >
                    {t(language as Lang, 'remSnooze5')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: '11px', padding: '2px 6px' }}
                    onClick={() => snoozeReminder(rem.id, 15)}
                    title={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze15')}`}
                    aria-label={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze15')}`}
                  >
                    {t(language as Lang, 'remSnooze15')}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: '11px', padding: '2px 6px' }}
                    onClick={() => snoozeReminder(rem.id, 60)}
                    title={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze60')}`}
                    aria-label={`${t(language as Lang, 'remSnoozeTitle')} ${t(language as Lang, 'remSnooze60')}`}
                  >
                    {t(language as Lang, 'remSnooze60')}
                  </button>
                </div>
                <button
                  className="win-btn"
                  onClick={() => startEditing(rem)}
                  title={t(language as Lang, 'remEdit')}
                  aria-label={t(language as Lang, 'remEdit')}
                >
                  <Pencil size={16} />
                </button>
                <button
                  className="win-btn close"
                  onClick={() => removeReminder(rem.id)}
                  title={t(language as Lang, 'remove')}
                  aria-label={t(language as Lang, 'remove')}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
