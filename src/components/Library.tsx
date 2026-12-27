import React, { useState, useEffect } from 'react';
import { useSettings, type LibraryFolder } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import {
  Code, Film, Timer as TimerIcon, Hourglass, Pin, Calculator as CalculatorIcon, List,
  StickyNote, FlaskConical, LineChart, BookOpen, FunctionSquare, Scale,
  Globe, Terminal, MousePointerClick, Coins, LayoutGrid, Palette, Scissors, Keyboard, Sparkles, RefreshCcw, FolderPlus, X, Edit2, Trash2, Search,
  type LucideIcon
} from 'lucide-react';
import { useWindowSize } from '../hooks/useWindowSize';
import { TOOLS_REGISTRY } from '../config/toolsRegistry';
import { pluginFileUrl } from '../utils/pluginUrl';
import type { PluginManifest } from '../types/global';

interface LibraryProps {
  onOpenTool: (toolId: string) => void;
  openPaint: () => void;
  takeScreenshot: () => void;
  plugins?: PluginManifest[];
}

interface LibraryToolItem {
  id: string;
  icon: LucideIcon;
  iconUrl?: string;
  name: string;
  customAction?: () => void;
  isPlugin?: boolean;
}

type TranslationKey = Parameters<typeof t>[1];
type FilterMode = 'all' | 'pinned' | 'plugins';

const generateFolderId = () => `folder_${Date.now()}`;

const ICONS: Record<string, LucideIcon> = {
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
  creatorStudio: Code,
  videoToGif: Film,
  screenshot: Scissors,
  paint: Palette,
};

const TOOL_NAME_KEYS: Partial<Record<string, TranslationKey>> = {
  stopwatch: 'stopwatch',
  minitimer: 'minitimer',
  reminders: 'reminders',
  calc: 'calc',
  tasks: 'tasks',
  notes: 'notes',
  periodicTable: 'periodicTable',
  desmos: 'desmos',
  formulas: 'formulas',
  integrals: 'integrals',
  converter: 'converter',
  worldClock: 'dlc_worldClock_name',
  devTools: 'dlc_devTools_name',
  autoclicker: 'autoclicker',
  numismatics: 'numismatics_title',
  humanTyper: 'htTitle',
  superHumanizer: 'shTitle',
  creatorStudio: 'creatorStudio',
  videoToGif: 'dlc_videoToGif_name',
  screenshot: 'screenshot',
  paint: 'paint',
};

function reorderIds(list: string[], draggedId: string, targetId: string): string[] {
  if (draggedId === targetId) return list;
  const fromIdx = list.indexOf(draggedId);
  const toIdx = list.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return list;
  const next = [...list];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export default function Library({ onOpenTool, openPaint, takeScreenshot, plugins = [] }: LibraryProps) {
  const { language, activeTools, extendedMode, pinnedTools, pinnedOrder, updateSettings, libraryFolders, libraryOrder } = useSettings();
  const lang = language as Lang;
  const { isSm } = useWindowSize();

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  useEffect(() => {
    if (!activeFolderId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingFolderId) {
          setEditingFolderId(null);
          return;
        }
        setActiveFolderId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFolderId, editingFolderId]);

  const allTools: LibraryToolItem[] = TOOLS_REGISTRY
    .filter(tool => !['library', 'settings', 'image-editor', 'wallpaper'].includes(tool.id))
    .map(tool => {
      const nameKey = TOOL_NAME_KEYS[tool.id];
      return {
        id: tool.id,
        icon: ICONS[tool.id] || LayoutGrid,
        name: nameKey
          ? (t(lang, nameKey) || tool.defaultName)
          : tool.defaultName,
        customAction: tool.id === 'paint' ? openPaint : tool.id === 'screenshot' ? takeScreenshot : undefined
      };
    });

  const isToolActive = (id: string): boolean => {
    if (id === 'wallpaper') return false;
    if (id === 'numismatics' && !extendedMode) return false;
    return Object.prototype.hasOwnProperty.call(activeTools, id) &&
      activeTools[id as keyof typeof activeTools];
  };

  const coreTools = allTools.filter(tool => isToolActive(tool.id));

  const pluginTools: LibraryToolItem[] = plugins.map(p => {
    let IconComp: LucideIcon = LayoutGrid;
    if (p.icon === 'Box') IconComp = LayoutGrid;
    const hasImageIcon = Boolean(p.icon && p.absolutePath && /\.(png|jpe?g|svg|webp|gif|ico)$/i.test(p.icon));
    const iconUrl = hasImageIcon && p.absolutePath && p.icon ? pluginFileUrl(p.absolutePath, p.icon) : undefined;
    return {
      id: `plugin-${p.id}`,
      icon: IconComp,
      iconUrl,
      name: p.name || t(lang, 'libUnknownPlugin'),
      isPlugin: true
    };
  });

  const availableTools = [...coreTools, ...pluginTools];
  const folders = libraryFolders || [];
  const toolsInFolders = new Set(folders.flatMap(f => f.tools));
  const looseTools = availableTools.filter(tItem => !toolsInFolders.has(tItem.id));

  const savedOrder = libraryOrder || [];
  const defaultRootIds = [...folders.map(f => f.id), ...looseTools.map(tItem => tItem.id)];
  const orderedRootIds = [
    ...savedOrder.filter(id => defaultRootIds.includes(id)),
    ...defaultRootIds.filter(id => !savedOrder.includes(id)),
  ];

  const effectiveFilterMode: FilterMode = filterMode === 'plugins' && pluginTools.length === 0 ? 'all' : filterMode;
  const q = searchQuery.trim().toLowerCase();
  const isFiltering = q.length > 0 || effectiveFilterMode !== 'all';

  const matchesToolFilter = (tool: LibraryToolItem) => {
    const matchesSearch = !q || tool.name.toLowerCase().includes(q) || tool.id.toLowerCase().includes(q);
    const matchesMode =
      effectiveFilterMode === 'all' ||
      (effectiveFilterMode === 'pinned' && Boolean(pinnedTools[tool.id])) ||
      (effectiveFilterMode === 'plugins' && Boolean(tool.isPlugin));
    return matchesSearch && matchesMode;
  };

  const togglePin = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const isNowPinned = !pinnedTools[id];
    let newOrder = [...pinnedOrder];

    if (isNowPinned && !newOrder.includes(id)) {
      newOrder.push(id);
    } else if (!isNowPinned) {
      newOrder = newOrder.filter(item => item !== id);
    }

    updateSettings({
      pinnedTools: { ...pinnedTools, [id]: isNowPinned },
      pinnedOrder: newOrder
    });
  };

  const resetToCore = () => {
    updateSettings({
      pinnedTools: { stopwatch: true, minitimer: true, reminders: true, calc: true, tasks: true, notes: true, screenshot: true, paint: true },
      pinnedOrder: ['stopwatch', 'minitimer', 'reminders', 'calc', 'tasks', 'notes', 'screenshot', 'paint'],
      libraryOrder: []
    });
  };

  const createFolder = () => {
    const newFolder: LibraryFolder = {
      id: generateFolderId(),
      name: t(lang, 'libNewFolder'),
      tools: []
    };
    updateSettings({ libraryFolders: [...folders, newFolder] });
  };

  const deleteFolder = (id: string) => {
    updateSettings({
      libraryFolders: folders.filter(f => f.id !== id),
      libraryOrder: savedOrder.filter(item => item !== id),
    });
    if (activeFolderId === id) setActiveFolderId(null);
  };

  const saveFolderName = () => {
    if (!editingFolderId) return;
    const trimmed = folderNameInput.trim();
    if (!trimmed) {
      setEditingFolderId(null);
      return;
    }
    updateSettings({
      libraryFolders: folders.map(f => f.id === editingFolderId ? { ...f, name: trimmed } : f)
    });
    setEditingFolderId(null);
  };

  const onDragStartItem = (e: React.DragEvent, id: string) => {
    setDraggingId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const onDragEndItem = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const onDropOnRootItem = (e: React.DragEvent, targetId: string, isTargetFolder: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = e.dataTransfer.getData('text/plain') || draggingId;
    setDragOverId(null);
    setDraggingId(null);
    if (!sourceId || sourceId === targetId) return;

    // Dropping a tool onto a folder moves it inside that folder
    if (isTargetFolder && !sourceId.startsWith('folder_')) {
      const targetFolder = folders.find(f => f.id === targetId);
      if (targetFolder && targetFolder.tools.includes(sourceId)) return;
      const updatedFolders = folders.map(f => {
        if (f.id === targetId) return { ...f, tools: [...f.tools, sourceId] };
        return { ...f, tools: f.tools.filter(item => item !== sourceId) };
      });
      updateSettings({ libraryFolders: updatedFolders });
      return;
    }

    // Reordering items in the root grid (tool <-> tool, folder <-> folder, folder <-> tool)
    if (orderedRootIds.includes(sourceId) && orderedRootIds.includes(targetId)) {
      const nextOrder = reorderIds(orderedRootIds, sourceId, targetId);
      updateSettings({ libraryOrder: nextOrder });
    }
  };

  const onDropOnFolderTool = (e: React.DragEvent, folderId: string, targetToolId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = e.dataTransfer.getData('text/plain') || draggingId;
    setDragOverId(null);
    setDraggingId(null);
    if (!sourceId || sourceId === targetToolId || sourceId.startsWith('folder_')) return;

    const folder = folders.find(f => f.id === folderId);
    if (!folder) return;
    if (folder.tools.includes(sourceId)) {
      const nextTools = reorderIds(folder.tools, sourceId, targetToolId);
      updateSettings({
        libraryFolders: folders.map(f => f.id === folderId ? { ...f, tools: nextTools } : f)
      });
    }
  };

  const onDropToFolder = (e: React.DragEvent, targetFolderId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverId(null);
    setDraggingId(null);
    const toolId = e.dataTransfer.getData('text/plain') || draggingId;
    if (!toolId || toolId.startsWith('folder_')) return;

    const targetFolder = folders.find(f => f.id === targetFolderId);
    if (targetFolder && targetFolder.tools.includes(toolId)) return;

    const updatedFolders = folders.map(f => {
      if (f.id === targetFolderId) return { ...f, tools: [...f.tools, toolId] };
      return { ...f, tools: f.tools.filter(item => item !== toolId) };
    });
    updateSettings({ libraryFolders: updatedFolders });
  };

  const onDropToRoot = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverId(null);
    setDraggingId(null);
    const toolId = e.dataTransfer.getData('text/plain') || draggingId;
    if (!toolId || toolId.startsWith('folder_')) return;

    if (toolsInFolders.has(toolId)) {
      const updatedFolders = folders.map(f => ({ ...f, tools: f.tools.filter(item => item !== toolId) }));
      updateSettings({ libraryFolders: updatedFolders });
    }
  };

  const renderTool = (tool: LibraryToolItem, folderContextId?: string) => {
    const isPinned = pinnedTools[tool.id];
    const isDragTarget = dragOverId === tool.id && draggingId !== tool.id;
    return (
      <div
        key={tool.id}
        data-testid={`library-item-${tool.id}`}
        onClick={() => tool.customAction ? tool.customAction() : onOpenTool(tool.id)}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px',
          padding: '15px 10px', borderRadius: '16px', background: 'var(--bg-card)',
          border: isDragTarget ? '2px dashed var(--accent)' : '1px solid var(--glass-border)',
          cursor: 'pointer', transition: 'all 0.2s',
          position: 'relative', boxShadow: '0 4px 15px rgba(0,0,0,0.05)',
          opacity: draggingId === tool.id ? 0.5 : 1
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px)';
          e.currentTarget.style.boxShadow = '0 6px 20px rgba(0,0,0,0.1)';
          if (!isDragTarget) e.currentTarget.style.borderColor = 'var(--accent)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 4px 15px rgba(0,0,0,0.05)';
          if (!isDragTarget) e.currentTarget.style.borderColor = 'var(--glass-border)';
        }}
        title={t(lang, 'libToolCardHint')}
        onContextMenu={(e) => { e.preventDefault(); togglePin(e, tool.id); }}
        draggable
        onDragStart={(e) => onDragStartItem(e, tool.id)}
        onDragEnd={onDragEndItem}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOverId(tool.id); }}
        onDragLeave={() => setDragOverId(prev => (prev === tool.id ? null : prev))}
        onDrop={(e) => folderContextId ? onDropOnFolderTool(e, folderContextId, tool.id) : onDropOnRootItem(e, tool.id, false)}
      >
        {tool.isPlugin && (
          <span style={{
            position: 'absolute',
            top: '6px',
            left: '6px',
            fontSize: '0.62em',
            background: 'var(--accent)',
            color: 'var(--on-accent)',
            padding: '1px 5px',
            borderRadius: '4px',
            fontWeight: 700
          }}>
            DLC
          </span>
        )}
        <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'var(--hover-bg)', border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
          {tool.iconUrl ? (
            <img src={tool.iconUrl} alt={tool.name} style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
          ) : (
            <tool.icon size={24} />
          )}
        </div>
        <div style={{ fontSize: '0.85em', fontWeight: 500, textAlign: 'center', color: 'var(--text-main)', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {tool.name}
        </div>
        <button
          type="button"
          onClick={(e) => togglePin(e, tool.id)}
          style={{ position: 'absolute', top: '5px', right: '5px', background: isPinned ? 'var(--accent)' : 'var(--hover-bg-strong)', color: isPinned ? 'var(--on-accent)' : 'var(--text-secondary)', border: isPinned ? 'none' : '1px solid var(--glass-border)', borderRadius: '50%', width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: isPinned ? 1 : 0.9, transition: 'all 0.2s' }}
          title={isPinned ? t(lang, 'libUnpin') : t(lang, 'libPin')}
          aria-label={isPinned ? t(lang, 'libUnpin') : t(lang, 'libPin')}
        >
          <Pin size={12} />
        </button>
      </div>
    );
  };

  const renderFolder = (folder: LibraryFolder) => {
    const toolsInside = folder.tools
      .map((id: string) => availableTools.find(tItem => tItem.id === id))
      .filter((item): item is LibraryToolItem => Boolean(item));
    const miniTools = toolsInside.slice(0, 4);
    const isDragTarget = dragOverId === folder.id && draggingId !== folder.id;

    return (
      <div
        key={folder.id}
        data-testid={`library-item-${folder.id}`}
        onClick={() => setActiveFolderId(folder.id)}
        draggable
        onDragStart={(e) => onDragStartItem(e, folder.id)}
        onDragEnd={onDragEndItem}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setDragOverId(folder.id); }}
        onDragLeave={() => setDragOverId(prev => (prev === folder.id ? null : prev))}
        onDrop={(e) => onDropOnRootItem(e, folder.id, true)}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px',
          padding: '15px 10px', borderRadius: '16px', background: 'var(--bg-card)',
          border: isDragTarget ? '2px dashed var(--accent)' : '1px solid var(--glass-border)',
          cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 4px 15px rgba(0,0,0,0.05)',
          opacity: draggingId === folder.id ? 0.5 : 1
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px)';
          e.currentTarget.style.boxShadow = '0 6px 20px rgba(0,0,0,0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 4px 15px rgba(0,0,0,0.05)';
        }}
      >
        <div style={{
          width: '48px', height: '48px', borderRadius: '12px', background: 'var(--hover-bg)',
          border: '1px solid var(--glass-border)', display: 'grid',
          gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: '2px', padding: '4px'
        }}>
          {miniTools.map((tool, i) => (
            <div key={i} style={{ color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {tool.iconUrl ? (
                <img src={tool.iconUrl} alt={tool.name} style={{ width: '14px', height: '14px', objectFit: 'contain' }} />
              ) : (
                <tool.icon size={14} />
              )}
            </div>
          ))}
        </div>
        <div style={{ fontSize: '0.85em', fontWeight: 500, color: 'var(--text-main)', width: '100%', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {folder.name}
        </div>
      </div>
    );
  };

  const visibleRootItems = isFiltering
    ? availableTools.filter(matchesToolFilter).map(tItem => renderTool(tItem))
    : orderedRootIds
        .map(id => {
          const folder = folders.find(f => f.id === id);
          if (folder) return renderFolder(folder);
          const tool = looseTools.find(tItem => tItem.id === id);
          if (tool) return renderTool(tool);
          return null;
        })
        .filter(Boolean);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: 'transparent', color: 'var(--text-main)' }}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: isSm ? '12px 16px 0' : '15px 25px 0'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          {!isSm && (
            <h2 style={{ fontSize: '18px', fontWeight: '600', display: 'flex', alignItems: 'center', margin: 0 }}>
              <LayoutGrid size={16} style={{ marginRight: '8px', color: 'var(--accent)' }} />
              {t(lang, 'libTitle')}
            </h2>
          )}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={createFolder}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'var(--accent)', border: 'none', borderRadius: '8px', color: 'var(--on-accent)', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
            >
              <FolderPlus size={14} />
              {t(lang, 'libNewFolder')}
            </button>
            <button
              type="button"
              onClick={resetToCore}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'var(--bg-card)', border: '1px solid var(--glass-border)', boxShadow: '0 1px 2px rgba(0,0,0,0.06)', borderRadius: '8px', color: 'var(--text-main)', cursor: 'pointer', fontSize: '12px' }}
            >
              <RefreshCcw size={14} />
              {t(lang, 'reset')}
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 180px', minWidth: '150px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="task-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'libSearchPlaceholder')}
              aria-label={t(lang, 'libSearchPlaceholder')}
              style={{
                width: '100%',
                paddingLeft: '30px',
                paddingRight: searchQuery ? '28px' : '10px',
                paddingTop: '6px',
                paddingBottom: '6px',
                fontSize: '0.85em',
                background: 'var(--bg-card)',
                color: 'var(--text-main)',
                border: '1px solid var(--glass-border)',
                borderRadius: '8px'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                style={{ position: 'absolute', right: '7px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', padding: '2px' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {([
              { id: 'all' as const, label: t(lang, 'libFilterAll') },
              { id: 'pinned' as const, label: t(lang, 'libFilterPinned') },
              ...(pluginTools.length > 0 ? [{ id: 'plugins' as const, label: t(lang, 'libFilterPlugins') }] : []),
            ]).map((tab) => {
              const active = effectiveFilterMode === tab.id;
              return (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setFilterMode(tab.id)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: active ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                    background: active ? 'var(--accent)' : 'var(--bg-card)',
                    color: active ? 'var(--on-accent)' : 'var(--text-muted)',
                    fontSize: '0.78em',
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className="custom-scrollbar"
        style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '20px', alignContent: 'start' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDropToRoot}
      >
        {visibleRootItems.length > 0 ? (
          visibleRootItems
        ) : (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '30px 0' }}>
            {t(lang, 'libNoMatches')}
          </div>
        )}
      </div>

      {activeFolderId && (() => {
        const folder = folders.find(f => f.id === activeFolderId);
        if (!folder) return null;
        const toolsInside = folder.tools
          .map(id => availableTools.find(tItem => tItem.id === id))
          .filter((item): item is LibraryToolItem => Boolean(item));

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={folder.name}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
            onClick={() => setActiveFolderId(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDropToRoot}
          >
            <div onClick={e => e.stopPropagation()} style={{ width: '90%', maxWidth: '500px', background: 'var(--bg-main)', borderRadius: '24px', padding: '30px', border: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                {editingFolderId === folder.id ? (
                  <input
                    autoFocus
                    value={folderNameInput}
                    onChange={e => setFolderNameInput(e.target.value)}
                    onBlur={saveFolderName}
                    onKeyDown={e => {
                      if (e.key === 'Enter') saveFolderName();
                      else if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingFolderId(null);
                      }
                    }}
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--accent)', color: 'var(--text-main)', padding: '5px 10px', borderRadius: '8px', outline: 'none', fontSize: '18px', fontWeight: 'bold' }}
                  />
                ) : (
                  <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px', fontSize: '20px' }}>
                    {folder.name}
                    <button type="button" onClick={() => { setEditingFolderId(folder.id); setFolderNameInput(folder.name); }} className="win-btn" title={t(lang, 'libRename')} aria-label={t(lang, 'libRename')}><Edit2 size={14} /></button>
                  </h2>
                )}
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button type="button" className="win-btn" onClick={() => deleteFolder(folder.id)} title={t(lang, 'libDeleteFolder')} aria-label={t(lang, 'libDeleteFolder')}><Trash2 size={16} /></button>
                  <button type="button" className="win-btn" onClick={() => setActiveFolderId(null)} title={t(lang, 'close')} aria-label={t(lang, 'close')}><X size={20} /></button>
                </div>
              </div>

              <div
                className="custom-scrollbar"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '15px', maxHeight: '50vh', overflowY: 'auto', padding: '10px' }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDropToFolder(e, folder.id)}
              >
                {toolsInside.length === 0 && <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0' }}>{t(lang, 'libFolderEmpty')}</div>}
                {toolsInside.map(tool => renderTool(tool, folder.id))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
