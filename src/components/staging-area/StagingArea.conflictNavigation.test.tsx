// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/app/state/defaultSettings';
import { AppStateSlicesProvider, type AppStateSlicesValue } from '@/contexts/AppStateContext';
import { gitClient } from '@/services/gitClient';
import { StagingArea } from './StagingArea';

it('keeps an edited conflict on screen when the repository status or HEAD becomes unavailable', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const repo = 'C:/conflicted';
  const path = 'example.txt';
  const status = { staged: [], unstaged: [], untracked: [] };
  const contexts = { settings: {}, repository: { activeRepo: repo }, repositoryRun: {}, workflow: {}, ui: {} } as unknown as AppStateSlicesValue;
  const refresh = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn();
  vi.spyOn(gitClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(gitClient, 'getSequencerState').mockResolvedValue({ success: true, data: { operation: 'merge' } });
  vi.spyOn(gitClient, 'readRepoFile').mockResolvedValue({ success: true, data: '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> topic\n' });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const render = (available: boolean, headProblem = false) =>
    act(async () =>
      root.render(
        <AppStateSlicesProvider value={contexts}>
          <StagingArea
            repoPath={repo}
            settings={DEFAULT_SETTINGS}
            viewMode="conflictOnly"
            initialConflictPath={path}
            workingTreeRepoPath={repo}
            workingTreeStatus={available ? status : null}
            workingTreeStatusRaw={available ? 'UU example.txt' : ''}
            onRefreshWorkingTree={refresh}
            onCloseConflictResolver={close}
            headProblemNotice={headProblem ? <div data-head-problem /> : undefined}
          />
        </AppStateSlicesProvider>,
      ),
    );
  try {
    await render(true);
    const textarea = host.querySelector('textarea.conflict-manual-textarea')!;
    expect(textarea).toBeInstanceOf(HTMLTextAreaElement);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'my conflict resolution');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(host.querySelector('[data-conflict-dirty=true]')).toBeTruthy();
    for (const headProblem of [false, true]) {
      await render(false, headProblem);
      expect(host.querySelector<HTMLTextAreaElement>('textarea.conflict-manual-textarea')?.value).toBe('my conflict resolution');
      expect(host.querySelector('[data-head-problem]')).toBeNull();
      expect(close).not.toHaveBeenCalled();
    }
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
