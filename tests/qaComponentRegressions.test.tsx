// @vitest-environment jsdom
import React, { useState } from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SettingsProvider } from '../src/contexts/SettingsContext';
import { ModalProvider, useModal } from '../src/contexts/ModalContext';
import NotificationPopup from '../src/components/NotificationPopup';
import PluginShell from '../src/components/dlc/PluginShell';
import Integrals, { preprocessExpr, simpsonIntegrate } from '../src/components/dlc/Integrals';
import PeriodicTable from '../src/components/dlc/PeriodicTable';
import { t } from '../src/i18n/texts';
import type { PluginManifest } from '../src/types/global';

describe('QA Component Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('tesseradesk-settings', JSON.stringify({ language: 'en', theme: 'dark' }));
    window.location.hash = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('NotificationPopup decodes %25 cleanly without URIError', () => {
    window.location.hash = '#/notification?title=100%25%20Done&body=50%25%20progress';
    render(
      <SettingsProvider>
        <NotificationPopup />
      </SettingsProvider>
    );
    expect(screen.getByText('100% Done')).toBeInTheDocument();
    expect(screen.getByText('50% progress')).toBeInTheDocument();
  });

  it('ModalContext queues concurrent confirm() calls and resolves Escape as false', async () => {
    function Trigger() {
      const { confirm } = useModal();
      const [results, setResults] = useState<string>('');
      const fireBoth = () => {
        void Promise.all([confirm('First?'), confirm('Second?')]).then(([r1, r2]) => {
          setResults(`${String(r1)}-${String(r2)}`);
        });
      };
      return (
        <div>
          <button type="button" onClick={fireBoth}>
            Launch
          </button>
          <span data-testid="modal-results">{results}</span>
        </div>
      );
    }

    render(
      <ModalProvider>
        <Trigger />
      </ModalProvider>
    );

    fireEvent.click(screen.getByText('Launch'));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('First?')).toBeInTheDocument();
    expect(screen.queryByText('Second?')).toBeNull();

    fireEvent.click(screen.getByText('OK'));

    await waitFor(() => {
      expect(screen.getByText('Second?')).toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.getByTestId('modal-results').textContent).toBe('true-false');
    });
  });

  it('PluginShell resets agreedToRisk when switching unverified plugins and blocks clipboard-read', async () => {
    const readTextSpy = vi.fn().mockResolvedValue('secret-clipboard');
    Object.assign(navigator, {
      clipboard: {
        readText: readTextSpy,
        writeText: vi.fn(),
      },
    });

    const pluginA: PluginManifest = {
      id: 'unverified-a',
      name: 'Unverified A',
      absolutePath: 'C:/plugins/a',
      folderName: 'a',
      mainPath: 'C:/plugins/a/index.js',
      isVerified: false,
    };
    const pluginB: PluginManifest = {
      id: 'unverified-b',
      name: 'Unverified B',
      absolutePath: 'C:/plugins/b',
      folderName: 'b',
      mainPath: 'C:/plugins/b/index.js',
      isVerified: false,
    };

    const { rerender } = render(
      <SettingsProvider>
        <PluginShell plugin={pluginA} />
      </SettingsProvider>
    );

    fireEvent.click(screen.getByText(t('en', 'dlcUnderstandRisk')));
    const iframe = screen.getByTitle('Unverified A') as HTMLIFrameElement;

    const postReplySpy = vi.fn();
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { postMessage: postReplySpy },
    });

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { __tesseraCall: true, id: 77, type: 'clipboard-read' },
        })
      );
    });

    expect(readTextSpy).not.toHaveBeenCalled();
    expect(postReplySpy).toHaveBeenCalledWith(
      { __tesseraReply: true, id: 77, result: '' },
      '*'
    );

    rerender(
      <SettingsProvider>
        <PluginShell plugin={pluginB} />
      </SettingsProvider>
    );

    expect(screen.getByText(t('en', 'dlcUnderstandRisk'))).toBeInTheDocument();
  });

  it('Integrals preprocesses √( and log10(, detects poles, and evaluates pi bounds', async () => {
    expect(preprocessExpr('√(x+1) + log10(x)')).toBe('sqrt(x+1) + (log(x)/log(10))');
    expect(simpsonIntegrate('1/x', 'x', -1, 1)).toBeNull();

    render(
      <SettingsProvider>
        <Integrals />
      </SettingsProvider>
    );

    fireEvent.click(screen.getByRole('checkbox'));

    const exprInput = screen.getByPlaceholderText('Example: 2*x^2 + sin(x)');
    const fromInput = screen.getByPlaceholderText('a');
    const toInput = screen.getByPlaceholderText('b');

    fireEvent.change(exprInput, { target: { value: 'sin(x)' } });
    fireEvent.change(fromInput, { target: { value: '0' } });
    fireEvent.change(toInput, { target: { value: 'pi' } });

    fireEvent.click(screen.getByTitle('Integrate'));

    await waitFor(() => {
      expect(screen.getByTestId('integral-result-tex').textContent).toContain('2');
    });
  });

  it('PeriodicTable displays kJ/mol & g/L units and isolates halogen / transition metal filters', () => {
    render(
      <SettingsProvider>
        <PeriodicTable />
      </SettingsProvider>
    );

    // Click Hydrogen (gas) to verify g/L and kJ/mol units in details modal
    fireEvent.click(screen.getByText('H'));
    expect(screen.getByText(/g\/L/)).toBeInTheDocument();
    expect(screen.getAllByText(/kJ\/mol/).length).toBeGreaterThan(0);

    fireEvent.keyDown(window, { key: 'Escape' });

    // Halogen filter should include Fluorine (F) and dim Aluminum (Al)
    fireEvent.click(screen.getByText(t('en', 'ptCatHalogen')));
    expect(screen.getByText('F').closest('button')).toHaveStyle({ opacity: '1' });
    expect(screen.getByText('Al').closest('button')).toHaveStyle({ opacity: '0.2' });

    // Transition metal filter should include Iron (Fe) and dim post-transition metal Aluminum (Al)
    fireEvent.click(screen.getByText(t('en', 'ptCatTransitionMetal')));
    expect(screen.getByText('Fe').closest('button')).toHaveStyle({ opacity: '1' });
    expect(screen.getByText('Al').closest('button')).toHaveStyle({ opacity: '0.2' });
  });
});
