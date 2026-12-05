// @vitest-environment jsdom
import { act, useCallback, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppStateSlicesProvider, type AppStateSlicesValue } from '@/contexts/AppStateContext';
import { useDialogControllers } from '@/components/layout/hooks/useDialogControllers';
import { DEFAULT_SETTINGS } from '@/app/state/defaultSettings';
import { I18nProvider } from '@/i18n';
import { aiClient } from '@/services/aiClient';
import { gitClient } from '@/services/gitClient';
import { clearCommitFormDraftsForTests } from './commitFormDraft';
import { StagingArea } from './StagingArea';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const repo = 'C:/ai-message-staging';
const paths = ['prepared.ts', 'changed.ts'];
const index = new Set<string>();
const toast = vi.fn();
const refreshed = vi.fn();
const currentStatus = () => ({
  staged: paths.filter((path) => index.has(path)).map((path) => ({ path, x: 'M', y: ' ' })),
  unstaged: paths.filter((path) => !index.has(path)).map((path) => ({ path, x: ' ', y: 'M' })),
  untracked: [],
});
let root: Root;
let host: HTMLDivElement;
let dialogs: ReturnType<typeof useDialogControllers>;
let message: ReturnType<typeof deferred<Awaited<ReturnType<typeof aiClient.generateCommitMessage>>>>;
let stagedMessage: ReturnType<typeof deferred<Awaited<ReturnType<typeof aiClient.generateCommitMessageFromStaged>>>>;
let writeBarrier: Promise<void> | null;
let aiJobListener: Parameters<typeof aiClient.onJobEvent>[0];

function Harness({ repoPath = repo }: { repoPath?: string }) {
  dialogs = useDialogControllers();
  const [status, setStatus] = useState(currentStatus);
  const refresh = useCallback(async () => {
    refreshed();
    setStatus(currentStatus());
  }, []);
  const value = {
    settings: { onUpdateSettings: vi.fn(), onSelectSettingsTab: vi.fn() },
    repository: { activeRepo: repoPath, onToast: toast },
    repositoryRun: {},
    ui: { ...dialogs, setActiveTab: vi.fn() },
    workflow: {},
  } as unknown as AppStateSlicesValue;
  return (
    <AppStateSlicesProvider value={value}>
      <StagingArea
        repoPath={repoPath}
        settings={DEFAULT_SETTINGS}
        workingTreeRepoPath={repoPath}
        workingTreeStatus={status}
        workingTreeStatusRaw=""
        onRefreshWorkingTree={refresh}
      />
    </AppStateSlicesProvider>
  );
}

const button = (selector: string) => {
  const element = host.querySelector<HTMLButtonElement>(selector);
  if (!element) throw new Error(`Missing button: ${selector}`);
  return element;
};
const aiMessageButton = () => button('button[title^="Generate commit message"]');
const click = async (element: HTMLButtonElement) => act(async () => element.click());
const finishMessage = async (pending: Promise<void>, source: 'notes' | 'staged' = 'notes') => {
  await act(async () => {
    (source === 'staged' ? stagedMessage : message).resolve({
      success: true,
      data: { title: 'feat: parallel staging', description: 'Generated from the supplied notes.' },
    });
    await pending;
  });
};

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  clearCommitFormDraftsForTests();
  index.clear();
  index.add('prepared.ts');
  toast.mockClear();
  refreshed.mockClear();
  message = deferred();
  stagedMessage = deferred();
  writeBarrier = null;
  vi.spyOn(gitClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(gitClient, 'getStashes').mockResolvedValue({ success: true, data: [] });
  vi.spyOn(gitClient, 'getSequencerState').mockResolvedValue({ success: true, data: { operation: null } });
  vi.spyOn(gitClient, 'getRepositoryHead').mockResolvedValue({ success: true, data: { kind: 'ready', oid: 'a'.repeat(40) } });
  vi.spyOn(gitClient, 'stagePaths').mockImplementation(async (selected) => {
    await writeBarrier;
    selected.forEach((path) => index.add(path));
    return { success: true, data: '' };
  });
  vi.spyOn(gitClient, 'runGitCommandForRepo').mockImplementation(async (_repo, command, ...args) => {
    if (command === 'status') return { success: true, data: `# branch.oid ${'a'.repeat(40)}\n# branch.head main` };
    await writeBarrier;
    if (command === 'add') paths.forEach((path) => index.add(path));
    if (command === 'reset') {
      if (args.includes('HEAD')) index.clear();
      else args.filter((path) => path !== '--').forEach((path) => index.delete(path));
    }
    return { success: true, data: '' };
  });
  vi.spyOn(aiClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(aiClient, 'getAutoCommitState').mockResolvedValue({ success: true, data: null });
  vi.spyOn(aiClient, 'onJobEvent').mockImplementation((listener) => {
    aiJobListener = listener;
    return () => {};
  });
  vi.spyOn(aiClient, 'generateCommitMessage').mockReturnValue(message.promise);
  vi.spyOn(aiClient, 'generateCommitMessageFromStaged').mockReturnValue(stagedMessage.promise);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <I18nProvider language="en">
        <Harness />
      </I18nProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  clearCommitFormDraftsForTests();
});

describe('AI message generation alongside staging', () => {
  const field = (name = 'commit-message') => host.querySelector<HTMLTextAreaElement>('[data-tutorial="' + name + '"]')!;
  const enter = (value: string) =>
    act(() => {
      const input = field();
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const startStaged = async (notes = '') => {
    await click(aiMessageButton());
    let pending!: Promise<void>;
    await act(async () => {
      pending = dialogs.executeInputDialog({ notes }, 'secondary');
    });
    return { pending };
  };
  const renderRepo = (repoPath: string, key?: string) =>
    act(async () =>
      root.render(
        <I18nProvider language="en">
          <Harness key={key} repoPath={repoPath} />
        </I18nProvider>,
      ),
    );

  it.each(['', 'Behebt #42'])('accepts a staged suggestion once with optional notes %s', async (hint) => {
    await click(aiMessageButton());
    await act(async () => dialogs.executeInputDialog({ notes: '  ' }));
    expect(dialogs.inputDialog).not.toBeNull();
    expect(aiClient.generateCommitMessage).not.toHaveBeenCalled();
    let pending!: Promise<void>;
    await act(async () => {
      pending = dialogs.executeInputDialog({ notes: hint }, 'secondary');
    });
    expect(aiClient.generateCommitMessageFromStaged).toHaveBeenCalledExactlyOnceWith({ repoPath: repo, notes: hint });
    expect(field().disabled).toBe(false);
    expect(button('[data-tutorial="stage-repository"]').disabled).toBe(false);
    await finishMessage(pending, 'staged');
    expect(field().value).toBe('parallel staging');
    expect(field('commit-description').value).toBe('Generated from the supplied notes.');
    await click(button('[data-tutorial="stage-repository"]'));
    expect(field().value).toBe('parallel staging');
    expect(aiClient.generateCommitMessageFromStaged).toHaveBeenCalledOnce();
  });

  it.each(['edit', 'amend', 'remount', 'switch back', 'stale index', 'failure'])('keeps the active draft on %s and ends the run', async (change) => {
    enter('Original draft');
    const { pending } = await startStaged();
    let expected = 'Original draft';
    if (change === 'edit') {
      expected = 'A newer draft';
      enter(expected);
    }
    if (change === 'amend') {
      vi.mocked(gitClient.runGitCommandForRepo).mockResolvedValue({ success: true, data: 'Amended subject\n\nEarlier description' });
      await act(async () => host.querySelector<HTMLInputElement>('[data-tutorial="commit-amend"] input')!.click());
      expected = 'Amended subject';
    }
    if (change === 'remount') await renderRepo(repo, 'new');
    if (change === 'switch back') {
      await renderRepo('C:/other-repo');
      await renderRepo(repo);
    }
    if (change === 'stale index' || change === 'failure') {
      await act(async () => {
        stagedMessage.resolve(change === 'stale index' ? { success: true, data: null } : { success: false, error: 'Unavailable' });
        await pending;
      });
    } else await finishMessage(pending, 'staged');
    expect(field().value).toBe(expected);
    expect(field('commit-description').value).toBe(change === 'amend' ? 'Earlier description' : '');
    expect(aiMessageButton().disabled).toBe(false);
    expect(aiClient.generateCommitMessageFromStaged).toHaveBeenCalledOnce();
    expect(dialogs.inputDialog).toBeNull();
  });

  it('disables the staged action for an empty index while keeping the notes action available', async () => {
    await click(button('[data-tutorial="unstage-file"]'));
    await click(aiMessageButton());
    expect(dialogs.inputDialog?.secondarySubmit?.disabled).toBe(true);
    await act(async () => dialogs.executeInputDialog({ notes: 'Text' }, 'secondary'));
    expect(aiClient.generateCommitMessageFromStaged).not.toHaveBeenCalled();
    expect(dialogs.inputDialog?.canSubmit?.({ notes: 'Text' })).toBe(true);
  });

  it('keeps global staging and unstaging available while the generated message is pending', async () => {
    await click(aiMessageButton());
    let pending!: Promise<void>;
    await act(async () => {
      pending = dialogs.executeInputDialog({ notes: 'Allow staging while generating the message.' });
    });
    expect(dialogs.inputDialog).toBeNull();
    expect(aiClient.generateCommitMessage).toHaveBeenCalledExactlyOnceWith({ notes: 'Allow staging while generating the message.' });
    expect(aiMessageButton().textContent).toContain('generating');
    expect(button('[data-tutorial="stage-repository"]').disabled).toBe(false);

    await click(button('[data-tutorial="stage-repository"]'));
    expect(gitClient.runGitCommandForRepo).toHaveBeenCalledWith(repo, 'add', '-A');
    expect(index.size).toBe(2);
    await click(button('[data-tutorial="unstage-file"]'));
    expect(index.size).toBe(1);
    expect(refreshed).toHaveBeenCalledTimes(2);
    expect(aiMessageButton().textContent).toContain('generating');

    await finishMessage(pending);
    expect(host.querySelector<HTMLTextAreaElement>('[data-tutorial="commit-message"]')?.value).toBe('parallel staging');
    expect(host.querySelector<HTMLTextAreaElement>('[data-tutorial="commit-description"]')?.value).toBe('Generated from the supplied notes.');
    expect(toast).not.toHaveBeenCalled();
  });

  it.each(['stage', 'unstage'])('starts and completes AI generation while a %s operation is still pending', async (operation) => {
    const write = deferred<void>();
    writeBarrier = write.promise;
    await click(button(`[data-tutorial="${operation}-file"]`));
    expect(host.querySelector('[data-tutorial="staging"]')?.getAttribute('aria-busy')).toBe('true');
    expect(aiMessageButton().disabled).toBe(false);
    await click(aiMessageButton());
    let pending!: Promise<void>;
    await act(async () => {
      pending = dialogs.executeInputDialog({ notes: 'Generate independently of Git writes.' });
    });
    await finishMessage(pending);
    expect(host.querySelector('[data-tutorial="staging"]')?.getAttribute('aria-busy')).toBe('true');
    expect(host.querySelector<HTMLTextAreaElement>('[data-tutorial="commit-message"]')?.value).toBe('parallel staging');

    await act(async () => write.resolve());
    expect(refreshed).toHaveBeenCalledOnce();
    expect(host.querySelector('[data-tutorial="staging"]')?.getAttribute('aria-busy')).toBe('false');
    expect(host.querySelector<HTMLTextAreaElement>('[data-tutorial="commit-message"]')?.disabled).toBe(false);
    expect(aiClient.generateCommitMessage).toHaveBeenCalledExactlyOnceWith({ notes: 'Generate independently of Git writes.' });
    expect(toast).not.toHaveBeenCalled();
  });

  it('keeps global staging and message generation blocked during an actual AI auto-commit', async () => {
    await act(async () =>
      aiJobListener({
        id: 'protected-auto-commit',
        operation: 'git:aiAutoCommit',
        status: 'start',
        timestamp: Date.now(),
        details: { repoPath: repo, phase: 'grouping' },
      }),
    );
    expect(button('[data-tutorial="stage-repository"]').disabled).toBe(true);
    expect(aiMessageButton().disabled).toBe(true);
    expect(aiClient.generateCommitMessage).not.toHaveBeenCalled();
  });
});
