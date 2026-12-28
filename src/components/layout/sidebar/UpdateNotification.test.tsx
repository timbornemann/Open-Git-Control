// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import type { UpdaterStatusDto } from '@/types/appDtos';
import { UpdateNotification } from './UpdateNotification';

const { appClientMock, onUpdateSettingsMock, settingsState, showToastMock } = vi.hoisted(() => ({
  appClientMock: {
    isAvailable: vi.fn(() => true),
    getUpdaterStatus: vi.fn(),
    onUpdaterEvent: vi.fn((_onEvent: (status: UpdaterStatusDto) => void) => vi.fn()),
    runOneClickAppUpdate: vi.fn(),
    installAppUpdate: vi.fn(),
  },
  onUpdateSettingsMock: vi.fn(),
  showToastMock: vi.fn(),
  settingsState: {
    settings: { autoUpdateEnabled: true },
    onUpdateSettings: vi.fn(),
  },
}));

vi.mock('@/services/appClient', () => ({ appClient: appClientMock }));
vi.mock('@/hooks/useAppToast', () => ({ useAppToast: () => showToastMock }));
vi.mock('@/contexts/AppStateContext', () => ({
  useSettingsStore: (selector: (state: typeof settingsState) => unknown) => selector(settingsState),
  useOptionalRepositoryContext: () => null,
}));

const availableStatus = (state: UpdaterStatusDto['state'] = 'update-available'): UpdaterStatusDto => ({
  isSupported: true,
  state,
  currentVersion: '1.0.0',
  availableVersion: '2.0.0',
  downloaded: state === 'downloaded',
  downloadPercent: state === 'downloaded' ? 100 : 0,
  bytesPerSecond: null,
  transferred: null,
  total: null,
  lastCheckedAt: 1,
  releaseNotes: 'Faster repositories\nSafer updates',
  error: null,
});

describe('UpdateNotification', () => {
  let root: Root | null = null;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '<div id="root"></div>';
    settingsState.settings.autoUpdateEnabled = true;
    settingsState.onUpdateSettings = onUpdateSettingsMock;
    onUpdateSettingsMock.mockReset();
    onUpdateSettingsMock.mockResolvedValue({ success: true, settings: settingsState.settings });
    appClientMock.getUpdaterStatus.mockReset();
    appClientMock.getUpdaterStatus.mockResolvedValue(availableStatus());
    appClientMock.onUpdaterEvent.mockClear();
    appClientMock.runOneClickAppUpdate.mockReset();
    appClientMock.installAppUpdate.mockReset();
    showToastMock.mockReset();
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = '';
  });

  const renderNotification = async () => {
    root = createRoot(document.getElementById('root')!);
    await act(async () => {
      root?.render(createElement(I18nProvider, { language: 'en', children: createElement(UpdateNotification) }));
      await Promise.resolve();
      await Promise.resolve();
    });
  };

  it('advertises an installable background update with release notes and keeps the noticeable icon after dismissing the popup', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue(availableStatus('downloaded'));
    await renderNotification();

    expect(document.querySelector('[aria-label="Update is ready to install"]')).not.toBeNull();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Version 2.0.0');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Faster repositories');

    const laterButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === 'Later');
    if (!laterButton) throw new Error('Missing Later button.');
    act(() => laterButton.click());

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.querySelector('[aria-label="Update is ready to install"]')).not.toBeNull();
  });

  it('shows only the icon while automatic updates are disabled and opens the popup on demand', async () => {
    settingsState.settings.autoUpdateEnabled = false;
    await renderNotification();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    const icon = document.querySelector<HTMLButtonElement>('[aria-label="A new app version is available"]');
    if (!icon) throw new Error('Missing update icon.');
    act(() => icon.click());

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('shows one sanitized section per version in the same scroll area, including releases with no notes', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue({
      ...availableStatus('downloaded'),
      releaseNotes: null,
      releaseHistory: [
        { version: '2.0.0', notes: '<h1>Release v2.0.0</h1><strong onclick="bad()">Faster repositories</strong><script>hidden</script>' },
        { version: '1.10.0', notes: '# Release v1.10.0\n\nSafer updates\nFewer conflicts' },
        { version: '1.9.9', notes: null },
        { version: '1.9.8', notes: '<h1>Release v1.9.8 for teams</h1><p>More options</p>' },
      ],
    });
    await renderNotification();
    const releases = document.querySelectorAll<HTMLDetailsElement>('.update-promotion-notes__content > details');
    expect(Array.from(releases, (section) => section.querySelector('h5')?.textContent)).toEqual([
      'Version 2.0.0',
      'Version 1.10.0',
      'Version 1.9.9',
      'Version 1.9.8',
    ]);
    expect(releases[0].querySelector('strong')?.textContent).toBe('Faster repositories');
    expect(releases[0].querySelector('h1, script, [onclick]')).toBeNull();
    expect(releases[1].querySelector('.release-notes-plain')?.textContent).toBe('Safer updates\nFewer conflicts');
    expect(releases[2].textContent).toContain('No release notes were provided for this version.');
    expect(Array.from(releases, (section) => section.open)).toEqual([true, true, true, true]);
    act(() => releases[0].querySelector('summary')!.click());
    expect(Array.from(releases, (section) => section.open)).toEqual([false, true, true, true]);
    expect(releases[3].querySelector('h1')?.textContent).toBe('Release v1.9.8 for teams');
  });

  it('removes duplicate GitHub headings and empty anchor links while retaining links with text', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue({
      ...availableStatus('downloaded'),
      releaseHistory: [
        {
          version: '2.0.0',
          notes:
            '<div class="markdown-heading">\n<h1>Release v2.0.0</h1>\n<a class="anchor" href="#release-v200"><svg/></a></div><p><a href="/news">News</a></p>',
        },
      ],
    });
    await renderNotification();
    const section = document.querySelector('.update-promotion-notes__content > details')!;
    expect(section.querySelector('h1')).toBeNull();
    expect(section.querySelectorAll('a')).toHaveLength(1);
    expect(section.querySelector('a')?.textContent).toBe('News');
  });

  it('shows the missing notes message when only an empty paragraph remains after sanitizing', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue({
      ...availableStatus('downloaded'),
      releaseHistory: [{ version: '2.0.0', notes: '<h1>Release v2.0.0</h1><p><img src="/logo.png"></p>' }],
    });
    await renderNotification();
    const section = document.querySelector('.update-promotion-notes__content > details')!;
    expect(section.textContent).toContain('No release notes were provided for this version.');
  });

  it('adds history to the open popup without duplicating fallback notes or reopening a dismissed version', async () => {
    const status = availableStatus('downloaded');
    appClientMock.getUpdaterStatus.mockResolvedValue(status);
    await renderNotification();
    const notify = appClientMock.onUpdaterEvent.mock.calls[0][0];
    const dialog = document.querySelector('[role="dialog"]');
    const releaseHistory = [
      { version: '2.0.0', notes: status.releaseNotes },
      { version: '1.5.0', notes: 'Earlier improvements' },
    ];
    act(() => notify({ ...status, releaseHistory }));
    expect(document.querySelector('[role="dialog"]')).toBe(dialog);
    expect(dialog?.textContent?.match(/Faster repositories/g)).toHaveLength(1);
    expect(dialog?.textContent).toContain('Earlier improvements');
    const first = dialog!.querySelector('details')!;
    act(() => first.querySelector('summary')!.click());
    act(() => notify({ ...status, releaseHistory: [...releaseHistory, { version: '1.2.0', notes: 'Older changes' }] }));
    expect(dialog?.querySelector('details')).toBe(first);
    expect(first.open).toBe(false);
    expect(dialog?.textContent).toContain('Older changes');
    act(() =>
      Array.from(document.querySelectorAll('button'))
        .find((button) => button.textContent === 'Later')!
        .click(),
    );
    act(() => notify({ ...status, releaseHistory: [...releaseHistory, { version: '1.1.0', notes: 'Older features' }] }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps an automatic download in the background until it is installable', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue(availableStatus('downloading'));
    await renderNotification();

    expect(document.querySelector('.activity-update-btn')).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows a friendly pending notice when a release exists without downloadable artifacts', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue({
      ...availableStatus('release-pending'),
      releaseNotes: null,
    });
    await renderNotification();

    const pendingMessage =
      'A new version has been published, but it is not yet available to download. Once the release build is ready, the update will be offered normally during the next check.';
    expect(showToastMock).toHaveBeenCalledWith(pendingMessage, false);

    const icon = document.querySelector<HTMLButtonElement>('[aria-label="A new app version is being prepared"]');
    if (!icon) throw new Error('Missing pending release icon.');
    act(() => icon.click());

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('New version is being prepared');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(pendingMessage);
    expect(Array.from(document.querySelectorAll('button')).some((button) => button.textContent === 'Download and install')).toBe(false);
  });

  it('downloads and installs from the primary action and can disable automatic update promotions', async () => {
    settingsState.settings.autoUpdateEnabled = false;
    appClientMock.runOneClickAppUpdate.mockResolvedValue({ success: true, action: 'downloaded' });
    appClientMock.installAppUpdate.mockResolvedValue({ success: true });
    await renderNotification();

    const icon = document.querySelector<HTMLButtonElement>('[aria-label="A new app version is available"]');
    if (!icon) throw new Error('Missing update icon.');
    act(() => icon.click());

    const installButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === 'Download and install');
    if (!installButton) throw new Error('Missing install button.');
    await act(async () => installButton.click());

    expect(appClientMock.runOneClickAppUpdate).toHaveBeenCalledTimes(1);
    expect(appClientMock.installAppUpdate).toHaveBeenCalledTimes(1);

    const skipButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === 'Skip & disable automatic updates');
    if (!skipButton) throw new Error('Missing skip button.');
    await act(async () => skipButton.click());

    expect(onUpdateSettingsMock).toHaveBeenCalledWith({ autoUpdateEnabled: false });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('installs an already downloaded background update directly', async () => {
    appClientMock.getUpdaterStatus.mockResolvedValue(availableStatus('downloaded'));
    appClientMock.installAppUpdate.mockResolvedValue({ success: true });
    await renderNotification();

    const installButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === 'Install and restart');
    if (!installButton) throw new Error('Missing install button.');
    await act(async () => installButton.click());

    expect(appClientMock.runOneClickAppUpdate).not.toHaveBeenCalled();
    expect(appClientMock.installAppUpdate).toHaveBeenCalledTimes(1);
  });
});
