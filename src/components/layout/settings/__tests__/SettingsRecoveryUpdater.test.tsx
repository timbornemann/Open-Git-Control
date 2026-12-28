// @vitest-environment jsdom
import { act, createElement, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import type { UpdateReleaseDto } from '@/types/appDtos';
import { SettingsReleaseNotesCard, SettingsUpdatesSection } from '../SettingsSystemSections';
const api = vi.hoisted(() => ({ openRecoveryUpdater: vi.fn(), normalUpdate: vi.fn() }));
vi.mock('@/services/appClient', () => ({ appClient: api }));

describe('updates and recovery in App & diagnostics', () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });
  const render = async (variant: 'main' | 'sidebar' = 'main', releaseHistory?: UpdateReleaseDto[]) => {
    const props = {
      settings: { autoUpdateEnabled: false },
      onUpdateSettings: vi.fn(),
      variant,
      locale: 'en-US',
      ai: {
        installedVersion: '3.0.5',
        updaterStatusLabel: 'Ready',
        updaterSupported: true,
        updaterStatus: { state: 'downloaded', recoveryActive: true, releaseNotes: null, releaseHistory },
        oneClickUpdateDisabled: false,
        oneClickUpdateLabel: 'Install update',
        handleRunOneClickUpdate: api.normalUpdate,
      },
    } as unknown as ComponentProps<typeof SettingsUpdatesSection>;
    await act(async () =>
      root.render(
        createElement(
          I18nProvider,
          { language: 'en' },
          createElement(SettingsUpdatesSection, props),
          variant === 'main' && createElement(SettingsReleaseNotesCard, { status: props.ai.updaterStatus }),
        ),
      ),
    );
  };
  const button = () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Open recovery updater')!;
  it.each(['main', 'sidebar'] as const)('shows intermediate release notes in the %s settings when the latest version has no text', async (variant) => {
    await render(variant, [
      { version: '3.2.0', notes: null },
      { version: '3.1.0', notes: 'Previous release' },
    ]);
    const panels = host.querySelectorAll('.settings-release-notes, .ssc-release-notes');
    expect(panels).toHaveLength(1);
    expect(Array.from(panels[0].querySelectorAll('details[open] > summary > h5'), (heading) => heading.textContent)).toEqual([
      'Version 3.2.0',
      'Version 3.1.0',
    ]);
    expect(panels[0].textContent).toContain('Previous release');
  });
  it('keeps normal installation blocked during recovery and waits for the independent helper to start', async () => {
    let finish!: (value: { success: boolean }) => void;
    api.openRecoveryUpdater.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await render();
    expect([...host.querySelectorAll('button')].find((b) => b.textContent === 'Install update')!.disabled).toBe(true);
    await act(async () => button().click());
    expect(button().disabled).toBe(true);
    expect(host.textContent).not.toContain('has opened');
    expect(api.normalUpdate).not.toHaveBeenCalled();
    await act(async () => finish({ success: true }));
    expect(button().disabled).toBe(false);
    expect(host.textContent).toContain('The independent recovery updater has opened.');
  });
  it('shows a missing helper error and allows a retry', async () => {
    api.openRecoveryUpdater.mockResolvedValue({ success: false, error: 'The recovery helper is missing. Download it from official GitHub Releases.' });
    await render();
    await act(async () => button().click());
    expect(button().disabled).toBe(false);
    expect(host.textContent).toContain('The recovery helper is missing.');
    expect(host.textContent).not.toContain('has opened');
  });
});
