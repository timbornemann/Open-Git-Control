// @vitest-environment jsdom
import { I18nProvider } from '@/i18n';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGitStore, useUIStore, type RepositoryContextValue, type UIContextValue } from '@/contexts/AppStateContext';
import { useAppToast } from '@/hooks/useAppToast';
import { publishRepositoryActivity, repositoryActivityKey } from '@/data/repositoryActivityCache';
import { queryClient, readResource } from '@/data/queryClient';
import { gitClient } from '@/services/gitClient';
import { copyTextToClipboard } from '@/utils/clipboard';
import { RepositoryActivityRail } from './RepositoryActivityRail';
import { LocalReposSidebarContent } from './LocalReposSidebarContent';

vi.mock('@/contexts/AppStateContext', () => ({ useGitStore: vi.fn(), useUIStore: vi.fn() }));
vi.mock('@/hooks/useAppToast', () => ({ useAppToast: vi.fn() }));
vi.mock('@/utils/clipboard', () => ({ copyTextToClipboard: vi.fn(async () => true) }));

describe('repository activity rail', () => {
  let host: HTMLDivElement;
  let root: Root;
  let repository: RepositoryContextValue;
  const switchRepo = vi.fn();
  const openWorkspace = vi.fn();
  const toggleSidebar = vi.fn();
  const togglePin = vi.fn();
  const analytics = vi.fn();
  const remoteConfig = vi.fn();
  const toast = vi.fn();
  const render = () => act(async () => root.render(createElement(I18nProvider, { language: 'de', children: createElement(RepositoryActivityRail) })));
  const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('button')];
  const paths = () => buttons().map((button) => button.dataset.repositoryActivityPath);
  const pinned = { pinned: true, lastOpened: 1, createdAt: 1 };
  const click = (index = 0) => act(async () => buttons()[index].click());
  const rightClick = (index = 0) => act(async () => buttons()[index].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  const item = (action: string) => document.querySelector<HTMLButtonElement>(`[role="menu"] [data-tutorial="repo-action-${action}"]`);
  const choose = (action: string) => act(async () => item(action)!.click());

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    switchRepo.mockReset().mockResolvedValue(true);
    openWorkspace.mockReset();
    toggleSidebar.mockReset();
    togglePin.mockReset();
    analytics.mockReset();
    remoteConfig.mockReset();
    toast.mockReset();
    repository = {
      openRepos: ['/work/Alpha', '/work/Beta'],
      activeRepo: '/work/Alpha',
      repoMeta: {},
      onToggleRepoPin: togglePin,
      isRestoringRepos: true,
      onSwitchRepo: switchRepo,
      onOpenRepoWorkspace: openWorkspace,
    } as unknown as RepositoryContextValue;
    vi.mocked(useGitStore).mockImplementation((selector) => selector(repository));
    vi.mocked(useUIStore).mockImplementation((selector) =>
      selector({ onToggleSidebar: toggleSidebar, onOpenRepositoryAnalytics: analytics, onOpenRemoteConfig: remoteConfig } as unknown as UIContextValue),
    );
    vi.mocked(useAppToast).mockReturnValue(toast);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it('hides unpinned repositories with unknown or clean status, including the active repository', async () => {
    await render();
    expect(host.childElementCount).toBe(0);
    await act(async () => publishRepositoryActivity('/work/Alpha', 0));
    expect(host.childElementCount).toBe(0);
    expect(switchRepo).not.toHaveBeenCalled();
  });

  it('shows pins immediately during restoration and distinguishes an unknown count from a clean working tree', async () => {
    repository.repoMeta = { '/work/Alpha': pinned, '/work/Closed': pinned };
    await render();
    expect(paths()).toEqual(['/work/Alpha']);
    const [button] = buttons();
    expect(button.title).toContain('Änderungsstatus unbekannt');
    expect(button.getAttribute('aria-label')).toContain('Angeheftet');
    expect(button.querySelector('.repository-activity-pin')).toBeTruthy();
    expect(button.querySelector('.repository-activity-count')).toBeNull();
    await act(async () => publishRepositoryActivity('/work/Alpha', 0));
    expect(buttons()[0]).toBe(button);
    expect(button.title).toContain('0 geänderte Dateien');
    expect(button.querySelector('.repository-activity-count')).toBeNull();
    await click();
    expect(switchRepo).toHaveBeenCalledWith('/work/Alpha');
    expect(openWorkspace).toHaveBeenCalledOnce();
  });

  it('keeps a single list ordered by changed files, then name and path, as counts and pins change', async () => {
    repository.openRepos = ['/z/Beta', '/a/Beta', '/work/Alpha', '/work/Delta', '/work/Gamma'];
    repository.repoMeta = { '/z/Beta': pinned, '/a/Beta': pinned, '/work/Delta': pinned };
    repository.openRepos.forEach((path, index) => publishRepositoryActivity(path, [0, 0, 2, 2, 5][index]));
    await render();
    expect(paths()).toEqual(['/work/Gamma', '/work/Alpha', '/work/Delta', '/a/Beta', '/z/Beta']);
    expect(buttons()[2].querySelector('.repository-activity-count')?.textContent).toBe('2');
    expect(buttons()[2].querySelector('.repository-activity-pin')).toBeTruthy();
    expect(buttons()[0].querySelector('.repository-activity-pin')).toBeNull();

    await act(async () => publishRepositoryActivity('/z/Beta', 8));
    expect(paths()).toEqual(['/z/Beta', '/work/Gamma', '/work/Alpha', '/work/Delta', '/a/Beta']);
    await act(async () => publishRepositoryActivity('/z/Beta', 0));
    expect(paths().at(-1)).toBe('/z/Beta');
    repository.repoMeta = { '/a/Beta': pinned };
    await render();
    expect(paths()).toEqual(['/work/Gamma', '/work/Alpha', '/work/Delta', '/a/Beta']);
    expect(buttons()[2].querySelector('.repository-activity-pin')).toBeNull();
    repository.repoMeta = { '/z/Beta': pinned, '/a/Beta': pinned };
    await render();
    expect(paths().slice(-2)).toEqual(['/a/Beta', '/z/Beta']);
  });

  it.each([1, 5, 8])('renders all %i dirty repositories in the bounded scroll container', async (count) => {
    repository.openRepos = Array.from({ length: count }, (_, index) => `/work/Repo${index}`);
    repository.openRepos.forEach((path, index) => publishRepositoryActivity(path, index + 1));
    await render();
    expect(buttons()).toHaveLength(count);
    expect(host.querySelectorAll('.repository-activity-rail')).toHaveLength(1);
    expect(buttons()[0].title).toContain(count === 1 ? '1 geänderte Datei' : `${count} geänderte Dateien`);
    expect(switchRepo).not.toHaveBeenCalled();
  });

  it('sorts by count then name/path and highlights the active repo independently of the current tab', async () => {
    repository.openRepos = ['/z/Beta', '/a/Beta', '/work/Alpha'];
    repository.openRepos.forEach((path) => publishRepositoryActivity(path, 2));
    await render();
    expect(buttons().map((button) => button.title.split('\n')[1])).toEqual(['/work/Alpha', '/a/Beta', '/z/Beta']);
    expect(buttons()[0].getAttribute('aria-current')).toBe('true');
    expect(buttons()[0].classList.contains('active')).toBe(true);
    expect(buttons()[0].querySelector('.repository-activity-initial')?.textContent).toBe('AL');
    await act(async () => publishRepositoryActivity('/z/Beta', 12345));
    expect(buttons()[0].title).toContain('/z/Beta');
    expect(buttons()[0].querySelector('.repository-activity-count')?.textContent).toBe('12.345');
    await act(async () => publishRepositoryActivity('/work/Alpha', 0));
    expect(buttons()).toHaveLength(2);
  });

  it('pins the right-clicked repository across a reorder and can unpin it while clean without switching', async () => {
    publishRepositoryActivity('/work/Alpha', 4);
    publishRepositoryActivity('/work/Beta', 1);
    await render();
    await rightClick(1);
    expect(item('pin')?.textContent).toBe('Repo anheften');
    expect(item('remove')).toBeNull();
    expect(document.activeElement).toBe(item('pin'));
    await act(async () => publishRepositoryActivity('/work/Beta', 8));
    await choose('pin');
    expect(togglePin).toHaveBeenCalledWith('/work/Beta');
    expect(document.querySelector('[role="menu"]')).toBeNull();
    repository.repoMeta = { '/work/Beta': pinned };
    await render();
    await act(async () => publishRepositoryActivity('/work/Beta', 0));
    expect(buttons()[1].querySelector('.repository-activity-pin')?.tagName).toBe('SPAN');
    await rightClick(1);
    expect(item('pin')?.textContent).toBe('Pin entfernen');
    await choose('pin');
    expect(togglePin).toHaveBeenNthCalledWith(2, '/work/Beta');
    repository.repoMeta = {};
    await render();
    expect(paths()).toEqual(['/work/Alpha']);
    expect(switchRepo).not.toHaveBeenCalled();
  });

  it('can pin the active repository from the local sidebar even when it has no changes', async () => {
    publishRepositoryActivity('/work/Alpha', 0);
    await act(async () =>
      root.render(
        <I18nProvider language="de">
          <RepositoryActivityRail />
          <LocalReposSidebarContent
            activeRepo="/work/Alpha"
            count={2}
            isRestoringRepos={false}
            onOpenRepoTab={openWorkspace}
            onOpenFolder={vi.fn()}
            onCloneByUrl={vi.fn()}
          />
        </I18nProvider>,
      ),
    );
    expect(host.querySelector('.repository-activity-button')).toBeNull();
    await rightClick();
    await choose('pin');
    expect(togglePin).toHaveBeenCalledExactlyOnceWith('/work/Alpha');
    expect(switchRepo).not.toHaveBeenCalled();
    expect(openWorkspace).not.toHaveBeenCalled();
  });

  it('uses the menu target for folder and clipboard actions and only opens views after switching successfully', async () => {
    const openPath = vi.spyOn(gitClient, 'openRepositoryPath').mockResolvedValue({ success: true });
    publishRepositoryActivity('/work/Beta', 3);
    await render();
    await rightClick();
    await choose('folder');
    expect(openPath).toHaveBeenCalledWith({ action: 'open', repoPath: '/work/Beta' });
    await rightClick();
    await choose('copy');
    expect(copyTextToClipboard).toHaveBeenCalledWith('/work/Beta');
    expect(switchRepo).not.toHaveBeenCalled();

    switchRepo.mockResolvedValueOnce(false);
    await rightClick();
    await choose('analytics');
    expect(analytics).not.toHaveBeenCalled();
    await rightClick();
    await choose('analytics');
    expect(switchRepo).toHaveBeenCalledWith('/work/Beta');
    expect(analytics).toHaveBeenCalledExactlyOnceWith();
    await rightClick();
    await choose('remote');
    expect(remoteConfig).toHaveBeenCalledExactlyOnceWith();
    expect(openWorkspace).not.toHaveBeenCalled();
  });

  it('supports keyboard navigation, restores focus on Escape and forgets a disappearing target', async () => {
    const press = (key: string) =>
      act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
    publishRepositoryActivity('/work/Beta', 1);
    await render();
    buttons()[0].focus();
    await press('ContextMenu');
    expect(document.activeElement).toBe(item('pin'));
    await press('ArrowDown');
    expect(document.activeElement).toBe(item('open'));
    await press('Escape');
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(buttons()[0]);
    await rightClick();
    await act(async () => publishRepositoryActivity('/work/Beta', 0));
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await act(async () => publishRepositoryActivity('/work/Beta', 1));
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('keeps stale entries visible with a failure tooltip', async () => {
    publishRepositoryActivity('/work/Alpha', 3);
    await render();
    await act(async () => {
      await readResource(repositoryActivityKey('/work/Alpha'), async () => ({ success: false, error: 'offline' }), { force: true, automaticRefresh: false });
    });
    expect(buttons()).toHaveLength(1);
    expect(buttons()[0].title).toContain('Aktualisierung fehlgeschlagen');
  });

  it('only navigates on successful switching and preserves collapsed sidebar state', async () => {
    publishRepositoryActivity('/work/Alpha', 1);
    switchRepo.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(true);
    await render();
    await click();
    expect(openWorkspace).not.toHaveBeenCalled();
    await click();
    expect(toast).toHaveBeenCalledWith('Unavailable', true);
    expect(openWorkspace).not.toHaveBeenCalled();
    await click();
    expect(openWorkspace).toHaveBeenCalledOnce();
    expect(toggleSidebar).not.toHaveBeenCalled();
  });

  it('guards repeated clicks while preserving focus, then removes closed entries', async () => {
    let resolve!: (value: boolean) => void;
    switchRepo.mockReturnValue(
      new Promise<boolean>((done) => {
        resolve = done;
      }),
    );
    publishRepositoryActivity('/work/Alpha', 1);
    publishRepositoryActivity('/work/Beta', 1);
    await render();
    await click();
    await click(1);
    expect(switchRepo).toHaveBeenCalledOnce();
    expect(buttons()[0].getAttribute('aria-disabled')).toBe('true');
    await act(async () => resolve(true));
    repository.openRepos = ['/work/Beta'];
    await render();
    expect(buttons()).toHaveLength(1);
    expect(queryClient.getQueryData(repositoryActivityKey('/work/Alpha'))).toBeUndefined();
  });
});
