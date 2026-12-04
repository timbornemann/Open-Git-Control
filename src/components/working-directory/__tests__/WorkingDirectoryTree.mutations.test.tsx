// @vitest-environment jsdom

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFileNavigation } from '@/components/file-viewer/useFileNavigation';
import { gitClient } from '@/services/gitClient';
import type { RepositoryFileContextDto } from '@/shared/ipc/repositoryFiles';
import { WorkingDirectoryTree } from '../WorkingDirectoryTree';
import { confirmWorkingDirectoryNavigation, setActiveWorkingDirectoryNavigationGuard } from '../workingDirectoryNavigationGuard';

const { setConfirmDialog, setInputDialog } = vi.hoisted(() => ({ setConfirmDialog: vi.fn(), setInputDialog: vi.fn() }));
vi.mock('@/contexts/AppStateContext', () => ({
  useUIContext: () => ({ setConfirmDialog, setInputDialog }),
  useOptionalRepositoryContext: () => null,
}));

const repo = 'C:/repos/demo';
let draft: string;
let savedText: string;
const save = vi.fn(async () => {
  savedText = draft;
  return true;
});
const discard = vi.fn(() => {
  draft = savedText;
});
const onEntryInvalidated = vi.fn();
const onRepoChanged = vi.fn();
let root: Root;

function TreeWithDraft({ context }: { context: RepositoryFileContextDto }) {
  useFileNavigation({
    context,
    isDirty: () => draft !== savedText,
    save,
    discard,
    onClose: vi.fn(),
    onNavigationGuardChange: setActiveWorkingDirectoryNavigationGuard,
  });
  return (
    <WorkingDirectoryTree
      repoPath={context.repoPath}
      refreshTrigger={0}
      expandedPaths={new Set(['src'])}
      onExpandedPathsChange={vi.fn()}
      onOpenFile={vi.fn()}
      onEntryInvalidated={onEntryInvalidated}
      onRepoChanged={onRepoChanged}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  savedText = 'original content';
  draft = 'first edit';
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement('div')));
  vi.spyOn(gitClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(gitClient, 'listWorkingDirectory').mockImplementation(async (_repo, parent) => ({
    success: true,
    data:
      parent === 'src'
        ? [{ path: 'src/draft.txt', name: 'draft.txt', kind: 'file' }]
        : [
            { path: 'src', name: 'src', kind: 'directory' },
            { path: 'draft.txt', name: 'draft.txt', kind: 'file' },
          ],
  }));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

async function openDraft(path: string, source: RepositoryFileContextDto['source'] = 'unstaged', repoPath = repo) {
  await act(async () => root.render(<TreeWithDraft context={{ path, repoPath, source }} />));
}
async function chooseAction(path: string, action: string) {
  const row = document.querySelector<HTMLButtonElement>(`[data-file-path="${path}"]`)!;
  act(() => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })));
  const item = document.querySelector<HTMLButtonElement>(`[data-tree-action="${action}"]`)!;
  await act(async () => item.click());
}

it('waits for the draft decision before renaming a parent folder and saving precedes the move', async () => {
  const move = vi.spyOn(gitClient, 'moveWorkingDirectoryEntry').mockResolvedValue({ success: true });
  await openDraft('src/draft.txt');
  await chooseAction('src', 'rename');
  const rename = () => setInputDialog.mock.lastCall![0].onSubmit({ name: 'lib' });
  const cancelled = rename();
  expect(move).not.toHaveBeenCalled();
  expect(onEntryInvalidated).not.toHaveBeenCalled();
  setConfirmDialog.mock.lastCall![0].onCancel();
  await cancelled;
  expect(discard).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(move).not.toHaveBeenCalled();

  const allowed = rename();
  await act(async () => {
    await setConfirmDialog.mock.lastCall![0].onSecondaryAction();
    await allowed;
  });
  expect(save).toHaveBeenCalledOnce();
  expect(move).toHaveBeenCalledExactlyOnceWith('src', 'lib', false, repo);
  expect(save.mock.invocationCallOrder[0]).toBeLessThan(move.mock.invocationCallOrder[0]);
  expect(onEntryInvalidated).toHaveBeenCalledExactlyOnceWith('src');
});

it('keeps the existing destination and its draft when replacing a copied file is cancelled', async () => {
  const copy = vi.spyOn(gitClient, 'copyWorkingDirectoryEntry').mockResolvedValue({ success: true });
  await openDraft('src/draft.txt');
  await chooseAction('draft.txt', 'copy');
  await chooseAction('src', 'paste');
  const replace = setConfirmDialog.mock.lastCall![0].onConfirm();
  expect(setConfirmDialog.mock.calls).toHaveLength(2);
  expect(copy).not.toHaveBeenCalled();
  setConfirmDialog.mock.lastCall![0].onCancel();
  await replace;
  expect(copy).not.toHaveBeenCalled();
  expect(onEntryInvalidated).not.toHaveBeenCalled();
});

it('preserves new edits and the pending navigation dialog when a move completes after saving', async () => {
  let finish!: (value: { success: boolean }) => void;
  vi.spyOn(gitClient, 'moveWorkingDirectoryEntry').mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await openDraft('src/draft.txt');
  await chooseAction('src', 'rename');
  const pending = setInputDialog.mock.lastCall![0].onSubmit({ name: 'lib' });
  await setConfirmDialog.mock.lastCall![0].onSecondaryAction();
  expect(savedText).toBe('first edit');
  expect(gitClient.moveWorkingDirectoryEntry).toHaveBeenCalledOnce();

  draft = 'second edit while moving';
  const navigation = confirmWorkingDirectoryNavigation({ kind: 'view', label: 'timeline' });
  const dialog = setConfirmDialog.mock.lastCall![0];
  await act(async () => {
    finish({ success: true });
    await pending;
  });
  expect(onRepoChanged).toHaveBeenCalledOnce();
  expect(onEntryInvalidated).not.toHaveBeenCalled();
  expect(setConfirmDialog).toHaveBeenCalledTimes(2);
  expect(draft).toBe('second edit while moving');
  await dialog.onSecondaryAction();
  await expect(navigation).resolves.toBe(true);
  expect(savedText).toBe('second edit while moving');
});

it.each([
  ['src-other/draft.txt', 'unstaged'],
  ['src/draft.txt', 'staged'],
] as const)('deletes a folder without disturbing an unrelated draft at %s (%s)', async (path, source) => {
  const remove = vi.spyOn(gitClient, 'deleteWorkingDirectoryEntry').mockResolvedValue({ success: true });
  await openDraft(path, source);
  await chooseAction('src', 'delete');
  await act(async () => setConfirmDialog.mock.lastCall![0].onConfirm());
  expect(setConfirmDialog).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledExactlyOnceWith('src', repo);
  expect(discard).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

it('ignores a late rename result after switching away and back to the same repository', async () => {
  let finish!: (value: { success: boolean }) => void;
  const move = vi.spyOn(gitClient, 'moveWorkingDirectoryEntry').mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  await openDraft('other.txt');
  await chooseAction('src', 'rename');
  const pending = setInputDialog.mock.lastCall![0].onSubmit({ name: 'lib' });
  await Promise.resolve();
  expect(move).toHaveBeenCalledOnce();
  await openDraft('src/draft.txt', 'unstaged', 'C:/repos/other');
  await openDraft('src/draft.txt');
  await act(async () => {
    finish({ success: true });
    await pending;
  });
  expect(onEntryInvalidated).not.toHaveBeenCalled();
  expect(onRepoChanged).not.toHaveBeenCalled();
});
