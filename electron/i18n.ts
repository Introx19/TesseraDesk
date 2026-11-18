import { appState } from './modules/state';

export type ElectronLang = 'en' | 'ru';

const en = {
  trayOpen: 'Open TesseraDesk',
  trayQuit: 'Quit',
  portInvalid: 'Invalid port number.',
  portFree: 'Port {port} is free or not found.',
  portNoPid: 'Failed to determine PID for port {port}.',
  portKillError: 'Error closing process (PID {pid}): {error}',
  portKilled: 'Process with PID {pid} closed successfully.',
  screenshotTitle: 'Screenshot',
  screenshotSavedClipboard: 'Region saved to clipboard',
  saveAs: 'Save as...',
  saveScreenshotTitle: 'Save Screenshot',
  defaultScreenshotFilename: 'Screenshot.png',
  copy: 'Copy',
  openInEditor: 'Open in Editor',
  updateAvailableTitle: 'TesseraDesk Update',
  updateAvailableBody: 'Version {version} is available. Check settings!',
  manifestNotFoundZip: 'manifest.json not found in the ZIP archive',
  verifyNoManifest: 'manifest.json is missing in the selected ZIP archive. This is not a TesseraDesk plugin!',
  verifyZipReadError: 'Error reading ZIP archive: {error}',
  webhookNewPlugin: 'New plugin for review!',
  webhookContactPrefix: 'Contact/Message:',
  zipTooManyFiles: 'Archive contains too many files (more than {max}).',
  zipBadEntryName: 'Invalid filename in archive.',
  zipUnsafePath: 'Unsafe path in archive: {name}',
  zipTooLarge: 'Unpacked plugin size exceeds {mb} MB.',
  uploadZipOnly: 'Only ZIP archives can be sent.',
  uploadSizeRange: 'File size must be between 1 byte and {mb} MB.',
  uploadNotZip: 'File does not look like a ZIP archive.',
} as const;

export type ElectronI18nKey = keyof typeof en;

const ru: Record<ElectronI18nKey, string> = {
  trayOpen: 'Открыть TesseraDesk',
  trayQuit: 'Выход',
  portInvalid: 'Некорректный номер порта.',
  portFree: 'Порт {port} свободен или не найден.',
  portNoPid: 'Не удалось определить PID для порта {port}.',
  portKillError: 'Ошибка при закрытии процесса (PID {pid}): {error}',
  portKilled: 'Процесс с PID {pid} успешно закрыт.',
  screenshotTitle: 'Скриншот',
  screenshotSavedClipboard: 'Область сохранена в буфер обмена',
  saveAs: 'Сохранить как...',
  saveScreenshotTitle: 'Сохранить скриншот',
  defaultScreenshotFilename: 'Скриншот.png',
  copy: 'Копировать',
  openInEditor: 'Открыть в редакторе',
  updateAvailableTitle: 'Обновление TesseraDesk',
  updateAvailableBody: 'Доступна версия {version}. Проверьте настройки!',
  manifestNotFoundZip: 'manifest.json не найден в ZIP-архиве',
  verifyNoManifest: 'В выбранном ZIP-архиве отсутствует файл manifest.json. Это не плагин TesseraDesk!',
  verifyZipReadError: 'Ошибка при чтении ZIP-архива: {error}',
  webhookNewPlugin: 'Новый плагин на проверку!',
  webhookContactPrefix: 'Контакт/Сообщение:',
  zipTooManyFiles: 'В архиве слишком много файлов (больше {max}).',
  zipBadEntryName: 'Недопустимое имя файла в архиве.',
  zipUnsafePath: 'Небезопасный путь в архиве: {name}',
  zipTooLarge: 'Распакованный размер плагина больше {mb} МБ.',
  uploadZipOnly: 'Можно отправлять только ZIP-архивы.',
  uploadSizeRange: 'Размер файла должен быть от 1 байта до {mb} МБ.',
  uploadNotZip: 'Файл не похож на ZIP-архив.',
};

export const electronTranslations: Record<ElectronLang, Record<ElectronI18nKey, string>> = { en, ru };

/**
 * Translate an Electron main-process string key and replace `{var}` placeholders.
 */
export function et(
  key: ElectronI18nKey,
  vars?: Record<string, string | number>,
  lang: ElectronLang = appState.language
): string {
  const dict = electronTranslations[lang] ?? electronTranslations.en;
  const template = dict[key] ?? electronTranslations.en[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}
