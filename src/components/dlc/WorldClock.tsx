/* eslint-disable react-refresh/only-export-components */
import InfoButton from '../InfoButton';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Trash2,
  Plus,
  Clock as ClockIcon,
  Globe,
  Sun,
  Moon,
  Pencil,
  ArrowUp,
  ArrowDown,
  RotateCcw
} from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';
import { t, type Lang } from '../../i18n/texts';
import { useWindowSize } from '../../hooks/useWindowSize';
import ct from 'countries-and-timezones';

// Timezones will be generated dynamically using Intl API
const cityTranslations: Record<string, string> = {
  "New York": "Нью-Йорк",
  "London": "Лондон",
  "Paris": "Париж",
  "Tokyo": "Токио",
  "Moscow": "Москва",
  "Berlin": "Берлин",
  "Kyiv": "Киев",
  "Kiev": "Киев",
  "Minsk": "Минск",
  "Toronto": "Торонто",
  "Sydney": "Сидней",
  "Dubai": "Дубай",
  "Istanbul": "Стамбул",
  "Los Angeles": "Лос-Анджелес",
  "Chicago": "Чикаго",
};

export interface WorldClockEntry {
  id: string;
  zone: string;
  label: string;
}

export const DEFAULT_CLOCKS: WorldClockEntry[] = [
  { id: 'Local', label: 'Local Time', zone: 'local' }
];

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function parseSavedWorldClocks(): WorldClockEntry[] {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('tesseradesk-worldclock');
  } catch (err) {
    console.warn('Failed to read saved world clocks:', err);
    return DEFAULT_CLOCKS;
  }
  if (!saved) return DEFAULT_CLOCKS;

  try {
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return DEFAULT_CLOCKS;
    }
    const valid: WorldClockEntry[] = [];
    for (const item of parsed) {
      if (!isPlainObject(item)) continue;
      const { id, zone, label, city } = item;
      if (typeof id !== 'string' || id.trim().length === 0) continue;
      if (typeof zone !== 'string' || zone.trim().length === 0) continue;
      const resolvedLabel =
        typeof label === 'string' && label.trim().length > 0
          ? label
          : typeof city === 'string' && city.trim().length > 0
            ? city
            : null;
      if (!resolvedLabel) continue;
      valid.push({ id, zone, label: resolvedLabel });
    }
    if (parsed.length > 0 && valid.length === 0) {
      return DEFAULT_CLOCKS;
    }
    return valid;
  } catch (err) {
    console.warn('Failed to parse saved world clocks:', err);
    return DEFAULT_CLOCKS;
  }
}

/**
 * Pure helper computing timezone difference relative to local timezone:
 * - diffLabel: hour difference (e.g. "+3h", "-5h", "0h", or Russian "+3ч")
 * - dayRelation: "today" | "tomorrow" | "yesterday" relative to local calendar day
 * - isDaytime: 06:00..19:59 in target city
 * - isWorkHours: 09:00..17:59 in target city
 */
export function getTimeZoneDiffLabel(
  zone: string,
  refDate: Date,
  isRu: boolean
): {
  diffLabel: string;
  dayRelation: 'today' | 'tomorrow' | 'yesterday';
  isDaytime: boolean;
  isWorkHours: boolean;
  isValid: boolean;
} {
  const unit = isRu ? 'ч' : 'h';
  try {
    const isLocal = !zone || zone === 'local';

    // Format local time parts
    const localFmt = new Intl.DateTimeFormat('en-US', {
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric'
    });
    const localParts = localFmt.formatToParts(refDate);
    const lp: Record<string, number> = {};
    for (const p of localParts) {
      if (p.type !== 'literal') lp[p.type] = parseInt(p.value, 10);
    }

    const lpYear = lp.year ?? refDate.getFullYear();
    const lpMonth = lp.month ?? (refDate.getMonth() + 1);
    const lpDay = lp.day ?? refDate.getDate();
    const lpHour = lp.hour ?? refDate.getHours();
    const lpMinute = lp.minute ?? refDate.getMinutes();

    // Format target time parts
    let tpYear = lpYear;
    let tpMonth = lpMonth;
    let tpDay = lpDay;
    let tpHour = lpHour;
    let tpMinute = lpMinute;

    if (!isLocal) {
      const targetFmt = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric'
      });
      const targetParts = targetFmt.formatToParts(refDate);
      const tp: Record<string, number> = {};
      for (const p of targetParts) {
        if (p.type !== 'literal') tp[p.type] = parseInt(p.value, 10);
      }
      tpYear = tp.year ?? lpYear;
      tpMonth = tp.month ?? lpMonth;
      tpDay = tp.day ?? lpDay;
      tpHour = tp.hour ?? lpHour;
      tpMinute = tp.minute ?? lpMinute;
    }

    // Day relation: target calendar day vs local calendar day
    const localUtcDay = Date.UTC(lpYear, lpMonth - 1, lpDay);
    const targetUtcDay = Date.UTC(tpYear, tpMonth - 1, tpDay);
    const dayDiff = Math.round((targetUtcDay - localUtcDay) / (24 * 60 * 60 * 1000));
    let dayRelation: 'today' | 'tomorrow' | 'yesterday' = 'today';
    if (dayDiff > 0) {
      dayRelation = 'tomorrow';
    } else if (dayDiff < 0) {
      dayRelation = 'yesterday';
    }

    // Daytime: 06:00..19:59 (hours 6..19)
    const isDaytime = tpHour >= 6 && tpHour < 20;

    // Work hours: 09:00..17:59 (hours 9..17)
    const isWorkHours = tpHour >= 9 && tpHour < 18;

    // Hour difference relative to local timezone
    const targetTimeMs = Date.UTC(tpYear, tpMonth - 1, tpDay, tpHour, tpMinute);
    const localTimeMs = Date.UTC(lpYear, lpMonth - 1, lpDay, lpHour, lpMinute);
    const diffMinutes = Math.round((targetTimeMs - localTimeMs) / (60 * 1000));

    let diffLabel = `0${unit}`;
    if (diffMinutes !== 0) {
      if (diffMinutes % 60 === 0) {
        const h = diffMinutes / 60;
        diffLabel = `${h > 0 ? '+' : ''}${h}${unit}`;
      } else {
        const sign = diffMinutes > 0 ? '+' : '-';
        const absMin = Math.abs(diffMinutes);
        const h = Math.floor(absMin / 60);
        const m = absMin % 60;
        diffLabel = `${sign}${h}:${String(m).padStart(2, '0')}`;
      }
    }

    return {
      diffLabel,
      dayRelation,
      isDaytime,
      isWorkHours,
      isValid: true
    };
  } catch {
    return {
      diffLabel: `0${unit}`,
      dayRelation: 'today',
      isDaytime: true,
      isWorkHours: false,
      isValid: false
    };
  }
}

function getLiveUtcOffset(zone: string, refDate: Date): string | null {
  try {
    const opts: Intl.DateTimeFormatOptions = { timeZoneName: 'longOffset' };
    if (zone && zone !== 'local') {
      opts.timeZone = zone;
    }
    const parts = new Intl.DateTimeFormat('en-US', opts).formatToParts(refDate);
    const val = parts.find(p => p.type === 'timeZoneName')?.value;
    return val ? val.replace('GMT', 'UTC') : null;
  } catch {
    return null;
  }
}

export function searchTimezoneList<T extends { id: string; label: string; searchTerms?: string }>(
  query: string,
  zones: T[]
): T[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return zones;
  return zones.filter(z =>
    (z.searchTerms ? z.searchTerms.includes(trimmed) : false) ||
    z.label.toLowerCase().includes(trimmed) ||
    z.id.toLowerCase().includes(trimmed)
  );
}

export default function WorldClock() {
  const { language } = useSettings();
  const { isXs, isSm } = useWindowSize();

  const [clocks, setClocks] = useState<WorldClockEntry[]>(parseSavedWorldClocks);
  const [time, setTime] = useState(new Date());
  const [offsetHours, setOffsetHours] = useState<number>(0);

  const [is24h, setIs24h] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('tesseradesk-worldclock-24h');
      if (saved !== null) {
        return saved === 'true';
      }
    } catch {
      // ignore
    }
    return true;
  });

  const [showAdd, setShowAdd] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  const displayedTime = useMemo(() => {
    if (offsetHours === 0) return time;
    return new Date(time.getTime() + offsetHours * 3600 * 1000);
  }, [time, offsetHours]);

  const toggle24h = (val: boolean) => {
    setIs24h(val);
    try {
      localStorage.setItem('tesseradesk-worldclock-24h', String(val));
    } catch (err) {
      console.warn('Failed to save 24h setting:', err);
    }
  };

  const allZones = useMemo(() => {
    let zones: string[] = [];
    try {
      zones = Intl.supportedValuesOf('timeZone');
    } catch (err) {
      console.warn('Intl.supportedValuesOf unavailable:', err);
      return [];
    }
    const now = new Date();

    // Initialize DisplayNames for localization
    let regionNames: Intl.DisplayNames | null = null;
    try {
      regionNames = new Intl.DisplayNames([language === 'ru' ? 'ru' : 'en'], { type: 'region' });
    } catch (err) {
      console.warn('Intl.DisplayNames unavailable:', err);
    }

    return zones.map(zone => {
      try {
        const formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
        const parts = formatter.formatToParts(now);
        const offsetPart = parts.find(p => p.type === 'timeZoneName')?.value || '';
        const offsetString = offsetPart.replace('GMT', 'UTC');

        let offsetValue = 0;
        const match = offsetString.match(/UTC([+-]\d{2}):(\d{2})/);
        if (match) {
          const hours = parseInt(match[1], 10);
          const mins = parseInt(match[2], 10);
          offsetValue = hours * 60 + (hours < 0 ? -mins : mins);
        }

        // Find country
        let countryName = '';
        const originalCityName = zone.split('/').pop()?.replace(/_/g, ' ') || '';
        let cityName = originalCityName;

        if (language === 'ru' && cityTranslations[originalCityName]) {
          cityName = cityTranslations[originalCityName];
        }

        const tzInfo = ct.getTimezone(zone);
        const countryCodes = tzInfo ? tzInfo.countries : [];
        const countryNamesList: string[] = [];

        if (countryCodes.length > 0) {
          const code = countryCodes[0];
          if (regionNames) {
            try {
              countryName = regionNames.of(code) || code;
            } catch {
              countryName = code;
            }
          } else {
            countryName = code;
          }

          for (const cCode of countryCodes) {
            countryNamesList.push(cCode);
            const cObj = ct.getCountry(cCode);
            if (cObj?.name) {
              countryNamesList.push(cObj.name);
            }
            if (regionNames) {
              try {
                const loc = regionNames.of(cCode);
                if (loc) countryNamesList.push(loc);
              } catch {
                // ignore
              }
            }
          }
        } else {
          countryName = zone.split('/')[0];
        }

        const label = `(${offsetString}) ${countryName} / ${cityName}`;
        const searchTerms = [
          zone,
          originalCityName,
          cityName,
          countryName,
          ...countryNamesList,
          label
        ].join(' ').toLowerCase();

        return {
          id: zone,
          label,
          offsetValue,
          searchTerms
        };
      } catch {
        return { id: zone, label: zone, offsetValue: 0, searchTerms: zone.toLowerCase() };
      }
    }).sort((a, b) => a.offsetValue - b.offsetValue || a.label.localeCompare(b.label));
  }, [language]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('tesseradesk-worldclock', JSON.stringify(clocks));
    } catch (err) {
      console.warn('Failed to save world clocks:', err);
    }
  }, [clocks]);

  const addClock = (zoneObj: WorldClockEntry) => {
    if (!clocks.find(c => c.id === zoneObj.id)) {
      setClocks([...clocks, zoneObj]);
    }
    setShowAdd(false);
  };

  const removeClock = (id: string) => {
    setClocks(clocks.filter(c => c.id !== id));
  };

  const moveClock = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= clocks.length) return;
    const newClocks = [...clocks];
    const temp = newClocks[index];
    newClocks[index] = newClocks[targetIndex];
    newClocks[targetIndex] = temp;
    setClocks(newClocks);
  };

  const saveRename = (id: string) => {
    const trimmed = editLabel.trim();
    if (trimmed) {
      setClocks(prev => prev.map(c => (c.id === id ? { ...c, label: trimmed } : c)));
    }
    setEditingId(null);
  };

  const formatTime = (date: Date, zone: string) => {
    try {
      const options: Intl.DateTimeFormatOptions = {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: !is24h
      };
      if (zone !== 'local') {
        options.timeZone = zone;
      }
      return new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', options).format(date);
    } catch {
      // Invalid IANA timezone string stored or selected
      return '--:--';
    }
  };

  const formatDate = (date: Date, zone: string) => {
    try {
      const options: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      };
      if (zone !== 'local') {
        options.timeZone = zone;
      }
      return new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', options).format(date);
    } catch {
      // Invalid IANA timezone string stored or selected
      return t(language as Lang, 'wcInvalidZone');
    }
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const matchesLocal =
    trimmedQuery.length === 0 ||
    t(language as Lang, 'wcLocalTime').toLowerCase().includes(trimmedQuery) ||
    'local'.includes(trimmedQuery);

  const filteredZones = searchTimezoneList(searchQuery, allZones);

  return (
    <div className="panel" style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: isXs || isSm ? '4px' : undefined }}>
      {!isXs && !isSm ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Globe size={24} color="var(--accent)" />
            {t(language as Lang, 'dlc_worldClock_name')}
            <InfoButton text={t(language as Lang, 'wcInfo')} />
          </h2>
          <button
            type="button"
            className="win-btn"
            onClick={() => setShowAdd(!showAdd)}
            title={t(language as Lang, 'wcAddTimezone')}
            aria-label={t(language as Lang, 'wcAddTimezone')}
          >
            <Plus size={16} />
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '6px' }}>
          <button
            type="button"
            className="win-btn"
            onClick={() => setShowAdd(!showAdd)}
            title={t(language as Lang, 'wcAddTimezone')}
            aria-label={t(language as Lang, 'wcAddTimezone')}
            style={{ width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={14} />
          </button>
        </div>
      )}

      {/* Time Machine Slider & 24h/12h Toggle Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          background: 'rgba(0,0,0,0.12)',
          border: '1px solid var(--glass-border)',
          borderRadius: '8px',
          padding: '8px 12px',
          marginBottom: '12px'
        }}
      >
        {/* Time Machine Offset */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 230px' }}>
          <span style={{ fontSize: '0.82em', fontWeight: 500, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
            {t(language as Lang, 'wcTimeMachine')}:
          </span>
          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            value={offsetHours}
            onChange={(e) => setOffsetHours(parseFloat(e.target.value))}
            aria-label={t(language as Lang, 'wcTimeMachine')}
            style={{ flex: 1, minWidth: '80px', cursor: 'pointer', accentColor: 'var(--accent)' }}
          />
          <span
            style={{
              fontFamily: 'monospace',
              fontSize: '0.82em',
              fontWeight: 600,
              minWidth: '42px',
              textAlign: 'right'
            }}
          >
            {offsetHours > 0
              ? `+${offsetHours}${t(language as Lang, 'wcHourShort')}`
              : offsetHours < 0
                ? `${offsetHours}${t(language as Lang, 'wcHourShort')}`
                : `0${t(language as Lang, 'wcHourShort')}`}
          </span>
          <button
            type="button"
            className="win-btn"
            onClick={() => setOffsetHours(0)}
            title={t(language as Lang, 'wcResetNow')}
            aria-label={t(language as Lang, 'wcResetNow')}
            disabled={offsetHours === 0}
            style={{
              padding: '2px 8px',
              fontSize: '0.78em',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              opacity: offsetHours === 0 ? 0.4 : 1
            }}
          >
            <RotateCcw size={11} />
            {t(language as Lang, 'wcResetNow')}
          </button>
        </div>

        {/* 24h / 12h Format Toggle */}
        <div style={{ display: 'inline-flex', borderRadius: '6px', border: '1px solid var(--glass-border)', overflow: 'hidden' }}>
          <button
            type="button"
            className="win-btn"
            onClick={() => toggle24h(true)}
            style={{
              padding: '3px 10px',
              fontSize: '0.78em',
              border: 'none',
              borderRadius: 0,
              background: is24h ? 'var(--accent)' : 'transparent',
              color: is24h ? 'var(--on-accent, #fff)' : 'var(--text-muted)',
              fontWeight: is24h ? 600 : 400
            }}
          >
            {t(language as Lang, 'wcFormat24h')}
          </button>
          <button
            type="button"
            className="win-btn"
            onClick={() => toggle24h(false)}
            style={{
              padding: '3px 10px',
              fontSize: '0.78em',
              border: 'none',
              borderRadius: 0,
              background: !is24h ? 'var(--accent)' : 'transparent',
              color: !is24h ? 'var(--on-accent, #fff)' : 'var(--text-muted)',
              fontWeight: !is24h ? 600 : 400
            }}
          >
            {t(language as Lang, 'wcFormat12h')}
          </button>
        </div>
      </div>

      {showAdd && (
        <div style={{ marginBottom: '15px', background: 'rgba(0,0,0,0.1)', padding: '10px', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
          <h3 style={{ marginTop: 0, fontSize: '0.9em', marginBottom: '10px' }}>{t(language as Lang, 'wcAddTimezone')}</h3>
          <input 
            type="text"
            placeholder={t(language as Lang, 'wcSearchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', padding: '8px', borderRadius: '6px', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--glass-border)', outline: 'none', marginBottom: '8px' }}
          />
          <div className="custom-scrollbar" style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '6px' }}>
            {matchesLocal && (
               <button 
                 type="button"
                 className="action-btn" 
                 style={{ textAlign: 'left', padding: '8px', fontSize: '0.85em', background: 'transparent', border: 'none', color: clocks.find(c => c.id === 'Local') ? 'var(--text-muted)' : 'var(--text-main)', cursor: clocks.find(c => c.id === 'Local') ? 'not-allowed' : 'pointer' }}
                 disabled={!!clocks.find(c => c.id === 'Local')}
                 onClick={() => { addClock({ id: 'Local', label: 'Local Time', zone: 'local' }); setSearchQuery(''); }}
               >
                 {t(language as Lang, 'wcLocalTime')}
               </button>
            )}
            {filteredZones.map(z => {
               const isDisabled = !!clocks.find(c => c.id === z.id);
               return (
                 <button 
                   key={z.id}
                   type="button"
                   className="action-btn" 
                   style={{
                     textAlign: 'left',
                     padding: '8px',
                     fontSize: '0.85em',
                     background: 'transparent',
                     border: 'none',
                     color: isDisabled ? 'var(--text-muted)' : 'var(--text-main)',
                     cursor: isDisabled ? 'not-allowed' : 'pointer',
                     display: 'flex',
                     justifyContent: 'space-between',
                     alignItems: 'center'
                   }}
                   disabled={isDisabled}
                   onClick={() => { addClock({ id: z.id, label: z.label, zone: z.id }); setSearchQuery(''); }}
                 >
                   <span>{z.label}</span>
                   <span style={{ fontSize: '0.8em', opacity: 0.6, marginLeft: '8px' }}>{z.id}</span>
                 </button>
               );
            })}
          </div>
        </div>
      )}

      <div className="custom-scrollbar" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {clocks.map((clock, index) => {
          const diff = getTimeZoneDiffLabel(clock.zone, displayedTime, language === 'ru');
          const liveUtcOffset = diff.isValid ? getLiveUtcOffset(clock.zone, displayedTime) : null;
          const isEditing = editingId === clock.id;

          const dayRelationText =
            diff.dayRelation === 'today'
              ? t(language as Lang, 'wcToday')
              : diff.dayRelation === 'tomorrow'
                ? t(language as Lang, 'wcTomorrow')
                : t(language as Lang, 'wcYesterday');

          return (
            <div
              key={clock.id}
              data-testid={`world-clock-card-${clock.id}`}
              style={{ 
                background: 'var(--bg-card)', 
                border: '1px solid var(--glass-border)',
                borderRadius: '12px',
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div style={{ zIndex: 1, flex: 1, minWidth: 0, marginRight: '12px' }}>
                {/* Title & Inline Rename */}
                {isEditing ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <input
                      type="text"
                      value={editLabel}
                      autoFocus
                      onChange={(e) => setEditLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveRename(clock.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      aria-label={t(language as Lang, 'wcRenameCity')}
                      style={{
                        padding: '2px 8px',
                        fontSize: '0.88em',
                        borderRadius: '4px',
                        background: 'var(--bg-main)',
                        color: 'var(--text-main)',
                        border: '1px solid var(--accent)',
                        outline: 'none',
                        maxWidth: '220px'
                      }}
                    />
                    <button
                      type="button"
                      className="win-btn"
                      onClick={() => saveRename(clock.id)}
                      style={{ padding: '2px 8px', fontSize: '0.78em' }}
                    >
                      {t(language as Lang, 'save')}
                    </button>
                    <button
                      type="button"
                      className="win-btn"
                      onClick={() => setEditingId(null)}
                      style={{ padding: '2px 8px', fontSize: '0.78em' }}
                    >
                      {t(language as Lang, 'cancel')}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.9em', color: 'var(--text-muted)' }}>
                      {clock.id === 'Local' && clock.label === 'Local Time' ? t(language as Lang, 'wcLocalTime') : clock.label}
                    </span>
                    <button
                      type="button"
                      className="win-btn"
                      onClick={() => {
                        setEditingId(clock.id);
                        setEditLabel(clock.id === 'Local' && clock.label === 'Local Time' ? t(language as Lang, 'wcLocalTime') : clock.label);
                      }}
                      title={t(language as Lang, 'wcRenameCity')}
                      aria-label={t(language as Lang, 'wcRenameCity')}
                      style={{
                        width: '22px',
                        height: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        borderRadius: '4px'
                      }}
                    >
                      <Pencil size={11} />
                    </button>
                  </div>
                )}

                {/* Main Time Display */}
                <div style={{ fontSize: '2em', fontWeight: 'bold', fontFamily: 'monospace', letterSpacing: '1px' }}>
                  {formatTime(displayedTime, clock.zone)}
                </div>

                {/* Date & Indicator Badges */}
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '0.85em', marginTop: '4px' }}>
                  <span style={{ color: 'var(--accent)' }}>
                    {formatDate(displayedTime, clock.zone)}
                  </span>

                  {/* Offset, Day Relation, Day/Night & Work Hours Badges (only for valid timezones) */}
                  {diff.isValid && (
                    <>
                      {liveUtcOffset && (
                        <span
                          style={{
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid var(--glass-border)',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            fontSize: '0.78em',
                            color: 'var(--text-muted)'
                          }}
                        >
                          {liveUtcOffset}
                        </span>
                      )}

                      {/* Offset Badge */}
                      <span
                        style={{
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid var(--glass-border)',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '0.8em',
                          fontWeight: 600
                        }}
                      >
                        {diff.diffLabel}
                      </span>

                      {/* Day Relation (Today / Tomorrow / Yesterday) */}
                      <span
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '0.8em',
                          color: 'var(--text-muted)'
                        }}
                      >
                        {dayRelationText}
                      </span>

                      {/* Day / Night Indicator */}
                      <span
                        title={diff.isDaytime ? t(language as Lang, 'wcDay') : t(language as Lang, 'wcNight')}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          color: diff.isDaytime ? '#f59e0b' : '#818cf8'
                        }}
                      >
                        {diff.isDaytime ? <Sun size={14} /> : <Moon size={14} />}
                      </span>

                      {/* Work Hours Badge */}
                      {diff.isWorkHours && (
                        <span
                          style={{
                            fontSize: '0.75em',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            background: 'rgba(34, 197, 94, 0.16)',
                            color: '#22c55e',
                            fontWeight: 600
                          }}
                        >
                          {t(language as Lang, 'wcWorkHours')}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>
              
              <ClockIcon size={60} opacity={0.05} style={{ position: 'absolute', right: '110px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />

              {/* Action Buttons: Move Up, Move Down, Remove */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', zIndex: 10 }}>
                <button
                  type="button"
                  className="win-btn"
                  onClick={() => moveClock(index, -1)}
                  disabled={index === 0}
                  title={t(language as Lang, 'wcMoveUp')}
                  aria-label={t(language as Lang, 'wcMoveUp')}
                  style={{
                    width: '26px',
                    height: '26px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    opacity: index === 0 ? 0.35 : 1
                  }}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="win-btn"
                  onClick={() => moveClock(index, 1)}
                  disabled={index === clocks.length - 1}
                  title={t(language as Lang, 'wcMoveDown')}
                  aria-label={t(language as Lang, 'wcMoveDown')}
                  style={{
                    width: '26px',
                    height: '26px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    opacity: index === clocks.length - 1 ? 0.35 : 1
                  }}
                >
                  <ArrowDown size={13} />
                </button>
                <button 
                  type="button"
                  className="win-btn close" 
                  onClick={() => removeClock(clock.id)}
                  title={t(language as Lang, 'remove')}
                  aria-label={t(language as Lang, 'remove')}
                  style={{
                    width: '26px',
                    height: '26px',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    borderRadius: '6px',
                    padding: 0
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          );
        })}
        {clocks.length === 0 && (
          <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
            {t(language as Lang, 'wcEmpty')}
          </div>
        )}
      </div>
    </div>
  );
}
