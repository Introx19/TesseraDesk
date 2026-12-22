import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';

export interface DatePickerProps {
  mode?: 'date' | 'datetime';
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  compact?: boolean;
  style?: React.CSSProperties;
  className?: string;
  disabled?: boolean;
  id?: string;
}

const RU_WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const EN_WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function formatDateString(year: number, monthIndex: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(val: string, mode: 'date' | 'datetime', isRu: boolean): string {
  if (!val) return '';
  const [datePart, timePart] = val.split('T');
  if (!datePart) return val;
  const segments = datePart.split('-');
  if (segments.length !== 3) return val;
  const [y, m, d] = segments;
  const dateFormatted = isRu ? `${d}.${m}.${y}` : `${y}-${m}-${d}`;
  if (mode === 'datetime') {
    const timeFormatted = timePart ? timePart.slice(0, 5) : '00:00';
    return `${dateFormatted} ${timeFormatted}`;
  }
  return dateFormatted;
}

export default function DatePicker({
  mode = 'date',
  value,
  onChange,
  placeholder,
  ariaLabel,
  compact = false,
  style,
  className,
  disabled = false,
  id,
}: DatePickerProps) {
  let language = 'en';
  try {
    const settings = useSettings();
    if (settings?.language) {
      language = settings.language;
    }
  } catch {
    language = 'en';
  }
  const isRu = language === 'ru';

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Extract initial view date from value or today
  const parsed = useMemo(() => {
    if (!value) return null;
    const [dPart, tPart] = value.split('T');
    if (!dPart) return null;
    const parts = dPart.split('-').map(Number);
    if (parts.length < 3 || Number.isNaN(parts[0]) || Number.isNaN(parts[1]) || Number.isNaN(parts[2])) {
      return null;
    }
    const h = tPart ? tPart.slice(0, 2) : '12';
    const m = tPart && tPart.length >= 5 ? tPart.slice(3, 5) : '00';
    return {
      year: parts[0],
      month: parts[1] - 1,
      day: parts[2],
      hour: h.padStart(2, '0'),
      minute: m.padStart(2, '0'),
    };
  }, [value]);

  const [viewYear, setViewYear] = useState(() => parsed?.year ?? new Date(Date.now()).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parsed?.month ?? new Date(Date.now()).getMonth());

  const [hour, setHour] = useState(() => parsed?.hour ?? '12');
  const [minute, setMinute] = useState(() => parsed?.minute ?? '00');
  const [hourDraft, setHourDraft] = useState<string | null>(null);
  const [minuteDraft, setMinuteDraft] = useState<string | null>(null);

  // Sync internal hour & minute when value changes
  useEffect(() => {
    if (parsed) {
      setHour(parsed.hour);
      setMinute(parsed.minute);
    }
  }, [parsed]);

  // Sync view year & month when opened
  useEffect(() => {
    if (isOpen) {
      if (parsed) {
        setViewYear(parsed.year);
        setViewMonth(parsed.month);
      } else {
        const now = new Date(Date.now());
        setViewYear(now.getFullYear());
        setViewMonth(now.getMonth());
      }
    }
  }, [isOpen, parsed]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const defaultPlaceholder = t(
    language as Lang,
    mode === 'datetime' ? 'dpSelectDateTime' : 'dpSelectDate'
  );
  const placeholderText = placeholder || defaultPlaceholder;
  const displayValue = formatDisplayDate(value, mode, isRu);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewMonth((prev) => {
      if (prev === 0) {
        setViewYear((y) => y - 1);
        return 11;
      }
      return prev - 1;
    });
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewMonth((prev) => {
      if (prev === 11) {
        setViewYear((y) => y + 1);
        return 0;
      }
      return prev + 1;
    });
  };

  const handleSelectDay = (dateStr: string) => {
    if (mode === 'datetime') {
      const nextVal = `${dateStr}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
      onChange(nextVal);
    } else {
      onChange(dateStr);
      setIsOpen(false);
    }
  };

  const handleToday = (e: React.MouseEvent) => {
    e.stopPropagation();
    const now = new Date(Date.now());
    const todayStr = formatDateString(now.getFullYear(), now.getMonth(), now.getDate());
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    if (mode === 'datetime') {
      const nextVal = `${todayStr}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
      onChange(nextVal);
    } else {
      onChange(todayStr);
      setIsOpen(false);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setIsOpen(false);
  };

  const handleDone = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (mode === 'datetime' && !value) {
      const now = new Date(Date.now());
      const todayStr = formatDateString(now.getFullYear(), now.getMonth(), now.getDate());
      onChange(`${todayStr}T${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`);
    }
    setIsOpen(false);
  };

  const getDefaultDatePart = () => {
    const now = new Date(Date.now());
    const maxDay = new Date(viewYear, viewMonth + 1, 0).getDate();
    const clampedDay = Math.min(now.getDate(), maxDay);
    return formatDateString(viewYear, viewMonth, clampedDay);
  };

  const handleHourChange = (newHour: string) => {
    setHour(newHour);
    const datePart = value.includes('T')
      ? value.split('T')[0]
      : value || getDefaultDatePart();
    const nextVal = `${datePart}T${newHour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
    onChange(nextVal);
  };

  const handleMinuteChange = (newMinute: string) => {
    setMinute(newMinute);
    const datePart = value.includes('T')
      ? value.split('T')[0]
      : value || getDefaultDatePart();
    const nextVal = `${datePart}T${hour.padStart(2, '0')}:${newMinute.padStart(2, '0')}`;
    onChange(nextVal);
  };

  const stepHour = (delta: number) => {
    const cur = parseInt(hour, 10) || 0;
    const next = ((cur + delta) % 24 + 24) % 24;
    handleHourChange(String(next).padStart(2, '0'));
  };

  const stepMinute = (delta: number) => {
    const cur = parseInt(minute, 10) || 0;
    const next = ((cur + delta) % 60 + 60) % 60;
    handleMinuteChange(String(next).padStart(2, '0'));
  };

  // Month title formatted via Intl.DateTimeFormat
  const monthTitleRaw = new Intl.DateTimeFormat(isRu ? 'ru-RU' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1));
  const monthTitle = monthTitleRaw.charAt(0).toUpperCase() + monthTitleRaw.slice(1);

  // Calendar grid calculations
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun, 1 = Mon ...
  const startOffset = isRu ? (firstDayOfWeek + 6) % 7 : firstDayOfWeek;

  const today = new Date(Date.now());
  const weekdays = isRu ? RU_WEEKDAYS : EN_WEEKDAYS;

  return (
    <div
      ref={containerRef}
      className={`datepicker-container ${className || ''}`}
      style={{
        position: 'relative',
        display: 'inline-block',
        boxSizing: 'border-box',
        verticalAlign: 'middle',
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        id={id}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        aria-label={ariaLabel || placeholderText}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        data-testid="datepicker-trigger"
        data-value={value}
        value={value}
        onChange={(e: React.ChangeEvent<HTMLButtonElement>) => {
          if (e.target && typeof e.target.value === 'string') {
            onChange(e.target.value);
          }
        }}
        disabled={disabled}
        className="task-input"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: compact ? '6px' : '8px',
          background: 'var(--bg-card)',
          border: isOpen ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
          color: value ? 'var(--text-main)' : 'var(--text-muted)',
          borderRadius: compact ? '6px' : '8px',
          padding: compact ? '4px 8px' : '8px 12px',
          fontSize: compact ? '12px' : '13px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          outline: 'none',
          boxSizing: 'border-box',
          userSelect: 'none',
          transition: 'border-color 0.15s, box-shadow 0.15s',
          ...style,
        }}
      >
        <Calendar
          size={compact ? 13 : 15}
          style={{
            color: value ? 'var(--accent)' : 'var(--text-muted)',
            flexShrink: 0,
          }}
        />
        <span
          data-testid="datepicker-display"
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {displayValue || placeholderText}
        </span>
      </button>

      {/* Visually hidden native-like input for headless change event support & query compatibility */}
      <input
        type={mode === 'datetime' ? 'datetime-local' : 'date'}
        tabIndex={-1}
        aria-hidden="true"
        data-testid="datepicker-native-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          position: 'absolute',
          opacity: 0,
          width: 0,
          height: 0,
          pointerEvents: 'none',
          margin: 0,
          padding: 0,
          border: 'none',
        }}
      />

      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={placeholderText}
          data-testid="datepicker-popover"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            zIndex: 250,
            background: 'var(--bg-main)',
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--glass-border)',
            borderRadius: '10px',
            padding: '12px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            minWidth: '260px',
            boxSizing: 'border-box',
          }}
        >
          {/* Month Header Navigation */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
            }}
          >
            <button
              type="button"
              className="win-btn"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              style={{
                padding: '4px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <span
              data-testid="datepicker-month-title"
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: 'var(--text-main)',
                userSelect: 'none',
                textAlign: 'center',
                flex: 1,
              }}
            >
              {monthTitle}
            </span>
            <button
              type="button"
              className="win-btn"
              onClick={handleNextMonth}
              aria-label="Next month"
              style={{
                padding: '4px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Weekday Labels Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              textAlign: 'center',
              gap: '2px',
              fontSize: '11px',
              color: 'var(--text-muted)',
              fontWeight: 500,
              userSelect: 'none',
            }}
          >
            {weekdays.map((wd) => (
              <span key={wd} style={{ padding: '2px 0' }}>
                {wd}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: '3px',
            }}
          >
            {Array.from({ length: startOffset }, (_, i) => (
              <div key={`offset-${i}`} style={{ height: '28px' }} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const dateStr = formatDateString(viewYear, viewMonth, dayNum);
              const isSelected = mode === 'datetime' ? value.startsWith(dateStr) : value === dateStr;
              const isToday =
                today.getFullYear() === viewYear &&
                today.getMonth() === viewMonth &&
                today.getDate() === dayNum;

              return (
                <button
                  key={dateStr}
                  type="button"
                  data-date={dateStr}
                  data-day={dayNum}
                  aria-label={dateStr}
                  aria-selected={isSelected}
                  onClick={() => handleSelectDay(dateStr)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '28px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    border: isSelected
                      ? '1px solid var(--accent)'
                      : isToday
                      ? '1px solid var(--accent)'
                      : '1px solid transparent',
                    background: isSelected ? 'var(--accent)' : 'transparent',
                    color: isSelected ? 'var(--on-accent, #000)' : 'var(--text-main)',
                    fontWeight: isSelected || isToday ? 600 : 400,
                    transition: 'all 0.15s ease',
                    padding: 0,
                    outline: 'none',
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                    }
                  }}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          {/* Datetime Time Row (Hour / Minute / Done) */}
          {mode === 'datetime' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                paddingTop: '8px',
                borderTop: '1px solid var(--glass-border)',
                fontSize: '12px',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                {t(language as Lang, 'dpTime')}:
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <div
                  onWheel={(e) => {
                    e.stopPropagation();
                    if (e.deltaY !== 0) stepHour(e.deltaY < 0 ? 1 : -1);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '6px',
                    padding: '1px 3px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => stepHour(1)}
                    aria-label="Hour up"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      lineHeight: 1,
                      display: 'flex',
                    }}
                  >
                    <ChevronUp size={12} />
                  </button>
                  <input
                    type="text"
                    aria-label="Hour"
                    value={hourDraft ?? hour}
                    onFocus={() => setHourDraft(hour)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setHourDraft(digits);
                      if (digits !== '') {
                        const num = Math.min(23, parseInt(digits, 10));
                        handleHourChange(String(num).padStart(2, '0'));
                      }
                    }}
                    onBlur={() => {
                      const raw = hourDraft ?? hour;
                      const num = Math.min(23, Math.max(0, parseInt(raw || '0', 10) || 0));
                      handleHourChange(String(num).padStart(2, '0'));
                      setHourDraft(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setHourDraft(null);
                        stepHour(1);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setHourDraft(null);
                        stepHour(-1);
                      }
                    }}
                    style={{
                      width: '28px',
                      textAlign: 'center',
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: 'monospace',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      border: 'none',
                      outline: 'none',
                      padding: '1px 0',
                      cursor: 'ns-resize',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => stepHour(-1)}
                    aria-label="Hour down"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      lineHeight: 1,
                      display: 'flex',
                    }}
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
                <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>:</span>
                <div
                  onWheel={(e) => {
                    e.stopPropagation();
                    if (e.deltaY !== 0) stepMinute(e.deltaY < 0 ? 1 : -1);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '6px',
                    padding: '1px 3px',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => stepMinute(1)}
                    aria-label="Minute up"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      lineHeight: 1,
                      display: 'flex',
                    }}
                  >
                    <ChevronUp size={12} />
                  </button>
                  <input
                    type="text"
                    aria-label="Minute"
                    value={minuteDraft ?? minute}
                    onFocus={() => setMinuteDraft(minute)}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setMinuteDraft(digits);
                      if (digits !== '') {
                        const num = Math.min(59, parseInt(digits, 10));
                        handleMinuteChange(String(num).padStart(2, '0'));
                      }
                    }}
                    onBlur={() => {
                      const raw = minuteDraft ?? minute;
                      const num = Math.min(59, Math.max(0, parseInt(raw || '0', 10) || 0));
                      handleMinuteChange(String(num).padStart(2, '0'));
                      setMinuteDraft(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMinuteDraft(null);
                        stepMinute(1);
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMinuteDraft(null);
                        stepMinute(-1);
                      }
                    }}
                    style={{
                      width: '28px',
                      textAlign: 'center',
                      fontSize: '13px',
                      fontWeight: 600,
                      fontFamily: 'monospace',
                      background: 'transparent',
                      color: 'var(--text-main)',
                      border: 'none',
                      outline: 'none',
                      padding: '1px 0',
                      cursor: 'ns-resize',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => stepMinute(-1)}
                    aria-label="Minute down"
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: 0,
                      lineHeight: 1,
                      display: 'flex',
                    }}
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleDone}
                aria-label={t(language as Lang, 'dpDone')}
                style={{
                  padding: '3px 10px',
                  fontSize: '12px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                {t(language as Lang, 'dpDone')}
              </button>
            </div>
          )}

          {/* Footer Actions: Today & Clear */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              paddingTop: mode === 'datetime' ? '6px' : '8px',
              borderTop: mode === 'datetime' ? 'none' : '1px solid var(--glass-border)',
            }}
          >
            <button
              type="button"
              onClick={handleToday}
              className="btn"
              aria-label={t(language as Lang, 'dpToday')}
              style={{
                padding: '4px 8px',
                fontSize: '11px',
                borderRadius: '4px',
                background: 'transparent',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-main)',
                cursor: 'pointer',
              }}
            >
              {t(language as Lang, 'dpToday')}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="btn"
              aria-label={t(language as Lang, 'dpClear')}
              style={{
                padding: '4px 8px',
                fontSize: '11px',
                borderRadius: '4px',
                background: 'transparent',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              {t(language as Lang, 'dpClear')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
