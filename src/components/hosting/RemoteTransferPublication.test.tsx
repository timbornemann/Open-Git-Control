// @vitest-environment jsdom
import { I18nProvider, type AppLanguage } from '@/i18n';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { useToastQueue } from '@/hooks/useToastQueue';
import { explainGitNotification, notificationCopyText } from '@/utils/gitFailure';
import { createLanguageTranslations } from '@/i18nCore';
import { GitIpcError } from '@/services/gitIpcError';
import { RemoteTransferHost } from './RemoteTransferHost';
import { requestRemoteTransfer, useRemoteTransferDialogState } from './remoteTransferDialogState';
import { initialRemoteTransferState, useRemoteTransferState } from './remoteTransferState';

const mocks = vi.hoisted(() => ({
  repoPath: 'D:\\Projects\\Demo',
  language: 'en' as AppLanguage,
  request: vi.fn(),
  scan: vi.fn(),
  refresh: vi.fn(),
  cancel: vi.fn(),
  openConfig: vi.fn((afterNavigation?: () => void) => afterNavigation?.()),
  openWorkspace: vi.fn((afterNavigation?: () => void) => afterNavigation?.()),
  openAllowlist: vi.fn((afterNavigation?: () => void) => afterNavigation?.()),
}));
vi.mock('@/services/hostingClient', () => ({ transferClient: { request: mocks.request } }));
vi.mock('@/services/gitClient', () => ({ gitClient: { scanPushSecrets: mocks.scan, cancelSecretScan: mocks.cancel } }));
vi.mock('./hostingState', () => ({ useHostingState: (select: (state: unknown) => unknown) => select({ connections: [] }) }));
vi.mock('@/contexts/AppStateContext', () => ({
  useGitStore: (select: (state: unknown) => unknown) =>
    select({ activeRepo: mocks.repoPath, currentBranch: 'task/fix', tags: [], triggerRefresh: mocks.refresh, onOpenRepoWorkspace: mocks.openWorkspace }),
  useSettingsStore: (select: (state: unknown) => unknown) => select({ settings: { secretScanBeforePushEnabled: false } }),
  useUIStore: (select: (state: unknown) => unknown) => select({ onOpenRemoteConfig: mocks.openConfig, onOpenSecretScanAllowlist: mocks.openAllowlist }),
  useWorkflowStore: (select: (state: unknown) => unknown) => select({ jobs: [] }),
}));

const oid = 'a'.repeat(40);
const target = { id: 'origin', remoteName: 'origin', url: 'https://example.invalid/team/repo.git', sourceOid: oid, destinationRef: 'refs/heads/task/fix' };
const plan = {
  id: 'plan',
  repoPath: mocks.repoPath,
  branch: 'task/fix',
  sourceBranch: 'task/fix',
  sourceOid: oid,
  tagNames: [],
  force: false,
  secretScanArgs: [],
  targets: [target],
};
let queue: ReturnType<typeof useToastQueue>;
function Harness() {
  queue = useToastQueue();
  return createElement(NotificationProvider, { value: queue.notifications }, createElement(RemoteTransferHost));
}

describe('publishing planner branches through the transfer host', () => {
  let root: Root;
  let host: HTMLDivElement;
  const settle = async () => {
    for (let index = 0; index < 80; index++) await Promise.resolve();
  };
  const render = () =>
    act(async () => {
      root.render(createElement(I18nProvider, { language: mocks.language, children: createElement(Harness) }));
      await settle();
    });
  const start = (repoPath: string) =>
    act(async () => {
      requestRemoteTransfer({
        repoPath,
        mode: 'push',
        expectedBranch: 'task/fix',
        sourceBranch: 'task/fix',
        destinationBranch: 'task/fix',
        expectedSourceOid: oid,
      });
      await settle();
    });
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.repoPath = 'D:\\Projects\\Demo';
    mocks.language = 'en';
    useRemoteTransferState.setState(initialRemoteTransferState());
    useRemoteTransferDialogState.getState().close();
    mocks.request.mockImplementation(async (operation: string, input: { repoPath: string }) => {
      if (operation === 'getRemotes')
        return {
          repoPath: input.repoPath,
          branch: 'task/fix',
          upstream: { remote: 'origin', branch: 'task/fix' },
          defaultPushRemote: 'origin',
          supportsPushUrlIsolation: true,
          remotes: [{ name: 'origin', fetchUrls: [target.url], pushUrls: [target.url] }],
        };
      if (operation === 'getPreferences') return {};
      if (operation === 'planPush') return { ...plan, repoPath: input.repoPath };
      if (operation === 'executePush')
        return {
          id: 'batch',
          planId: plan.id,
          repoPath: input.repoPath,
          sourceOid: oid,
          state: 'success',
          targets: [{ ...target, status: 'up-to-date', message: 'Everything up-to-date' }],
        };
      return true;
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    useRemoteTransferDialogState.getState().close();
  });
  it.each([
    ['D:\\Projects\\Demo', 'd:/projects/demo/'],
    ['\\\\Server\\Share\\Demo', '//server/share/demo/'],
    ['/projects/Demo', '/projects/Demo/'],
  ])('recognizes the already-pushed branch with equivalent repository paths %s and %s', async (active, requested) => {
    mocks.repoPath = active;
    await render();
    await start(requested);
    expect(mocks.request).toHaveBeenCalledWith('executePush', { repoPath: requested, planId: 'plan' });
    expect(useRemoteTransferState.getState()).toMatchObject({ phase: 'idle', error: '', batch: { state: 'success', targets: [{ status: 'up-to-date' }] } });
    expect(queue.toasts).toHaveLength(1);
    expect(queue.toasts[0]).toMatchObject({ isError: false, msg: 'All selected push targets are already up to date.' });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });
  it('retains the IPC diagnostic when a transfer request throws', async () => {
    const gitError = { kind: 'connection', exitCode: 128, output: 'fatal: Connection reset' } as const;
    mocks.request.mockRejectedValue(new GitIpcError({ success: false, error: 'older command text', gitError }));
    await render();
    await start(mocks.repoPath);
    expect(useRemoteTransferState.getState().gitError).toEqual(gitError);
    expect(queue.toasts[0].gitError).toEqual(gitError);
    const { t } = createLanguageTranslations('de');
    const rendered = explainGitNotification(queue.toasts[0], t);
    expect(rendered.msg).toBe(t('utils.gitFailure.connection'));
    expect(rendered.technicalDetails).toContain(t('utils.gitFailure.outputLabel'));
  });

  it('explains a denied workflow push in the toast and keeps the GitHub rejection once in details', async () => {
    const request = mocks.request.getMockImplementation()!;
    const reason = '[remote rejected] (refusing to allow an OAuth App to create or update workflow `.github/workflows/ci.yml` without `workflow` scope)';
    const rejected = {
      ...target,
      status: 'rejected',
      message: reason,
      gitError: { kind: 'workflow-permission', exitCode: 1, output: 'error: failed to push some refs' },
      refResults: [{ destinationRef: target.destinationRef, sourceOid: oid, status: 'rejected', message: reason }],
    };
    mocks.request.mockImplementation(async (operation, input) =>
      operation === 'executePush'
        ? { id: 'batch', planId: plan.id, repoPath: input.repoPath, sourceOid: oid, state: 'failed', targets: [rejected] }
        : request(operation, input),
    );
    await render();
    await start(mocks.repoPath);
    const { t } = createLanguageTranslations('de');
    const toast = explainGitNotification(queue.toasts[0], t);
    expect(toast.msg).toContain(t('utils.gitFailure.workflow-permission'));
    expect(toast.msg).not.toContain(t('utils.gitFailure.unknown'));
    expect(toast.technicalDetails?.split(reason)).toHaveLength(2);
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'executePush')).toHaveLength(1);
  });

  it('retains both endpoint diagnostics in a failed push without assigning one global cause', async () => {
    const request = mocks.request.getMockImplementation()!;
    const first = { kind: 'connection', exitCode: 128, output: 'fatal: Connection reset' };
    const second = { kind: 'authentication', exitCode: 128, output: 'remote: Permission denied' };
    mocks.request.mockImplementation(async (operation, input) =>
      operation !== 'executePush'
        ? request(operation, input)
        : {
            id: 'batch',
            planId: plan.id,
            repoPath: input.repoPath,
            sourceOid: oid,
            state: 'failed',
            targets: [
              { ...target, status: 'failed', message: 'obsolete first message', gitError: first },
              { ...target, id: 'second', remoteName: 'backup', status: 'rejected', message: 'obsolete second message', gitError: second },
            ],
          },
    );
    await render();
    await start(mocks.repoPath);
    const toast = queue.toasts[0];
    expect(toast.gitError).toBeUndefined();
    const { t: en } = createLanguageTranslations('en');
    const { t } = createLanguageTranslations('de');
    const initial = explainGitNotification(toast, en);
    const rendered = explainGitNotification(initial, t);
    expect(initial.msg).toBe(en('ui.remoteTransferCoordinator.pushFailed'));
    expect(rendered.msg).toBe(t('ui.remoteTransferCoordinator.pushFailed'));
    expect(rendered.msg).not.toBe(initial.msg);
    expect(rendered.technicalDetails).toContain(first.output);
    expect(rendered.technicalDetails).toContain(second.output);
    expect(rendered.technicalDetails).toContain(t('utils.gitFailure.outputLabel'));
    expect(rendered.technicalDetails).not.toContain('obsolete');
  });

  it('keeps an in-flight publication when only the spelling of the active Windows path changes', async () => {
    const original = mocks.request.getMockImplementation()!;
    let finish!: (result: typeof plan) => void;
    mocks.request.mockImplementation((operation, input) =>
      operation === 'planPush'
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : original(operation, input),
    );
    await render();
    await start(mocks.repoPath);
    expect(finish).toBeTypeOf('function');
    mocks.repoPath = 'd:/projects/demo/';
    await render();
    await act(async () => {
      finish(plan);
      await settle();
    });
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'cancel')).toHaveLength(0);
    expect(mocks.request.mock.calls.filter(([operation]) => operation === 'executePush')).toHaveLength(1);
    expect(queue.toasts).toHaveLength(1);
    expect(queue.toasts[0].isError).toBe(false);
  });
  it.each(['en', 'de'] as const)('explains a genuinely different repository once in %s without starting a transfer', async (language) => {
    mocks.language = language;
    await render();
    await start('D:/Projects/Other');
    expect(mocks.request).not.toHaveBeenCalled();
    expect(queue.toasts).toHaveLength(1);
    const error = queue.toasts[0];
    expect(error.isError).toBe(true);
    expect(error.msg).toContain(language === 'de' ? 'Öffne das gewünschte Repository' : 'Open the intended repository');
    expect(error.msg).not.toMatch(/^Repository (?:changed|wurde gewechselt)\./);
    expect(error.technicalDetails).toBeUndefined();
    expect(notificationCopyText(error)).toBe(error.msg);
  });
  it('preserves case-sensitive POSIX repository boundaries', async () => {
    mocks.repoPath = '/projects/Demo';
    await render();
    await start('/projects/demo');
    expect(mocks.request).not.toHaveBeenCalled();
    expect(queue.toasts[0].isError).toBe(true);
  });
});
