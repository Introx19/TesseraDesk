// Единый формат адресов файлов плагина: plugin://localhost/C:/Users/Me/plugins/p1/index.js
// Именно такой вид понимает обработчик plugin:// в electron/main.ts (см. resolvePluginRequestPath в pathGuards.ts).

/** Собирает plugin://-адрес из абсолютного пути папки (или файла) плагина и необязательного относительного пути. */
export function pluginFileUrl(absolutePath: string, ...relative: string[]): string {
  const full = [absolutePath, ...relative].join('/').replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  const encoded = full
    .split('/')
    // двоеточие после буквы диска оставляем как есть, остальные сегменты кодируем (пробелы, кавычки, & и т.п.)
    .map((segment, i) => (i === 0 && /^[A-Za-z]:$/.test(segment) ? segment : encodeURIComponent(segment)))
    .join('/');
  return `plugin://localhost/${encoded.replace(/^\//, '')}`;
}
