import InfoButton from '../InfoButton';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { t, type Lang } from '../../i18n/texts';
import { ArrowRightLeft, Scale, X, Copy, Check, Star, RefreshCw } from 'lucide-react';
import { useSettings } from '../../contexts/SettingsContext';

type Category =
  | 'length'
  | 'mass'
  | 'temp'
  | 'data'
  | 'area'
  | 'speed'
  | 'volume'
  | 'currency'
  | 'force'
  | 'pressure'
  | 'energy'
  | 'angle'
  | 'base';

interface UnitOption {
  name: Record<Lang, string>;
  factor?: number;
  rate?: number;
}

export interface ConverterFavorite {
  cat: Category;
  unit1: string;
  targetUnit: string;
}

const FAVORITES_STORAGE_KEY = 'tesseradesk-converter-favs';

const DEFAULT_CURRENCY_RATES: Record<string, number> = {
  USD: 1,
  EUR: 0.85,
  CAD: 1.37,
  RUB: 90,
  BYN: 3.2,
  KZT: 450,
  UAH: 39,
  GBP: 0.78,
  JPY: 150,
  CNY: 7.2,
};

const CATEGORY_KEYS: Record<Category, Parameters<typeof t>[1]> = {
  length: 'cat_length',
  mass: 'cat_mass',
  temp: 'cat_temp',
  data: 'cat_data',
  area: 'cat_area',
  speed: 'cat_speed',
  volume: 'cat_volume',
  currency: 'cat_currency',
  force: 'cat_force',
  pressure: 'convPressure',
  energy: 'convEnergy',
  angle: 'convAngle',
  base: 'convBase',
};

const units: Record<Category, Record<string, UnitOption>> = {
  length: {
    m: { name: { en: 'Meters', ru: 'Метры' }, factor: 1 },
    km: { name: { en: 'Kilometers', ru: 'Километры' }, factor: 1000 },
    cm: { name: { en: 'Centimeters', ru: 'Сантиметры' }, factor: 0.01 },
    mm: { name: { en: 'Millimeters', ru: 'Миллиметры' }, factor: 0.001 },
    in: { name: { en: 'Inches', ru: 'Дюймы' }, factor: 0.0254 },
    ft: { name: { en: 'Feet', ru: 'Футы' }, factor: 0.3048 },
    yd: { name: { en: 'Yards', ru: 'Ярды' }, factor: 0.9144 },
    mi: { name: { en: 'Miles', ru: 'Мили' }, factor: 1609.344 },
    ly: { name: { en: 'Light Years', ru: 'Световые года' }, factor: 9460730472580800 },
  },
  mass: {
    g: { name: { en: 'Grams', ru: 'Граммы' }, factor: 1 },
    kg: { name: { en: 'Kilograms', ru: 'Килограммы' }, factor: 1000 },
    mg: { name: { en: 'Milligrams', ru: 'Миллиграммы' }, factor: 0.001 },
    oz: { name: { en: 'Ounces', ru: 'Унции' }, factor: 28.3495 },
    lb: { name: { en: 'Pounds', ru: 'Фунты' }, factor: 453.592 },
  },
  temp: {
    c: { name: { en: 'Celsius', ru: 'Цельсий' } },
    f: { name: { en: 'Fahrenheit', ru: 'Фаренгейт' } },
    k: { name: { en: 'Kelvin', ru: 'Кельвин' } },
    r: { name: { en: 'Rankine', ru: 'Ранкин' } },
  },
  data: {
    b: { name: { en: 'Bytes', ru: 'Байты' }, factor: 1 },
    kb: { name: { en: 'Kilobytes', ru: 'Килобайты' }, factor: 1024 },
    mb: { name: { en: 'Megabytes', ru: 'Мегабайты' }, factor: 1024 ** 2 },
    gb: { name: { en: 'Gigabytes', ru: 'Гигабайты' }, factor: 1024 ** 3 },
    tb: { name: { en: 'Terabytes', ru: 'Терабайты' }, factor: 1024 ** 4 },
  },
  area: {
    m2: { name: { en: 'Square Meters', ru: 'Квадратные метры' }, factor: 1 },
    km2: { name: { en: 'Square Kilometers', ru: 'Кв. километры' }, factor: 1000000 },
    cm2: { name: { en: 'Square Centimeters', ru: 'Кв. сантиметры' }, factor: 0.0001 },
    ha: { name: { en: 'Hectares', ru: 'Гектары' }, factor: 10000 },
    acre: { name: { en: 'Acres', ru: 'Акры' }, factor: 4046.86 },
    sqft: { name: { en: 'Square Feet', ru: 'Кв. футы' }, factor: 0.092903 },
  },
  speed: {
    ms: { name: { en: 'Meters / Second', ru: 'Метры в секунду' }, factor: 1 },
    kmh: { name: { en: 'Kilometers / Hour', ru: 'Километры в час' }, factor: 1 / 3.6 },
    mph: { name: { en: 'Miles / Hour', ru: 'Мили в час' }, factor: 0.44704 },
    kn: { name: { en: 'Knots', ru: 'Узлы' }, factor: 0.514444 },
    mach: { name: { en: 'Mach', ru: 'Махи' }, factor: 340.3 },
  },
  volume: {
    l: { name: { en: 'Liters', ru: 'Литры' }, factor: 1 },
    ml: { name: { en: 'Milliliters', ru: 'Миллилитры' }, factor: 0.001 },
    m3: { name: { en: 'Cubic Meters', ru: 'Кубические метры' }, factor: 1000 },
    gal: { name: { en: 'Gallons (US)', ru: 'Галлоны (США)' }, factor: 3.78541 },
    oz: { name: { en: 'Fluid Ounces (US)', ru: 'Жидкие унции' }, factor: 0.0295735 },
  },
  currency: {
    USD: { name: { en: 'US Dollar', ru: 'Доллар США' }, rate: 1 },
    EUR: { name: { en: 'Euro', ru: 'Евро' }, rate: 0.85 },
    CAD: { name: { en: 'Canadian Dollar', ru: 'Канадский доллар' }, rate: 1.37 },
    RUB: { name: { en: 'Russian Ruble', ru: 'Российский рубль' }, rate: 90 },
    BYN: { name: { en: 'Belarusian Ruble', ru: 'Белорусский рубль' }, rate: 3.2 },
    KZT: { name: { en: 'Kazakhstani Tenge', ru: 'Казахстанский тенге' }, rate: 450 },
    UAH: { name: { en: 'Ukrainian Hryvnia', ru: 'Украинская гривна' }, rate: 39 },
    GBP: { name: { en: 'British Pound', ru: 'Фунт стерлингов' }, rate: 0.78 },
    JPY: { name: { en: 'Japanese Yen', ru: 'Японская иена' }, rate: 150 },
    CNY: { name: { en: 'Chinese Yuan', ru: 'Китайский юань' }, rate: 7.2 },
  },
  force: {
    n: { name: { en: 'Newtons', ru: 'Ньютоны' }, factor: 1 },
    kn: { name: { en: 'Kilonewtons', ru: 'Килоньютоны' }, factor: 1000 },
    lbf: { name: { en: 'Pound-force', ru: 'Фунт-сила' }, factor: 4.44822 },
    kgf: { name: { en: 'Kilogram-force', ru: 'Килограмм-сила' }, factor: 9.80665 },
    dyn: { name: { en: 'Dynes', ru: 'Дины' }, factor: 0.00001 },
  },
  pressure: {
    Pa: { name: { en: 'Pascals', ru: 'Паскали' }, factor: 1 },
    kPa: { name: { en: 'Kilopascals', ru: 'Килопаскали' }, factor: 1000 },
    bar: { name: { en: 'Bar', ru: 'Бары' }, factor: 100000 },
    atm: { name: { en: 'Atmospheres', ru: 'Атмосферы' }, factor: 101325 },
    mmHg: { name: { en: 'mmHg', ru: 'мм рт. ст.' }, factor: 133.322387415 },
    psi: { name: { en: 'psi', ru: 'psi' }, factor: 6894.757293168 },
  },
  energy: {
    J: { name: { en: 'Joules', ru: 'Джоули' }, factor: 1 },
    kJ: { name: { en: 'Kilojoules', ru: 'Килоджоули' }, factor: 1000 },
    cal: { name: { en: 'Calories', ru: 'Калории' }, factor: 4.184 },
    kcal: { name: { en: 'Kilocalories', ru: 'Килокалории' }, factor: 4184 },
    Wh: { name: { en: 'Watt-hours', ru: 'Ватт-часы' }, factor: 3600 },
    kWh: { name: { en: 'Kilowatt-hours', ru: 'Киловатт-часы' }, factor: 3600000 },
  },
  angle: {
    deg: { name: { en: 'Degrees', ru: 'Градусы' }, factor: Math.PI / 180 },
    rad: { name: { en: 'Radians', ru: 'Радианы' }, factor: 1 },
    turn: { name: { en: 'Turns', ru: 'Обороты' }, factor: 2 * Math.PI },
    grad: { name: { en: 'Gradians', ru: 'Грады' }, factor: Math.PI / 200 },
  },
  base: {
    dec: { name: { en: 'Decimal', ru: 'Десятичная' } },
    bin: { name: { en: 'Binary', ru: 'Двоичная' } },
    hex: { name: { en: 'Hexadecimal', ru: 'Шестнадцатеричная' } },
    oct: { name: { en: 'Octal', ru: 'Восьмеричная' } },
  },
};

// eslint-disable-next-line react-refresh/only-export-components -- Co-exports pure conversion helper for unit testing
export const convert = (
  value: number,
  from: string,
  to: string,
  category: Category,
  currencyRates: Record<string, number>
): number => {
  if (category === 'temp') {
    let c = 0;
    if (from === 'c') c = value;
    else if (from === 'f') c = ((value - 32) * 5) / 9;
    else if (from === 'k') c = value - 273.15;
    else if (from === 'r') c = ((value - 491.67) * 5) / 9;

    if (to === 'c') return c;
    if (to === 'f') return (c * 9) / 5 + 32;
    if (to === 'k') return c + 273.15;
    if (to === 'r') return (c + 273.15) * 9 / 5;
    return 0;
  }

  if (category === 'currency') {
    const rateFrom = currencyRates[from];
    const rateTo = currencyRates[to];
    if (!rateFrom || !rateTo) return 0;
    return (value / rateFrom) * rateTo;
  }

  if (category === 'base') {
    return 0;
  }

  const catUnits = units[category];
  const fromFactor = catUnits?.[from]?.factor;
  const toFactor = catUnits?.[to]?.factor;
  if (fromFactor === undefined || toFactor === undefined) return 0;

  return (value * fromFactor) / toFactor;
};

// eslint-disable-next-line react-refresh/only-export-components -- Co-exports base conversion helper for unit testing
export const convertBase = (value: string, from: string, to: string): string => {
  const cleanVal = value.trim().replace(/\s+/g, '');
  if (!cleanVal) return '';
  const isNegative = cleanVal.startsWith('-');
  const unsignedVal = isNegative ? cleanVal.slice(1) : cleanVal;
  if (!unsignedVal) return isNegative ? '-' : '';

  const validChars: Record<string, RegExp> = {
    bin: /^[01]+$/,
    oct: /^[0-7]+$/,
    dec: /^[0-9]+$/,
    hex: /^[0-9a-fA-F]+$/,
  };
  if (!validChars[from]?.test(unsignedVal)) return '';

  const radices: Record<string, number> = {
    bin: 2,
    oct: 8,
    dec: 10,
    hex: 16,
  };
  const toRadix = radices[to] || 10;

  if (from === to) {
    const res = to === 'hex' ? unsignedVal.toUpperCase() : unsignedVal;
    return isNegative ? `-${res}` : res;
  }

  try {
    let bigNum: bigint;
    if (from === 'dec') {
      bigNum = BigInt(unsignedVal);
    } else if (from === 'hex') {
      bigNum = BigInt(`0x${unsignedVal}`);
    } else if (from === 'bin') {
      bigNum = BigInt(`0b${unsignedVal}`);
    } else if (from === 'oct') {
      bigNum = BigInt(`0o${unsignedVal}`);
    } else {
      return '';
    }

    if (bigNum === 0n) return '0';

    const converted = bigNum.toString(toRadix);
    const result = to === 'hex' ? converted.toUpperCase() : converted;
    return isNegative ? `-${result}` : result;
  } catch {
    return '';
  }
};

// eslint-disable-next-line react-refresh/only-export-components -- Co-exports validation helper for unit testing
export const isValidBaseString = (str: string, baseUnit: string): boolean => {
  const s = str.trim().replace(/\s+/g, '');
  if (s === '' || s === '-') return true;
  const unsigned = s.startsWith('-') ? s.slice(1) : s;
  if (baseUnit === 'bin') return /^[01]*$/.test(unsigned);
  if (baseUnit === 'oct') return /^[0-7]*$/.test(unsigned);
  if (baseUnit === 'dec') return /^[0-9]*$/.test(unsigned);
  if (baseUnit === 'hex') return /^[0-9a-fA-F]*$/.test(unsigned);
  return false;
};

const Dropdown = ({
  value,
  options,
  onChange,
  lang,
}: {
  value: string;
  options: Record<string, UnitOption>;
  onChange: (val: string) => void;
  lang: Lang;
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  const handleOpen = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const menuHeight = 200;

      if (spaceBelow < menuHeight && rect.top > menuHeight) {
        setCoords({ top: rect.top - menuHeight - 5, left: rect.left, width: rect.width });
      } else {
        setCoords({ top: rect.bottom + 5, left: rect.left, width: rect.width });
      }
    }
    setOpen(true);
  };

  return (
    <div style={{ position: 'relative', flex: 1 }} ref={containerRef}>
      <button
        type="button"
        className="task-input"
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          cursor: 'pointer',
          height: '100%',
          minHeight: '42px',
          width: '100%',
          textAlign: 'left',
        }}
        onClick={() => (open ? setOpen(false) : handleOpen())}
      >
        <span>{options[value]?.name?.[lang] || options[value]?.name?.en || t(lang, 'convSelectTarget')}</span>
        <span style={{ fontSize: '0.8em', color: 'var(--accent)' }}>▼</span>
      </button>

      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99998 }} onClick={() => setOpen(false)} />
          <div
            role="listbox"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              background: 'var(--bg-main)',
              border: '1px solid var(--accent)',
              borderRadius: '8px',
              zIndex: 99999,
              maxHeight: '200px',
              overflowY: 'auto',
              boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
            }}
          >
            {Object.entries(options).map(([k, v]) => (
              <button
                key={k}
                type="button"
                role="option"
                aria-selected={k === value}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  border: 'none',
                  padding: '10px 15px',
                  cursor: 'pointer',
                  background: k === value ? 'var(--accent)' : 'transparent',
                  color: k === value ? 'var(--on-accent)' : 'var(--text-main)',
                  fontWeight: k === value ? 'bold' : 'normal',
                }}
                onClick={() => {
                  onChange(k);
                  setOpen(false);
                }}
                onMouseEnter={(e) => {
                  if (k !== value) e.currentTarget.style.background = 'var(--hover-bg-strong)';
                }}
                onMouseLeave={(e) => {
                  if (k !== value) e.currentTarget.style.background = 'transparent';
                }}
              >
                {v.name[lang] || v.name.en}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const formatValue = (val: string) => {
  const stripped = val.replace(/,/g, '');
  return stripped.replace(/\b\d+(\.\d+)?\b/g, (match) => {
    const parts = match.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  });
};

// eslint-disable-next-line react-refresh/only-export-components -- Co-exports pure formatting helper for unit testing
export const formatConvertedValue = (res: number): string => {
  if (Number.isNaN(res)) return '';
  if (res === Infinity) return '∞';
  if (res === -Infinity) return '-∞';
  if (res === 0) return '0';
  if (Math.abs(res) < 1e-4 || Math.abs(res) >= 1e12) {
    return Number(res.toPrecision(6)).toString();
  }
  return parseFloat(res.toFixed(6)).toString();
};

const isValidCategory = (val: unknown): val is Category =>
  typeof val === 'string' && Object.prototype.hasOwnProperty.call(units, val);

const isValidUnitForCategory = (category: Category, unit: unknown): unit is string =>
  typeof unit === 'string' && Object.prototype.hasOwnProperty.call(units[category], unit);

const getInitialCategory = (): Category => {
  try {
    const saved = localStorage.getItem('converter_cat');
    return isValidCategory(saved) ? saved : 'length';
  } catch (err) {
    console.warn('Failed to read converter category:', err);
    return 'length';
  }
};

const getInitialFavorites = (): ConverterFavorite[] => {
  try {
    const saved = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (f): f is ConverterFavorite =>
            typeof f === 'object' &&
            f !== null &&
            isValidCategory((f as ConverterFavorite).cat) &&
            typeof (f as ConverterFavorite).unit1 === 'string' &&
            isValidUnitForCategory((f as ConverterFavorite).cat, (f as ConverterFavorite).unit1) &&
            typeof (f as ConverterFavorite).targetUnit === 'string' &&
            isValidUnitForCategory((f as ConverterFavorite).cat, (f as ConverterFavorite).targetUnit)
        );
      }
    }
  } catch (err) {
    console.warn('Failed to read converter favorites:', err);
  }
  return [];
};

interface CachedRatesPayload {
  rates?: Record<string, number>;
  time_last_update_unix?: number;
}

const toRateInfo = (data: CachedRatesPayload): { rates: Record<string, number>; lastUpdate: string } => {
  const nextRates: Record<string, number> = { ...DEFAULT_CURRENCY_RATES };
  if (data && typeof data === 'object' && data.rates && typeof data.rates === 'object') {
    Object.keys(units.currency).forEach((k) => {
      const rate = data.rates?.[k];
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
        nextRates[k] = rate;
      }
    });
  }
  return {
    rates: nextRates,
    lastUpdate:
      typeof data?.time_last_update_unix === 'number' && Number.isFinite(data.time_last_update_unix)
        ? new Date(data.time_last_update_unix * 1000).toLocaleDateString()
        : '',
  };
};

const readCachedRates = (): { rates: Record<string, number>; lastUpdate: string } => {
  try {
    const cached = localStorage.getItem('tessera_rates');
    if (cached) {
      const data: unknown = JSON.parse(cached);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        return toRateInfo(data as CachedRatesPayload);
      }
    }
  } catch (err) {
    console.warn('Failed to parse cached currency rates:', err);
  }
  return { rates: { ...DEFAULT_CURRENCY_RATES }, lastUpdate: '' };
};

const Converter: React.FC = () => {
  const { language } = useSettings();
  const [cat, setCat] = useState<Category>(getInitialCategory);
  const [val1, setVal1] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('converter_val1');
      if (saved) {
        return saved;
      }
    } catch (err) {
      console.warn('Failed to read converter value:', err);
    }
    return '1';
  });

  const catUnits = Object.keys(units[cat]);
  const [unit1, setUnit1] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('converter_unit1');
      if (isValidUnitForCategory(cat, saved)) return saved;
    } catch (err) {
      console.warn('Failed to read converter source unit:', err);
    }
    return catUnits[0];
  });

  const [targetUnits, setTargetUnits] = useState<string[]>(() => {
    const defaultTargets = [catUnits[1] || catUnits[0]];
    try {
      const saved = localStorage.getItem('converter_targetUnits');
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (
          Array.isArray(parsed) &&
          parsed.length >= 1 &&
          parsed.length <= 5 &&
          parsed.every((u): u is string => isValidUnitForCategory(cat, u))
        ) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Failed to parse saved target units:', err);
    }
    return defaultTargets;
  });

  const [rateInfo, setRateInfo] = useState<{ rates: Record<string, number>; lastUpdate: string }>(readCachedRates);
  const [isOfflineCache, setIsOfflineCache] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);

  const [favorites, setFavorites] = useState<ConverterFavorite[]>(getInitialFavorites);
  const [editingTarget, setEditingTarget] = useState<{ index: number; value: string } | null>(null);

  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualFetchControllerRef = useRef<AbortController | null>(null);
  const manualTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current) {
        clearTimeout(copyTimeoutRef.current);
      }
      manualFetchControllerRef.current?.abort();
      if (manualTimeoutRef.current) {
        clearTimeout(manualTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('converter_cat', cat);
      localStorage.setItem('converter_val1', val1);
      localStorage.setItem('converter_unit1', unit1);
      localStorage.setItem('converter_targetUnits', JSON.stringify(targetUnits));
    } catch (err) {
      console.warn('Failed to save converter state:', err);
    }
  }, [cat, val1, unit1, targetUnits]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch (err) {
      console.warn('Failed to save converter favorites:', err);
    }
  }, [favorites]);

  const fetchRates = useCallback(async (signal?: AbortSignal, isManual = false) => {
    if (isManual) {
      setIsRefreshingRates(true);
    }
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: CachedRatesPayload = await res.json();
      if (signal?.aborted || !data || typeof data !== 'object' || !data.rates) return;
      try {
        localStorage.setItem('tessera_rates', JSON.stringify(data));
      } catch (err) {
        console.warn('Failed to save cached currency rates:', err);
      }
      setRateInfo(toRateInfo(data));
      setIsOfflineCache(false);
    } catch (err) {
      if (!signal?.aborted) {
        console.warn('Rates fetch error:', err);
        setIsOfflineCache(true);
      }
    } finally {
      if (isManual) {
        setIsRefreshingRates(false);
      }
    }
  }, []);

  const handleManualRefresh = () => {
    manualFetchControllerRef.current?.abort();
    if (manualTimeoutRef.current) clearTimeout(manualTimeoutRef.current);
    const controller = new AbortController();
    manualFetchControllerRef.current = controller;
    manualTimeoutRef.current = setTimeout(() => {
      controller.abort();
    }, 10000);
    void fetchRates(controller.signal, true).finally(() => {
      if (manualTimeoutRef.current) {
        clearTimeout(manualTimeoutRef.current);
        manualTimeoutRef.current = null;
      }
    });
  };

  useEffect(() => {
    if (cat !== 'currency') return;
    const controller = new AbortController();
    void fetchRates(controller.signal, false);
    return () => {
      controller.abort();
    };
  }, [cat, fetchRates]);

  const handleCatChange = (newCat: Category) => {
    setCat(newCat);
    const u = Object.keys(units[newCat]);
    setUnit1(u[0]);
    setTargetUnits([u[1] || u[0]]);
    setVal1('1');
    setEditingTarget(null);
  };

  const handleSwapUnits = () => {
    if (targetUnits.length === 0) return;
    setEditingTarget(null);
    const temp = unit1;
    setUnit1(targetUnits[0]);
    setTargetUnits([temp, ...targetUnits.slice(1)]);
  };

  const getConvertedValue = (targetUnit: string) => {
    if (cat === 'base') {
      return convertBase(val1, unit1, targetUnit);
    }
    const num = parseFloat(val1.replace(/,/g, ''));
    if (!isNaN(num)) {
      const res = convert(num, unit1, targetUnit, cat, rateInfo.rates);
      const formattedRes = formatConvertedValue(res);
      return /[eE]/.test(formattedRes) ? formattedRes : formatValue(formattedRes);
    }
    return '';
  };

  const getTargetInputValue = (targetUnit: string, index: number) => {
    if (editingTarget?.index === index) {
      return editingTarget.value;
    }
    return getConvertedValue(targetUnit);
  };

  const handleVal1Change = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditingTarget(null);
    const raw = e.target.value;
    if (cat === 'base') {
      if (isValidBaseString(raw, unit1)) {
        setVal1(unit1 === 'hex' ? raw.toUpperCase() : raw);
      }
    } else {
      const stripped = raw.replace(/,/g, '');
      if (stripped === '' || /^-?\d*\.?\d*([eE][+-]?\d*)?$/.test(stripped)) {
        setVal1(/[eE]/.test(stripped) ? stripped : formatValue(raw));
      }
    }
  };

  const handleTargetChange = (index: number, targetUnit: string, rawVal: string) => {
    if (cat === 'base') {
      if (!isValidBaseString(rawVal, targetUnit)) return;
      setEditingTarget({ index, value: rawVal });
      const clean = rawVal.trim().replace(/\s+/g, '');
      if (!clean || clean === '-') {
        setVal1('');
      } else {
        const revVal = convertBase(clean, targetUnit, unit1);
        if (revVal !== '') {
          setVal1(revVal);
        }
      }
    } else {
      const stripped = rawVal.replace(/,/g, '');
      if (stripped !== '' && !/^-?\d*\.?\d*([eE][+-]?\d*)?$/.test(stripped)) return;
      setEditingTarget({ index, value: rawVal });
      if (stripped === '' || stripped === '-' || stripped === '.' || stripped === '-.') {
        setVal1('');
      } else if (!/[eE][+-]?$/.test(stripped)) {
        const num = parseFloat(stripped);
        if (!isNaN(num)) {
          const revNum = convert(num, targetUnit, unit1, cat, rateInfo.rates);
          const formatted = formatConvertedValue(revNum);
          setVal1(/[eE]/.test(formatted) ? formatted : formatValue(formatted));
        }
      }
    }
  };

  const handleCopy = (index: number, textToCopy: string) => {
    if (!textToCopy) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard.writeText(textToCopy);
      }
    } catch (err) {
      console.warn('Failed to copy to clipboard:', err);
    }
    setCopiedIndex(index);
    if (copyTimeoutRef.current) {
      clearTimeout(copyTimeoutRef.current);
    }
    copyTimeoutRef.current = setTimeout(() => {
      setCopiedIndex(null);
    }, 1500);
  };

  const firstTarget = targetUnits[0] || '';
  const isCurrentFav = favorites.some(
    (f) => f.cat === cat && f.unit1 === unit1 && f.targetUnit === firstTarget
  );

  const handleToggleFavorite = () => {
    if (!firstTarget) return;
    if (isCurrentFav) {
      setFavorites((prev) =>
        prev.filter((f) => !(f.cat === cat && f.unit1 === unit1 && f.targetUnit === firstTarget))
      );
    } else {
      setFavorites((prev) => [...prev, { cat, unit1, targetUnit: firstTarget }]);
    }
  };

  const handleSelectFavorite = (fav: ConverterFavorite) => {
    setEditingTarget(null);
    setCat(fav.cat);
    setUnit1(fav.unit1);
    setTargetUnits([fav.targetUnit]);
    if (fav.cat === 'base') {
      if (!isValidBaseString(val1, fav.unit1) || val1.includes('.')) {
        setVal1('1');
      } else if (fav.unit1 === 'hex') {
        setVal1(val1.toUpperCase());
      }
    } else {
      const stripped = val1.replace(/,/g, '');
      if (stripped === '' || Number.isNaN(Number(stripped))) {
        setVal1('1');
      }
    }
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', color: 'var(--text-main)', padding: '20px', overflowY: 'auto' }}>
      <h2 style={{ margin: '0 0 15px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Scale size={24} color="var(--accent)" />
          {t(language as Lang, 'dlc_converter_name')}
          <InfoButton text={t(language as Lang, 'convInfo')} />
        </div>
        {cat === 'currency' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isOfflineCache && (
              <span
                style={{
                  fontSize: '0.65em',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#f59e0b',
                  fontWeight: 500,
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                }}
              >
                {t(language as Lang, 'convOfflineCache')}
              </span>
            )}
            {rateInfo.lastUpdate && (
              <span style={{ fontSize: '0.65em', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                {t(language as Lang, 'rates_updated')} {rateInfo.lastUpdate}
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={handleManualRefresh}
              disabled={isRefreshingRates}
              style={{
                padding: '4px 8px',
                fontSize: '0.75em',
                borderRadius: '6px',
                background: 'var(--hover-bg)',
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: isRefreshingRates ? 'wait' : 'pointer',
              }}
              title={t(language as Lang, 'convRefreshRates')}
              aria-label={t(language as Lang, 'convRefreshRates')}
            >
              <RefreshCw
                size={14}
                style={{
                  animation: isRefreshingRates ? 'spin 1s linear infinite' : 'none',
                }}
              />
              <span>{t(language as Lang, 'convRefreshRates')}</span>
            </button>
          </div>
        )}
      </h2>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginBottom: '15px' }}>
        {(Object.keys(units) as Category[]).map((c) => (
          <button
            key={c}
            type="button"
            className={`action-btn ${cat === c ? 'active' : 'outline'}`}
            style={{ padding: '5px 10px', fontSize: '0.85em', flex: '1 1 auto' }}
            onClick={() => handleCatChange(c)}
          >
            {t(language as Lang, CATEGORY_KEYS[c])}
          </button>
        ))}
      </div>

      {favorites.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '15px' }}>
          <span style={{ fontSize: '0.8em', color: 'var(--text-muted)', fontWeight: 600 }}>
            {t(language as Lang, 'convFavorites')}:
          </span>
          {favorites.map((fav, i) => {
            const isSelected = fav.cat === cat && fav.unit1 === unit1 && fav.targetUnit === firstTarget;
            return (
              <button
                key={`${fav.cat}-${fav.unit1}-${fav.targetUnit}-${i}`}
                type="button"
                className={`action-btn ${isSelected ? 'active' : 'outline'}`}
                style={{ padding: '3px 8px', fontSize: '0.8em', borderRadius: '12px' }}
                onClick={() => handleSelectFavorite(fav)}
                title={`${fav.unit1} → ${fav.targetUnit}`}
              >
                {fav.unit1} → {fav.targetUnit}
              </button>
            );
          })}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'stretch' }}>
          <input
            type="text"
            className="task-input"
            style={{ flex: 1, fontSize: '1.2em' }}
            value={val1}
            onChange={handleVal1Change}
          />
          <Dropdown
            value={unit1}
            options={units[cat]}
            onChange={(newUnit) => {
              setEditingTarget(null);
              setUnit1(newUnit);
              if (cat === 'base') {
                if (!isValidBaseString(val1, newUnit)) {
                  setVal1('1');
                } else if (newUnit === 'hex') {
                  setVal1(val1.toUpperCase());
                }
              }
            }}
            lang={language}
          />
        </div>

        {cat !== 'base' && (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '-5px' }}>
            {[10, 100, 1000].map((amt) => {
              const strippedVal1 = val1.replace(/,/g, '');
              const isActive = strippedVal1 === amt.toString();
              return (
                <button
                  key={amt}
                  type="button"
                  className={`action-btn ${isActive ? 'active' : 'outline'}`}
                  style={{ padding: '2px 10px', fontSize: '0.8em', borderRadius: '12px' }}
                  onClick={() => {
                    setEditingTarget(null);
                    setVal1(formatValue(amt.toString()));
                  }}
                >
                  {amt}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', margin: '5px 0' }}>
          <button
            type="button"
            className="icon-btn"
            onClick={handleSwapUnits}
            style={{ padding: '8px', borderRadius: '50%', background: 'var(--hover-bg)', color: 'var(--accent)' }}
            title={t(language as Lang, 'swapCurrencies')}
            aria-label={t(language as Lang, 'swapCurrencies')}
          >
            <ArrowRightLeft size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={handleToggleFavorite}
            style={{
              padding: '8px',
              borderRadius: '50%',
              background: 'var(--hover-bg)',
              color: isCurrentFav ? '#eab308' : 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title={t(language as Lang, 'convSaveFav')}
            aria-label={t(language as Lang, 'convSaveFav')}
          >
            <Star size={18} fill={isCurrentFav ? '#eab308' : 'none'} />
          </button>
        </div>

        {targetUnits.map((targetUnit, index) => {
          const targetVal = getTargetInputValue(targetUnit, index);
          return (
            <div key={index} style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
              <input
                type="text"
                className="task-input selectable"
                style={{ flex: 1, fontSize: '1.2em' }}
                value={targetVal}
                onChange={(e) => handleTargetChange(index, targetUnit, e.target.value)}
                onBlur={() => {
                  if (editingTarget?.index === index) {
                    setEditingTarget(null);
                  }
                }}
              />
              <button
                type="button"
                className="icon-btn"
                style={{
                  padding: '0 10px',
                  borderRadius: '8px',
                  background: copiedIndex === index ? 'rgba(74, 222, 128, 0.15)' : 'var(--hover-bg)',
                  color: copiedIndex === index ? '#4ade80' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: '40px',
                }}
                onClick={() => handleCopy(index, targetVal)}
                title={t(language as Lang, 'convCopyValue')}
                aria-label={t(language as Lang, 'convCopyValue')}
              >
                {copiedIndex === index ? <Check size={18} /> : <Copy size={18} />}
              </button>
              <Dropdown
                value={targetUnit}
                options={units[cat]}
                onChange={(newUnit) => {
                  setEditingTarget(null);
                  const newTargets = [...targetUnits];
                  newTargets[index] = newUnit;
                  setTargetUnits(newTargets);
                }}
                lang={language}
              />
              {targetUnits.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ padding: '0 12px', background: 'rgba(255,0,0,0.1)', color: '#ff4444', borderRadius: '8px' }}
                  onClick={() => {
                    setEditingTarget(null);
                    setTargetUnits(targetUnits.filter((_, i) => i !== index));
                  }}
                  title={t(language as Lang, 'convRemoveUnit')}
                  aria-label={t(language as Lang, 'convRemoveUnit')}
                >
                  <X size={18} />
                </button>
              )}
            </div>
          );
        })}

        {targetUnits.length < 5 && (
          <button
            type="button"
            className="action-btn outline"
            style={{
              width: '100%',
              padding: '10px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: '8px',
              marginTop: '5px',
              borderStyle: 'dashed',
            }}
            onClick={() => {
              setEditingTarget(null);
              setTargetUnits([...targetUnits, catUnits[1] || catUnits[0]]);
            }}
          >
            {t(language as Lang, 'convAddUnit')}
          </button>
        )}
      </div>
    </div>
  );
};

export default Converter;
