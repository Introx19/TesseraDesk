// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import WhatsNewModal from '../../src/components/WhatsNewModal';
import { CURRENT_VERSION } from '../../src/utils/whatsNew';
import { t, type Lang } from '../../src/i18n/texts';

const mockSettings = vi.hoisted(() => ({
  language: 'en' as Lang,
}));

vi.mock('../../src/contexts/SettingsContext', () => ({
  useSettings: () => ({
    language: mockSettings.language,
  }),
}));

describe('WhatsNewModal Component', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockSettings.language = 'en';
  });

  it('renders CURRENT_VERSION (1.9.0) and all 5 v1.9.0 feature titles and descriptions in en', () => {
    render(<WhatsNewModal onClose={onClose} />);

    expect(CURRENT_VERSION).toBe('1.9.0');
    expect(screen.getByText(`TESSERA DESK v${CURRENT_VERSION}`)).toBeInTheDocument();
    expect(screen.getByText(t('en', 'whatsNewSubtitle'))).toBeInTheDocument();

    const expectedKeys = [
      ['whatsNewV19_1_Title', 'whatsNewV19_1_Desc'],
      ['whatsNewV19_2_Title', 'whatsNewV19_2_Desc'],
      ['whatsNewV19_3_Title', 'whatsNewV19_3_Desc'],
      ['whatsNewV19_4_Title', 'whatsNewV19_4_Desc'],
      ['whatsNewV19_5_Title', 'whatsNewV19_5_Desc'],
    ] as const;

    for (const [titleKey, descKey] of expectedKeys) {
      expect(screen.getByText(t('en', titleKey))).toBeInTheDocument();
      expect(screen.getByText(t('en', descKey))).toBeInTheDocument();
    }
  });

  it('renders localized titles, descriptions, and controls in ru locale', () => {
    mockSettings.language = 'ru';
    render(<WhatsNewModal onClose={onClose} />);

    expect(screen.getByText(t('ru', 'whatsNewTitle'))).toBeInTheDocument();
    expect(screen.getByText(t('ru', 'whatsNewSubtitle'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('ru', 'whatsNewGoBtn') })).toBeInTheDocument();

    const expectedKeys = [
      ['whatsNewV19_1_Title', 'whatsNewV19_1_Desc'],
      ['whatsNewV19_2_Title', 'whatsNewV19_2_Desc'],
      ['whatsNewV19_3_Title', 'whatsNewV19_3_Desc'],
      ['whatsNewV19_4_Title', 'whatsNewV19_4_Desc'],
      ['whatsNewV19_5_Title', 'whatsNewV19_5_Desc'],
    ] as const;

    for (const [titleKey, descKey] of expectedKeys) {
      expect(screen.getByText(t('ru', titleKey))).toBeInTheDocument();
      expect(screen.getByText(t('ru', descKey))).toBeInTheDocument();
    }
  });

  it('calls onClose when clicking the CTA button', () => {
    render(<WhatsNewModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: t('en', 'whatsNewGoBtn') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when clicking the close (X) button', () => {
    render(<WhatsNewModal onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: t('en', 'close') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when clicking the backdrop, but not when clicking inside the modal card', () => {
    render(<WhatsNewModal onClose={onClose} />);
    const dialog = screen.getByRole('dialog');

    fireEvent.click(screen.getByText(t('en', 'whatsNewTitle')));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when pressing Escape', () => {
    render(<WhatsNewModal onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('focuses the close button on mount, traps Tab/Shift+Tab inside the modal, and restores focus on unmount', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Trigger';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { unmount } = render(<WhatsNewModal onClose={onClose} />);
    const closeBtn = screen.getByRole('button', { name: t('en', 'close') });
    const ctaBtn = screen.getByRole('button', { name: t('en', 'whatsNewGoBtn') });

    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first focusable wraps to last focusable
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(ctaBtn);

    // Tab from last focusable wraps back to first focusable
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(closeBtn);

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
