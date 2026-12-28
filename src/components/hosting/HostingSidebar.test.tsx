// @vitest-environment jsdom
import { act, createElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostedRepository, HostingConnection } from '@/types/hostingDtos';
import type { RemotePreferences } from '@/types/remoteTransfers';
import { HostingSidebar } from './HostingSidebar';
import { useHostingState } from './hostingState';
import { notifyRemoteSyncSuccess } from '@/data/remoteSyncEvents';
import { appClient } from '@/services/appClient';

const mocks = vi.hoisted(() => ({
  request: vi.fn<(operation: string, input?: unknown) => Promise<unknown>>(),
  transfer: vi.fn<(operation: string, input?: unknown) => Promise<unknown>>(),
  setTab: vi.fn(),
  openRemotes: vi.fn(),
  remoteCollapsed: false,
  toggleRemote: vi.fn(),
  toast: vi.fn(),
  activeTab: 'repo',
  session: 0,
}));
vi.mock('@/services/hostingClient', () => ({
  hostingClient: { request: mocks.request, sessionVersion: () => mocks.session },
  transferClient: { request: mocks.transfer },
}));
vi.mock('@/contexts/AppStateContext', () => ({
  useOptionalRepositoryContext: () => ({ onToast: mocks.toast }),
  useGitStore: (selector: (value: unknown) => unknown) => selector({ activeRepo: 'C:/Code/project', onToast: mocks.toast }),
  useUIStore: (selector: (value: unknown) => unknown) =>
    selector({
      activeTab: mocks.activeTab,
      setActiveTab: mocks.setTab,
      onOpenRemoteConfig: mocks.openRemotes,
      isRemotePanelCollapsed: mocks.remoteCollapsed,
      onToggleRemotePanelCollapsed: mocks.toggleRemote,
    }),
}));

const connection = (id: string, provider: HostingConnection['provider'], baseUrl: string): HostingConnection => ({
  id,
  provider,
  baseUrl,
  apiBaseUrl: `${baseUrl}/api`,
  label: `${provider} · ${id}`,
  username: id,
  userId: id,
  authenticated: true,
  hasCredentials: true,
});
const repository = (account: HostingConnection): HostedRepository => ({
  ref: { connectionId: account.id, repositoryId: '12', fullPath: 'team/project' },
  name: 'project',
  fullName: 'team/project',
  cloneUrl: `${account.baseUrl}/team/project.git`,
  htmlUrl: `${account.baseUrl}/team/project`,
  private: true,
  description: '',
  defaultBranch: 'main',
  fork: false,
});

describe('hosting sidebar navigation', () => {
  let host: HTMLDivElement;
  let root: Root;
  let accounts: HostingConnection[];
  let repos: HostedRepository[];
  let preferences: RemotePreferences;
  let saveError: Error | undefined;
  const button = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find((element) => element.textContent?.trim() === label)!;
  const render = (local = true) => act(async () => root.render(createElement(HostingSidebar, { local })));
  const browserButton = () => host.querySelector<HTMLButtonElement>('button[aria-label="Open remote in browser"]');
  const accountReads = () => mocks.request.mock.calls.filter(([operation]) => operation === 'connections').length;
  const click = async (label: string) => {
    expect(button(label)).toBeTruthy();
    await act(async () => button(label).click());
  };
  const choose = async (index: number) => {
    const select = host.querySelector<HTMLSelectElement>('select[aria-label="Hosting target"]')!;
    expect(select).toBeTruthy();
    await act(async () => {
      select.value = String(index);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const expectNoTransfers = () => {
    expect(mocks.transfer.mock.calls.every(([operation]) => ['getRemotes', 'getPreferences', 'setPreferences'].includes(operation))).toBe(true);
  };

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    vi.clearAllMocks();
    mocks.setTab.mockImplementation((_tab: string, afterNavigation: () => void) => afterNavigation());
    mocks.activeTab = 'repo';
    mocks.remoteCollapsed = false;
    mocks.session = 0;
    accounts = [connection('personal', 'github', 'https://github.com')];
    repos = accounts.map(repository);
    preferences = {};
    saveError = undefined;
    useHostingState.setState({ connections: [], selected: null, section: 'repositories', connectionFilter: '', revision: 0 });
    mocks.request.mockImplementation(async (operation, rawInput) => {
      const input = rawInput as { connectionId?: string; url?: string; repository?: HostedRepository['ref'] } | undefined;
      if (operation === 'connections') return accounts;
      if (operation === 'resolveRepository') return repos.find((repo) => repo.ref.connectionId === input?.connectionId && repo.cloneUrl === input?.url) ?? null;
      if (operation === 'repository') return repos.find((repo) => repo.ref.connectionId === input?.repository?.connectionId);
      throw new Error(`Unexpected hosting operation: ${operation}`);
    });
    mocks.transfer.mockImplementation(async (operation, rawInput) => {
      if (operation === 'getRemotes')
        return {
          repoPath: 'C:/Code/project',
          branch: 'main',
          upstream: { remote: 'origin', branch: 'main' },
          defaultPushRemote: 'origin',
          supportsPushUrlIsolation: true,
          remotes: repos.map((repo, index) => ({ name: index ? `backup-${index}` : 'origin', fetchUrls: [repo.cloneUrl], pushUrls: [repo.cloneUrl] })),
        };
      if (operation === 'getPreferences') return preferences;
      if (operation === 'setPreferences') {
        if (saveError) throw saveError;
        preferences = (rawInput as { preferences: RemotePreferences }).preferences;
        return preferences;
      }
      throw new Error(`Unexpected transfer operation: ${operation}`);
    });
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it('shows one target without redundant selection and opens its features or remote configuration without a transfer', async () => {
    await render();
    expect(button('Accounts & servers')).toBeUndefined();
    expect(host.querySelector('select')).toBeNull();
    expect(host.textContent).toContain('team/project');
    expect(host.textContent).toContain('github.com');
    expect(host.textContent).toContain('@personal');
    mocks.setTab.mockImplementationOnce(() => {});
    await click('GitHub Actions');
    expect(mocks.setTab).toHaveBeenCalledExactlyOnceWith('hosting', expect.any(Function));
    expect(useHostingState.getState().selected).toBeNull();
    expect(useHostingState.getState().section).toBe('repositories');
    act(() => mocks.setTab.mock.calls[0][1]());
    expect(useHostingState.getState().selected?.ref).toEqual(repos[0].ref);
    expect(useHostingState.getState().section).toBe('ci');
    mocks.setTab.mockClear();
    await click('Remote configuration');
    expect(mocks.openRemotes).toHaveBeenCalledOnce();
    expect(mocks.setTab).not.toHaveBeenCalled();
    expectNoTransfers();
  });

  it('opens the provider page externally without switching tabs and selects the local project only after navigation is confirmed', async () => {
    const open = vi.spyOn(appClient, 'openExternalUrl').mockResolvedValue({ success: true });
    repos[0].htmlUrl = 'https://github.com/team/renamed';
    await render();
    await act(async () => browserButton()!.click());
    expect(open).toHaveBeenCalledExactlyOnceWith(repos[0].htmlUrl);
    expect(mocks.setTab).not.toHaveBeenCalled();
    mocks.setTab.mockImplementationOnce(() => {});
    await click('Overview');
    expect(mocks.setTab).toHaveBeenCalledExactlyOnceWith('hosting', expect.any(Function));
    expect(useHostingState.getState().selected).toBeNull();
    act(() => mocks.setTab.mock.calls[0][1]());
    expect(useHostingState.getState().selected?.ref).toEqual(repos[0].ref);
    expect(useHostingState.getState().section).toBe('overview');
    expectNoTransfers();
  });

  it('allows opening a single remote without a hosting account and hides credentials', async () => {
    const open = vi.spyOn(appClient, 'openExternalUrl').mockResolvedValue({ success: true });
    accounts = [];
    repos[0].cloneUrl = 'https://user:secret@forge.example:3443/git/team/project.git?token=secret';
    await render();
    expect(host.innerHTML).not.toContain('secret');
    expect(button('Overview')).toBeUndefined();
    await act(async () => browserButton()!.click());
    expect(open).toHaveBeenCalledExactlyOnceWith('https://forge.example:3443/git/team/project');
    expectNoTransfers();
  });

  it('recognizes HTTPS fetch and SSH push addresses for the same project without a hosting account', async () => {
    accounts = [];
    const request = mocks.transfer.getMockImplementation()!;
    mocks.transfer.mockImplementation(async (op, input) =>
      op === 'getRemotes'
        ? {
            remotes: [{ name: 'origin', fetchUrls: [repos[0].cloneUrl], pushUrls: ['git@github.com:team/project.git'] }],
          }
        : request(op, input),
    );
    await render();
    expect(browserButton()?.title).toContain('https://github.com/team/project');
  });

  it('avoids guessing which remote to open without a hosting account', async () => {
    accounts = [];
    repos.push({ ...repos[0], cloneUrl: 'git@forge.example:team/mirror.git' });
    await render();
    expect(browserButton()).toBeNull();
  });

  it('shares one account read across mounted consumers on startup and each refresh', async () => {
    await act(async () =>
      root.render(
        <StrictMode>
          <HostingSidebar local />
          <HostingSidebar />
        </StrictMode>,
      ),
    );
    expect(accountReads()).toBe(1);
    expect(host.textContent).toContain('@personal');
    accounts = [{ ...accounts[0], username: 'renamed' }];
    await act(async () => useHostingState.getState().refresh());
    expect(accountReads()).toBe(2);
    expect(host.textContent).toContain('@renamed');
    await act(async () => root.render(null));
    await render();
    expect(accountReads()).toBe(3);
  });

  it.each(['refresh', 'session change'])('ignores a previous account list that arrives after a %s', async (change) => {
    let finish!: (value: HostingConnection[]) => void;
    const old = new Promise<HostingConnection[]>((resolve) => {
      finish = resolve;
    });
    const previous = accounts;
    const normalRequest = mocks.request.getMockImplementation()!;
    let firstRead = true;
    mocks.request.mockImplementation(async (operation, input) => {
      if (operation === 'connections' && firstRead) {
        firstRead = false;
        return old;
      }
      return normalRequest(operation, input);
    });
    await render();
    accounts = [{ ...accounts[0], username: 'current' }];
    if (change === 'refresh') await act(async () => useHostingState.getState().refresh());
    else {
      mocks.session++;
      await render();
    }
    expect(host.textContent).toContain('@current');
    await act(async () => finish(previous));
    expect(accountReads()).toBe(2);
    expect(useHostingState.getState().connections).toEqual(accounts);
    expect(host.textContent).toContain('@current');
  });

  it('reads the authenticated account once after a saved session has been restored', async () => {
    accounts = [{ ...connection('saved', 'github', 'https://github.com'), authenticated: false }];
    repos = accounts.map(repository);
    const normalRequest = mocks.request.getMockImplementation()!;
    let restored!: () => void;
    const restoration = new Promise<void>((resolve) => {
      restored = resolve;
    });
    mocks.request.mockImplementation(async (operation, input) => {
      if (operation !== 'capabilities') return normalRequest(operation, input);
      await restoration;
      accounts = [{ ...accounts[0], authenticated: true }];
      return {};
    });

    await render();
    expect(accountReads()).toBe(1);
    expect(useHostingState.getState().connections[0].authenticated).toBe(false);
    await act(async () =>
      root.render(
        <>
          <HostingSidebar local />
          <HostingSidebar />
        </>,
      ),
    );
    expect(accountReads()).toBe(1);
    await act(async () => restored());
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'capabilities')).toHaveLength(1);
    expect(accountReads()).toBe(2);
    expect(host.textContent).toContain('@saved');
  });

  it('recovers a failed hosting target after a successful sync, and keeps a healthy target mounted on later syncs', async () => {
    const normalRequest = mocks.transfer.getMockImplementation()!;
    mocks.transfer.mockImplementation(async (operation, input) => {
      if (operation === 'getRemotes') throw new Error('value.split is not a function');
      return normalRequest(operation, input);
    });
    await render();
    expect(host.textContent).toContain('value.split is not a function');
    mocks.transfer.mockImplementation(normalRequest);
    const count = () => mocks.transfer.mock.calls.filter(([operation]) => operation === 'getRemotes').length;
    const before = count();
    await act(async () => notifyRemoteSyncSuccess('C:/Code/other', 'origin'));
    expect(count()).toBe(before);
    await act(async () => notifyRemoteSyncSuccess('C:/Code/project', 'origin'));
    expect(host.textContent).not.toContain('value.split is not a function');
    expect(host.textContent).toContain('team/project');
    expect(count()).toBe(before + 1);
    const target = host.querySelector('.hosting-sidebar__target');
    expect(target).not.toBeNull();
    await act(async () => notifyRemoteSyncSuccess('C:/Code/project', 'origin'));
    expect(count()).toBe(before + 1);
    expect(host.querySelector('.hosting-sidebar__target')).toBe(target);
  });

  it('ignores a stale startup failure that arrives after the hosting target recovers from a sync', async () => {
    const normalRequest = mocks.transfer.getMockImplementation()!;
    let rejectOld!: (reason: Error) => void;
    const pending = new Promise<never>((_resolve, reject) => {
      rejectOld = reject;
    });
    mocks.transfer.mockImplementation(async (operation, input) => (operation === 'getRemotes' ? pending : normalRequest(operation, input)));
    await render();
    expect(host.textContent).toContain('Loading hosting target');
    mocks.transfer.mockImplementation(normalRequest);
    await act(async () => notifyRemoteSyncSuccess('C:/Code/project', 'origin'));
    expect(host.textContent).toContain('team/project');
    await act(async () => {
      rejectOld(new Error('value.split is not a function'));
    });
    expect(host.textContent).not.toContain('value.split is not a function');
    expect(host.textContent).toContain('team/project');
  });

  it('keeps complete target identities across providers, servers and accounts with the same repository ID and namespace', async () => {
    const open = vi.spyOn(appClient, 'openExternalUrl').mockResolvedValue({ success: true });
    accounts.push(connection('private', 'forgejo', 'https://forge.example:3443/git'), connection('company', 'gitlab', 'https://gitlab.example'));
    repos = accounts.map(repository);
    preferences = {
      hostingRemote: 'origin',
      hostingRepository: repos[0].ref,
      fetchRemote: 'origin',
      bindings: repos.map((repo, index) => ({ remoteName: index ? `backup-${index}` : 'origin', url: repo.cloneUrl, repository: repo.ref })),
    };
    await render();
    expect(host.querySelectorAll('option')).toHaveLength(3);
    await choose(1);
    expect(preferences.hostingRemote).toBe('backup-1');
    expect(preferences.hostingRepository).toEqual(repos[1].ref);
    expect(preferences.fetchRemote).toBe('origin');
    expect(preferences.bindings).toHaveLength(3);
    expect(host.textContent).toContain('forge.example:3443/git');
    expect(host.textContent).toContain('@private');
    await act(async () => browserButton()!.click());
    expect(open).toHaveBeenCalledExactlyOnceWith('https://forge.example:3443/git/team/project');
    await click('Overview');
    expect(useHostingState.getState().selected?.ref).toEqual(repos[1].ref);
    expect(useHostingState.getState().section).toBe('overview');
    await click('Forgejo Actions');
    expect(useHostingState.getState().selected?.ref).toEqual(repos[1].ref);
    await choose(2);
    await act(async () => browserButton()!.click());
    expect(open).toHaveBeenLastCalledWith('https://gitlab.example/team/project');
    expect(button('Merge Requests')).toBeTruthy();
    await click('Merge Requests');
    expect(useHostingState.getState().selected?.ref).toEqual(repos[2].ref);
    expect(useHostingState.getState().section).toBe('changes');
    expectNoTransfers();
  });

  it('requests an ambiguous target explicitly and preserves it when saving another target fails', async () => {
    accounts.push(connection('work', 'github', 'https://github.com'));
    repos = accounts.map(repository);
    await render();
    expect(host.textContent).toContain('Choose a hosting target');
    expect(browserButton()).toBeNull();
    expect(button('Overview')).toBeUndefined();
    expect(button('Pull Requests')).toBeUndefined();
    await choose(0);
    expect(preferences.hostingRepository).toEqual(repos[0].ref);
    saveError = new Error('Cannot save hosting target');
    await choose(1);
    expect(mocks.toast).toHaveBeenCalledWith('Cannot save hosting target', true);
    expect(preferences.hostingRepository).toEqual(repos[0].ref);
    expect(host.textContent).toContain('@personal');
    expectNoTransfers();
  });

  it('respects the repository collapse preference without hiding global hosting', async () => {
    mocks.remoteCollapsed = true;
    await render();
    expect(button('Hosting').getAttribute('aria-expanded')).toBe('false');
    expect(browserButton()).toBeNull();
    await click('Hosting');
    expect(mocks.toggleRemote).toHaveBeenCalledOnce();
    await render(false);
    expect(button('Hosting').getAttribute('aria-expanded')).toBe('true');
    expect(button('Accounts & servers')).toBeTruthy();
  });

  it('uses the shared collapsible section and highlights the active global hosting destination', async () => {
    mocks.activeTab = 'hosting';
    useHostingState.setState({ section: 'connections' });
    await render(false);
    expect(browserButton()).toBeNull();
    expect(button('Overview')).toBeUndefined();
    expect(button('Accounts & servers').getAttribute('aria-current')).toBe('page');
    expect(button('Repository catalog').hasAttribute('aria-current')).toBe(false);
    await click('Hosting');
    expect(button('Accounts & servers')).toBeUndefined();
    await click('Hosting');
    await click('Repository catalog');
    expect(useHostingState.getState().section).toBe('repositories');
    expectNoTransfers();
  });
});
