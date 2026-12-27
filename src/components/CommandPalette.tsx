import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search, Timer as TimerIcon, Hourglass, Pin, Calculator as CalculatorIcon, List,
  StickyNote, FlaskConical, LineChart, BookOpen, FunctionSquare, Scale,
  Globe, Terminal, MousePointerClick, Coins, Keyboard, Sparkles, Code2, Film,
  Scissors, Palette, LayoutGrid, Settings as SettingsIcon, type LucideIcon
} from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { TOOLS_REGISTRY } from '../config/toolsRegistry';
import { t, type Lang } from '../i18n/texts';
import type { PluginManifest } from '../types/global';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  plugins: PluginManifest[];
  onSelectTool: (toolId: string) => void;
  takeScreenshot: () => void;
  openPaint: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  Icon: LucideIcon;
  action: () => void;
}

const TOOL_ICONS: Record<string, LucideIcon> = {
  stopwatch: TimerIcon,
  minitimer: Hourglass,
  reminders: Pin,
  calc: CalculatorIcon,
  tasks: List,
  notes: StickyNote,
  periodicTable: FlaskConical,
  desmos: LineChart,
  formulas: BookOpen,
  integrals: FunctionSquare,
  converter: Scale,
  worldClock: Globe,
  devTools: Terminal,
  autoclicker: MousePointerClick,
  numismatics: Coins,
  humanTyper: Keyboard,
  superHumanizer: Sparkles,
  creatorStudio: Code2,
  videoToGif: Film,
  screenshot: Scissors,
  paint: Palette,
  library: LayoutGrid,
  settings: SettingsIcon,
};

/**
 * Quick-launch command palette modal (Ctrl+K / Cmd+K) for jumping to any active tool or plugin.
 */
const CommandPaletteInner: React.FC<Omit<CommandPaletteProps, 'isOpen'>> = ({
  onClose,
  plugins,
  onSelectTool,
  takeScreenshot,
  openPaint,
}) => {
  const { language, activeTools, extendedMode } = useSettings();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const lang = language as Lang;
    const result: PaletteItem[] = [];

    for (const tool of TOOLS_REGISTRY) {
      if (tool.id === 'image-editor' || tool.id === 'wallpaper') continue;
      if (tool.id === 'numismatics' && !extendedMode) continue;
      const isAlwaysAvailable = tool.id === 'library' || tool.id === 'settings';
      const isActive = isAlwaysAvailable || Boolean(activeTools[tool.id as keyof typeof activeTools]);
      if (!isActive) continue;

      const translated = t(lang, tool.nameKey as Parameters<typeof t>[1]);
      const label = translated && translated !== tool.nameKey ? translated : tool.defaultName;
      const Icon = TOOL_ICONS[tool.id] || LayoutGrid;

      let action: () => void;
      if (tool.id === 'screenshot') {
        action = takeScreenshot;
      } else if (tool.id === 'paint') {
        action = openPaint;
      } else {
        action = () => onSelectTool(tool.id);
      }

      result.push({ id: tool.id, label, Icon, action });
    }

    for (const plugin of plugins) {
      const pluginToolId = `plugin-${plugin.id}`;
      result.push({
        id: pluginToolId,
        label: plugin.name,
        Icon: LayoutGrid,
        action: () => onSelectTool(pluginToolId),
      });
    }

    return result;
  }, [language, activeTools, extendedMode, plugins, onSelectTool, takeScreenshot, openPaint]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      item => item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
    );
  }, [items, query]);

  const safeSelectedIndex = filteredItems.length > 0 ? Math.min(selectedIndex, filteredItems.length - 1) : 0;

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  useEffect(() => {
    if (!listRef.current) return;
    const selectedEl = listRef.current.children[safeSelectedIndex] as HTMLElement | undefined;
    if (selectedEl && typeof selectedEl.scrollIntoView === 'function') {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }
  }, [safeSelectedIndex]);

  const executeItem = (item: PaletteItem) => {
    item.action();
    onClose();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filteredItems.length > 0) {
          setSelectedIndex(prev => (Math.min(prev, filteredItems.length - 1) + 1) % filteredItems.length);
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filteredItems.length > 0) {
          setSelectedIndex(prev => (Math.min(prev, filteredItems.length - 1) - 1 + filteredItems.length) % filteredItems.length);
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const target = filteredItems[safeSelectedIndex];
        if (target) {
          target.action();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [filteredItems, safeSelectedIndex, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t(language as Lang, 'cmdPaletteHint')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '14vh',
      }}
    >
      <div
        style={{
          width: 'min(460px, 90vw)',
          background: 'var(--bg-card)',
          border: '1px solid var(--glass-border)',
          borderRadius: '12px',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.35)',
          overflow: 'hidden',
          color: 'var(--text-main)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 14px',
            background: 'var(--bg-main)',
            borderBottom: '1px solid var(--glass-border)',
          }}
        >
          <Search size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder={t(language as Lang, 'cmdPalettePlaceholder')}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-main)',
              fontSize: '0.95rem',
            }}
          />
        </div>

        <div
          ref={listRef}
          role="listbox"
          className="custom-scrollbar"
          style={{
            maxHeight: '320px',
            overflowY: 'auto',
            padding: '6px',
          }}
        >
          {filteredItems.length === 0 ? (
            <div
              style={{
                padding: '20px 12px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: '0.9rem',
              }}
            >
              {t(language as Lang, 'cmdPaletteEmpty')}
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === safeSelectedIndex;
              const ItemIcon = item.Icon;
              return (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    background: isSelected ? 'var(--accent)' : 'transparent',
                    color: isSelected ? 'var(--on-accent, #000)' : 'var(--text-main)',
                    fontWeight: isSelected ? 600 : 400,
                    fontSize: '0.9rem',
                    transition: 'background 0.12s ease',
                  }}
                >
                  <ItemIcon size={16} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.label}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, ...rest }) => {
  if (!isOpen) return null;
  return <CommandPaletteInner {...rest} />;
};

export default CommandPalette;
