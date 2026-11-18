import { describe, it, expect } from 'vitest';
import { parseRoute, isPreviewRoute, getPluginIdFromRoute } from '../src/utils/route';

describe('route', () => {
  describe('parseRoute', () => {
    it('extracts the route name from a hash', () => {
      expect(parseRoute('#/calc')).toBe('calc');
      expect(parseRoute('#calc')).toBe('calc');
      expect(parseRoute('#/image-editor')).toBe('image-editor');
    });

    it('drops the query string', () => {
      expect(parseRoute('#/notification?title=Hi&body=There')).toBe('notification');
    });

    it('returns an empty route for the main window', () => {
      expect(parseRoute('')).toBe('');
      expect(parseRoute('#/')).toBe('');
      expect(parseRoute('#')).toBe('');
    });
  });

  describe('isPreviewRoute', () => {
    it('accepts both the dev and the release preview hashes', () => {
      expect(isPreviewRoute(parseRoute('#/preview'))).toBe(true);
      expect(isPreviewRoute(parseRoute('#/screenshot-preview'))).toBe(true);
    });

    it('does not treat other routes as preview', () => {
      expect(isPreviewRoute('calc')).toBe(false);
      expect(isPreviewRoute('plugin-com.me.preview-tool')).toBe(false);
      expect(isPreviewRoute('')).toBe(false);
    });
  });

  describe('getPluginIdFromRoute', () => {
    it('returns the plugin id', () => {
      expect(getPluginIdFromRoute('plugin-com.me.tool')).toBe('com.me.tool');
    });

    it('decodes percent-encoded ids and tolerates malformed ones', () => {
      expect(getPluginIdFromRoute('plugin-my%20plugin')).toBe('my plugin');
      expect(getPluginIdFromRoute('plugin-100%')).toBe('100%');
    });

    it('returns null for non-plugin routes', () => {
      expect(getPluginIdFromRoute('calc')).toBeNull();
      expect(getPluginIdFromRoute('')).toBeNull();
    });
  });

  // Регрессия: раньше App.tsx использовал hash.includes('calc'), и такой плагин открывал Калькулятор
  describe('plugins whose id contains the name of a built-in tool', () => {
    const builtIn = ['calc', 'notes', 'tasks', 'converter', 'stopwatch', 'reminders', 'library', 'preview', 'notification', 'devTools'];

    it.each(builtIn)('plugin-com.me.%s is a plugin route, not the built-in "%s" route', (name) => {
      const route = parseRoute(`#/plugin-com.me.${name}`);
      expect(route).not.toBe(name);
      expect(getPluginIdFromRoute(route)).toBe(`com.me.${name}`);
      expect(isPreviewRoute(route)).toBe(false);
    });
  });
});
