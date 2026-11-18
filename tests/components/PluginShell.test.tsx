// @vitest-environment jsdom
import { render, screen, act } from '@testing-library/react';
import { vi, describe, it, expect } from 'vitest';
import PluginShell, { buildPluginBootstrapHtml } from '../../src/components/dlc/PluginShell';
import type { PluginManifest } from '../../src/types/global';

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    theme: 'dark',
    language: 'en',
  }),
}));

describe('PluginShell CSP & error handling', () => {
  it('includes strict CSP meta tag in buildPluginBootstrapHtml', () => {
    const html = buildPluginBootstrapHtml('plugin://localhost/C:/plugins/p1/index.js', null);
    expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'unsafe-inline' plugin:");
    expect(html).toContain("style-src 'unsafe-inline' plugin:");
    expect(html).toContain('img-src data: blob: plugin:');
    expect(html).toContain('font-src data: plugin:');
    expect(html).toContain("connect-src 'none'");
  });

  it('shows friendly localized error instead of raw dynamic import error message', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const plugin: PluginManifest = {
        id: 'sample-plugin',
        name: 'Sample Plugin',
        absolutePath: 'C:/plugins/sample',
        folderName: 'sample',
        mainPath: 'C:/plugins/sample/index.js',
        isVerified: true,
      };

      render(<PluginShell plugin={plugin} />);
      const iframe = screen.getByTitle('Sample Plugin') as HTMLIFrameElement;
      expect(iframe).toHaveAttribute('sandbox', 'allow-scripts');
      expect(iframe.getAttribute('srcdoc')).toContain("connect-src 'none'");

      const rawError = 'Failed to fetch dynamically imported module: plugin://localhost/C:/plugins/sample/index.js';
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: iframe.contentWindow,
            data: { __tesseraError: true, message: rawError },
          })
        );
      });

      expect(
        screen.getByText('Failed to load plugin module. Check that its entry file exists and is valid.')
      ).toBeInTheDocument();
      expect(screen.queryByText(rawError)).not.toBeInTheDocument();
    } finally {
      errSpy.mockRestore();
    }
  });
});
