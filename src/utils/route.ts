// Разбор маршрута окна по location.hash.
// Раньше App.tsx проверял hash.includes('calc'), hash.includes('notes') и т.д., и плагин с такими
// словами в id (например, com.me.calculator) открывал встроенный инструмент вместо плагина.
// Теперь имя маршрута извлекается один раз и сравнивается точно.

/** "#/calc" -> "calc", "#calc" -> "calc", "#/notification?title=x" -> "notification", "" -> "" */
export function parseRoute(hash: string): string {
  return hash.replace(/^#\/?/, '').split('?')[0];
}

/** Окно предпросмотра скриншота: в dev это #/preview, в релизе #/screenshot-preview. */
export function isPreviewRoute(route: string): boolean {
  return route === 'preview' || route === 'screenshot-preview';
}

/** "plugin-com.me.tool" -> "com.me.tool" (с декодированием %-последовательностей); для остальных маршрутов null. */
export function getPluginIdFromRoute(route: string): string | null {
  if (!route.startsWith('plugin-')) return null;
  const raw = route.slice('plugin-'.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
