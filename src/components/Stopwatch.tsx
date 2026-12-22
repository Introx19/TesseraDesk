import InfoButton from './InfoButton';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useWindowSize } from '../hooks/useWindowSize';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { StopwatchClock } from '../utils/clocks';

export const MAX_STOPWATCHES = 5;

export interface StopwatchItem {
  id: string;
  name: string;
  clock: StopwatchClock;
  isRunning: boolean;
  laps: { id: number; time: number; delta: number }[];
}

interface StopwatchProps {
  /** false, когда вкладка скрыта (компонент остаётся в памяти, чтобы не терять время и круги). Тогда экран не обновляется. */
  visible?: boolean;
}

const pulseStyle = `
  @keyframes swPulseDot {
    0%, 100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.35;
      transform: scale(0.85);
    }
  }
`;

export default function Stopwatch({ visible = true }: StopwatchProps = {}) {
  const { isXs, isSm, isMd, width } = useWindowSize();
  const { language } = useSettings();

  const [timers, setTimers] = useState<StopwatchItem[]>(() => [
    {
      id: 'sw-1',
      name: `${t(language as Lang, 'swDefaultName')} 1`,
      clock: new StopwatchClock(),
      isRunning: false,
      laps: [],
    },
  ]);
  const [activeId, setActiveId] = useState<string>('sw-1');
  const [activeTime, setActiveTime] = useState(0);
  const [copied, setCopied] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');

  const timersRef = useRef(timers);
  const activeIdRef = useRef(activeId);

  useEffect(() => {
    timersRef.current = timers;
    activeIdRef.current = activeId;
  }, [timers, activeId]);

  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextLapId = useRef(1);

  const activeTimer = useMemo(() => {
    return timers.find(t => t.id === activeId) ?? timers[0];
  }, [timers, activeId]);

  const selectTimer = useCallback((id: string) => {
    const target = timersRef.current.find(t => t.id === id);
    if (!target) return;
    setActiveId(id);
    setActiveTime(target.clock.elapsed());
    setCopied(false);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
  }, []);

  const addTimer = useCallback(() => {
    if (timersRef.current.length >= MAX_STOPWATCHES) return;

    const usedNumbers = new Set(
      timersRef.current
        .map(t => {
          const m = t.name.match(/\d+$/);
          return m ? parseInt(m[0], 10) : null;
        })
        .filter((n): n is number => n !== null)
    );
    let nextNum = 1;
    for (let i = 1; i <= MAX_STOPWATCHES; i++) {
      if (!usedNumbers.has(i)) {
        nextNum = i;
        break;
      }
    }

    const newTimer: StopwatchItem = {
      id: `sw-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: `${t(language as Lang, 'swDefaultName')} ${nextNum}`,
      clock: new StopwatchClock(),
      isRunning: false,
      laps: [],
    };

    setTimers(prev => {
      if (prev.length >= MAX_STOPWATCHES) return prev;
      return [...prev, newTimer];
    });
    setActiveId(newTimer.id);
    setActiveTime(0);
    setCopied(false);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
  }, [language]);

  const removeTimer = useCallback((idToRemove: string) => {
    if (timersRef.current.length <= 1) return;

    const prev = timersRef.current;
    const removeIndex = prev.findIndex(t => t.id === idToRemove);
    if (removeIndex === -1) return;

    const timerToRemove = prev[removeIndex];
    if (timerToRemove.clock.running) {
      timerToRemove.clock.pause();
    }

    const nextTimers = prev.filter(t => t.id !== idToRemove);

    if (activeIdRef.current === idToRemove) {
      const nextActiveIndex = Math.min(removeIndex, nextTimers.length - 1);
      const nextActive = nextTimers[nextActiveIndex];
      setActiveId(nextActive.id);
      setActiveTime(nextActive.clock.elapsed());
      setCopied(false);
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    }

    setTimers(nextTimers);
  }, []);

  const startRename = (id: string, currentName: string) => {
    setEditingId(id);
    setEditingName(currentName);
  };

  const saveRename = useCallback(() => {
    if (!editingId) return;
    const trimmed = editingName.trim();
    if (trimmed) {
      setTimers(prev => prev.map(t => (t.id === editingId ? { ...t, name: trimmed } : t)));
    }
    setEditingId(null);
  }, [editingId, editingName]);

  const cancelRename = useCallback(() => {
    setEditingId(null);
  }, []);

  const toggleTimer = useCallback(() => {
    const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
    if (!active) return;

    const clock = active.clock;
    if (clock.running) {
      clock.pause();
      const elapsed = clock.elapsed();
      setActiveTime(elapsed);
      setTimers(prev => prev.map(t => (t.id === active.id ? { ...t, isRunning: false } : t)));
    } else {
      clock.start();
      const elapsed = clock.elapsed();
      setActiveTime(elapsed);
      setTimers(prev => prev.map(t => (t.id === active.id ? { ...t, isRunning: true } : t)));
    }
  }, []);

  const resetTimer = useCallback(() => {
    const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
    if (!active) return;

    active.clock.reset();
    setActiveTime(0);
    setTimers(prev => prev.map(t => (t.id === active.id ? { ...t, isRunning: false, laps: [] } : t)));
    setCopied(false);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
  }, []);

  const addLap = useCallback(() => {
    const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
    if (!active) return;

    const elapsed = active.clock.elapsed();
    if (!active.clock.running && elapsed === 0) return;
    setTimers(prev =>
      prev.map(t => {
        if (t.id !== active.id) return t;
        const prevTime = t.laps.length > 0 ? t.laps[t.laps.length - 1].time : 0;
        const delta = Math.max(0, elapsed - prevTime);
        return {
          ...t,
          laps: [...t.laps, { id: Date.now() + nextLapId.current++, time: elapsed, delta }],
        };
      })
    );
  }, []);

  const removeLap = useCallback((id: number) => {
    const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
    if (!active) return;
    setTimers(prev =>
      prev.map(t => (t.id === active.id ? { ...t, laps: t.laps.filter(lap => lap.id !== id) } : t))
    );
  }, []);

  const clearLaps = useCallback(() => {
    const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
    if (!active) return;
    setTimers(prev => prev.map(t => (t.id === active.id ? { ...t, laps: [] } : t)));
    setCopied(false);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
  }, []);

  const formatTime = (ms: number) => {
    const totalMinutes = Math.floor(ms / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const min = (hours > 0 ? totalMinutes % 60 : totalMinutes).toString().padStart(2, '0');
    const sec = Math.floor((ms % 60000) / 1000)
      .toString()
      .padStart(2, '0');
    const mili = Math.floor((ms % 1000) / 10)
      .toString()
      .padStart(2, '0');
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${min}:${sec}.${mili}`;
    }
    return `${min}:${sec}.${mili}`;
  };

  // Дельта круга уже сохранена на самом круге, поэтому удаление промежуточных кругов не искажает соседние
  const lapsWithDetails = useMemo(() => {
    const laps = activeTimer?.laps ?? [];
    return laps.map((lap, index) => ({
      ...lap,
      lapNumber: index + 1,
    }));
  }, [activeTimer?.laps]);

  const { minDelta, maxDelta } = useMemo(() => {
    if (lapsWithDetails.length < 2) {
      return { minDelta: null, maxDelta: null };
    }
    let min = lapsWithDetails[0].delta;
    let max = lapsWithDetails[0].delta;
    for (let i = 1; i < lapsWithDetails.length; i++) {
      const d = lapsWithDetails[i].delta;
      if (d < min) min = d;
      if (d > max) max = d;
    }
    return { minDelta: min, maxDelta: max };
  }, [lapsWithDetails]);

  const hasDistinctExtremes =
    lapsWithDetails.length >= 2 && minDelta !== null && maxDelta !== null && minDelta !== maxDelta;

  const copyLaps = async () => {
    if (lapsWithDetails.length === 0) return;
    const summary = lapsWithDetails
      .map(lap => {
        let badge = '';
        if (hasDistinctExtremes) {
          if (lap.delta === minDelta) badge = ` [${t(language as Lang, 'swBestLap')}]`;
          else if (lap.delta === maxDelta) badge = ` [${t(language as Lang, 'swWorstLap')}]`;
        }
        return `${t(language as Lang, 'lapPrefix')}${lap.lapNumber}: ${formatTime(lap.delta)} (${t(language as Lang, 'swLapTotal')}: ${formatTime(lap.time)})${badge}`;
      })
      .join('\n');

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      }
    } catch {
      // ignore clipboard write errors in sandbox / unsupported envs
    }

    setCopied(true);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  // Синхронизация времени и интервал обновления активного секундомера
  const isRunning = activeTimer?.isRunning ?? false;
  const clock = activeTimer?.clock;

  useEffect(() => {
    if (!isRunning || !visible || !clock) return;

    const tick = () => {
      setActiveTime(clock.elapsed());
    };
    tick(); // при возврате на вкладку сразу показываем актуальное время
    const interval = setInterval(tick, 30);
    return () => clearInterval(interval);
  }, [isRunning, clock, visible]);

  // Горячие клавиши (Space — старт/пауза, L — круг, R — сброс)
  useEffect(() => {
    if (!visible) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      const target = e.target as HTMLElement | null;
      if (target) {
        const tagName = target.tagName;
        if (
          tagName === 'INPUT' ||
          tagName === 'TEXTAREA' ||
          tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest && target.closest('[contenteditable="true"]'))
        ) {
          return;
        }
        if (
          (e.code === 'Space' || e.key === ' ') &&
          (tagName === 'BUTTON' ||
            (typeof target.getAttribute === 'function' && target.getAttribute('role') === 'tab') ||
            Boolean(target.closest && target.closest('button, [role="tab"]')))
        ) {
          return;
        }
      }

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        toggleTimer();
      } else if (e.code === 'KeyL' || e.key === 'l' || e.key === 'L') {
        const active = timersRef.current.find(t => t.id === activeIdRef.current) ?? timersRef.current[0];
        if (active && (active.clock.running || active.clock.elapsed() > 0)) {
          addLap();
        }
      } else if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
        resetTimer();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, toggleTimer, addLap, resetTimer]);

  const clockSize = Math.max(1.5, Math.min(3.5, width * 0.1)) + 'rem';

  // ── Рендер панели вкладок (полный или компактный режим) ─────────────────
  const renderTabBar = (isCompact: boolean) => {
    return (
      <div
        role="tablist"
        aria-label={t(language as Lang, 'stopwatch')}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isCompact ? '4px' : '6px',
          flexWrap: 'wrap',
          width: '100%',
        }}
      >
        {timers.map(timer => {
          const isActive = timer.id === activeId;
          const isEditingThis = editingId === timer.id;

          return (
            <div
              key={timer.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => selectTimer(timer.id)}
              onKeyDown={e => {
                if ((e.key === 'Enter' || e.key === ' ') && !isEditingThis) {
                  selectTimer(timer.id);
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: isCompact ? '4px' : '6px',
                padding: isCompact ? '3px 8px' : '4px 10px',
                borderRadius: '16px',
                background: isActive ? 'var(--hover-bg-strong)' : 'var(--bg-card)',
                border: isActive ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                color: isActive ? 'var(--text-main)' : 'var(--text-secondary)',
                cursor: 'pointer',
                fontSize: isCompact ? '0.75rem' : '0.82rem',
                fontWeight: isActive ? 600 : 400,
                lineHeight: 1.2,
                transition: 'all 0.15s ease',
                userSelect: 'none',
              }}
            >
              {/* Пульсирующий индикатор работы */}
              {timer.isRunning && (
                <span
                  data-testid={`running-dot-${timer.id}`}
                  style={{
                    width: isCompact ? '6px' : '7px',
                    height: isCompact ? '6px' : '7px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--status-success)',
                    boxShadow: '0 0 5px var(--status-success)',
                    display: 'inline-block',
                    flexShrink: 0,
                    animation: 'swPulseDot 1.4s ease-in-out infinite',
                  }}
                  title={t(language as Lang, 'swRunning')}
                  aria-label={t(language as Lang, 'swRunning')}
                />
              )}

              {/* Название секундомера или инлайн-редактирование */}
              {isEditingThis ? (
                <input
                  type="text"
                  value={editingName}
                  autoFocus
                  maxLength={24}
                  data-testid="stopwatch-rename-input"
                  aria-label="Rename stopwatch"
                  onChange={e => setEditingName(e.target.value)}
                  onBlur={saveRename}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      saveRename();
                    } else if (e.key === 'Escape') {
                      cancelRename();
                    }
                    e.stopPropagation();
                  }}
                  onClick={e => e.stopPropagation()}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    borderBottom: '1px solid var(--accent)',
                    color: 'var(--text-main)',
                    fontSize: 'inherit',
                    fontWeight: 'inherit',
                    width: `${Math.max(4, editingName.length + 1)}ch`,
                    padding: '0 2px',
                    outline: 'none',
                    textAlign: 'center',
                  }}
                />
              ) : (
                <span
                  data-testid={`stopwatch-name-${timer.id}`}
                  onDoubleClick={e => {
                    e.stopPropagation();
                    startRename(timer.id, timer.name);
                  }}
                  title={t(language as Lang, 'swRenameHint')}
                  style={{ cursor: 'pointer' }}
                >
                  {timer.name}
                </span>
              )}

              {/* Кнопка удаления, когда больше одного секундомера */}
              {timers.length > 1 && (
                <button
                  type="button"
                  className="win-btn close"
                  onClick={e => {
                    e.stopPropagation();
                    removeTimer(timer.id);
                  }}
                  title={t(language as Lang, 'swRemoveTimer')}
                  aria-label={t(language as Lang, 'swRemoveTimer')}
                  style={{
                    width: isCompact ? '15px' : '17px',
                    height: isCompact ? '15px' : '17px',
                    fontSize: isCompact ? '10px' : '11px',
                    lineHeight: 1,
                    padding: 0,
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    opacity: 0.7,
                    marginLeft: '2px',
                  }}
                >
                  ✕
                </button>
              )}
            </div>
          );
        })}

        {/* Кнопка добавления секундомера (+) */}
        <button
          type="button"
          className="btn"
          disabled={timers.length >= MAX_STOPWATCHES}
          onClick={addTimer}
          title={
            timers.length >= MAX_STOPWATCHES
              ? t(language as Lang, 'swMaxReached')
              : t(language as Lang, 'swAddTimer')
          }
          aria-label={t(language as Lang, 'swAddTimer')}
          style={{
            padding: isCompact ? '3px 8px' : '4px 10px',
            borderRadius: '16px',
            fontSize: isCompact ? '0.75rem' : '0.82rem',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: timers.length >= MAX_STOPWATCHES ? 'not-allowed' : 'pointer',
            opacity: timers.length >= MAX_STOPWATCHES ? 0.4 : 1,
            lineHeight: 1,
          }}
        >
          +
        </button>
      </div>
    );
  };

  // ── XS: only the running clock ────────────────────────────────────────────
  if (isXs) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            fontSize: clockSize,
            fontWeight: 700,
            fontFamily: 'monospace',
            color: 'var(--accent)',
            lineHeight: 1,
            whiteSpace: 'nowrap',
          }}
        >
          {formatTime(activeTime)}
        </div>
      </div>
    );
  }

  // ── SM: clock + start/reset ───────────────────────────────────────────────
  if (isSm) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          padding: '8px',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            fontSize: clockSize,
            fontWeight: 700,
            fontFamily: 'monospace',
            color: 'var(--accent)',
            lineHeight: 1,
            whiteSpace: 'nowrap',
          }}
        >
          {formatTime(activeTime)}
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            className="btn btn-primary"
            style={{ padding: '4px 12px', fontSize: '0.85em' }}
            onClick={toggleTimer}
            aria-label={
              activeTimer.isRunning ? t(language as Lang, 'pause') : t(language as Lang, 'start')
            }
            title={
              activeTimer.isRunning ? t(language as Lang, 'pause') : t(language as Lang, 'start')
            }
          >
            {activeTimer.isRunning ? '⏸' : '▶'}
          </button>
          <button
            className="btn"
            style={{ padding: '4px 12px', fontSize: '0.85em' }}
            onClick={resetTimer}
            aria-label={t(language as Lang, 'reset')}
            title={t(language as Lang, 'reset')}
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  // ── MD: clock + start/lap/reset, compact switcher ────────────────────────
  if (isMd) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '12px',
          gap: '12px',
          overflow: 'hidden',
        }}
      >
        <style>{pulseStyle}</style>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2 style={{ fontSize: '0.9em', margin: 0, color: 'var(--text-muted)' }}>
            {t(language as Lang, 'stopwatch')}
          </h2>
          <InfoButton text={t(language as Lang, 'stopwatchInfo')} />
        </div>
        {renderTabBar(true)}
        <div
          style={{
            fontSize: clockSize,
            fontWeight: 700,
            fontFamily: 'monospace',
            color: 'var(--accent)',
            lineHeight: 1,
          }}
        >
          {formatTime(activeTime)}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="btn btn-primary" style={{ padding: '6px 14px' }} onClick={toggleTimer}>
            {activeTimer.isRunning ? t(language as Lang, 'pause') : t(language as Lang, 'start')}
          </button>
          <button
            className="btn"
            style={{ padding: '6px 14px' }}
            onClick={addLap}
            disabled={!activeTimer.isRunning && activeTime === 0}
          >
            {t(language as Lang, 'lapBtn')}
          </button>
          <button className="btn" style={{ padding: '6px 14px' }} onClick={resetTimer}>
            {t(language as Lang, 'reset')}
          </button>
        </div>
        {activeTimer.laps.length > 0 && (
          <div style={{ fontSize: '0.8em', color: 'var(--text-muted)' }}>
            {activeTimer.laps.length} {t(language as Lang, 'lapsCount')}
          </div>
        )}
      </div>
    );
  }

  // ── FULL: tab bar + clock + buttons + lap list ───────────────────────────
  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <style>{pulseStyle}</style>

      {/* Верхняя панель вкладок секундомеров */}
      <div style={{ flexShrink: 0, marginBottom: '14px' }}>{renderTabBar(false)}</div>

      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '20px',
        }}
      >
        <h2>{t(language as Lang, 'stopwatch')}</h2>
        <div
          style={{
            fontSize: '3.5rem',
            fontWeight: 600,
            fontFamily: 'monospace',
            color: 'var(--accent)',
          }}
        >
          {formatTime(activeTime)}
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={toggleTimer}>
            {activeTimer.isRunning ? t(language as Lang, 'pause') : t(language as Lang, 'start')}
          </button>
          <button
            className="btn"
            onClick={addLap}
            disabled={!activeTimer.isRunning && activeTime === 0}
          >
            {t(language as Lang, 'lapBtn')}
          </button>
          <button className="btn" onClick={resetTimer}>
            {t(language as Lang, 'reset')}
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', marginTop: '20px', paddingRight: '5px' }}>
        {activeTimer.laps.length > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <span style={{ color: 'var(--text-muted)' }}>{t(language as Lang, 'lapsLabel')}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn"
                onClick={copyLaps}
                style={{ padding: '4px 8px', fontSize: '12px' }}
                aria-label={
                  copied ? t(language as Lang, 'swCopiedLaps') : t(language as Lang, 'swCopyLaps')
                }
              >
                {copied ? t(language as Lang, 'swCopiedLaps') : t(language as Lang, 'swCopyLaps')}
              </button>
              <button
                className="btn"
                onClick={clearLaps}
                style={{ padding: '4px 8px', fontSize: '12px' }}
              >
                {t(language as Lang, 'clearAll')}
              </button>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {lapsWithDetails
            .slice()
            .reverse()
            .map(lap => {
              const isBest = hasDistinctExtremes && lap.delta === minDelta;
              const isWorst = hasDistinctExtremes && lap.delta === maxDelta;

              return (
                <div
                  key={lap.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    background: 'var(--bg-card)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    alignItems: 'center',
                    borderLeft: isBest
                      ? '3px solid var(--status-success)'
                      : isWorst
                        ? '3px solid var(--status-danger)'
                        : '3px solid transparent',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {t(language as Lang, 'lapPrefix')}
                      {lap.lapNumber}
                    </span>
                    {isBest && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: 'var(--status-success-bg)',
                          color: 'var(--status-success)',
                          border: '1px solid var(--status-success)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t(language as Lang, 'swBestLap')}
                      </span>
                    )}
                    {isWorst && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: 'var(--status-danger-bg)',
                          color: 'var(--status-danger)',
                          border: '1px solid var(--status-danger)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t(language as Lang, 'swWorstLap')}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: '2px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '1.2rem',
                          fontWeight: 600,
                          lineHeight: 1.1,
                          color: isBest
                            ? 'var(--status-success)'
                            : isWorst
                              ? 'var(--status-danger)'
                              : 'var(--text-main)',
                        }}
                      >
                        {formatTime(lap.delta)}
                      </span>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          display: 'flex',
                          gap: '4px',
                        }}
                      >
                        <span>{t(language as Lang, 'swLapTotal')}:</span>
                        <span>{formatTime(lap.time)}</span>
                      </span>
                    </div>

                    <button
                      className="win-btn close"
                      onClick={() => removeLap(lap.id)}
                      style={{ cursor: 'pointer' }}
                      title={t(language as Lang, 'remove')}
                      aria-label={t(language as Lang, 'remove')}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
