// @vitest-environment jsdom

import { I18nProvider, type AppLanguage } from '@/i18n';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRepositoryContext, useUIContext } from '@/contexts/AppStateContext';
import { useCachedRepoOrigins } from '@/hooks/useRepoOrigins';
import { useAppToast } from '@/hooks/useAppToast';
import { beginShortcutCapture } from '@/hooks/keyboardShortcutRuntime';
import type { RepositoryContextValue, UIContextValue } from '@/contexts/AppStateContext';
import { appClient } from '@/services/appClient';
import { gitClient } from '@/services/gitClient';
import { repositoryActivityDemand } from '@/data/repositoryActivityDemand';
import { LocalRepositoriesView } from './LocalRepositoriesView';

vi.mock('@/contexts/AppStateContext', () => ({ useRepositoryContext: vi.fn(), useUIContext: vi.fn() }));
vi.mock('@/hooks/useRepoOrigins', () => ({ useCachedRepoOrigins: vi.fn() }));
vi.mock('@/hooks/useAppToast', () => ({ useAppToast: vi.fn() }));

const first = 'C:/Code/alpha';
const second = 'D:/Projects/Beta';

describe('LocalRepositoriesView', () => {
  let host: HTMLDivElement;
  let root: Root;
  let repository: RepositoryContextValue;
  let setActiveTab: ReturnType<typeof vi.fn<UIContextValue['setActiveTab']>>;
  let onOpenRepositoryAnalytics: ReturnType<typeof vi.fn>;
  let onOpenRunConfig: ReturnType<typeof vi.fn>;
  let onCloseRunConfig: ReturnType<typeof vi.fn>;
  let onOpenRemoteConfig: ReturnType<typeof vi.fn>;
  let onCloseRemoteConfig: ReturnType<typeof vi.fn>;
  let toast: ReturnType<typeof vi.fn<(message: string, isError: boolean) => void>>;

  const render = async (language: AppLanguage = 'de') => {
    await act(async () => root.render(createElement(I18nProvider, { language, children: createElement(LocalRepositoriesView) })));
  };

  const click = async (element: Element | null) => {
    expect(element).toBeTruthy();
    await act(async () => (element as HTMLElement).click());
  };

  const press = (key: string, options: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
    act(() => {
      document.activeElement!.dispatchEvent(event);
    });
    return event;
  };

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    setActiveTab = vi.fn<UIContextValue['setActiveTab']>();
    onOpenRepositoryAnalytics = vi.fn(() => setActiveTab('analytics'));
    onOpenRunConfig = vi.fn();
    onCloseRunConfig = vi.fn();
    onOpenRemoteConfig = vi.fn();
    onCloseRemoteConfig = vi.fn();
    toast = vi.fn<(message: string, isError: boolean) => void>();
    repository = {
      openRepos: [first, second],
      activeRepo: first,
      isRestoringRepos: false,
      repoMeta: {
        [first]: { pinned: true, lastOpened: 100000, createdAt: 1000 },
        [second]: { pinned: false, lastOpened: 200000, createdAt: 2000 },
      },
      repoSortBy: 'lastOpenedDesc',
      onSwitchRepo: vi.fn().mockResolvedValue(true),
      onOpenRepoWorkspace: vi.fn(),
      onCloseRepo: vi.fn(),
      onToggleRepoPin: vi.fn(),
      onSetRepoSortBy: vi.fn(),
      onOpenFolder: vi.fn(),
      onCloneByUrl: vi.fn(),
    } as unknown as RepositoryContextValue;
    vi.mocked(useRepositoryContext).mockReturnValue(repository);
    vi.mocked(useUIContext).mockReturnValue({
      setActiveTab,
      onOpenRepositoryAnalytics,
      onOpenRunConfig,
      onCloseRunConfig,
      onOpenRemoteConfig,
      onCloseRemoteConfig,
    } as unknown as UIContextValue);
    vi.mocked(useCachedRepoOrigins).mockReturnValue({ [first]: 'https://github.com/team/alpha.git', [second]: 'git@github.com:team/Beta.git' });
    vi.mocked(useAppToast).mockReturnValue(toast);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    document.querySelector('.repo-list-context-backdrop')?.remove();
  });

  it('renders saved rows without switching, and keeps restoration distinct from empty state', async () => {
    repository.isRestoringRepos = true;
    await render();
    expect(host.querySelectorAll('.local-repositories-view__row')).toHaveLength(2);
    expect(repositoryActivityDemand.has(first)).toBe(true);
    expect(repositoryActivityDemand.has(second)).toBe(true);
    expect(host.textContent).toContain('C:/Code/alpha');
    expect(repository.onSwitchRepo).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();

    repository.openRepos = [];
    await render();
    expect(repositoryActivityDemand.has(first)).toBe(false);
    expect(repositoryActivityDemand.has(second)).toBe(false);
    expect(host.querySelector('.local-repositories-view__placeholder')).toBeTruthy();
    expect(host.textContent).not.toContain('Noch keine Repositories');
  });

  it('opens the repository tab only after a successful switch', async () => {
    vi.mocked(repository.onSwitchRepo).mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(true);
    await render();
    const row = host.querySelectorAll('.local-repositories-view__row-main')[1];
    await click(row);
    expect(setActiveTab).not.toHaveBeenCalled();
    await click(row);
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Unavailable', true);
    await click(row);
    expect(repository.onOpenRepoWorkspace).toHaveBeenCalledOnce();
    expect(onCloseRunConfig).not.toHaveBeenCalled();
  });

  it('keeps the focused row mounted and restores full layout after resizing settles', async () => {
    await render('en');
    const catalog = host.querySelector<HTMLElement>('.local-repositories-view')!;
    const button = catalog.querySelector<HTMLButtonElement>('.local-repositories-view__row-main')!;
    button.focus();
    vi.useFakeTimers();
    try {
      window.dispatchEvent(new Event('resize'));
      vi.advanceTimersByTime(100);
      window.dispatchEvent(new Event('resize'));
      vi.advanceTimersByTime(100);
      expect(catalog.hasAttribute('data-window-resizing')).toBe(true);
      vi.advanceTimersByTime(200);
      expect(catalog.hasAttribute('data-window-resizing')).toBe(false);
      expect(document.activeElement).toBe(button);
    } finally {
      vi.useRealTimers();
    }
  });

  it('updates last-opened dates on language changes and tolerates out-of-range timestamps', async () => {
    const time = Date.UTC(2026, 11, 4, 17, 15);
    repository.repoMeta[first].lastOpened = time;
    repository.repoMeta[second].lastOpened = Number.MAX_VALUE;
    for (const [language, locale] of [
      ['de', 'de-DE'],
      ['en', 'en-US'],
    ] as const) {
      await render(language);
      const dates = host.querySelectorAll('.local-repositories-view__last-opened');
      expect(dates[0].textContent).toContain(new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(time));
      expect(dates[1].textContent).toContain('—');
    }
  });

  it('opens run configuration only after the selected repository is activated', async () => {
    vi.mocked(repository.onSwitchRepo).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await render();
    const row = host.querySelectorAll('.local-repositories-view__row')[1];
    const openRunConfig = async () => {
      await act(async () => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
      await click(
        Array.from(document.querySelectorAll<HTMLButtonElement>('.repo-list-context-action')).find((item) => item.textContent?.includes('Run-Konfiguration')) ||
          null,
      );
    };
    await openRunConfig();
    expect(repository.onSwitchRepo).toHaveBeenCalledWith(second);
    expect(onOpenRunConfig).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();
    await openRunConfig();
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(onOpenRunConfig).toHaveBeenCalledOnce();
  });

  it.each([first, second])('opens analytics from the context menu after activation succeeds for %s', async (path) => {
    let activate!: (success: boolean) => void;
    vi.mocked(repository.onSwitchRepo)
      .mockResolvedValueOnce(false)
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            activate = resolve;
          }),
      );
    await render();
    const row = host.querySelectorAll('.local-repositories-view__row')[path === first ? 0 : 1];
    const openAnalytics = async () => {
      const switchCalls = vi.mocked(repository.onSwitchRepo).mock.calls.length;
      await act(async () => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
      expect(repository.onSwitchRepo).toHaveBeenCalledTimes(switchCalls);
      await click(
        Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')).find((item) => item.textContent?.includes('Statistik & Analyse')) ?? null,
      );
      expect(document.querySelector('.local-repository-context-menu')).toBeNull();
    };
    await openAnalytics();
    expect(repository.onSwitchRepo).toHaveBeenCalledWith(path);
    expect(onOpenRepositoryAnalytics).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();
    await openAnalytics();
    expect(onOpenRepositoryAnalytics).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();
    await act(async () => activate(true));
    expect(onOpenRepositoryAnalytics).toHaveBeenCalledOnce();
    expect(setActiveTab).toHaveBeenCalledWith('analytics');
    expect(onOpenRunConfig).not.toHaveBeenCalled();
    expect(onOpenRemoteConfig).not.toHaveBeenCalled();
  });

  it('focuses and filters on the first typed character, then leaves normal input to the search field', async () => {
    await render();
    const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    const button = host.querySelector<HTMLButtonElement>('.local-repositories-view__hero-actions button')!;
    button.focus();
    expect(press('B', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(search);
    expect(search.value).toBe('B');
    expect(host.querySelectorAll('.local-repositories-view__row')).toHaveLength(1);
    expect(host.textContent).toContain('Beta');
    expect(press('e').defaultPrevented).toBe(false);
    expect(search.value).toBe('B');
    button.focus();
    press('e');
    expect(search.value).toBe('Be');
    expect(document.activeElement).toBe(search);
  });

  it('respects shortcuts, composition, navigation, controls, dialogs and menu interaction', async () => {
    await render();
    const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    for (const key of [' ', 'Enter', 'Tab', 'ArrowDown', 'Escape', 'Backspace']) expect(press(key).defaultPrevented).toBe(false);
    for (const options of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
      expect(press('b', options).defaultPrevented).toBe(false);
    }
    document.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    press('b');
    const release = beginShortcutCapture();
    try {
      expect(press('b').defaultPrevented).toBe(false);
    } finally {
      release();
    }
    for (const role of ['dialog', 'menu']) {
      const overlay = document.createElement('div');
      overlay.setAttribute('role', role);
      host.appendChild(overlay);
      expect(press('b').defaultPrevented).toBe(false);
      overlay.remove();
    }
    const select = host.querySelector('select')!;
    select.focus();
    expect(press('b').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(select);
    expect(search.value).toBe('');
    select.blur();
    press('Ä');
    expect(search.value).toBe('Ä');
  });

  it('filters by path and pin, keeps sort persistence, and isolates row controls', async () => {
    await render();
    const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(search, 'Projects');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(host.querySelectorAll('.local-repositories-view__row')).toHaveLength(1);
    expect(host.textContent).toContain('Beta');
    expect(repositoryActivityDemand.has(first)).toBe(false);
    expect(repositoryActivityDemand.has(second)).toBe(true);

    const pinnedFilter = host.querySelector<HTMLButtonElement>('.local-repositories-view__toolbar > button')!;
    await click(pinnedFilter);
    expect(host.querySelectorAll('.local-repositories-view__row')).toHaveLength(0);
    expect(repositoryActivityDemand.has(first)).toBe(false);
    expect(repositoryActivityDemand.has(second)).toBe(false);
    await click(pinnedFilter);
    await click(host.querySelector('.local-repositories-view__row-action'));
    expect(repository.onToggleRepoPin).toHaveBeenCalledWith(second);
    expect(repository.onSwitchRepo).not.toHaveBeenCalled();

    const sort = host.querySelector<HTMLSelectElement>('.local-repositories-view__toolbar select')!;
    await act(async () => {
      sort.value = 'nameAsc';
      sort.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(repository.onSetRepoSortBy).toHaveBeenCalledWith('nameAsc');
  });

  it('uses the shared context menu for safe actions without selecting a row', async () => {
    const openFolder = vi.spyOn(gitClient, 'openRepositoryPath').mockResolvedValue({ success: true });
    const openExternal = vi.spyOn(appClient, 'openExternalUrl').mockResolvedValue({ success: true });
    await render();
    const rows = host.querySelectorAll('.local-repositories-view__row');
    await act(async () => rows[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
    expect(document.querySelectorAll('.repo-list-context-menu')).toHaveLength(1);
    const actions = Array.from(document.querySelectorAll<HTMLButtonElement>('.repo-list-context-action'));
    await click(actions.find((button) => button.textContent?.includes('Im Dateimanager')) || null);
    expect(openFolder).toHaveBeenCalledWith({ action: 'open', repoPath: first });
    expect(repository.onSwitchRepo).not.toHaveBeenCalled();

    await act(async () => rows[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
    await click(
      Array.from(document.querySelectorAll<HTMLButtonElement>('.repo-list-context-action')).find((button) =>
        button.textContent?.includes('Remote im Browser'),
      ) || null,
    );
    expect(openExternal).toHaveBeenCalledWith('https://github.com/team/alpha.git');

    await act(async () => rows[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
    expect(Array.from(document.querySelectorAll('.repo-list-context-action')).some((button) => button.textContent?.includes('Remote im Browser'))).toBe(false);
    await click(
      Array.from(document.querySelectorAll<HTMLButtonElement>('.repo-list-context-action')).find((button) =>
        button.textContent?.includes('Aus Liste entfernen'),
      ) || null,
    );
    expect(repository.onCloseRepo).toHaveBeenCalledWith(second);
    expect(repository.onSwitchRepo).not.toHaveBeenCalled();
  });

  it('reuses add and clone workflows from the page header', async () => {
    await render();
    const actions = host.querySelectorAll('.local-repositories-view__hero-actions button');
    await click(actions[0]);
    await click(actions[1]);
    expect(repository.onOpenFolder).toHaveBeenCalledTimes(1);
    expect(repository.onCloneByUrl).toHaveBeenCalledTimes(1);
  });
  it('opens remote configuration only after the selected repository is activated', async () => {
    await render();
    const row = host.querySelectorAll('.local-repositories-view__row')[1];
    await act(async () => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 })));
    await click(
      Array.from(document.querySelectorAll<HTMLButtonElement>('.repo-list-context-action')).find((button) =>
        button.textContent?.includes('Remote-Konfiguration'),
      ) ?? null,
    );
    expect(repository.onSwitchRepo).toHaveBeenCalledWith(second);
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(onOpenRemoteConfig).toHaveBeenCalledOnce();
    expect(onOpenRunConfig).not.toHaveBeenCalled();
  });
});
