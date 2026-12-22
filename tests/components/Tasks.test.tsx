// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import Tasks from '../../src/components/Tasks';

// Mock contexts
vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({ language: 'en' }),
}));

const confirmMock = vi.fn();
vi.mock('../../src/contexts/ModalContext', () => ({
  useModal: () => ({ confirm: confirmMock }),
}));

// Mock i18n
vi.mock('../../src/i18n/texts', () => ({
  t: (_lang: string, key: string) => `t_${key}`,
}));

const TASKS_KEY = 'tesseradesk-tasks';

describe('Tasks Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders empty state initially', () => {
    render(<Tasks />);
    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
  });

  it('adds a new task when typing and clicking add', () => {
    render(<Tasks />);
    const input = screen.getByPlaceholderText('t_newTaskPlaceholder');
    const addButton = screen.getByText('t_add');

    fireEvent.change(input, { target: { value: 'Buy groceries' } });
    fireEvent.click(addButton);

    expect(screen.getByText('Buy groceries')).toBeInTheDocument();
    expect((input as HTMLInputElement).value).toBe('');

    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved.length).toBe(1);
    expect(saved[0].text).toBe('Buy groceries');
  });

  it('adds a new task when pressing Enter', () => {
    render(<Tasks />);
    const input = screen.getByPlaceholderText('t_newTaskPlaceholder');

    fireEvent.change(input, { target: { value: 'Finish project' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', charCode: 13 });

    expect(screen.getByText('Finish project')).toBeInTheDocument();
  });

  it('does not add a task when pressing Enter during IME composition', () => {
    render(<Tasks />);
    const input = screen.getByPlaceholderText('t_newTaskPlaceholder');

    fireEvent.change(input, { target: { value: '日本語タスク' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });

    expect(screen.queryByText('日本語タスク')).not.toBeInTheDocument();
    expect((input as HTMLInputElement).value).toBe('日本語タスク');
    expect(localStorage.getItem(TASKS_KEY)).toBeNull();
  });

  it('loads tasks from localStorage on mount', () => {
    const mockData = [
      { id: 1, text: 'Stored Task 1', completed: false },
      { id: 2, text: 'Stored Task 2', completed: true },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockData));

    render(<Tasks />);

    expect(screen.getByText('Stored Task 1')).toBeInTheDocument();
    expect(screen.getByText('Stored Task 2')).toBeInTheDocument();
  });

  it('preserves pre-existing tasks in localStorage inside React.StrictMode', () => {
    const mockData = [
      { id: 101, text: 'StrictMode Task A', completed: false },
      { id: 102, text: 'StrictMode Task B', completed: true, isFavorite: true },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockData));

    render(
      <React.StrictMode>
        <Tasks />
      </React.StrictMode>
    );

    expect(screen.getByText('StrictMode Task A')).toBeInTheDocument();
    expect(screen.getByText('StrictMode Task B')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(TASKS_KEY) || '[]')).toEqual(mockData);
  });

  it('renders empty state without crashing when localStorage has corrupted JSON', () => {
    localStorage.setItem(TASKS_KEY, '{corrupted json');

    render(<Tasks />);

    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
  });

  it('discards malformed task shapes in localStorage while preserving valid tasks', () => {
    localStorage.setItem(TASKS_KEY, JSON.stringify({ id: 1, text: 'Not an array' }));
    const { unmount } = render(<Tasks />);
    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
    unmount();

    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([
        { id: 1, text: 'Valid', completed: false },
        { id: 'bad-id', text: 123, completed: 'no' },
      ])
    );
    render(<Tasks />);
    expect(screen.getByText('Valid')).toBeInTheDocument();
    expect(screen.queryByText('t_noTasks')).toBeNull();
  });

  it('updates rendered task list on cross-window StorageEvent', () => {
    render(<Tasks />);
    expect(screen.getByText('t_noTasks')).toBeInTheDocument();

    const updatedTasks = [{ id: 55, text: 'Synced from another window', completed: false }];
    localStorage.setItem(TASKS_KEY, JSON.stringify(updatedTasks));

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: TASKS_KEY }));
    });

    expect(screen.getByText('Synced from another window')).toBeInTheDocument();

    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });

    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
  });

  it('supports inline editing via edit button and saves trimmed text on Enter', () => {
    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([{ id: 1, text: 'Original task', completed: false }])
    );

    render(<Tasks />);

    fireEvent.click(screen.getByTitle('t_editTask'));

    const editInput = screen.getByDisplayValue('Original task');
    fireEvent.change(editInput, { target: { value: '  Updated task  ' } });

    // Enter during IME composition should not commit yet
    fireEvent.keyDown(editInput, { key: 'Enter', isComposing: true });
    expect((screen.getByLabelText('t_editTask') as HTMLInputElement).value).toBe('  Updated task  ');

    fireEvent.keyDown(editInput, { key: 'Enter', isComposing: false });

    expect(screen.getByText('Updated task')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Updated task')).not.toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved[0].text).toBe('Updated task');
  });

  it('supports inline editing via double-click and cancels on Escape without saving on subsequent blur', () => {
    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([{ id: 1, text: 'Keep me intact', completed: false }])
    );

    render(<Tasks />);

    fireEvent.doubleClick(screen.getByText('Keep me intact'));

    const editInput = screen.getByDisplayValue('Keep me intact');
    fireEvent.change(editInput, { target: { value: 'Should be discarded' } });
    fireEvent.keyDown(editInput, { key: 'Escape' });
    fireEvent.blur(editInput);

    expect(screen.getByText('Keep me intact')).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved[0].text).toBe('Keep me intact');
  });

  it('saves non-empty inline edit on blur and keeps original text if blank', () => {
    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([{ id: 1, text: 'Initial text', completed: false }])
    );

    render(<Tasks />);

    fireEvent.click(screen.getByTitle('t_editTask'));
    let editInput = screen.getByDisplayValue('Initial text');
    fireEvent.change(editInput, { target: { value: '   ' } });
    fireEvent.blur(editInput);

    expect(screen.getByText('Initial text')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('t_editTask'));
    editInput = screen.getByDisplayValue('Initial text');
    fireEvent.change(editInput, { target: { value: '  Saved on blur  ' } });
    fireEvent.blur(editInput);

    expect(screen.getByText('Saved on blur')).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved[0].text).toBe('Saved on blur');
  });

  it('deletes a task when clicking remove button', () => {
    const mockData = [{ id: 1, text: 'Delete me', completed: false }];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockData));

    render(<Tasks />);
    expect(screen.getByText('Delete me')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('t_remove'));

    expect(screen.queryByText('Delete me')).not.toBeInTheDocument();
    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(TASKS_KEY) || '[]')).toEqual([]);
  });

  it('toggles completion and favorite status', () => {
    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([
        { id: 1, text: 'First', completed: false },
        { id: 2, text: 'Second', completed: false },
      ])
    );

    render(<Tasks />);

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    const favButtons = screen.getAllByTitle('t_favorite');
    fireEvent.click(favButtons[1]);

    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved.find((task: { id: number }) => task.id === 1).completed).toBe(true);
    expect(saved.find((task: { id: number }) => task.id === 2).isFavorite).toBe(true);
  });

  it('clears all tasks when clearAll button is clicked and confirmed', async () => {
    const mockData = [{ id: 1, text: 'Will be cleared', completed: false }];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockData));
    confirmMock.mockResolvedValueOnce(true);

    render(<Tasks />);
    expect(screen.getByText('Will be cleared')).toBeInTheDocument();

    const clearAllBtn = screen.getByTitle('t_clearAll');
    fireEvent.click(clearAllBtn);

    await waitFor(() => {
      expect(screen.queryByText('Will be cleared')).not.toBeInTheDocument();
      expect(screen.getByText('t_noTasks')).toBeInTheDocument();
    });
    expect(JSON.parse(localStorage.getItem(TASKS_KEY) || '[]')).toEqual([]);
  });

  it('renders localized tasks info tooltip text via InfoButton', () => {
    render(<Tasks />);

    fireEvent.click(screen.getByTitle('t_infoTooltip'));
    expect(screen.getByText('t_tasksInfo')).toBeInTheDocument();
  });

  it('filters tasks by All, Active, and Completed', () => {
    const mockTasks = [
      { id: 1, text: 'Active Task', completed: false },
      { id: 2, text: 'Completed Task', completed: true },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);

    // Initially "All" is selected
    expect(screen.getByText('Active Task')).toBeInTheDocument();
    expect(screen.getByText('Completed Task')).toBeInTheDocument();

    // Filter Active
    fireEvent.click(screen.getByText('t_tasksFilterActive'));
    expect(screen.getByText('Active Task')).toBeInTheDocument();
    expect(screen.queryByText('Completed Task')).not.toBeInTheDocument();

    // Filter Completed
    fireEvent.click(screen.getByText('t_tasksFilterDone'));
    expect(screen.queryByText('Active Task')).not.toBeInTheDocument();
    expect(screen.getByText('Completed Task')).toBeInTheDocument();

    // Filter All again
    fireEvent.click(screen.getByText('t_tasksFilterAll'));
    expect(screen.getByText('Active Task')).toBeInTheDocument();
    expect(screen.getByText('Completed Task')).toBeInTheDocument();
  });

  it('clears completed tasks when clicking Clear Completed button', () => {
    const mockTasks = [
      { id: 1, text: 'Keep Active', completed: false },
      { id: 2, text: 'Done Task 1', completed: true },
      { id: 3, text: 'Done Task 2', completed: true },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);

    const clearDoneBtn = screen.getByText('t_tasksClearDone');
    expect(clearDoneBtn).toBeInTheDocument();

    fireEvent.click(clearDoneBtn);

    expect(screen.getByText('Keep Active')).toBeInTheDocument();
    expect(screen.queryByText('Done Task 1')).not.toBeInTheDocument();
    expect(screen.queryByText('Done Task 2')).not.toBeInTheDocument();
    expect(screen.queryByText('t_tasksClearDone')).not.toBeInTheDocument();

    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved).toEqual([{ id: 1, text: 'Keep Active', completed: false }]);
  });

  it('hides Clear Completed button when there are no completed tasks', () => {
    const mockTasks = [{ id: 1, text: 'Only Active', completed: false }];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);
    expect(screen.queryByText('t_tasksClearDone')).not.toBeInTheDocument();
  });

  it('filters tasks by search input and clears search', () => {
    const mockTasks = [
      { id: 1, text: 'Read book', completed: false },
      { id: 2, text: 'Buy bread', completed: false },
      { id: 3, text: 'Write notes', completed: false },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);

    const searchInput = screen.getByPlaceholderText('t_tasksSearchPlaceholder');
    fireEvent.change(searchInput, { target: { value: 'b' } });

    expect(screen.getByText('Read book')).toBeInTheDocument();
    expect(screen.getByText('Buy bread')).toBeInTheDocument();
    expect(screen.queryByText('Write notes')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'bread' } });
    expect(screen.queryByText('Read book')).not.toBeInTheDocument();
    expect(screen.getByText('Buy bread')).toBeInTheDocument();

    // Clear via clear button
    const clearSearchBtn = screen.getByTitle('t_clear');
    fireEvent.click(clearSearchBtn);

    expect(screen.getByText('Read book')).toBeInTheDocument();
    expect(screen.getByText('Buy bread')).toBeInTheDocument();
    expect(screen.getByText('Write notes')).toBeInTheDocument();
  });

  it('creates task with priority and due date, displaying badges and resetting form', () => {
    render(<Tasks />);

    const textInput = screen.getByPlaceholderText('t_newTaskPlaceholder');
    const prioritySelect = screen.getByLabelText('Priority');
    const dueDateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    const addBtn = screen.getByText('t_add');

    fireEvent.change(textInput, { target: { value: 'Important Meeting' } });
    fireEvent.change(prioritySelect, { target: { value: 'high' } });
    fireEvent.change(dueDateInput, { target: { value: '2026-12-31' } });
    fireEvent.click(addBtn);

    expect(screen.getByText('Important Meeting')).toBeInTheDocument();
    expect(screen.getByText('2026-12-31')).toBeInTheDocument();

    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved[0].text).toBe('Important Meeting');
    expect(saved[0].priority).toBe('high');
    expect(saved[0].dueDate).toBe('2026-12-31');

    // Input states should be reset
    expect((textInput as HTMLInputElement).value).toBe('');
    expect((dueDateInput as HTMLInputElement).value).toBe('');
    expect((prioritySelect as HTMLSelectElement).value).toBe('medium');
  });

  it('highlights overdue incomplete tasks with danger status', () => {
    const mockTasks = [
      { id: 1, text: 'Overdue Task', completed: false, dueDate: '2020-01-01' },
      { id: 2, text: 'Completed Overdue Task', completed: true, dueDate: '2020-01-01' },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);

    const overdueBadge = screen.getByTestId('task-due-1');
    expect(overdueBadge).toHaveAttribute('data-overdue', 'true');
    expect(overdueBadge.style.color).toBe('var(--status-danger)');

    const completedBadge = screen.getByTestId('task-due-2');
    expect(completedBadge).toHaveAttribute('data-overdue', 'false');
    expect(completedBadge.style.color).toBe('var(--text-muted)');
  });

  it('reorders tasks via drag and drop and persists to localStorage', () => {
    const mockTasks = [
      { id: 1, text: 'Alpha', completed: false },
      { id: 2, text: 'Beta', completed: false },
      { id: 3, text: 'Gamma', completed: false },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(mockTasks));

    render(<Tasks />);

    const item1 = screen.getByTestId('task-item-1');
    const item3 = screen.getByTestId('task-item-3');

    // Drag Gamma (item 3) onto Alpha (item 1)
    fireEvent.dragStart(item3);
    fireEvent.dragOver(item1);
    fireEvent.drop(item1);

    const saved = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
    expect(saved.map((t: { id: number }) => t.id)).toEqual([3, 1, 2]);

    const items = screen.getAllByTestId(/task-item-/);
    expect(items[0]).toHaveTextContent('Gamma');
    expect(items[1]).toHaveTextContent('Alpha');
    expect(items[2]).toHaveTextContent('Beta');
  });

  it('accepts optional valid priority and dueDate in localStorage, and discards invalid values', () => {
    const validData = [
      { id: 1, text: 'Task Low', completed: false, priority: 'low', dueDate: '2026-10-01' },
      { id: 2, text: 'Task Med', completed: true, priority: 'medium' },
      { id: 3, text: 'Task High', completed: false, priority: 'high' },
    ];
    localStorage.setItem(TASKS_KEY, JSON.stringify(validData));

    const { unmount } = render(<Tasks />);
    expect(screen.getByText('Task Low')).toBeInTheDocument();
    expect(screen.getByText('Task Med')).toBeInTheDocument();
    expect(screen.getByText('Task High')).toBeInTheDocument();
    unmount();

    // Invalid priority value should discard the whole corrupted list
    localStorage.setItem(
      TASKS_KEY,
      JSON.stringify([{ id: 1, text: 'Invalid', completed: false, priority: 'ultra-high' }])
    );
    render(<Tasks />);
    expect(screen.getByText('t_noTasks')).toBeInTheDocument();
  });

  it('opens DatePicker popover, navigates months, and picks a day', () => {
    render(<Tasks />);

    const trigger = screen.getByLabelText('t_tasksDueLabel');
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();

    // Click trigger to open popover
    fireEvent.click(trigger);
    expect(screen.getByTestId('datepicker-popover')).toBeInTheDocument();

    // Month navigation
    const prevBtn = screen.getByLabelText('Previous month');
    const nextBtn = screen.getByLabelText('Next month');
    fireEvent.click(nextBtn);
    fireEvent.click(prevBtn);

    // Pick day 15
    const day15Btn = document.querySelector('button[data-day="15"]') as HTMLButtonElement;
    expect(day15Btn).not.toBeNull();
    fireEvent.click(day15Btn);

    // Popover closes after selecting a day in 'date' mode
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    expect(dateInput.value).toContain('-15');
  });

  it('sets today in DatePicker when clicking Today button and clears when clicking Clear button', () => {
    render(<Tasks />);

    const trigger = screen.getByLabelText('t_tasksDueLabel');
    fireEvent.click(trigger);

    // Click Today
    const todayBtn = screen.getByText('t_dpToday');
    fireEvent.click(todayBtn);
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    const now = new Date();
    const expectedToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(dateInput.value).toBe(expectedToday);

    // Reopen and click Clear
    fireEvent.click(trigger);
    const clearBtn = screen.getByText('t_dpClear');
    fireEvent.click(clearBtn);
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();
    expect(dateInput.value).toBe('');
  });

  it('closes DatePicker popover on Escape key and outside mousedown', () => {
    render(<Tasks />);

    const trigger = screen.getByLabelText('t_tasksDueLabel');
    fireEvent.click(trigger);
    expect(screen.getByTestId('datepicker-popover')).toBeInTheDocument();

    // Escape closes popover
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();

    // Outside mousedown closes popover
    fireEvent.click(trigger);
    expect(screen.getByTestId('datepicker-popover')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('datepicker-popover')).not.toBeInTheDocument();
  });
});
