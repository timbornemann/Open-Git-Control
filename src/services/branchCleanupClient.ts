import type { BranchCleanupApi } from '@/shared/ipc/branchCleanup';
import { BRANCH_WORKTREE_FORMAT } from '@/shared/git/localBranchRefs';
import { requireElectronGitApi } from './electronApi';

/** An external checkout can change ownership while the branch menu is open. */
export async function getLocalBranchWorktree(repo: string, branch: string) {
  const ref = `refs/heads/${branch}`;
  const response = await requireElectronGitApi().runGitCommandForRepo(repo, 'forEachRef', BRANCH_WORKTREE_FORMAT, ref);
  if (!response.success) return null;
  const [actualRef, head, path] = response.data.split('\0', 3);
  return actualRef === ref && path ? { path, current: head === '*' } : null;
}

export const branchCleanupClient: BranchCleanupApi = {
  inspectBranchCleanup: (request) => requireElectronGitApi().inspectBranchCleanup(request),
  executeBranchCleanup: (request) => requireElectronGitApi().executeBranchCleanup(request),
  cancelBranchCleanup: (id) => requireElectronGitApi().cancelBranchCleanup(id),
  getBranchCleanupPreferences: (repo) => requireElectronGitApi().getBranchCleanupPreferences(repo),
  saveBranchCleanupPreferences: (repo, preferences) => requireElectronGitApi().saveBranchCleanupPreferences(repo, preferences),
};
