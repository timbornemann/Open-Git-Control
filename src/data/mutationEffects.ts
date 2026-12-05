import type { ResourceKey } from '@/shared/cache/resource';
import { isFullGitObjectId } from '@/utils/gitObjectId';
import { normalizeRepoPathKey } from '@/utils/repoPath';

const workingTree = new Set([
  'getGitLfsStatus',
  'getRepositoryChangeSummary',
  'getWorkingTreeSnapshot',
  'getWorkingTreeStatus',
  'getWorkingTreeStats',
  'getSequencerState',
  'getDiffPreview',
  'listWorkingDirectory',
  'getWorkingDirectoryFileInfo',
  'getWorkingDirectoryPreview',
  'getRepositoryFilePreview',
  'getRepositoryFileInfo',
  'readRepoFile',
  'getMarkdownPreviewFile',
  'getRepoFileDataUrl',
  'getFileBlame',
  'getFileBlameRange',
  'blameView',
]);
const history = new Set(['getCommitLogPage', 'graph', 'getFileHistory', 'getFileTimelineData', 'getStashes']);
const treeCommands = new Set(['status', 'statusPorcelain', 'diff', 'ls-files']);
const historyCommands = new Set([
  'log',
  'reflog',
  'forEachRef',
  'branch',
  'branches',
  'protectedBranches',
  'tag',
  'stash',
  'show',
  'show-ref',
  'commitDetails',
  'rev-parse',
  'forensicHistory',
]);

export function gitMutationScope(method: string, args: unknown[], active: string): string {
  if (method === 'runGitCommandForRepo') return normalizeRepoPathKey(String(args[0]));
  const indices: Record<string, number> = {
    stagePaths: 1,
    writeRepoFile: 2,
    deleteRepoFile: 1,
    applyPatch: 2,
    addIgnoreRule: 1,
    startInteractiveRebase: 1,
    gitStashBranch: 2,
    createWorkingDirectoryFile: 1,
    createWorkingDirectoryFolder: 1,
    replaceWorkingDirectory: 1,
    applyWorkingDirectoryMoves: 2,
    deleteEmptyWorkingDirectoryFolders: 1,
    createWorkingDirectoryArchive: 2,
    moveWorkingDirectoryEntry: 3,
    copyWorkingDirectoryEntry: 3,
    deleteWorkingDirectoryEntry: 1,
  };
  const explicit = indices[method] === undefined ? (args[0] as { repoPath?: string } | undefined)?.repoPath : args[indices[method]];
  return typeof explicit === 'string' ? normalizeRepoPathKey(explicit) : active;
}

export function gitMutationAffects(method: string, args: unknown[], key: readonly unknown[]): boolean {
  const command = method === 'runGitCommandForRepo' ? String(args[1]) : method === 'runGitCommand' ? String(args[0]) : method;
  const operation = String(key[3]);
  const cachedCommand = operation === 'command' ? String(key[4]) : '';
  if (['add', 'stagePaths', 'applyPatch', 'applyDiffLineSelection', 'executeUntrackFiles'].includes(command))
    return workingTree.has(operation) || treeCommands.has(cachedCommand);
  if (/WorkingDirectory|RepoFile|RepositoryFile|IgnoreRule/.test(command) || ['clean', 'rm', 'restore'].includes(command)) {
    return workingTree.has(operation) || treeCommands.has(cachedCommand);
  }
  if (command === 'remote' && (operation === 'getRepoOriginUrl' || cachedCommand === 'remote' || cachedCommand === 'config')) return true;
  if (['refsChanged', 'branch', 'tag', 'remote', 'fetch', 'gitFetch', 'push', 'gitPush'].includes(command))
    return history.has(operation) || historyCommands.has(cachedCommand) || cachedCommand === 'status';
  if (command === 'config')
    return operation === 'getRepoOriginUrl' || cachedCommand === 'remote' || cachedCommand === 'config' || historyCommands.has(cachedCommand);
  // Checkout, commit, merge, reset, rebase and stash can affect both trees and history.
  return (
    workingTree.has(operation) ||
    history.has(operation) ||
    treeCommands.has(cachedCommand) ||
    historyCommands.has(cachedCommand) ||
    cachedCommand === 'submoduleStatus'
  );
}

export function githubMutationAffects(method: string, args: unknown[], key: readonly unknown[]): boolean {
  const operation = String(key[3]);
  if (['createRepository', 'createRepositoryWithReadme', 'forkRepository'].includes(method)) return operation === 'catalog';
  const target = typeof args[0] === 'string' ? { owner: args[0], repo: args[1] } : (args[0] as { owner?: string; repo?: string });
  const cached = typeof key[4] === 'string' ? { owner: key[4], repo: key[5] } : (key[4] as { owner?: string; repo?: string });
  if (!target?.owner || !cached?.owner || `${target.owner}/${target.repo}`.toLowerCase() !== `${cached.owner}/${cached.repo}`.toLowerCase()) return false;
  if (method === 'createPullRequest') return operation === 'getPullRequests';
  if (method === 'mergePullRequest')
    return ['getPullRequests', 'getBranches', 'getStatusChecks', 'getWorkflowRuns', 'getWorkflowRunsPage', 'getReleaseContext'].includes(operation);
  if (method === 'createRelease' || method === 'uploadReleaseAsset') return operation === 'getReleaseContext';
  return ['getWorkflowRuns', 'getWorkflowRunsPage', 'getWorkflowJobsPage', 'getStatusChecks'].includes(operation);
}

// Only these metadata-only show formats depend entirely on the commit object.
// The default format and placeholders such as %D can include current refs.
const commitObjectFormats = new Set(['--format=%B', '--format=%s', '--format=%P', '--format=%H']);
const isObjectIdArgument = (arg: unknown) => typeof arg === 'string' && arg === arg.trim() && isFullGitObjectId(arg);

function isImmutableGitCommand([command, ...args]: unknown[]): boolean {
  if (command === 'commitDetails') return args.length === 1 && isObjectIdArgument(args[0]);
  // Match a single revision, a format and a patch-suppression flag in any
  // order. Extra arguments (including paths after --) stay refreshable.
  return (
    command === 'show' &&
    args.length === 3 &&
    args.some(isObjectIdArgument) &&
    args.some((arg) => arg === '-s' || arg === '--quiet') &&
    args.some((arg) => typeof arg === 'string' && commitObjectFormats.has(arg))
  );
}

export function isImmutableGitRead(method: string, args: unknown[]): boolean {
  if (method === 'command') return isImmutableGitCommand(args);
  if (['getRepositoryFilePreview', 'getRepositoryFileInfo', 'getMarkdownPreviewFile', 'getRepoFileDataUrl'].includes(method)) {
    const request = args[0] as { source?: string; commitHash?: string } | undefined;
    return request?.source === 'commit' && isObjectIdArgument(request.commitHash);
  }
  if (method === 'getDiffPreview') {
    const command = args[0];
    return (
      Array.isArray(command) &&
      command.length === 6 &&
      command[0] === 'show' &&
      command[1] === '--format=' &&
      command[2] === '--binary' &&
      command[4] === '--' &&
      isObjectIdArgument(command[3])
    );
  }
  if (method === 'getFileHistory' && (args[4] as { includeFuture?: boolean } | undefined)?.includeFuture) return false;
  return ['getFileHistory', 'getFileBlame', 'getFileBlameRange'].includes(method) && isObjectIdArgument(args[1]);
}

export const workingTreeResource = (key: ResourceKey) => workingTree.has(key[3]) || (key[3] === 'command' && treeCommands.has(String(key[4])));
