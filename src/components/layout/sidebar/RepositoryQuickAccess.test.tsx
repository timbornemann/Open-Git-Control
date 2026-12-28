// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateSlicesProvider, type AppStateSlicesValue } from '@/contexts/AppStateContext';
import { I18nProvider } from '@/i18n';
import { RepositoryQuickAccess } from './RepositoryQuickAccess';

const selectActiveRepositoryProject = vi.fn();
vi.mock('@/contexts/ProjectPlannerContext', () => ({ useProjectPlanner: () => ({ selectActiveRepositoryProject }) }));

describe('repository quick access', () => {
  let host: HTMLDivElement;
  let root: Root;
  const ui = {
    setActiveTab: vi.fn(),
    onToggleRepoPanelCollapsed: vi.fn(),
    onOpenRepositoryAnalytics: vi.fn(),
    onOpenRunConfig: vi.fn(),
    onOpenSecretScanAllowlist: vi.fn(),
    onOpenReleaseCreator: vi.fn(),
  };
  const openWorkspace = vi.fn();
  const cleanup = vi.fn();
  const openRunConsole = vi.fn();
  const startRun = vi.fn();
  const button = (label: string) => [...host.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  const click = (label: string) => {
    const item = button(label);
    expect(item, label).toBeDefined();
    act(() => item!.click());
  };
  const render = (page?: string, status?: 'running' | 'succeeded', consoleOpen = false, collapsed = false) => {
    const activeRepo = 'C:/Projects/Alpha';
    const value = {
      repository: { activeRepo },
      ui: { activeTab: 'repo', isRepoPanelCollapsed: collapsed, ...ui, ...(page && { [page]: true }) },
      repositoryRun: {
        runState: status ? { repoPath: activeRepo, status } : null,
        isRunConsoleOpen: consoleOpen,
        openRunConsole,
        startRun,
      },
      settings: {},
      workflow: {},
    } as unknown as AppStateSlicesValue;
    act(() =>
      root.render(
        <I18nProvider language="en">
          <AppStateSlicesProvider value={value}>
            <RepositoryQuickAccess onOpenWorkspace={openWorkspace} onCleanup={cleanup} />
          </AppStateSlicesProvider>
        </I18nProvider>,
      ),
    );
  };
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it('opens local tools without requiring hosting or passing click events as navigation arguments', () => {
    render();
    expect(button('Back to repository')).toBeUndefined();
    expect(button('Open console')).toBeUndefined();
    expect(button('Open latest run')).toBeUndefined();
    for (const [label, action] of [
      ['Statistics & analytics', ui.onOpenRepositoryAnalytics],
      ['Run configuration', ui.onOpenRunConfig],
      ['Secret-scan allowlist', ui.onOpenSecretScanAllowlist],
      ['Create release', ui.onOpenReleaseCreator],
      ['Clean up branches …', cleanup],
    ] as const) {
      click(label);
      expect(action).toHaveBeenCalledExactlyOnceWith();
    }
    expect(ui.setActiveTab).not.toHaveBeenCalled();
    expect(startRun).not.toHaveBeenCalled();
  });

  it('selects the active repository project only after the editor confirms navigation', () => {
    render();
    click('Project planning');
    expect(ui.setActiveTab).toHaveBeenCalledExactlyOnceWith('planner', expect.any(Function));
    expect(selectActiveRepositoryProject).not.toHaveBeenCalled();
    act(() => ui.setActiveTab.mock.calls[0][1]());
    expect(selectActiveRepositoryProject).toHaveBeenCalledExactlyOnceWith();
  });

  it.each([
    ['isRunConfigOpen', 'Run configuration'],
    ['isSecretScanAllowlistOpen', 'Secret-scan allowlist'],
    ['isReleaseCreatorOpen', 'Create release'],
    ['isRemoteConfigOpen', null],
    ['isRepositoryPublicationOpen', null],
  ])('offers a return link and prioritizes %s over the console', (page, label) => {
    render(page!, 'running', true);
    const current = [...host.querySelectorAll('[aria-current="page"]')].map((item) => item.textContent?.trim());
    expect(current).toEqual(label ? [label] : []);
    click('Back to repository');
    expect(openWorkspace).toHaveBeenCalledExactlyOnceWith();
    expect(openRunConsole).not.toHaveBeenCalled();
  });

  it('opens an existing or completed run without starting a command and tracks console visibility', () => {
    render(undefined, 'running');
    expect(button('Back to repository')).toBeUndefined();
    click('Open console');
    expect(openRunConsole).toHaveBeenCalledExactlyOnceWith();
    render(undefined, 'succeeded', true);
    expect(button('Open console')).toBeUndefined();
    expect(button('Open latest run')?.getAttribute('aria-current')).toBe('page');
    click('Open latest run');
    expect(openRunConsole).toHaveBeenNthCalledWith(2);
    click('Back to repository');
    expect(openWorkspace).toHaveBeenCalledExactlyOnceWith();
    expect(startRun).not.toHaveBeenCalled();
  });

  it('collapses the navigation and restores the current page when expanded', () => {
    render('isRunConfigOpen');
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Quick access');
    click('Quick access');
    expect(ui.onToggleRepoPanelCollapsed).toHaveBeenCalledOnce();
    render('isRunConfigOpen', undefined, false, true);
    expect(button('Quick access')?.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('nav')).toBeNull();
    click('Quick access');
    expect(ui.onToggleRepoPanelCollapsed).toHaveBeenCalledTimes(2);
    render('isRunConfigOpen');
    expect(button('Quick access')?.getAttribute('aria-expanded')).toBe('true');
    expect(button('Run configuration')?.getAttribute('aria-current')).toBe('page');
  });
});
