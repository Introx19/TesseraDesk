import InfoButton from './InfoButton';
import { useState, useEffect, useRef } from 'react';
import { Calendar, GripVertical, Pencil, Search, Star, Trash2 } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { t, type Lang } from '../i18n/texts';
import { useModal } from '../contexts/ModalContext';
import { loadJSON, saveJSON, subscribeKey } from '../utils/storage';
import DatePicker from './ui/DatePicker';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: number;
  text: string;
  completed: boolean;
  isFavorite?: boolean;
  priority?: TaskPriority;
  dueDate?: string;
}

const TASKS_KEY = 'tesseradesk-tasks';

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  high: 'var(--status-danger)',
  medium: 'var(--accent)',
  low: 'var(--text-muted)',
};

function getTodayString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isOverdue(task: Task): boolean {
  if (task.completed || !task.dueDate) return false;
  return task.dueDate < getTodayString();
}

function isTask(val: unknown): val is Task {
  if (typeof val !== 'object' || val === null || Array.isArray(val)) {
    return false;
  }
  const item = val as Record<string, unknown>;
  const validPriority =
    item.priority === undefined ||
    item.priority === 'low' ||
    item.priority === 'medium' ||
    item.priority === 'high';
  const validDueDate = item.dueDate === undefined || typeof item.dueDate === 'string';

  return (
    typeof item.id === 'number' &&
    Number.isFinite(item.id) &&
    typeof item.text === 'string' &&
    typeof item.completed === 'boolean' &&
    (item.isFavorite === undefined || typeof item.isFavorite === 'boolean') &&
    validPriority &&
    validDueDate
  );
}

function loadTasksFromStorage(): Task[] {
  const raw = loadJSON<unknown>(TASKS_KEY, [], Array.isArray);
  return Array.isArray(raw) ? raw.filter(isTask) : [];
}

type FilterType = 'all' | 'active' | 'done';

export default function Tasks() {
  const { language } = useSettings();
  const modal = useModal();
  const [tasks, setTasks] = useState<Task[]>(loadTasksFromStorage);
  const [inputText, setInputText] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingPriority, setEditingPriority] = useState<TaskPriority>('medium');
  const [editingDueDate, setEditingDueDate] = useState('');
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const tasksRef = useRef<Task[]>(tasks);
  const cancelEditRef = useRef(false);
  const draggedIdRef = useRef<number | null>(null);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    return subscribeKey(TASKS_KEY, () => {
      const latest = loadTasksFromStorage();
      tasksRef.current = latest;
      setTasks(latest);
      setEditingId((prevId) => (prevId !== null && !latest.some((item) => item.id === prevId) ? null : prevId));
    });
  }, []);

  const commitTasks = (updater: (prev: Task[]) => Task[]) => {
    const fresh = loadTasksFromStorage();
    const next = updater(fresh);
    tasksRef.current = next;
    setTasks(next);
    saveJSON(TASKS_KEY, next);
  };

  const addTask = () => {
    const trimmed = inputText.trim();
    if (trimmed) {
      commitTasks((prev) => {
        const nextId = Math.max(Date.now(), prev.reduce((max, item) => Math.max(max, item.id + 1), 0));
        const newTask: Task = {
          id: nextId,
          text: trimmed,
          completed: false,
          priority,
          ...(dueDate ? { dueDate } : {}),
        };
        return [newTask, ...prev];
      });
      setInputText('');
      setDueDate('');
      setPriority('medium');
    }
  };

  const toggleTask = (id: number) => {
    commitTasks((prev) => prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item)));
  };

  const toggleFavorite = (id: number) => {
    commitTasks((prev) => prev.map((item) => (item.id === id ? { ...item, isFavorite: !item.isFavorite } : item)));
  };

  const startEditing = (task: Task) => {
    cancelEditRef.current = false;
    setEditingId(task.id);
    setEditingText(task.text);
    setEditingPriority(task.priority ?? 'medium');
    setEditingDueDate(task.dueDate ?? '');
  };

  const cancelEdit = () => {
    cancelEditRef.current = true;
    setEditingId(null);
    setEditingText('');
    setEditingPriority('medium');
    setEditingDueDate('');
  };

  const saveEdit = () => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    if (editingId === null) return;
    const targetId = editingId;
    const trimmed = editingText.trim();
    const nextPriority = editingPriority;
    const nextDueDate = editingDueDate;
    setEditingId(null);
    setEditingText('');
    setEditingPriority('medium');
    setEditingDueDate('');
    if (trimmed) {
      commitTasks((prev) =>
        prev.map((item) =>
          item.id === targetId
            ? { ...item, text: trimmed, priority: nextPriority, dueDate: nextDueDate || undefined }
            : item
        )
      );
    }
  };

  const removeTask = (id: number) => {
    if (editingId === id) {
      cancelEdit();
    }
    commitTasks((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = async () => {
    if (await modal.confirm(t(language as Lang, 'clearTasksConfirm'))) {
      cancelEdit();
      commitTasks(() => []);
    }
  };

  const clearCompleted = () => {
    if (editingId !== null) {
      const editingTask = tasksRef.current.find((t) => t.id === editingId);
      if (editingTask && editingTask.completed) {
        cancelEdit();
      }
    }
    commitTasks((prev) => prev.filter((item) => !item.completed));
  };

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, id: number) => {
    draggedIdRef.current = id;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', String(id));
      } catch {
        // Fallback for environments where setData is restricted
      }
    }
  };

  const handleDragOver = (e: React.DragEvent, id: number) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    if (dragOverId !== id) {
      setDragOverId(id);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    setDragOverId(null);
    let sourceId = draggedIdRef.current;
    if (sourceId === null && e.dataTransfer) {
      const raw = e.dataTransfer.getData('text/plain');
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) sourceId = parsed;
      }
    }
    if (sourceId !== null && sourceId !== targetId) {
      const dragSource = sourceId;
      commitTasks((prev) => {
        const fromIndex = prev.findIndex((t) => t.id === dragSource);
        const toIndex = prev.findIndex((t) => t.id === targetId);
        if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        const target = prev[toIndex];
        const updatedMoved =
          Boolean(moved.isFavorite) !== Boolean(target.isFavorite)
            ? { ...moved, isFavorite: Boolean(target.isFavorite) }
            : moved;
        next.splice(toIndex, 0, updatedMoved);
        return next;
      });
    }
    draggedIdRef.current = null;
  };

  const handleDragEnd = () => {
    draggedIdRef.current = null;
    setDragOverId(null);
  };

  // Filter & Search
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredTasks = tasks.filter((task) => {
    if (filter === 'active' && task.completed) return false;
    if (filter === 'done' && !task.completed) return false;
    if (normalizedQuery && !task.text.toLowerCase().includes(normalizedQuery)) return false;
    return true;
  });

  const sortedTasks = [...filteredTasks].sort((a, b) => {
    if (Boolean(a.isFavorite) === Boolean(b.isFavorite)) return 0;
    return a.isFavorite ? -1 : 1;
  });

  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <h2>{t(language as Lang, 'tasks')}</h2>
          <InfoButton text={t(language as Lang, 'tasksInfo')} />
        </div>
        {tasks.length > 0 && (
          <button
            className="win-btn"
            onClick={clearAll}
            title={t(language as Lang, 'clearAll')}
            aria-label={t(language as Lang, 'clearAll')}
            style={{ padding: '6px' }}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>

      {/* Search Input */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', marginTop: '12px', marginBottom: '10px' }}>
        <Search
          size={14}
          style={{
            position: 'absolute',
            left: '10px',
            color: 'var(--text-muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t(language as Lang, 'tasksSearchPlaceholder')}
          aria-label={t(language as Lang, 'tasksSearchPlaceholder')}
          style={{
            width: '100%',
            padding: '8px 10px 8px 32px',
            borderRadius: '8px',
            border: '1px solid var(--glass-border)',
            background: 'var(--bg-card)',
            color: 'var(--text-main)',
            fontSize: '13px',
            outline: 'none',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            className="win-btn close"
            onClick={() => setSearchQuery('')}
            title={t(language as Lang, 'clear')}
            aria-label={t(language as Lang, 'clear')}
            style={{
              position: 'absolute',
              right: '6px',
              padding: '2px 6px',
              fontSize: '11px',
            }}
          >
            ✕
          </button>
        )}
      </div>

      {/* Creation Inputs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              addTask();
            }
          }}
          placeholder={t(language as Lang, 'newTaskPlaceholder')}
          style={{
            flex: 1,
            padding: '10px 15px',
            borderRadius: '8px',
            border: '1px solid var(--glass-border)',
            background: 'var(--bg-card)',
            color: 'var(--text-main)',
            outline: 'none',
          }}
        />
        <button className="btn btn-primary" onClick={addTask}>
          {t(language as Lang, 'add')}
        </button>
      </div>

      {/* Priority and Due Date Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '14px',
          fontSize: '12px',
          color: 'var(--text-secondary)',
          flexWrap: 'wrap',
        }}
      >
        {/* Priority Selector */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <span
            data-testid="priority-selector-dot"
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: PRIORITY_COLORS[priority],
              display: 'inline-block',
              flexShrink: 0,
            }}
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label="Priority"
            style={{
              padding: '4px 8px',
              borderRadius: '6px',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-card)',
              color: 'var(--text-main)',
              fontSize: '12px',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="low">{t(language as Lang, 'tasksPriorityLow')}</option>
            <option value="medium">{t(language as Lang, 'tasksPriorityMed')}</option>
            <option value="high">{t(language as Lang, 'tasksPriorityHigh')}</option>
          </select>
        </div>

        {/* Optional Due Date Input */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <span>{t(language as Lang, 'tasksDueLabel')}:</span>
          <DatePicker
            mode="date"
            value={dueDate}
            onChange={setDueDate}
            compact
            ariaLabel={t(language as Lang, 'tasksDueLabel')}
          />
        </div>
      </div>

      {/* Filter Bar & Clear Completed */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div
          role="group"
          aria-label="Filter tasks"
          style={{
            display: 'inline-flex',
            gap: '4px',
            background: 'rgba(0,0,0,0.15)',
            padding: '2px',
            borderRadius: '6px',
            flexWrap: 'wrap',
          }}
        >
          {(['all', 'active', 'done'] as const).map((filterKey) => {
            const textKey =
              filterKey === 'all'
                ? 'tasksFilterAll'
                : filterKey === 'active'
                ? 'tasksFilterActive'
                : 'tasksFilterDone';
            const isActive = filter === filterKey;
            return (
              <button
                key={filterKey}
                type="button"
                onClick={() => setFilter(filterKey)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '4px',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: isActive ? 600 : 400,
                  background: isActive ? 'var(--accent)' : 'transparent',
                  color: isActive ? 'var(--on-accent)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {t(language as Lang, textKey)}
              </button>
            );
          })}
        </div>

        {tasks.some((t) => t.completed) && (
          <button
            type="button"
            onClick={clearCompleted}
            title={t(language as Lang, 'tasksClearDone')}
            aria-label={t(language as Lang, 'tasksClearDone')}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--glass-border)',
              background: 'transparent',
              color: 'var(--text-muted)',
              fontSize: '12px',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            {t(language as Lang, 'tasksClearDone')}
          </button>
        )}
      </div>

      {/* Task List */}
      <div style={{ flex: 1, overflowY: 'auto', paddingRight: '5px' }}>
        {sortedTasks.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '20px' }}>
            {t(language as Lang, 'noTasks')}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sortedTasks.map((task) => {
              const overdue = isOverdue(task);
              const taskPriority = task.priority ?? 'medium';
              const priorityLabelKey =
                taskPriority === 'high'
                  ? 'tasksPriorityHigh'
                  : taskPriority === 'low'
                  ? 'tasksPriorityLow'
                  : 'tasksPriorityMed';

              return (
                <div
                  key={task.id}
                  data-testid={`task-item-${task.id}`}
                  draggable={editingId !== task.id}
                  onDragStart={(e) => handleDragStart(e, task.id)}
                  onDragOver={(e) => handleDragOver(e, task.id)}
                  onDrop={(e) => handleDrop(e, task.id)}
                  onDragEnd={handleDragEnd}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    background: 'var(--bg-card)',
                    padding: '12px 15px',
                    borderRadius: '8px',
                    opacity: task.completed ? 0.6 : 1,
                    transition: 'all 0.2s',
                    border:
                      dragOverId === task.id
                        ? '1px dashed var(--accent)'
                        : task.isFavorite
                        ? '1px solid var(--accent)'
                        : '1px solid transparent',
                    cursor: editingId === task.id ? 'default' : 'grab',
                  }}
                >
                  <GripVertical
                    size={14}
                    style={{ color: 'var(--text-muted)', opacity: 0.6, flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => toggleTask(task.id)}
                    style={{ cursor: 'pointer', width: '18px', height: '18px', accentColor: 'var(--accent)', outline: 'none', flexShrink: 0 }}
                  />

                  {/* Priority Dot */}
                  <span
                    data-testid={`task-priority-${task.id}`}
                    data-priority={taskPriority}
                    title={t(language as Lang, priorityLabelKey)}
                    aria-label={t(language as Lang, priorityLabelKey)}
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: PRIORITY_COLORS[taskPriority],
                      flexShrink: 0,
                    }}
                  />

                  {editingId === task.id ? (
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, flexWrap: 'wrap' }}
                      onBlur={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          saveEdit();
                        }
                      }}
                    >
                      <input
                        type="text"
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            saveEdit();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelEdit();
                          }
                        }}
                        autoFocus
                        aria-label={t(language as Lang, 'editTask')}
                        style={{
                          flex: 1,
                          minWidth: '120px',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid var(--accent)',
                          background: 'var(--bg-main)',
                          color: 'var(--text-main)',
                          outline: 'none',
                          font: 'inherit',
                        }}
                      />
                      <select
                        value={editingPriority}
                        onChange={(e) => setEditingPriority(e.target.value as TaskPriority)}
                        aria-label="Edit priority"
                        style={{
                          padding: '4px 6px',
                          borderRadius: '6px',
                          border: '1px solid var(--glass-border)',
                          background: 'var(--bg-card)',
                          color: 'var(--text-main)',
                          fontSize: '12px',
                          outline: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <option value="low">{t(language as Lang, 'tasksPriorityLow')}</option>
                        <option value="medium">{t(language as Lang, 'tasksPriorityMed')}</option>
                        <option value="high">{t(language as Lang, 'tasksPriorityHigh')}</option>
                      </select>
                      <DatePicker
                        mode="date"
                        value={editingDueDate}
                        onChange={setEditingDueDate}
                        compact
                        ariaLabel={t(language as Lang, 'tasksDueLabel')}
                      />
                    </div>
                  ) : (
                    <span
                      onDoubleClick={() => startEditing(task)}
                      style={{
                        flex: 1,
                        textDecoration: task.completed ? 'line-through' : 'none',
                        wordBreak: 'break-word',
                        color: task.isFavorite ? 'var(--accent)' : 'inherit',
                        cursor: 'text',
                      }}
                    >
                      {task.text}
                    </span>
                  )}

                  {/* Due Date Badge */}
                  {editingId !== task.id && task.dueDate && (
                    <span
                      data-testid={`task-due-${task.id}`}
                      data-overdue={overdue ? 'true' : 'false'}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '11px',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: overdue ? 'var(--status-danger-bg)' : 'var(--hover-bg)',
                        color: overdue ? 'var(--status-danger)' : 'var(--text-muted)',
                        border: overdue ? '1px solid var(--status-danger)' : '1px solid var(--glass-border)',
                        fontWeight: overdue ? 600 : 400,
                        flexShrink: 0,
                      }}
                    >
                      <Calendar size={11} />
                      {task.dueDate}
                    </span>
                  )}

                  {editingId !== task.id && (
                    <button
                      className="win-btn"
                      onClick={() => startEditing(task)}
                      style={{ color: 'var(--text-muted)' }}
                      title={t(language as Lang, 'editTask')}
                      aria-label={t(language as Lang, 'editTask')}
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                  <button
                    className="win-btn"
                    onClick={() => toggleFavorite(task.id)}
                    style={{ color: task.isFavorite ? 'var(--accent)' : 'var(--text-muted)' }}
                    title={t(language as Lang, 'favorite')}
                    aria-label={t(language as Lang, 'favorite')}
                  >
                    <Star size={16} fill={task.isFavorite ? 'var(--accent)' : 'none'} />
                  </button>
                  <button
                    className="win-btn close"
                    onClick={() => removeTask(task.id)}
                    title={t(language as Lang, 'remove')}
                    aria-label={t(language as Lang, 'remove')}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
