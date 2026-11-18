// Сохранение текстового файла пользователю.
// Основной путь: системный диалог "Сохранить как" (File System Access API есть в Chromium/Electron), он честно сообщает,
// если пользователь отменил сохранение. Запасной: обычное скачивание через <a download>, где отмену определить нельзя.

export type SaveResult = 'saved' | 'cancelled';

interface FileSystemWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface FileSystemHandleLike {
  createWritable(): Promise<FileSystemWritable>;
}

interface SaveFilePickerOptionsLike {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

type WindowWithSavePicker = Window & {
  showSaveFilePicker?: (options?: SaveFilePickerOptionsLike) => Promise<FileSystemHandleLike>;
};

function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  );
}

export async function saveTextFile(suggestedName: string, text: string, mime = 'application/json', extension = '.json'): Promise<SaveResult> {
  const picker = (window as WindowWithSavePicker).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName,
        types: [{ description: suggestedName, accept: { [mime]: [extension] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      return 'saved';
    } catch (e: unknown) {
      if (isAbortError(e)) return 'cancelled';
      // любая другая ошибка: пробуем обычное скачивание
    }
  }

  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // не отзываем адрес сразу: иначе скачивание иногда не успевает стартовать
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
