// @vitest-environment jsdom

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { gitClient } from '@/services/gitClient';
import { WorkingDirectoryTree } from '../WorkingDirectoryTree';

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/AppStateContext', () => ({
  useUIContext: () => ({}),
  useOptionalRepositoryContext: () => ({ onToast: toast }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('reports external open failures once through the app toast', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const repoPath = 'C:/repos/demo';
  vi.spyOn(gitClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(gitClient, 'listWorkingDirectory').mockResolvedValue({ success: true, data: [{ path: 'a.txt', name: 'a.txt', kind: 'file' }] });
  const open = vi.spyOn(gitClient, 'openRepositoryPath').mockResolvedValue({ success: false, error: 'Could not open the file.' });
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        <WorkingDirectoryTree
          repoPath={repoPath}
          refreshTrigger={0}
          expandedPaths={new Set<string>()}
          onExpandedPathsChange={vi.fn()}
          onOpenFile={vi.fn()}
          onRepoChanged={vi.fn()}
        />,
      );
    });

    const row = container.querySelector<HTMLButtonElement>('.working-tree-row')!;
    const clickOpen = async () => {
      act(() => row.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true })));
      await act(async () => container.querySelector<HTMLButtonElement>('[data-tree-action="open-external"]')!.click());
    };

    await clickOpen();
    expect(open).toHaveBeenLastCalledWith({ path: 'a.txt', action: 'open', repoPath });
    expect(toast).toHaveBeenCalledExactlyOnceWith('Could not open the file.', true);

    toast.mockClear();
    open.mockRejectedValueOnce(new Error('IPC transport failed.'));
    await clickOpen();
    expect(toast).toHaveBeenCalledExactlyOnceWith('IPC transport failed.', true);

    toast.mockClear();
    open.mockResolvedValueOnce({ success: true });
    await clickOpen();
    expect(toast).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});
