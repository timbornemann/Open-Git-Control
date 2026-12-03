// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateSlicesProvider, useRepositoryRunStore, useSettingsStore, useWorkflowStore, type AppStateSlicesValue } from '../AppStateContext';

const createAppStateValue = (
  params: { language?: 'de' | 'en'; onFetch?: () => void; repositoryRun?: Partial<AppStateSlicesValue['repositoryRun']> } = {},
): AppStateSlicesValue =>
  ({
    settings: {
      settings: { language: params.language ?? 'de' },
      settingsTab: 'general',
      onUpdateSettings: vi.fn(),
      onSelectSettingsTab: vi.fn(),
    },
    repository: {
      activeRepo: 'D:/repo',
    },
    repositoryRun: params.repositoryRun ?? {},
    workflow: {
      isGitActionRunning: false,
      activeGitActionLabel: null,
      onFetch: params.onFetch ?? vi.fn(),
    },
    ui: {
      activeTab: 'repo',
      setActiveTab: vi.fn(),
    },
  }) as unknown as AppStateSlicesValue;

const renderAppState = (root: Root, value: AppStateSlicesValue, children: React.ReactNode) => {
  root.render(React.createElement(AppStateSlicesProvider, { value }, children));
};

describe('AppStateSlicesProvider', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it('keeps selector subscribers stable when only action closures change', () => {
    let languageRenderCount = 0;
    let fetchRenderCount = 0;
    let latestFetch: (() => void) | null = null;
    const firstFetch = vi.fn();
    const secondFetch = vi.fn();

    const LanguageProbe = React.memo(() => {
      useSettingsStore((state) => state.settings.language);
      languageRenderCount += 1;
      return null;
    });
    LanguageProbe.displayName = 'LanguageProbe';

    const FetchProbe = React.memo(() => {
      latestFetch = useWorkflowStore((state) => state.onFetch);
      fetchRenderCount += 1;
      return null;
    });
    FetchProbe.displayName = 'FetchProbe';

    const children = React.createElement(React.Fragment, null, React.createElement(LanguageProbe), React.createElement(FetchProbe));

    act(() => renderAppState(root, createAppStateValue({ language: 'de', onFetch: firstFetch }), children));

    expect(languageRenderCount).toBe(1);
    expect(fetchRenderCount).toBe(1);

    act(() => renderAppState(root, createAppStateValue({ language: 'de', onFetch: secondFetch }), children));

    expect(languageRenderCount).toBe(1);
    expect(fetchRenderCount).toBe(1);

    latestFetch?.();
    expect(firstFetch).not.toHaveBeenCalled();
    expect(secondFetch).toHaveBeenCalledTimes(1);

    act(() => renderAppState(root, createAppStateValue({ language: 'en', onFetch: secondFetch }), children));

    expect(languageRenderCount).toBe(2);
    expect(fetchRenderCount).toBe(1);
  });

  it('updates repository run subscribers independently and keeps saved actions current', async () => {
    const consoleStates: boolean[] = [];
    const startActions: AppStateSlicesValue['repositoryRun']['startRun'][] = [];
    let workflowRenders = 0;
    function ConsoleProbe() {
      consoleStates.push(useRepositoryRunStore((state) => state.isRunConsoleOpen));
      return null;
    }
    function StartProbe() {
      startActions.push(useRepositoryRunStore((state) => state.startRun));
      return null;
    }
    function WorkflowProbe() {
      useWorkflowStore((state) => state);
      workflowRenders += 1;
      return null;
    }
    const children = React.createElement(
      React.Fragment,
      null,
      React.createElement(ConsoleProbe),
      React.createElement(StartProbe),
      React.createElement(WorkflowProbe),
    );
    const firstStart = vi.fn().mockResolvedValue(false);
    const secondStart = vi.fn().mockResolvedValue(true);
    act(() => renderAppState(root, createAppStateValue({ repositoryRun: { isRunConsoleOpen: false, startRun: firstStart } }), children));
    act(() => renderAppState(root, createAppStateValue({ repositoryRun: { isRunConsoleOpen: true, startRun: secondStart } }), children));

    expect(consoleStates).toEqual([false, true]);
    expect(workflowRenders).toBe(1);
    expect(startActions).toHaveLength(1);
    await expect(startActions[0]('test')).resolves.toBe(true);
    expect(secondStart).toHaveBeenCalledWith('test');
    expect(firstStart).not.toHaveBeenCalled();
  });
});
