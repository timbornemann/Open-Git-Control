import { nativeField } from '../../nativeField';
import { nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import type { GitService } from '../../GitService';
import type { IpcResult } from '../../../src/types/ipc';
import { branchGitFailure, type RepositoryHeadService } from '../../git/RepositoryHeadService';
import { getGitDiagnostic } from '../../git/GitProcessFailure';
import { assertAllowedGitCommand, createJobId, normalizeCommandArgs, type GitCommandName } from '../gitCommandPolicy';
import { emitJobEvent } from './jobEvents';
import { normalizeRepositoryRelativePath, toLiteralPathspec } from '../../git/RepositoryPathSafety';
import { hasUnresolvedConflictMarkers, parseConflictMarkerSize } from '../../git/MergeConflictService';
import { mergeIntoBranch } from '../../git/MergeIntoBranch';
import { parseMergeIntoBranchArgs } from '../gitMergeCommandPolicy';
import { requireActiveRepositoryPath } from '../activeRepositoryAuthorization';
import { observesPlannerBranchRename, plannerBranchRename } from '../plannerWorkEvents';
import { protectGitReadArgs } from '../gitCommandArguments';
import { assertGitWorkingTreePaths } from '../../git/GitWorkingTreePathGuard';
import { explicitPushArguments, prepareForcePushArguments } from '../../git/GitPushArguments';
import { gitConfigurationEnvironment } from '../../git/remoteTransferValidation';
import { assertLocalBranchDeletionAllowed, readProtectedLocalBranches } from '../../git/LocalBranchProtection';
import { PRIMARY_BRANCH_NAMES } from '../../../src/shared/git/branchProtection';
import { ensureCommitProtectionIsIdle } from '../RepositoryCommitProtection';

type GitCommandRouterEvent = {
  sender: any;
};

type GitCommandExecutionContext = {
  gitService: GitService;
  event: GitCommandRouterEvent;
  commandName: GitCommandName;
  args: string[];
  jobId: string | null;
  repoPath?: string;
};

type GitCommandExecutor = (context: GitCommandExecutionContext) => Promise<string>;

const STREAMING_PROGRESS_COMMANDS = new Set<GitCommandName>(['fetch', 'pull']);
const LONG_RUNNING_COMMANDS = new Set<GitCommandName>(['fetch', 'pull', 'push', 'add', 'commit', 'reset']);

const withProgressFlag = (commandName: GitCommandName, args: string[]): string[] => {
  const baseArgs = [commandName, ...args];
  if (!STREAMING_PROGRESS_COMMANDS.has(commandName)) return baseArgs;
  if (args.some((arg) => arg === '--progress' || arg === '--no-progress' || arg === '--quiet' || arg === '-q')) {
    return baseArgs;
  }
  return [commandName, '--progress', ...args];
};

const executeStreamingCommand: GitCommandExecutor = async ({ gitService, event, commandName, args, jobId, repoPath }) => {
  const commandArgs = withProgressFlag(commandName, args);
  const onLine = (line: string) => {
    if (!jobId) return;
    emitJobEvent(event.sender, {
      id: jobId,
      operation: `git:${commandName}`,
      status: 'progress',
      message: line,
      timestamp: Date.now(),
    });
  };
  return repoPath ? gitService.streamCommandOutputAtPath(repoPath, commandArgs, onLine) : gitService.streamCommandOutput(commandArgs, onLine);
};

const STRUCTURED_LOG_FORMAT = '%H%x1f%h%x1f%an%x1f%ad%x1f%s%x1f%P%x1f%(decorate:prefix=,suffix=,separator=%x1d)%x00';

const runInContext = async (context: GitCommandExecutionContext, args: string[]): Promise<string> => {
  if (args[0] === 'add') {
    const repo = context.repoPath || context.gitService.requireActiveRepoPath();
    return context.gitService.staging.stageCommandAtPath(repo, args, () => {
      requireActiveRepositoryPath(repo, context.gitService.getRepoPath(), 'git:add');
      ensureCommitProtectionIsIdle(repo);
    });
  }
  const read = (query: string[]) => (context.repoPath ? context.gitService.runCommandAtPath(context.repoPath, query) : context.gitService.runCommand(query));
  await assertGitWorkingTreePaths(context.repoPath || context.gitService.requireActiveRepoPath(), args, read);
  return read(protectGitReadArgs(args));
};

const executeForensicHistory: GitCommandExecutor = async (context) => {
  const { args } = context;
  const searchType = args[0];
  const targetPath = args[1];
  const searchTerm = args[2] || '';
  const startLine = Number(args[3]);
  const endLine = Number(args[4]);
  const limit = Number(args[5]) || 200;

  if (searchType === 'string') {
    return runInContext(context, [
      'log',
      '-z',
      `-${Math.max(1, Math.min(Math.floor(limit), 500))}`,
      '--date=iso',
      `--pretty=format:${STRUCTURED_LOG_FORMAT}`,
      '--numstat',
      '-S',
      searchTerm,
      '--',
      toLiteralPathspec(targetPath),
    ]);
  }
  if (searchType === 'regex') {
    return runInContext(context, [
      'log',
      '-z',
      `-${Math.max(1, Math.min(Math.floor(limit), 500))}`,
      '--date=iso',
      `--pretty=format:${STRUCTURED_LOG_FORMAT}`,
      '--numstat',
      '-G',
      searchTerm,
      '--',
      toLiteralPathspec(targetPath),
    ]);
  }
  return runInContext(context, [
    'log',
    `-${Math.max(1, Math.min(Math.floor(limit), 500))}`,
    '--date=iso',
    '--pretty=format:%x1e%H%x1f%h%x1f%an%x1f%ad%x1f%s%x1f%P%x1f%x00',
    `-L${startLine},${endLine}:${normalizeRepositoryRelativePath(targetPath)}`,
  ]);
};

const executeLog: GitCommandExecutor = (context) => {
  const limit = Number(context.args[0]) || 50;
  const includeAll = context.args[1] !== 'head';
  const offset = Number(context.args[2]) || 0;
  const args = ['log', '--topo-order', '-z', `-${limit}`, `--skip=${offset}`, `--pretty=format:${STRUCTURED_LOG_FORMAT}`, '--date=iso'];
  if (includeAll) args.splice(1, 0, '--exclude=refs/ogc/*', '--all');
  return runInContext(context, args);
};

const executeCommitDetails: GitCommandExecutor = async (context) => {
  const commitHash = context.args[0];
  const parentsRaw = await runInContext(context, ['show', '-s', '--format=%P', commitHash]);
  const firstParent = parentsRaw.trim().split(/\s+/).filter(Boolean)[0];
  if (firstParent) {
    return runInContext(context, ['diff', '--name-status', '-M', '-z', firstParent, commitHash]);
  }
  return runInContext(context, ['diff-tree', '--root', '--no-commit-id', '--name-status', '-r', '-M', '-z', commitHash]);
};

const executeAdoptRemoteTag: GitCommandExecutor = async (context) => {
  const [remote, tagName] = context.args;
  const localRef = `refs/tags/${tagName}`;
  const trackedRemoteRef = `refs/ogc/remote-tags/${remote}/${tagName}`;

  const localTagExists = async () => {
    try {
      await runInContext(context, ['rev-parse', '--verify', '--quiet', localRef]);
      return true;
    } catch (error) {
      if (getGitDiagnostic(error)?.exitCode === 1) return false;
      throw error;
    }
  };
  if (await localTagExists()) return '';

  const remoteObject = (await runInContext(context, ['rev-parse', '--verify', '--quiet', trackedRemoteRef])).trim();
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(remoteObject)) {
    throw new NativeMessageError('backend.gitCommandRouter.trackedRemoteTagCouldNotResolved');
  }

  try {
    // The zero old-value makes this an atomic create: never overwrite a tag
    // created between the existence check above and this update.
    await runInContext(context, ['update-ref', localRef, remoteObject, '0'.repeat(remoteObject.length)]);
  } catch (error: unknown) {
    // A concurrent local tag wins. Lock and namespace conflicts can also prevent creation.
    if (!(await localTagExists().catch(() => false))) throw error;
  }
  return '';
};

const executeConflictMarkResolved: GitCommandExecutor = async (context) => {
  const repoPath = context.repoPath || context.gitService.requireActiveRepoPath();
  const filePath = normalizeRepositoryRelativePath(context.args[0], nativeField('conflictFilePath'));
  const [contents, markerSizeRaw] = await Promise.all([
    context.gitService.files.readRepoFileAtPath(repoPath, filePath),
    context.gitService.runCommandAtPath(repoPath, ['check-attr', '-z', 'conflict-marker-size', '--', filePath]),
  ]);
  if (hasUnresolvedConflictMarkers(contents, parseConflictMarkerSize(markerSizeRaw))) {
    throw new NativeMessageError('backend.mergeConflict.conflictMarkersRemainInFileResolveThemBefore');
  }
  return context.gitService.runCommandAtPath(repoPath, ['add', '--', toLiteralPathspec(filePath)]);
};

const executeSequencerCommand = (context: GitCommandExecutionContext, args: string[], envOverrides: NodeJS.ProcessEnv = {}): Promise<string> =>
  context.repoPath
    ? context.gitService.runCommandAtPathWithEnv(context.repoPath, args, envOverrides)
    : context.gitService.runCommandAtPathWithEnv(context.gitService.requireActiveRepoPath(), args, envOverrides);

const COMMAND_EXECUTORS: Partial<Record<GitCommandName, GitCommandExecutor>> = {
  mergeIntoBranch: ({ gitService, args, repoPath }) => {
    const selectedRepo = repoPath || gitService.requireActiveRepoPath();
    return mergeIntoBranch(gitService.runner, selectedRepo, parseMergeIntoBranchArgs(args), () => {
      requireActiveRepositoryPath(selectedRepo, gitService.getRepoPath(), 'mergeIntoBranch');
    });
  },
  status: async ({ gitService, args, repoPath }) =>
    repoPath && gitService.isBareRepositoryAtPath?.(repoPath)
      ? ''
      : repoPath
        ? gitService.runCommandAtPath(repoPath, ['status', ...(args.length > 0 ? args : ['--short'])])
        : args.length > 0
          ? gitService.runCommand(['status', ...args])
          : gitService.getStatus(),
  statusPorcelain: async ({ gitService, repoPath }) => (repoPath ? gitService.getStatusPorcelainAtPath(repoPath) : gitService.getStatusPorcelain()),
  log: executeLog,
  diff: async (context) => {
    if (!context.args.includes('--numstat')) return runInContext(context, ['diff', ...context.args]);
    const repo = context.repoPath || context.gitService.requireActiveRepoPath();
    if (context.gitService.isBareRepositoryAtPath?.(repo)) return '';
    await assertGitWorkingTreePaths(repo, ['diff', ...context.args], (query) => context.gitService.runCommandAtPath(repo, query));
    return context.gitService.runPollingCommandAtPath(repo, protectGitReadArgs(['diff', ...context.args]));
  },
  show: (context) => runInContext(context, ['show', ...context.args]),
  branches: async (context) => runInContext(context, ['branch', '-a']),
  protectedBranches: async (context) =>
    [
      ...(await readProtectedLocalBranches(context.repoPath || context.gitService.requireActiveRepoPath(), {
        run: (_repo, args) => runInContext(context, args),
      })),
    ]
      .sort()
      .join('\n'),
  commitDetails: executeCommitDetails,
  conflictTakeOurs: async (context) => runInContext(context, ['checkout', '--ours', '--', toLiteralPathspec(context.args[0])]),
  conflictTakeTheirs: async (context) => runInContext(context, ['checkout', '--theirs', '--', toLiteralPathspec(context.args[0])]),
  conflictTakeDeleted: async (context) => runInContext(context, ['rm', '-f', '--', toLiteralPathspec(context.args[0])]),
  conflictMarkResolved: executeConflictMarkResolved,
  mergeContinue: async (context) => executeSequencerCommand(context, ['merge', '--continue'], { GIT_EDITOR: 'true', GIT_MERGE_AUTOEDIT: 'no' }),
  mergeAbort: async (context) => executeSequencerCommand(context, ['merge', '--abort']),
  rebaseContinue: async (context) => executeSequencerCommand(context, ['rebase', '--continue'], { GIT_EDITOR: 'true' }),
  rebaseAbort: async (context) => executeSequencerCommand(context, ['rebase', '--abort']),
  cherryPickContinue: async (context) => executeSequencerCommand(context, ['cherry-pick', '--continue'], { GIT_EDITOR: 'true' }),
  cherryPickAbort: async (context) => executeSequencerCommand(context, ['cherry-pick', '--abort']),
  fetch: executeStreamingCommand,
  prepareForcePush: async (context) => {
    const args = await prepareForcePushArguments(context.args, (query) => runInContext(context, query));
    normalizeCommandArgs('push', args.slice(1));
    return JSON.stringify(args);
  },
  push: async (context) => {
    const args = await explicitPushArguments(context.args, (query) => runInContext(context, query));
    const remote = args[args.indexOf('--') + 1];
    return context.gitService.runner.run(context.repoPath || context.gitService.requireActiveRepoPath(), args, {
      envOverrides: gitConfigurationEnvironment([[`remote.${remote}.mirror`, 'false']], process.env),
    });
  },
  forEachRef: (context) => runInContext(context, ['for-each-ref', ...context.args]),
  adoptRemoteTag: executeAdoptRemoteTag,
  pull: executeStreamingCommand,
  submoduleStatus: async (context) => {
    try {
      return await runInContext(context, ['submodule', 'status', '--recursive']);
    } catch (error: any) {
      if (/no submodule mapping found in \.gitmodules for path/i.test(String((error instanceof Error ? nativeErrorMessage(error) : error?.message) || '')))
        return '';
      throw error;
    }
  },
  submoduleUpdateInitRecursive: async (context) => runInContext(context, ['submodule', 'update', '--init', '--recursive']),
  submoduleSyncRecursive: async (context) => runInContext(context, ['submodule', 'sync', '--recursive']),
  reflog: async (context) =>
    runInContext(context, [
      'reflog',
      '--date=iso',
      `--max-count=${Math.max(1, Math.min(Number(context.args[0]) || 300, 1000))}`,
      '--pretty=format:%H%x1f%h%x1f%gd%x1f%gs%x1f%cd%x00',
    ]),
  forensicHistory: executeForensicHistory,
};

const executeGitCommand = async (context: GitCommandExecutionContext): Promise<string> => {
  if (context.commandName === 'branch' && ['-d', '-D'].includes(context.args[0])) {
    const name = context.args[1];
    assertLocalBranchDeletionAllowed(name, new Set(PRIMARY_BRANCH_NAMES));
    const repo = context.repoPath || context.gitService.requireActiveRepoPath();
    return context.gitService.runner.withExclusiveWrite(repo, 'delete-local-branch', async (git) => {
      const protectedNames = await readProtectedLocalBranches(repo, git);
      assertLocalBranchDeletionAllowed(name, protectedNames);
      requireActiveRepositoryPath(repo, context.gitService.getRepoPath(), 'git:branch');
      return git.run(repo, ['branch', ...context.args]);
    });
  }
  if (context.commandName === 'branch' && ['-m', '-M', '--move'].includes(context.args[0]) && observesPlannerBranchRename()) {
    const names = context.args.slice(1);
    const before = names.length === 1 ? (await runInContext(context, ['branch', '--show-current'])).trim() : names[0];
    const result = await runInContext(context, ['branch', ...context.args]);
    const repo = context.repoPath || context.gitService.getRepoPath();
    if (repo && before && names.at(-1)) await plannerBranchRename(repo, before, names.at(-1)!);
    return result;
  }
  const executor = COMMAND_EXECUTORS[context.commandName];
  if (executor) return executor(context);
  return runInContext(context, [context.commandName, ...context.args]);
};

export const handleGitCommand = async (
  event: GitCommandRouterEvent,
  gitService: GitService,
  commandName: unknown,
  rawArgs: unknown[],
  repoPath?: string,
  heads?: RepositoryHeadService,
): Promise<IpcResult<string>> => {
  let jobId: string | null = null;

  try {
    assertAllowedGitCommand(commandName);
    const args = normalizeCommandArgs(commandName, rawArgs);
    if (heads && repoPath && (['commit', 'add', 'rm'].includes(commandName) || (commandName === 'reset' && (args[0] === '--' || args[0] === 'HEAD')))) {
      const head = await heads.read(repoPath, { requestedKind: 'interactive' });
      if (commandName === 'rm' && head.kind !== 'unborn') throw new NativeMessageError('backend.gitCommandRouter.branchNowHasCommitRefreshStagingAndTry');
      requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), `git:${commandName}`);
    }

    jobId = LONG_RUNNING_COMMANDS.has(commandName) ? createJobId(`git-${commandName}`) : null;
    if (jobId) {
      emitJobEvent(event.sender, {
        id: jobId,
        operation: `git:${commandName}`,
        status: 'start',
        timestamp: Date.now(),
      });
    }

    const data = await executeGitCommand({
      gitService,
      event,
      commandName,
      args,
      jobId,
      repoPath,
    });

    if (jobId) {
      emitJobEvent(event.sender, {
        id: jobId,
        operation: `git:${commandName}`,
        status: 'done',
        timestamp: Date.now(),
      });
    }

    return { success: true, data };
  } catch (error: any) {
    const failure = branchGitFailure(error);
    if (jobId && typeof commandName === 'string') {
      emitJobEvent(event.sender, {
        id: jobId,
        operation: `git:${commandName}`,
        status: 'failed',
        message: failure.error,
        gitError: failure.gitError,
        timestamp: Date.now(),
      });
    }
    return failure;
  }
};
