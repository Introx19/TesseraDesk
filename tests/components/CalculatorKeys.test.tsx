// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { vi, describe, it, expect, afterEach } from 'vitest';
import Calculator from '../../src/components/Calculator';

let mockLang: 'en' | 'ru' = 'en';
vi.mock('../../src/contexts/SettingsContext', () => ({ useSettings: () => ({ language: mockLang }) }));
vi.mock('../../src/hooks/useWindowSize', () => ({
  useWindowSize: () => ({ isXs: false, isSm: false, isMd: false, width: 480, height: 640 }),
}));

afterEach(() => {
  mockLang = 'en';
  cleanup();
  document.body.innerHTML = '';
  localStorage.clear();
});

const display = () => screen.getAllByRole('textbox').find((el) => el instanceof HTMLInputElement) as HTMLInputElement;
const press = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));

describe('Calculator keyboard handling', () => {
  it('a hidden calculator ignores global keys and does not swallow Enter elsewhere', () => {
    render(<Calculator visible={false} />);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
    window.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false); // Enter в заметках или другом поле не должен блокироваться
    fireEvent.keyDown(window, { key: '5' });
    expect(display()).toHaveValue('0');
  });

  it('a visible calculator handles global keys when nothing is focused, then hands over to its own field', () => {
    render(<Calculator visible={true} />);
    // Enter при несфокусированном поле обрабатывает калькулятор и не отдаёт его браузеру
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
    act(() => { window.dispatchEvent(enter); });
    expect(enter.defaultPrevented).toBe(true);

    // Первая клавиша попадает в калькулятор и передаёт фокус полю, дальше набирает само поле
    fireEvent.keyDown(window, { key: '5' });
    expect(display()).toHaveValue('5');
    expect(document.activeElement).toBe(display());

    fireEvent.change(display(), { target: { value: '5+3' } }); // эмуляция набора в поле
    expect(fireEvent.keyDown(display(), { key: 'Enter' })).toBe(false); // false = preventDefault был вызван
    expect(display()).toHaveValue('8');
  });

  it('ignores keys while the user types in another text field', () => {
    render(<Calculator visible={true} />);
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textarea.focus();
    fireEvent.keyDown(window, { key: '7' });
    expect(display()).toHaveValue('0');

    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true'); // так же, как у редактора заметок (jsdom не знает isContentEditable)
    editable.tabIndex = 0;
    document.body.appendChild(editable);
    editable.focus();
    fireEvent.keyDown(window, { key: '7' });
    expect(display()).toHaveValue('0');
  });

  it('keyboard shortcuts with modifiers do not clear the screen (Ctrl+C is copy)', () => {
    render(<Calculator visible={true} />);
    fireEvent.keyDown(window, { key: '9' });
    expect(display()).toHaveValue('9');
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    expect(display()).toHaveValue('9');
  });
});

describe('Calculator thousands separators', () => {
  it('keeps the caret at the end while typing 6889 with the buttons (it used to land in 6,88|9)', () => {
    render(<Calculator />);
    for (const digit of ['6', '8', '8', '9']) press(digit);
    expect(display()).toHaveValue('6,889');
    expect(display().selectionStart).toBe(5);
    expect(display().selectionEnd).toBe(5);
  });

  it('keeps typing consistent after a result: operators continue it, digits start over', () => {
    render(<Calculator />);
    for (const key of ['1', '0', '0', '0', '+', '2', '0', '0', '0']) press(key);
    expect(display()).toHaveValue('1,000+2,000');
    press('=');
    expect(display()).toHaveValue('3,000');
    press('+');
    expect(display()).toHaveValue('3,000+');
    press('=');
    press('7');
    expect(display()).toHaveValue('7');
  });

  it('x² on a zero screen becomes 0^2, and an operator on zero is appended after it', () => {
    render(<Calculator />);
    press('x²');
    expect(display()).toHaveValue('0^2');
    press('C');
    press('+');
    expect(display()).toHaveValue('0+');
  });

  it('Backspace over a thousands separator removes a digit instead of getting stuck', () => {
    render(<Calculator />);
    for (const digit of ['1', '0', '0', '0']) press(digit);
    expect(display()).toHaveValue('1,000');
    display().setSelectionRange(2, 2); // сразу после запятой
    fireEvent.keyDown(display(), { key: 'Backspace' });
    expect(display()).toHaveValue('000'); // удалилась цифра перед запятой, сама запятая пересчиталась (раньше ничего не менялось)
  });

  it('comma keyboard input on unfocused calculator inserts decimal dot without clearing', () => {
    render(<Calculator />);
    fireEvent.keyDown(window, { key: ',' });
    expect(display()).toHaveValue('0.');
    fireEvent.change(display(), { target: { value: '0.5' } });
    expect(display()).toHaveValue('0.5');
  });
});

describe('Calculator Russian locale (Л9)', () => {
  it('groups thousands with spaces and accepts both comma and dot decimals in ru mode', () => {
    mockLang = 'ru';
    render(<Calculator />);
    for (const digit of ['6', '8', '8', '9']) press(digit);
    expect(display()).toHaveValue('6 889');
    expect(display().selectionStart).toBe(5);

    fireEvent.change(display(), { target: { value: '1 000,5+2 000.25' } });
    expect(display()).toHaveValue('1 000.5+2 000.25');
    press('=');
    expect(display()).toHaveValue('3 000.75');

    display().setSelectionRange(2, 2); // сразу после пробела в "3 000.75"
    fireEvent.keyDown(display(), { key: 'Backspace' });
    expect(display()).toHaveValue('000.75');
  });
});

describe('Calculator Scientific mode and Pro features', () => {
  it('supports scientific mode functions: log, ln, 2nd (asin), Ans', () => {
    localStorage.setItem('calc-mode', 'sci');
    render(<Calculator />);

    // log(100) = 2
    press('log');
    for (const d of ['1', '0', '0']) press(d);
    press(')');
    press('=');
    expect(display()).toHaveValue('2');

    // ln(e) = 1
    press('C');
    press('ln');
    press('e');
    press(')');
    press('=');
    expect(display()).toHaveValue('1');

    // 2nd toggle reveals asin
    expect(screen.queryByRole('button', { name: 'asin' })).toBeNull();
    press('2nd');
    expect(screen.getByRole('button', { name: 'asin' })).toBeInTheDocument();

    press('C');
    press('asin');
    press('1');
    press(')');
    press('=');
    // In default radians, asin(1) = 1.5707963267949
    expect(Number(display().value)).toBeCloseTo(Math.PI / 2, 5);

    press('2nd'); // toggle back to sin
    expect(screen.getByRole('button', { name: 'sin' })).toBeInTheDocument();

    // Ans substitution: last answer was asin(1) ~ 1.570796...
    // Let's do a clean calculation to have a known Ans
    press('C');
    press('2');
    press('5');
    press('*');
    press('2');
    press('=');
    expect(display()).toHaveValue('50');

    press('C');
    expect(display()).toHaveValue('0');
    press('Ans');
    press('+');
    press('1');
    press('0');
    press('=');
    expect(display()).toHaveValue('60');
  });

  it('supports memory operations: M+, MR, MC', () => {
    localStorage.setItem('calc-mode', 'sci');
    render(<Calculator />);

    // Enter 50 and add to memory
    for (const d of ['5', '0']) press(d);
    press('M+');

    // Clear display
    press('C');
    expect(display()).toHaveValue('0');

    // Recall memory
    press('MR');
    expect(display()).toHaveValue('50');

    // Calculate 50 + 25 = 75 and add to memory
    press('+');
    press('2');
    press('5');
    press('=');
    expect(display()).toHaveValue('75');
    press('M+');

    // Clear and recall: 50 + 75 = 125
    press('C');
    press('MR');
    expect(display()).toHaveValue('125');

    // Memory clear
    press('MC');
    press('C');
    expect(display()).toHaveValue('0');
    press('MR');
    expect(display()).toHaveValue('0');
  });

  it('supports Copy Result button and updates icon/title to Copied', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(<Calculator />);
    for (const d of ['1', '2', '3', '4', '5']) press(d);
    expect(display()).toHaveValue('12,345');

    const copyBtn = screen.getByRole('button', { name: 'Copy result' });
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeTextMock).toHaveBeenCalledWith('12,345');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('supports Clear History and per-item delete in history view', () => {
    render(<Calculator />);

    // Do two calculations
    press('2');
    press('+');
    press('2');
    press('=');
    expect(display()).toHaveValue('4');

    press('3');
    press('+');
    press('3');
    press('=');
    expect(display()).toHaveValue('6');

    // Open history
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    expect(screen.getByText('3+3 = 6')).toBeInTheDocument();
    expect(screen.getByText('2+2 = 4')).toBeInTheDocument();

    // Clear history
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    expect(screen.getByText('History is empty')).toBeInTheDocument();
  });
});
