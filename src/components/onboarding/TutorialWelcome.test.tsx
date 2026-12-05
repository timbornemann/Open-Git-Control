// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, type AppLanguage } from '@/i18n';
import type { SettingsStateContract, SettingsUpdateResult } from '@/app/state/contracts';
import { DEFAULT_SETTINGS } from '@/app/state/defaultSettings';
import * as bridge from '@/services/electronApi';
import type { ElectronAPI } from '@/shared/ipc/contracts/electronApi';
import { TutorialWelcome, useTutorialWelcome } from './TutorialWelcome';

describe('first-launch introduction', () => {
  let root: Root;
  let container: HTMLDivElement;
  let seen: boolean;
  const startTutorial = vi.fn();
  const acknowledge = vi.fn();
  const save = vi.fn<SettingsStateContract['onUpdateSettings']>();
  function Harness() {
    const welcome = useTutorialWelcome();
    const [language, setLanguage] = useState<AppLanguage>('de');
    return (
      <I18nProvider language={language}>
        {welcome.visible && (
          <TutorialWelcome
            onClose={welcome.dismiss}
            onUpdateSettings={async (change) => {
              const result = await save(change);
              if (result.success) setLanguage(result.settings.language);
              return result;
            }}
          />
        )}
      </I18nProvider>
    );
  }
  function chooseLanguage(language: AppLanguage) {
    const select = container.querySelector('select')!;
    select.value = language;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    seen = false;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    startTutorial.mockReset().mockResolvedValue({ success: true });
    save.mockReset().mockImplementation(async (change) => ({ success: true, settings: { ...DEFAULT_SETTINGS, ...change } }));
    acknowledge.mockReset().mockImplementation(async () => {
      seen = true;
      return { version: 1, welcomeSeen: seen, completedChapters: [] };
    });
    vi.spyOn(bridge, 'getElectronApi').mockReturnValue({
      app: {
        getTutorialProgress: async () => ({ version: 1, welcomeSeen: seen, completedChapters: [] }),
        acknowledgeTutorialWelcome: acknowledge,
        startTutorial,
      },
    } as unknown as ElectronAPI);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  it('records actual presentation, starts the basic tour and never presents again on remount', async () => {
    await act(async () => root.render(<Harness />));
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(acknowledge).toHaveBeenCalledOnce();
    await act(async () => container.querySelector<HTMLButtonElement>('.primary')!.click());
    expect(startTutorial).toHaveBeenCalledWith({ chapterId: 'basics' });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => {
      root.render(null);
    });
    await act(async () => root.render(<Harness />));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
  it('allows skipping and keeps focus within the welcome while it is open', async () => {
    await act(async () => root.render(<Harness />));
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('button')];
    const select = container.querySelector('select')!;
    expect(document.activeElement).toBe(select);
    buttons.at(-1)!.focus();
    act(() => buttons.at(-1)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(select);
    act(() => select.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(buttons.at(-1));
    await act(async () => buttons.at(-1)!.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(startTutorial).not.toHaveBeenCalled();
    expect(seen).toBe(true);
  });
  it('previews the chosen language immediately and waits for persistence before allowing the introduction or dismissal', async () => {
    let finish!: (result: SettingsUpdateResult) => void;
    save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () => root.render(<Harness />));
    const select = container.querySelector('select')!;
    expect([...select.options].map((option) => option.textContent)).toContain('English');
    act(() => chooseLanguage('en'));
    expect(save).toHaveBeenCalledWith({ language: 'en' });
    expect(container.querySelector('.primary')?.textContent).toBe('Start introduction');
    expect(container.querySelector('[role=dialog]')?.getAttribute('lang')).toBe('en');
    act(() => {
      container.querySelector<HTMLButtonElement>('.primary')!.click();
      container.querySelector('[role=dialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(startTutorial).not.toHaveBeenCalled();
    expect(select.disabled).toBe(true);
    await act(async () => finish({ success: true, settings: { ...DEFAULT_SETTINGS, language: 'en' } }));
    expect(select.disabled).toBe(false);
    expect(select.value).toBe('en');
    await act(async () => container.querySelector<HTMLButtonElement>('.primary')!.click());
    expect(startTutorial).toHaveBeenCalledOnce();
  });
  it('keeps the saved language on a failed write and allows another selection', async () => {
    save.mockResolvedValueOnce({ success: false, error: 'failed' });
    await act(async () => root.render(<Harness />));
    await act(async () => chooseLanguage('en'));
    expect(container.querySelector('select')?.value).toBe('de');
    expect(container.querySelector('[role=alert]')?.textContent).toContain('Sprache');
    await act(async () => chooseLanguage('en'));
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(container.querySelector('select')?.value).toBe('en');
  });
  it('shows a retryable error when opening the separate renderer fails', async () => {
    startTutorial.mockResolvedValue({ success: false, error: 'Unavailable' });
    await act(async () => root.render(<Harness />));
    await act(async () => container.querySelector<HTMLButtonElement>('.primary')!.click());
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('erneut');
    expect(container.querySelector<HTMLButtonElement>('.primary')!.disabled).toBe(false);
  });
  it('does not interrupt existing users or an unavailable bridge', async () => {
    seen = true;
    await act(async () => root.render(<Harness />));
    expect(container.textContent).toBe('');
    expect(acknowledge).not.toHaveBeenCalled();
    vi.mocked(bridge.getElectronApi).mockReturnValue(null);
    await act(async () => root.render(<Harness key="unavailable" />));
    expect(container.textContent).toBe('');
  });
});
