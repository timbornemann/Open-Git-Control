// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { BranchCleanupInspection, BranchCleanupResult } from '@/shared/ipc/branchCleanup';
import type { IpcResult } from '@/types/ipc';
import { BranchCleanupDialog } from './BranchCleanupDialog';
import { cleanupCandidate, cleanupInspection } from './__tests__/fixtures';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
};
describe('branch cleanup review dialog', () => {
  let root: Root, host: HTMLDivElement;
  let plan: BranchCleanupInspection;
  const openWorktree = vi.fn();
  const changed = vi.fn(),
    close = vi.fn();
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    plan = cleanupInspection();
    changed.mockReset();
    openWorktree.mockReset();
    close.mockReset();
    vi.spyOn(gitClient, 'inspectBranchCleanup').mockImplementation(async () => ({ success: true, data: structuredClone(plan) }));
    vi.spyOn(gitClient, 'onJobEvent').mockReturnValue(() => {});
    vi.spyOn(gitClient, 'cancelBranchCleanup').mockResolvedValue(true);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });
  const render = async (repoPath = 'C:/repo', language: 'de' | 'en' | 'es' | 'zh-CN' = 'en') => {
    await act(async () =>
      root.render(
        createElement(I18nProvider, {
          language,
          children: createElement(BranchCleanupDialog, { repoPath, onClose: close, onChanged: changed, onOpenWorktree: openWorktree }),
        }),
      ),
    );
  };
  const confirm = () => host.querySelector<HTMLButtonElement>('.dialog-footer .dialog-btn-danger')!;
  const check = (name: string) => host.querySelector<HTMLInputElement>(`input[aria-label="Select ${name} for deletion"]`)!;
  const enterCount = (value: string) =>
    act(() => {
      const input = host.querySelector<HTMLInputElement>('.branch-cleanup-force-confirm input')!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const button = (text: string) => Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((item) => item.textContent === text)!;
  const remoteSelection = () => host.querySelector<HTMLButtonElement>('[data-cleanup-select-all="server"]')!;

  it('starts inspection without deleting, preselects safe local branches and exposes blocked reasons', async () => {
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    await render();
    expect(gitClient.inspectBranchCleanup).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
    expect(check('local-done').checked).toBe(true);
    expect(check('server-done').checked).toBe(false);
    expect(check('orphaned').checked).toBe(false);
    expect(check('main').disabled).toBe(true);
    expect(host.textContent).toContain('Currently checked-out branch');
    expect(confirm().textContent).toBe('Delete 1 local branch and 0 server branches');
  });

  it.each([
    ['de', 'Alle auswählen', 'Alle abwählen'],
    ['en', 'Select all', 'Deselect all'],
    ['es', 'Seleccionar todas', 'Deseleccionar todas'],
    ['zh-CN', '全选', '取消全选'],
  ] as const)('toggles all server suggestions without touching local or blocked branches (%s)', async (language, select, deselect) => {
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    const server = plan.candidates.find((candidate) => candidate.kind === 'server')!;
    plan.candidates.push({ ...server, id: 'done-2', name: 'done-2' }, { ...server, id: 'locked', name: 'locked', blocks: [{ code: 'protected' }] });
    await render('C:/repo', language);
    const checked = () => Array.from(host.querySelectorAll('article:has(input:checked)'), (card) => card.getAttribute('data-cleanup-name'));
    expect(remoteSelection().textContent).toBe(select);
    act(() => remoteSelection().click());
    expect(checked()).toEqual(['local-done', 'done-2', 'server-done']);
    expect(remoteSelection().textContent).toBe(deselect);
    act(() => remoteSelection().click());
    expect(checked()).toEqual(['local-done']);
    expect(execute).not.toHaveBeenCalled();
    expect(gitClient.inspectBranchCleanup).toHaveBeenCalledOnce();
  });

  it('keeps merged-only selection and sends orphaned server suggestions through count confirmation', async () => {
    const server = plan.candidates.find((candidate) => candidate.kind === 'server')!;
    const stale = { ...server, id: 'stale', name: 'stale', classification: 'orphaned' as const, requiresForce: true };
    plan.candidates.push(stale, { ...stale, id: 'recent', name: 'recent', classification: 'other', blocks: [{ code: 'not-candidate' }] });
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockResolvedValue({ success: true, data: { outcomes: [], cancelled: false } });
    await render();
    act(() => host.querySelector<HTMLButtonElement>('[data-cleanup-select-merged="server"]')!.click());
    expect(check('server-done').checked).toBe(true);
    expect(check('stale').checked).toBe(false);
    act(() => remoteSelection().click());
    expect(check('stale').checked).toBe(true);
    expect(check('recent').checked).toBe(false);
    act(() => confirm().click());
    expect(confirm().disabled).toBe(true);
    expect(execute).not.toHaveBeenCalled();
    enterCount('2');
    await act(async () => confirm().click());
    expect(execute.mock.calls[0][0]).toMatchObject({
      selectedIds: ['server-done', 'stale'],
      confirmation: { kind: 'server', candidateIds: ['server-done', 'stale'] },
    });
  });

  it('selects all eligible manual remote branches in one action and preserves hard blocks', async () => {
    const pending = deferred<IpcResult<BranchCleanupResult>>();
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockReturnValue(pending.promise);
    const server = plan.candidates.find((candidate) => candidate.kind === 'server')!;
    const others = Array.from({ length: 99 }, (_, index) =>
      cleanupCandidate('work-' + index, {
        kind: 'server',
        remoteName: 'origin',
        selectedByDefault: false,
        classification: 'other',
        requiresForce: true,
        blocks: [{ code: 'not-candidate' }],
      }),
    );
    plan.candidates.push(...others, { ...server, id: 'default', name: 'default', blocks: [{ code: 'remote-default' }] });
    await render();
    act(() => button('Select remote branches manually').click());
    act(() => remoteSelection().click());
    expect(host.querySelectorAll('input:checked')).toHaveLength(100);
    expect(check('default').disabled).toBe(true);
    expect(check('default').checked).toBe(false);
    act(() => remoteSelection().click());
    expect(confirm().disabled).toBe(true);
    act(() => remoteSelection().click());
    act(() => confirm().click());
    enterCount('99');
    expect(confirm().disabled).toBe(true);
    enterCount('100');
    act(() => confirm().click());
    const ids = [server.id, ...others.map((entry) => entry.id)];
    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0][0]).toMatchObject({ selectedIds: ids, confirmation: { kind: 'server', candidateIds: ids } });
    await act(async () => pending.resolve({ success: true, data: { outcomes: [], cancelled: false } }));
  });

  it('opens the linked worktree from a locked branch while keeping deletion disabled in both modes', async () => {
    plan.candidates.push(
      cleanupCandidate('linked', { blocks: [{ code: 'worktree', detail: 'C:/linked tree' }], worktrees: ['C:/linked tree'], selectedByDefault: false }),
    );
    plan.candidates.find((entry) => entry.id === 'main')!.worktrees = ['c:\\repo'];
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    await render();
    for (const extended of [false, true]) {
      if (extended) act(() => host.querySelector<HTMLButtonElement>('[data-cleanup-scope="local"]')!.click());
      const card = check('linked').closest('article')!;
      expect(check('linked').disabled).toBe(true);
      expect(card.textContent?.split('C:/linked tree')).toHaveLength(2);
      expect(card.textContent).toContain('current commit');
      expect(check('main').closest('article')!.querySelector('button')).toBeNull();
      act(() => card.querySelector('button')!.click());
    }
    expect(openWorktree.mock.calls).toEqual([['C:/linked tree'], ['C:/linked tree']]);
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    ['de', 1, 2, '1 lokaler Branch und 2 Server-Branches'],
    ['de', 2, 1, '2 lokale Branches und 1 Server-Branch'],
    ['en', 1, 2, '1 local branch and 2 server branches'],
    ['en', 2, 1, '2 local branches and 1 server branch'],
  ] as const)('inflects %s selections for %i local and %i server branches independently', async (language, locals, servers, selection) => {
    plan.candidates = [
      ...Array.from({ length: locals }, (_, index) => cleanupCandidate('local-' + index)),
      ...Array.from({ length: servers }, (_, index) => cleanupCandidate('server-' + index, { kind: 'server', selectedByDefault: true })),
    ];
    await render('C:/repo', language);
    expect(host.querySelector('.branch-cleanup-summary')?.textContent).toBe(selection + (language === 'de' ? ' ausgewählt.' : ' selected.'));
    expect(confirm().textContent).toBe((language === 'de' ? 'Löschen: ' : 'Delete ') + selection);
  });

  it('confirms the exact local/server selection and presents partial results', async () => {
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockResolvedValue({
      success: true,
      data: {
        cancelled: false,
        outcomes: [
          { id: 'local-done', name: 'local-done', kind: 'local', status: 'deleted', message: 'deleted' },
          { id: 'server-done', name: 'server-done', kind: 'server', status: 'unknown', message: 'Disconnected' },
        ],
      },
    });
    await render();
    act(() => check('server-done').click());
    expect(confirm().textContent).toBe('Delete 1 local branch and 1 server branch');
    await act(async () => confirm().click());
    expect(execute.mock.calls[0][0]).toMatchObject({
      repoPath: 'C:/repo',
      planId: 'plan',
      selectedIds: ['local-done', 'server-done'],
    });
    expect(host.textContent).toContain('Outcome unknown');
    expect(changed).toHaveBeenCalledOnce();
    await act(async () => button('Done').click());
    expect(close).toHaveBeenCalledOnce();
  });

  it('requires a separate explicit confirmation for branches with unmerged commits', async () => {
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockResolvedValue({ success: true, data: { outcomes: [], cancelled: false } });
    await render();
    act(() => check('orphaned').click());
    act(() => confirm().click());
    expect(execute).not.toHaveBeenCalled();
    expect(confirm().disabled).toBe(true);
    expect(host.textContent).toContain('2 unmerged commits');
    enterCount('1');
    await act(async () => confirm().click());
    expect(execute.mock.calls[0][0].confirmation).toEqual({ kind: 'local', candidateIds: ['orphaned'] });
  });

  it.each(['de', 'en'] as const)('allows manual local selection with additional confirmation while preserving hard blocks (%s)', async (language) => {
    plan.candidates.push(
      cleanupCandidate('unmerged-local', {
        classification: 'other',
        unmergedCommitCount: 3,
        selectedByDefault: false,
        requiresForce: true,
        reasons: [{ code: 'manual-review' }],
      }),
    );
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockResolvedValue({ success: true, data: { outcomes: [], cancelled: false } });
    await render('C:/repo', language);
    const choice = (name: string) =>
      host.querySelector<HTMLInputElement>(`input[aria-label="${language === 'de' ? `${name} zum Löschen auswählen` : `Select ${name} for deletion`}"]`)!;
    const manual = choice('unmerged-local');
    expect(manual.disabled).toBe(false);
    expect(manual.checked).toBe(false);
    expect(manual.closest('section')?.querySelector('h3')?.textContent).toContain(language === 'de' ? 'Weitere lokale Branches' : 'Other local branches');
    expect(manual.closest('article')?.textContent).toContain(language === 'de' ? 'Keine Zusammenführung nachgewiesen' : 'No integration could be verified');
    expect(choice('main').disabled).toBe(true);
    act(() => {
      choice('local-done').click();
      manual.click();
    });
    act(() => confirm().click());
    expect(execute).not.toHaveBeenCalled();
    expect(confirm().disabled).toBe(true);
    expect(host.textContent).toContain(language === 'de' ? '3 nicht übernommene Commits' : '3 unmerged commits');
    enterCount('1');
    await act(async () => confirm().click());
    expect(execute.mock.calls[0][0]).toMatchObject({ selectedIds: ['unmerged-local'], confirmation: { kind: 'local', candidateIds: ['unmerged-local'] } });
  });

  it('binds a typed count to the displayed branches and scope, and submits a remote batch only once', async () => {
    const pending = deferred<IpcResult<BranchCleanupResult>>();
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockReturnValue(pending.promise);
    for (const name of ['master', 'experiment', 'other'])
      plan.candidates.push(
        cleanupCandidate(name, {
          kind: 'server',
          remoteName: 'origin',
          endpoint: 'server.git',
          selectedByDefault: false,
          blocks: [{ code: name === 'master' ? 'primary-name' : 'not-candidate' }],
          requiresForce: name !== 'master',
          classification: name === 'master' ? 'merged' : 'other',
        }),
      );
    await render();
    const scope = (kind: string) => host.querySelector<HTMLButtonElement>(`[data-cleanup-scope="${kind}"]`)!;
    act(() => scope('server').click());
    expect(confirm().disabled).toBe(true);
    expect(host.querySelectorAll('input:checked')).toHaveLength(0);
    expect(check('master').closest('label')?.textContent).toContain('origin/master');
    expect(document.getElementById(check('master').getAttribute('aria-describedby')!)?.textContent).toContain('server.git');
    act(() => {
      check('master').click();
      check('experiment').click();
    });
    act(() => confirm().click());
    expect(host.textContent).toContain('origin/master');
    for (const wrong of ['', '0', '1']) {
      enterCount(wrong);
      expect(confirm().disabled).toBe(true);
    }
    enterCount('2');
    expect(confirm().disabled).toBe(false);
    expect(execute).not.toHaveBeenCalled();
    act(() => button('Back to selection').click());
    act(() => {
      check('experiment').click();
      check('other').click();
    });
    act(() => confirm().click());
    expect(confirm().disabled).toBe(true);
    act(() => button('Back to selection').click());
    act(() => scope('local').click());
    expect(host.querySelectorAll('input:checked')).toHaveLength(0);
    act(() => scope('server').click());
    act(() => {
      check('master').click();
      check('other').click();
    });
    act(() => confirm().click());
    enterCount('2');
    act(() => {
      confirm().click();
      confirm().click();
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][0]).toMatchObject({
      planId: 'plan',
      selectedIds: ['master', 'other'],
      confirmation: { kind: 'server', candidateIds: ['master', 'other'] },
    });
    await act(async () => pending.resolve({ success: true, data: { outcomes: [], cancelled: false } }));
  });

  it('rechecks changed comparison targets and drops explicit server selections on new inspection', async () => {
    await render();
    act(() => check('server-done').click());
    await act(async () => {
      const select = host.querySelector('select')!;
      select.value = 'other-target';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(gitClient.inspectBranchCleanup).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetOverrides: { local: 'other-target', origin: 'server-target' } }),
    );
    expect(check('server-done').checked).toBe(false);
  });

  it('discards the typed count on a new inspection and can cancel before submitting', async () => {
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    await render();
    const reviewLocal = () => {
      act(() => check('orphaned').click());
      act(() => confirm().click());
    };
    reviewLocal();
    enterCount('1');
    expect(confirm().disabled).toBe(false);
    act(() => button('Back to selection').click());
    plan.id = 'new-plan';
    await act(async () => button('Inspect again').click());
    reviewLocal();
    expect(confirm().disabled).toBe(true);
    enterCount('1');
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(close).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
  });

  it('saves protection patterns and starts a new inspection without deleting', async () => {
    const save = vi.spyOn(gitClient, 'saveBranchCleanupPreferences').mockResolvedValue({ success: true, data: { protectedPatterns: ['main', 'release/*'] } });
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    await render();
    act(() => {
      const textarea = host.querySelector('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'main\nrelease/*');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(confirm().disabled).toBe(true);
    await act(async () => button('Save protection and inspect again').click());
    expect(save).toHaveBeenCalledWith('C:/repo', { protectedPatterns: ['main', 'release/*'] });
    expect(gitClient.inspectBranchCleanup).toHaveBeenCalledTimes(2);
    expect(execute).not.toHaveBeenCalled();
  });

  it('stops pending deletion on Escape and keeps completed outcomes visible', async () => {
    const pending = deferred<IpcResult<BranchCleanupResult>>();
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup').mockReturnValue(pending.promise);
    await render();
    act(() => confirm().click());
    act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(gitClient.cancelBranchCleanup).toHaveBeenCalledWith(execute.mock.calls[0][0].operationId);
    expect(close).not.toHaveBeenCalled();
    await act(async () =>
      pending.resolve({
        success: true,
        data: { cancelled: true, outcomes: [{ id: 'local-done', name: 'local-done', kind: 'local', status: 'deleted', message: 'deleted' }] },
      }),
    );
    expect(host.textContent).toContain('1 branch deleted.');
    expect(host.textContent).toContain('Cancelled');
  });

  it('cancels old repository inspections and ignores their delayed response', async () => {
    const old = deferred<IpcResult<BranchCleanupInspection>>();
    vi.mocked(gitClient.inspectBranchCleanup).mockReturnValueOnce(old.promise);
    await render('C:/old');
    const oldId = vi.mocked(gitClient.inspectBranchCleanup).mock.calls[0][0].operationId;
    plan.candidates[0].name = 'new-repo-branch';
    await render('C:/new');
    await act(async () => old.resolve({ success: true, data: cleanupInspection() }));
    expect(gitClient.cancelBranchCleanup).toHaveBeenCalledWith(oldId);
    expect(host.textContent).toContain('new-repo-branch');
    expect(host.querySelector('.branch-cleanup-repository')?.textContent).toBe('C:/new');
  });

  it('renders the German review and prevents an expired plan from submitting', async () => {
    plan.expiresAt = Date.now() - 1;
    const execute = vi.spyOn(gitClient, 'executeBranchCleanup');
    await render('C:/repo', 'de');
    expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Branches aufräumen');
    await act(async () => confirm().click());
    expect(execute).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('abgelaufen');
  });
});
