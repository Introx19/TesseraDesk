import type React from 'react';

/**
 * Converts a React keyboard event into an Electron globalShortcut / in-app accelerator string
 * using physical `event.code` for letter/digit keys so non-Latin layouts (e.g. Russian)
 * produce valid accelerators. Returns `null` for modifier-only or navigation keys (`Tab`, `Escape`),
 * and `''` when pressing `Backspace`/`Delete` without modifiers to clear the shortcut.
 */
export function keyEventToAccelerator(e: React.KeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta', 'Tab', 'Escape'].includes(e.key)) {
    return null;
  }

  e.preventDefault();
  const mods: string[] = [];
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');

  if ((e.key === 'Backspace' || e.key === 'Delete') && mods.length === 0) {
    return '';
  }

  let key = e.key;
  if (/^Key[A-Z]$/.test(e.code)) {
    key = e.code.slice(3);
  } else if (/^Digit[0-9]$/.test(e.code)) {
    key = e.code.slice(5);
  } else if (e.code === 'Space' || e.key === ' ') {
    key = 'Space';
  } else if (key.startsWith('Arrow')) {
    key = key.slice(5);
  } else if (key === '+') {
    key = 'Plus';
  } else if (key.length === 1) {
    key = key.toUpperCase();
  }

  return [...mods, key].join('+');
}
