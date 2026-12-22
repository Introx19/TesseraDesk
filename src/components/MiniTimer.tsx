import InfoButton from './InfoButton';
import { useState, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { useWindowSize } from '../hooks/useWindowSize';
import { t, type Lang } from '../i18n/texts';
import { Countdown } from '../utils/clocks';
import { playSoundEffect } from '../utils/sounds';

type StringSetter = Dispatch<SetStateAction<string>>;
type TimerType = 'custom' | 'focus' | 'break' | 'long-break';

export interface TimerPreset {
  id: string;
  seconds: number;
  label?: string;
}

function loadPresets(): TimerPreset[] {
  try {
    const raw = localStorage.getItem('tesseradesk-timer-presets');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, idx) => {
        if (typeof item === 'number' && item > 0) {
          return { id: `preset-${idx}-${item}`, seconds: item };
        }
        if (item && typeof item.seconds === 'number' && item.seconds > 0) {
          return {
            id: typeof item.id === 'string' ? item.id : `preset-${idx}-${item.seconds}`,
            seconds: item.seconds,
            label: typeof item.label === 'string' ? item.label : undefined,
          };
        }
        return null;
      })
      .filter((p): p is TimerPreset => p !== null)
      .slice(0, 4);
  } catch {
    return [];
  }
}

function savePresets(presets: TimerPreset[]) {
  try {
    localStorage.setItem(
      'tesseradesk-timer-presets',
      JSON.stringify(presets.map((p) => ({ id: p.id, seconds: p.seconds, label: p.label })))
    );
  } catch {
    /* ignore */
  }
}

function loadSessionsCount(): number {
  try {
    const raw = localStorage.getItem('tesseradesk-pomodoro-sessions');
    if (!raw) return 0;
    const parsed = parseInt(raw, 10);
    return isNaN(parsed) || parsed < 0 ? 0 : parsed;
  } catch {
    return 0;
  }
}

function saveSessionsCount(count: number) {
  try {
    localStorage.setItem('tesseradesk-pomodoro-sessions', String(Math.max(0, count)));
  } catch {
    /* ignore */
  }
}

function loadAutoCycle(): boolean {
  try {
    return localStorage.getItem('tesseradesk-pomodoro-autocycle') === 'true';
  } catch {
    return false;
  }
}

function saveAutoCycle(val: boolean) {
  try {
    localStorage.setItem('tesseradesk-pomodoro-autocycle', String(val));
  } catch {
    /* ignore */
  }
}

function adjustValue(setter: StringSetter, val: string, max: number, amount: number) {
  let num = (parseInt(val) || 0) + amount;
  if (num < 0) num = max;
  if (num > max) num = 0;
  setter(num.toString().padStart(2, '0'));
}

// Компонент вынесен из MiniTimer: раньше он объявлялся внутри и пересоздавался на каждый ввод,
// из-за чего поле теряло фокус после каждой цифры
function TimeInput({
  value,
  setter,
  max,
  incLabel,
  decLabel,
}: {
  value: string;
  setter: StringSetter;
  max: number;
  incLabel: string;
  decLabel: string;
}) {
  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
      onWheel={(e) => {
        e.stopPropagation();
        if (e.deltaY !== 0) adjustValue(setter, value, max, e.deltaY < 0 ? 1 : -1);
      }}
    >
      <button className="win-btn" style={{ height: '22px', minWidth: 0, padding: 0 }} onClick={() => adjustValue(setter, value, max, 1)} aria-label={incLabel} title={incLabel}><ChevronUp size={14} /></button>
      <input
        type="text"
        style={{ width: '38px', textAlign: 'center', fontSize: '1.5em', padding: '2px', background: 'transparent', border: 'none', color: 'var(--text-main)', outline: 'none', fontWeight: 600, fontFamily: 'monospace' }}
        value={value}
        onChange={(e) => { let v = e.target.value.replace(/\D/g, ''); if (v.length > 2) v = v.substring(v.length - 2); setter(v); }}
        onBlur={() => setter(Math.min(max, Math.max(0, parseInt(value) || 0)).toString().padStart(2, '0'))}
      />
      <button className="win-btn" style={{ height: '22px', minWidth: 0, padding: 0 }} onClick={() => adjustValue(setter, value, max, -1)} aria-label={decLabel} title={decLabel}><ChevronDown size={14} /></button>
    </div>
  );
}

const formatTime = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  return h > 0
    ? `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

export default function MiniTimer() {
  const { timerSound, volume, pomodoroWork, pomodoroBreak, dndMode, pomodoroEnabled, language } = useSettings();
  const { isXs, isSm, isMd, width } = useWindowSize();
  const tr = (key: Parameters<typeof t>[1]) => t(language as Lang, key);

  // Таймер хранит конечную метку времени, а не "осталось N тиков": если интервал опоздает (скрытое окно,
  // нагрузка, сон компьютера), время всё равно сойдётся
  const clockRef = useRef<Countdown | null>(null);
  const getClock = () => {
    if (clockRef.current === null) clockRef.current = new Countdown();
    return clockRef.current;
  };

  const [timeLeft, setTimeLeft] = useState(0); // секунды, только для показа на экране
  const [totalDuration, setTotalDuration] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [inputHours, setInputHours] = useState('00');
  const [inputMinutes, setInputMinutes] = useState('00');
  const [inputSeconds, setInputSeconds] = useState('00');
  const [isFinished, setIsFinished] = useState(false);
  const [timerLabel, setTimerLabel] = useState('');
  const [timerType, setTimerType] = useState<TimerType>('custom');

  const [sessionsCount, setSessionsCount] = useState<number>(loadSessionsCount);
  const [autoCycle, setAutoCycle] = useState<boolean>(loadAutoCycle);
  const [presets, setPresets] = useState<TimerPreset[]>(loadPresets);

  const longBreakMinutes = (pomodoroBreak && pomodoroBreak > 0) ? pomodoroBreak * 3 : 15;

  function playAlarm() {
    const trimmedLabel = timerLabel.trim();
    const body = trimmedLabel ? `${trimmedLabel} - ${tr('timeIsUp')}` : tr('timeIsUp');
    if (window.electronAPI) window.electronAPI.showNotification(tr('timerFinishedTitle'), body);
    playSoundEffect(timerSound, volume, dndMode);
  }
  // Интервал ниже создаётся при запуске, а настройки (звук, громкость, "не беспокоить") могут измениться
  // за время отсчёта, поэтому сигнал берём через ref, чтобы использовать актуальные значения
  const alarmRef = useRef(playAlarm);
  useEffect(() => {
    alarmRef.current = playAlarm;
  });

  const autoCycleRef = useRef(autoCycle);
  const timerTypeRef = useRef<TimerType>(timerType);
  const sessionsCountRef = useRef(sessionsCount);
  const pomodoroWorkRef = useRef(pomodoroWork);
  const pomodoroBreakRef = useRef(pomodoroBreak);
  const longBreakMinutesRef = useRef(longBreakMinutes);

  useEffect(() => {
    autoCycleRef.current = autoCycle;
  }, [autoCycle]);

  useEffect(() => {
    timerTypeRef.current = timerType;
  }, [timerType]);

  useEffect(() => {
    sessionsCountRef.current = sessionsCount;
  }, [sessionsCount]);

  useEffect(() => {
    pomodoroWorkRef.current = pomodoroWork;
  }, [pomodoroWork]);

  useEffect(() => {
    pomodoroBreakRef.current = pomodoroBreak;
  }, [pomodoroBreak]);

  useEffect(() => {
    longBreakMinutesRef.current = longBreakMinutes;
  }, [longBreakMinutes]);

  const syncDisplay = () => setTimeLeft(getClock().remainingSeconds());

  const addTimeSeconds = (secs: number) => {
    getClock().add(secs * 1000);
    setTotalDuration((prev) => (prev > 0 ? prev + secs : secs));
    syncDisplay();
  };

  const startPomodoro = (minutes: number, type: TimerType = 'focus') => {
    if (!(minutes > 0)) return;
    const secs = Math.round(minutes * 60);
    setTotalDuration(secs);
    setTimerType(type);
    timerTypeRef.current = type;
    const clock = getClock();
    setIsFinished(false);
    clock.set(secs * 1000);
    clock.start();
    setIsRunning(true);
    syncDisplay();
  };

  const startCustom = () => {
    const total = (parseInt(inputHours) || 0) * 3600 + (parseInt(inputMinutes) || 0) * 60 + (parseInt(inputSeconds) || 0);
    if (total > 0) {
      setTotalDuration(total);
      setTimerType('custom');
      timerTypeRef.current = 'custom';
      const clock = getClock();
      setIsFinished(false);
      clock.set(total * 1000);
      clock.start();
      setIsRunning(true);
      syncDisplay();
    }
  };

  const startPreset = (preset: TimerPreset) => {
    if (preset.seconds <= 0) return;
    setTimerLabel(preset.label ?? '');
    setTotalDuration(preset.seconds);
    setTimerType('custom');
    timerTypeRef.current = 'custom';
    const clock = getClock();
    setIsFinished(false);
    clock.set(preset.seconds * 1000);
    clock.start();
    setIsRunning(true);
    syncDisplay();
  };

  const toggleTimer = () => {
    const clock = getClock();
    if (isRunning) {
      clock.pause();
      setIsRunning(false);
    } else {
      clock.start();
      setIsRunning(true);
    }
    syncDisplay();
  };

  const resetTimer = () => {
    getClock().reset();
    setIsRunning(false);
    setTimeLeft(0);
    setTotalDuration(0);
    setIsFinished(false);
    setTimerType('custom');
    timerTypeRef.current = 'custom';
  };

  const extendTime = (secs: number) => {
    setTotalDuration(secs);
    setTimerType('custom');
    timerTypeRef.current = 'custom';
    const clock = getClock();
    setIsFinished(false);
    clock.set(secs * 1000);
    clock.start();
    setIsRunning(true);
    syncDisplay();
  };

  const handleFinishRef = useRef<() => void>(() => {});
  useEffect(() => {
    handleFinishRef.current = () => {
      alarmRef.current();
      const currentType = timerTypeRef.current;
      const currentAuto = autoCycleRef.current;

      if (currentType === 'focus') {
        const nextSessions = sessionsCountRef.current + 1;
        setSessionsCount(nextSessions);
        sessionsCountRef.current = nextSessions;
        saveSessionsCount(nextSessions);

        if (currentAuto) {
          const isLong = nextSessions % 4 === 0;
          const breakMins = isLong
            ? (longBreakMinutesRef.current || 15)
            : (pomodoroBreakRef.current || 5);
          startPomodoro(breakMins, isLong ? 'long-break' : 'break');
          return;
        }
      } else if (currentType === 'break' || currentType === 'long-break') {
        if (currentAuto) {
          const workMins = pomodoroWorkRef.current || 25;
          startPomodoro(workMins, 'focus');
          return;
        }
      }

      const clock = getClock();
      clock.reset();
      setIsRunning(false);
      setIsFinished(true);
      setTimeLeft(0);
    };
  });

  useEffect(() => {
    if (!isRunning) return;
    const clock = getClock();
    const tick = () => {
      setTimeLeft(clock.remainingSeconds());
      if (clock.finished) {
        handleFinishRef.current();
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [isRunning]);

  const handleSavePreset = () => {
    const entered = (parseInt(inputHours) || 0) * 3600 + (parseInt(inputMinutes) || 0) * 60 + (parseInt(inputSeconds) || 0);
    const secsToSave = entered > 0 ? entered : timeLeft;
    if (secsToSave <= 0 || presets.length >= 4) return;
    const trimmedLabel = timerLabel.trim() || undefined;
    if (presets.some((p) => p.seconds === secsToSave && (p.label || undefined) === trimmedLabel)) {
      return;
    }
    const newPreset: TimerPreset = {
      id: `${Date.now()}-${secsToSave}`,
      seconds: secsToSave,
      label: trimmedLabel,
    };
    const next = [...presets, newPreset].slice(0, 4);
    setPresets(next);
    savePresets(next);
  };

  const handleRemovePreset = (id: string) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    savePresets(next);
  };

  const handleToggleAutoCycle = (enabled: boolean) => {
    setAutoCycle(enabled);
    saveAutoCycle(enabled);
  };

  const progressPercent = totalDuration > 0
    ? (isFinished ? 100 : Math.min(100, Math.max(0, Math.round(((totalDuration - timeLeft) / totalDuration) * 100))))
    : 0;

  // Scale clock font proportionally to window width
  const clockSize = Math.max(1.8, Math.min(4, width * 0.12)) + 'rem';

  // ── XS: only the clock digit fills the window ──────────────────────────────
  if (isXs) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <div style={{ fontSize: clockSize, fontWeight: 700, fontFamily: 'monospace', color: isFinished ? 'var(--status-danger)' : 'var(--accent)', lineHeight: 1, whiteSpace: 'nowrap' }}>
          {isFinished ? '00:00' : (timeLeft > 0 ? formatTime(timeLeft) : '–:––')}
        </div>
      </div>
    );
  }

  // ── SM: clock + icon buttons only ─────────────────────────────────────────
  if (isSm) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '8px', overflow: 'hidden' }}>
        <div style={{ fontSize: clockSize, fontWeight: 700, fontFamily: 'monospace', color: isFinished ? 'var(--status-danger)' : 'var(--accent)', lineHeight: 1, whiteSpace: 'nowrap' }}>
          {isFinished ? '00:00' : (timeLeft > 0 ? formatTime(timeLeft) : '–:––')}
        </div>
        {timeLeft > 0 && (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              className="btn btn-primary"
              style={{ padding: '4px 12px', fontSize: '0.85em' }}
              onClick={toggleTimer}
              aria-label={isRunning ? tr('pause') : tr('start')}
              title={isRunning ? tr('pause') : tr('start')}
            >
              {isRunning ? '⏸' : '▶'}
            </button>
            <button
              className="btn"
              style={{ padding: '4px 12px', fontSize: '0.85em' }}
              onClick={resetTimer}
              aria-label={tr('reset')}
              title={tr('reset')}
            >
              ✕
            </button>
          </div>
        )}
        {isFinished && (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              className="btn btn-primary"
              style={{ padding: '4px 12px', fontSize: '0.85em' }}
              onClick={() => extendTime(300)}
              aria-label={tr('timerAddFive')}
              title={tr('timerAddFive')}
            >
              +5
            </button>
            <button
              className="btn"
              style={{ padding: '4px 12px', fontSize: '0.85em' }}
              onClick={resetTimer}
              aria-label={tr('reset')}
              title={tr('reset')}
            >
              ✕
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── MD: clock + buttons + quick-add strips ─────────────────────────────────
  if (isMd) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '12px', gap: '12px', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ fontSize: '0.9em', margin: 0, color: 'var(--text-muted)' }}>{tr('minitimer')}</h2>
          <InfoButton text={tr('miniTimerInfo')} />
        </div>
        <div style={{ fontSize: clockSize, fontWeight: 700, fontFamily: 'monospace', color: isFinished ? 'var(--status-danger)' : 'var(--accent)', lineHeight: 1 }}>
          {isFinished ? '00:00' : (timeLeft > 0 ? formatTime(timeLeft) : '00:00')}
        </div>
        {(totalDuration > 0 || timeLeft > 0 || isFinished) && (
          <div
            role="progressbar"
            aria-label="Timer progress"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="timer-progress-bar"
            style={{ width: '80%', maxWidth: '240px', height: '4px', background: 'var(--glass-border, rgba(255,255,255,0.15))', borderRadius: '2px', overflow: 'hidden' }}
          >
            <div
              data-testid="timer-progress-fill"
              style={{ width: `${progressPercent}%`, height: '100%', background: isFinished ? 'var(--status-danger)' : 'var(--accent)', transition: 'width 0.25s linear' }}
            />
          </div>
        )}
        {timerLabel.trim() && (timeLeft > 0 || isFinished) && (
          <div style={{ fontSize: '0.85em', color: 'var(--text-muted)', maxWidth: '90%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {timerLabel.trim()}
          </div>
        )}
        {timeLeft > 0 ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-primary" style={{ padding: '6px 14px' }} onClick={toggleTimer}>{isRunning ? tr('pause') : tr('start')}</button>
            <button className="btn" style={{ padding: '6px 14px' }} onClick={resetTimer}>{tr('reset')}</button>
          </div>
        ) : isFinished ? (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
            <button className="btn btn-primary" style={{ flex: 1, fontSize: '0.8em' }} onClick={() => extendTime(300)}>+5 {tr('minShort')}</button>
            <button className="btn" style={{ flex: 1, fontSize: '0.8em' }} onClick={resetTimer}>{tr('timerOk')}</button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
            <button className="btn" style={{ flex: 1, fontSize: '0.8em' }} onClick={() => addTimeSeconds(60)}>{tr('add1m')}</button>
            <button className="btn" style={{ flex: 1, fontSize: '0.8em' }} onClick={() => addTimeSeconds(300)}>{tr('add5m')}</button>
            <button className="btn" style={{ flex: 1, fontSize: '0.8em' }} onClick={() => addTimeSeconds(600)}>{tr('add10m')}</button>
          </div>
        )}
      </div>
    );
  }

  const currentEnteredSecs = (parseInt(inputHours) || 0) * 3600 + (parseInt(inputMinutes) || 0) * 60 + (parseInt(inputSeconds) || 0);

  // ── FULL: complete setup UI ────────────────────────────────────────────────
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
        <h2>{tr('minitimer')}</h2>
        <div style={{ fontSize: '4rem', fontWeight: 600, fontFamily: 'monospace', color: isFinished ? 'var(--status-danger)' : 'var(--accent)' }}>
          {isFinished ? '00:00' : formatTime(timeLeft)}
        </div>
        {(totalDuration > 0 || timeLeft > 0 || isFinished) && (
          <div
            role="progressbar"
            aria-label="Timer progress"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            data-testid="timer-progress-bar"
            style={{ width: '100%', maxWidth: '300px', height: '4px', background: 'var(--glass-border, rgba(255,255,255,0.15))', borderRadius: '2px', overflow: 'hidden', marginTop: '-8px', marginBottom: '2px' }}
          >
            <div
              data-testid="timer-progress-fill"
              style={{ width: `${progressPercent}%`, height: '100%', background: isFinished ? 'var(--status-danger)' : 'var(--accent)', transition: 'width 0.25s linear' }}
            />
          </div>
        )}
        {timerLabel.trim() && (timeLeft > 0 || isFinished) && (
          <div style={{ fontSize: '1.05rem', color: 'var(--text-muted)', fontWeight: 500, maxWidth: '90%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {timerLabel.trim()}
          </div>
        )}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          {timeLeft > 0 ? (
            <>
              <button className="btn btn-primary" onClick={toggleTimer}>{isRunning ? tr('pause') : tr('start')}</button>
              <button className="btn" onClick={resetTimer}>{tr('reset')}</button>
            </>
          ) : isFinished ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', alignItems: 'center', width: '100%' }}>
              <div style={{ fontSize: '1.2rem', color: 'var(--status-danger)', fontWeight: 'bold' }}>{tr('timeIsUp')}</div>
              <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
                <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => extendTime(300)}>{tr('timerAddFive')}</button>
                <button className="btn" style={{ flex: 1 }} onClick={resetTimer}>{tr('timerOk')}</button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center', width: '100%' }}>
              {pomodoroEnabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center', width: '100%' }}>
                  <div style={{ display: 'flex', gap: '14px', alignItems: 'center', fontSize: '0.85em', color: 'var(--text-muted)' }}>
                    <span data-testid="pomodoro-sessions-count" title={tr('timerSessionsCount')}>🍅 {sessionsCount} {tr('timerSessionsCount')}</span>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', userSelect: 'none' }}>
                      <input
                        type="checkbox"
                        checked={autoCycle}
                        onChange={(e) => handleToggleAutoCycle(e.target.checked)}
                      />
                      <span>{tr('timerAutoCycle')}</span>
                    </label>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button className="btn" style={{ background: 'var(--status-danger-bg)', color: 'var(--status-danger)', borderColor: 'var(--status-danger)' }} onClick={() => startPomodoro(pomodoroWork, 'focus')}>🍅 {tr('focusBtn')} ({pomodoroWork} {tr('minShort')})</button>
                    <button className="btn" style={{ background: 'var(--status-success-bg)', color: 'var(--status-success)', borderColor: 'var(--status-success)' }} onClick={() => startPomodoro(pomodoroBreak, 'break')}>☕ {tr('breakBtn')} ({pomodoroBreak} {tr('minShort')})</button>
                    <button className="btn" style={{ background: 'var(--status-info-bg, rgba(59, 130, 246, 0.1))', color: 'var(--status-info, #3b82f6)', borderColor: 'var(--status-info, #3b82f6)' }} onClick={() => startPomodoro(longBreakMinutes, 'long-break')}>🛋️ {tr('timerLongBreakBtn')} ({longBreakMinutes} {tr('minShort')})</button>
                  </div>
                </div>
              )}
              {presets.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center', width: '100%' }}>
                  {presets.map((preset) => (
                    <div
                      key={preset.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '16px',
                        padding: '2px 8px',
                        fontSize: '0.85em',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => startPreset(preset)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-main)', cursor: 'pointer', padding: 0, fontWeight: 500 }}
                        title={`${tr('start')}: ${preset.label || formatTime(preset.seconds)}`}
                      >
                        {preset.label ? `${preset.label} (${formatTime(preset.seconds)})` : formatTime(preset.seconds)}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemovePreset(preset.id);
                        }}
                        aria-label={`Remove preset ${preset.label || formatTime(preset.seconds)}`}
                        title="Remove preset"
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', marginLeft: '6px', padding: '0 2px', fontSize: '1.1em', lineHeight: 1 }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button className="btn" style={{ flex: 1, whiteSpace: 'nowrap' }} onClick={() => addTimeSeconds(30)}>{tr('add30s')}</button>
                <button className="btn" style={{ flex: 1, whiteSpace: 'nowrap' }} onClick={() => addTimeSeconds(60)}>{tr('add1m')}</button>
                <button className="btn" style={{ flex: 1, whiteSpace: 'nowrap' }} onClick={() => addTimeSeconds(300)}>{tr('add5m')}</button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-card)', border: '1px solid var(--glass-border)', borderRadius: '8px', padding: '10px' }}>
                <TimeInput value={inputHours} setter={setInputHours} max={99} incLabel={tr('timerIncrease')} decLabel={tr('timerDecrease')} />
                <span style={{ fontSize: '1.5em', fontWeight: 'bold', margin: '0 5px', color: 'var(--text-muted)' }}>:</span>
                <TimeInput value={inputMinutes} setter={setInputMinutes} max={59} incLabel={tr('timerIncrease')} decLabel={tr('timerDecrease')} />
                <span style={{ fontSize: '1.5em', fontWeight: 'bold', margin: '0 5px', color: 'var(--text-muted)' }}>:</span>
                <TimeInput value={inputSeconds} setter={setInputSeconds} max={59} incLabel={tr('timerIncrease')} decLabel={tr('timerDecrease')} />
              </div>
              <div style={{ display: 'flex', gap: '8px', width: '100%', maxWidth: '280px' }}>
                <input
                  type="text"
                  className="win-input"
                  style={{
                    flex: 1,
                    padding: '4px 8px',
                    fontSize: '0.85em',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '6px',
                    color: 'var(--text-main)',
                    outline: 'none',
                  }}
                  placeholder={tr('timerLabelPlaceholder')}
                  aria-label={tr('timerLabelPlaceholder')}
                  value={timerLabel}
                  onChange={(e) => setTimerLabel(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ fontSize: '0.8em', padding: '4px 8px', whiteSpace: 'nowrap' }}
                  onClick={handleSavePreset}
                  disabled={currentEnteredSecs === 0 || presets.length >= 4}
                  title={tr('timerSavePreset')}
                >
                  {tr('timerSavePreset')}
                </button>
              </div>
              <button className="btn btn-primary" onClick={startCustom} style={{ width: '100%' }}>{tr('start')}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
