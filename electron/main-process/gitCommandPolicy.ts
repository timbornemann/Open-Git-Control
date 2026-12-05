import { fieldArgument, nativeField, type NativeField } from '../nativeField';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { isGitCommandName, MAX_ARGS_BY_GIT_COMMAND, type GitCommandName } from '../../src/shared/ipc/gitCommands';
import { BRANCH_WORKTREE_FORMAT, validLocalRef } from '../../src/shared/git/localBranchRefs';
import { normalizeRepositoryRelativePath } from '../git/RepositoryPathSafety';
import { parseMergeIntoBranchArgs } from './gitMergeCommandPolicy';
import { assertSafeFetchRefspec, isPushLease, safePushRefspec } from '../git/GitRefspecSafety';
import { assertSafeRemoteUrl, assertSafeRevision, assertSafeValue, isSafeShowFormat, normalizeGitPathspecs, PATHSPEC_COMMANDS } from './gitCommandArguments';

export type { GitCommandName };

const COMMIT_HASH_RE = /^[0-9a-f]{7,64}$/i;
const STASH_REF_RE = /^stash@\{\d+\}(?:\^\d+)?$/;

export function createJobId(operation: string): string {
  return operation + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

export function sanitizeArg(arg: unknown): string {
  if (typeof arg !== 'string') {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidGitArgumentType');
  }
  if (!arg.trim()) {
    throw new NativeMessageError('backend.gitCommandPolicy.emptyGitArgumentsNotAllowed');
  }
  if (arg.length > 512) {
    throw new NativeMessageError('backend.gitCommandPolicy.gitArgumentTooLong');
  }
  if (/[\0\r\n]/.test(arg)) {
    throw new NativeMessageError('backend.gitCommandPolicy.controlCharactersNotAllowedInGitArguments');
  }
  return arg;
}

export function normalizeArgs(args: unknown[]): string[] {
  return args.map(sanitizeArg);
}

export function assertAllowedGitCommand(commandName: unknown): asserts commandName is GitCommandName {
  if (!isGitCommandName(commandName)) {
    throw new NativeMessageError('backend.gitCommandPolicy.gitCommandNotAllowed');
  }
}

const assertCommitHash = (value: string, label: NativeField = nativeField('commitHash')): void => {
  if (!COMMIT_HASH_RE.test(value)) {
    throw new NativeMessageError('backend.releaseTargetInspection.invalidLabel', { label: fieldArgument(label) });
  }
};

const assertAllOptions = (args: string[], allowed: ReadonlySet<string>, commandName: GitCommandName): void => {
  for (const arg of args) {
    if (!allowed.has(arg)) {
      throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitCommandName', { commandName });
    }
  }
};

const splitPathspecTail = (args: string[], commandName: GitCommandName): { before: string[]; paths: string[] } => {
  const separator = args.indexOf('--');
  if (separator < 0) return { before: args, paths: [] };
  if (!PATHSPEC_COMMANDS.has(commandName)) {
    throw new NativeMessageError('backend.gitCommandPolicy.pathspecSeparatorNotSupportedGitCommandName', { commandName });
  }
  const paths = args.slice(separator + 1);
  if (paths.length === 0) {
    throw new NativeMessageError('backend.gitCommandPolicy.leastOneRepositoryRelativePathRequiredAfter');
  }
  paths.forEach((filePath) => normalizeRepositoryRelativePath(filePath, nativeField('pathspec')));
  return { before: args.slice(0, separator), paths };
};

const validateLogArgs = (args: string[]): void => {
  if (args.length >= 1) {
    const parsedLimit = Number(args[0]);
    if (!Number.isFinite(parsedLimit) || parsedLimit < 1 || parsedLimit > 5000) {
      throw new NativeMessageError('backend.gitCommandPolicy.invalidLogLimit');
    }
  }
  if (args.length >= 2 && args[1] !== 'all' && args[1] !== 'head') {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidLogScope');
  }
  if (args.length >= 3) {
    const parsedOffset = Number(args[2]);
    if (!Number.isFinite(parsedOffset) || parsedOffset < 0 || parsedOffset > 50000) {
      throw new NativeMessageError('backend.gitCommandPolicy.invalidLogOffset');
    }
  }
};

const validateReflogArgs = (args: string[]): void => {
  if (args.length < 1) return;
  const parsedLimit = Number(args[0]);
  if (!Number.isFinite(parsedLimit) || parsedLimit < 1 || parsedLimit > 1000) {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidReflogLimit');
  }
};

const validateForensicHistoryArgs = (args: string[]): void => {
  const [searchType, targetPath, searchTerm = '', startRaw, endRaw, limitRaw = '200'] = args;
  if (!searchType || !['string', 'regex', 'line'].includes(searchType)) {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidForensicSearchType');
  }
  normalizeRepositoryRelativePath(targetPath, nativeField('forensicPath'));
  const parsedLimit = Number(limitRaw);
  if (!Number.isFinite(parsedLimit) || parsedLimit < 1 || parsedLimit > 500) {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidForensicLimit');
  }
  if (searchType === 'line') {
    const parsedStart = Number(startRaw);
    const parsedEnd = Number(endRaw);
    if (!Number.isFinite(parsedStart) || parsedStart < 1) throw new NativeMessageError('backend.gitCommandPolicy.invalidForensicStartLine');
    if (!Number.isFinite(parsedEnd) || parsedEnd < parsedStart) throw new NativeMessageError('backend.gitCommandPolicy.invalidForensicEndLine');
    return;
  }
  if (!searchTerm) throw new NativeMessageError('backend.gitCommandPolicy.forensicSearchTermRequired');
};

const validateStatusArgs = (args: string[]): void => {
  assertAllOptions(args, new Set(['-s', '--short', '--branch', '--porcelain=v1', '--porcelain=v2']), 'status');
};

const validateBranchArgs = (args: string[]): void => {
  if (args.length === 1 && ['-a', '-r'].includes(args[0])) return;
  if (args.length === 2 && args[0] === '--list') {
    assertSafeValue(args[1], nativeField('branchName'));
    return;
  }
  if (args.length === 2 && ['-d', '-D'].includes(args[0])) {
    assertSafeValue(args[1], nativeField('branchName'));
    return;
  }
  if (args.length === 3 && ['-m', '-M'].includes(args[0])) {
    assertSafeValue(args[1], nativeField('branchName'));
    assertSafeValue(args[2], nativeField('branchName'));
    return;
  }
  if (args.length === 3 && args[0] === '--set-upstream-to') {
    assertSafeValue(args[1], nativeField('upstreamBranch'));
    assertSafeValue(args[2], nativeField('branchName'));
    return;
  }
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitBranch');
};

const validateConfigArgs = (args: string[]): void => {
  if (args.length !== 3 || args[0] !== '--local') throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitConfig');
  const [, key, value] = args;
  const match = key.match(/^branch\.([A-Za-z0-9][A-Za-z0-9._-]*)\.(remote|merge)$/);
  if (!match) throw new NativeMessageError('backend.gitCommandPolicy.unsupportedGitConfigKey');
  if (match[2] === 'remote') {
    assertSafeRemoteUrl(value);
    return;
  }
  if (!/^refs\/pull\/\d+\/head$/.test(value)) throw new NativeMessageError('backend.gitCommandPolicy.invalidPullRequestUpstreamRef');
};

const validateRemoteArgs = (args: string[]): void => {
  if (args.length === 0 || (args.length === 1 && args[0] === '-v')) return;
  const [action, ...values] = args;
  const expectedCounts: Record<string, number> = { 'get-url': 1, add: 2, remove: 1, rename: 2, 'set-url': 2 };
  if (!(action in expectedCounts) || values.length !== expectedCounts[action]) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitRemote');
  }
  values.forEach((value) => assertSafeValue(value, nativeField('remoteName')));
  if (action === 'add' || action === 'set-url') {
    assertSafeRemoteUrl(values[1]);
  }
};

const validateTagArgs = (args: string[]): void => {
  if (args.length === 1 && args[0] === '-l') return;
  if (args.length === 2 && args[0] === '-l' && args[1] === '--sort=-v:refname') return;
  if (args.length === 2 && args[0] === '-d') {
    assertSafeValue(args[1], nativeField('tagName'));
    return;
  }
  if (args[0] === '-a' && (args.length === 4 || args.length === 5) && args[2] === '-m') {
    assertSafeValue(args[1], nativeField('tagName'));
    if (args.length === 5) assertSafeValue(args[4], nativeField('tagTarget'));
    return;
  }
  if ((args.length === 1 || args.length === 2) && !args[0].startsWith('-')) {
    args.forEach((value, index) => assertSafeValue(value, index === 0 ? nativeField('tagName') : nativeField('tagTarget')));
    return;
  }
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitTag');
};

const validateFetchArgs = (args: string[]): void => {
  const options = args.filter((arg) => arg.startsWith('-'));
  assertAllOptions(options, new Set(['--all', '--prune', '--tags', '--no-tags', '--quiet']), 'fetch');
  const values = args.filter((arg) => !arg.startsWith('-'));
  if (values.length > 2 || (options.includes('--all') && values.length > 0)) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitFetch');
  }
  if (values[0]) assertSafeRemoteUrl(values[0]);
  if (values[1]) assertSafeFetchRefspec(values[1]);
};

const TAG_REFERENCE_STATUS_FORMAT = '--format=%(refname)%00%(objectname)%00%(*objectname)';

const validateForEachRefArgs = (args: string[]): void => {
  if (args.length === 2 && args[0] === BRANCH_WORKTREE_FORMAT && validLocalRef(args[1])) return;
  if (args.length !== 3 || args[0] !== TAG_REFERENCE_STATUS_FORMAT || args[1] !== 'refs/tags') {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitEachRef');
  }
  const trackingRefPrefix = 'refs/ogc/remote-tags/';
  if (!args[2].startsWith(trackingRefPrefix) || args[2].length === trackingRefPrefix.length) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedTagTrackingReference');
  }
};

const validateAdoptRemoteTagArgs = (args: string[]): void => {
  if (args.length !== 2 || !/^[A-Za-z0-9._-]+$/.test(args[0]) || args[0].startsWith('-')) {
    throw new NativeMessageError('backend.gitCommandPolicy.invalidRemoteTagAdoptionRequest');
  }
  assertSafeValue(args[1], nativeField('tagName'));
};

const validatePullArgs = (args: string[]): void => {
  assertAllOptions(args, new Set(['--rebase', '--no-rebase', '--ff-only', '--no-ff', '--autostash']), 'pull');
};

const validatePushArgs = (args: string[]): void => {
  const options = args.filter((arg) => arg.startsWith('-'));
  if (
    options.some(
      (arg) =>
        arg !== '--force-with-lease' &&
        !arg.startsWith('--force-with-lease=') &&
        arg !== '--tags' &&
        arg !== '--follow-tags' &&
        arg !== '--no-follow-tags' &&
        arg !== '-u' &&
        arg !== '--set-upstream',
    )
  ) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitPush');
  }
  const values = args.filter((arg) => !arg.startsWith('-'));
  if (options.includes('--tags') && values.length > 0) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitPush');
  }
  if (values[0]) assertSafeRemoteUrl(values[0]);
  if (options.includes('--force-with-lease=')) throw new NativeMessageError('backend.gitCommandPolicy.invalidForceLeaseArgument');
  for (const ref of values.slice(1)) {
    // Matching is needed when replaying a prepared default push; deletions remain forbidden.
    if (ref === ':' && options.some((option) => /^--force-with-lease=refs\/[^:]+:/.test(option))) continue;
    safePushRefspec(ref, options.some(isPushLease));
  }
};

const validateCheckoutArgs = (args: string[]): void => {
  const { before, paths } = splitPathspecTail(args, 'checkout');
  if (paths.length > 0) {
    if (before.length === 0 || (before.length === 1 && ['--ours', '--theirs'].includes(before[0]))) return;
    if (before.length === 1 && !before[0].startsWith('-')) return assertSafeRevision(before[0], nativeField('checkoutRevision'));
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitCheckout');
  }
  if (before.length === 1 && !before[0].startsWith('-')) return assertSafeRevision(before[0], nativeField('checkoutRevision'));
  if (before.length >= 2 && before.length <= 3 && ['-b', '-B'].includes(before[0])) {
    assertSafeValue(before[1], nativeField('branchName'));
    if (before.length === 3) assertSafeRevision(before[2], nativeField('checkoutRevision'));
    return;
  }
  if (before.length === 2 && before[0] === '--track') {
    assertSafeRevision(before[1], nativeField('checkoutRevision'));
    return;
  }
  if (before.length === 4 && before[0] === '-b' && before[2] === '--track') {
    assertSafeValue(before[1], nativeField('branchName'));
    assertSafeRevision(before[3], nativeField('checkoutRevision'));
    return;
  }
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitCheckout');
};

const validateCommitArgs = (args: string[]): void => {
  let messageCount = 0;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (['--amend', '--signoff', '--allow-empty'].includes(arg)) continue;
    if (arg === '-m' || arg === '--message') {
      if (!args[index + 1]) throw new NativeMessageError('backend.gitCommandPolicy.commitMessageRequired');
      messageCount += 1;
      index += 1;
      continue;
    }
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitCommit');
  }
  if (messageCount === 0) throw new NativeMessageError('backend.gitCommandPolicy.commitMessageRequired');
};

const validateResetArgs = (args: string[]): void => {
  const { before, paths } = splitPathspecTail(args, 'reset');
  if (paths.length > 0) {
    if (before.length === 0 || (before.length === 1 && before[0] === 'HEAD')) return;
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitReset');
  }
  if (before.length === 1 && before[0] === 'HEAD') return;
  if (before.length === 2 && ['--soft', '--mixed', '--hard'].includes(before[0])) {
    assertCommitHash(before[1]);
    return;
  }
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitReset');
};

const validateStashArgs = (args: string[]): void => {
  const { before, paths } = splitPathspecTail(args, 'stash');
  if (paths.length > 0) {
    if (before[0] !== 'push') throw new NativeMessageError('backend.gitCommandPolicy.unsupportedStashPathspecOperation');
    let index = 1;
    if (before[index] === '-u' || before[index] === '--include-untracked') index += 1;
    if (before[index] === '-m') {
      if (!before[index + 1]) throw new NativeMessageError('backend.gitCommandPolicy.stashMessageRequired');
      index += 2;
    }
    if (index === before.length) return;
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitStash');
  }
  if (before.length === 1 && before[0] === 'pop') return;
  if (before.length === 2 && ['apply', 'pop', 'drop'].includes(before[0]) && STASH_REF_RE.test(before[1])) return;
  if (
    (before.length === 4 || before.length === 5) &&
    before[0] === 'show' &&
    before[1] === '-u' &&
    before[2] === '--name-only' &&
    (before.length === 4 || before[3] === '-z') &&
    STASH_REF_RE.test(before[before.length - 1])
  )
    return;
  if ((before.length === 3 || before.length === 4) && before[0] === 'push') {
    const offset = before[1] === '-u' || before[1] === '--include-untracked' ? 1 : 0;
    if (before.length === 3 + offset && before[1 + offset] === '-m' && before[2 + offset]) return;
  }
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitStash');
};

const validateDiffArgs = (args: string[]): void => {
  const { before } = splitPathspecTail(args, 'diff');
  const options = before.filter((arg) => arg.startsWith('-'));
  if (options.some((arg) => !['--numstat', '--cached', '--name-status', '--stat', '--no-color', '-M', '-z'].includes(arg) && !/^--unified=\d+$/.test(arg))) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitDiff');
  }
  const refs = before.filter((arg) => !arg.startsWith('-'));
  if (refs.length > 2) throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitDiff');
  refs.forEach((ref) => assertSafeRevision(ref, nativeField('diffRevision')));
};

const validateShowArgs = (args: string[]): void => {
  const { before } = splitPathspecTail(args, 'show');
  const options = before.filter((arg) => arg.startsWith('-'));
  if (options.some((arg) => !['-s', '--quiet', '--name-status'].includes(arg) && !isSafeShowFormat(arg))) {
    throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitShow');
  }
  const refs = before.filter((arg) => !arg.startsWith('-'));
  if (refs.length > 1) throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitShow');
  refs.forEach((ref) => assertSafeRevision(ref, nativeField('showRevision')));
};

const validateAddArgs = (args: string[]): void => {
  const { before, paths } = splitPathspecTail(args, 'add');
  if (paths.length > 0 && before.length === 0) return;
  if (paths.length === 0 && before.length === 1 && ['-A', '--all', '.'].includes(before[0])) return;
  throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentCombinationGitAdd');
};

const validateMergeArgs = (args: string[]): void => {
  const options = args.filter((arg) => arg.startsWith('-'));
  assertAllOptions(options, new Set(['--no-ff', '--ff-only', '--squash', '--no-commit']), 'merge');
  const refs = args.filter((arg) => !arg.startsWith('-'));
  if (refs.length !== 1) throw new NativeMessageError('backend.gitCommandPolicy.mergeTargetRequired');
  assertSafeValue(refs[0], nativeField('mergeTarget'));
};

/** Accepts exactly `[-m <parent>] [--no-edit] <commit>`, the shape built by gitClient. */
const validateRevertArgs = (args: string[]): void => {
  const options = args.slice(0, -1);
  assertCommitHash(args[args.length - 1] || '');
  let index = 0;
  if (options[index] === '-m') {
    if (!/^[1-9]\d*$/.test(options[index + 1] || '')) throw new NativeMessageError('backend.gitCommandPolicy.invalidRevertMainline');
    index += 2;
  }
  if (options[index] === '--no-edit') index += 1;
  if (index !== options.length) throw new NativeMessageError('backend.gitCommandPolicy.unsupportedArgumentGitRevert');
};

// eslint-disable-next-line complexity -- The exhaustive IPC allowlist is intentionally expressed as one command switch.
const validateCommandSpecificArgs = (commandName: GitCommandName, args: string[]): void => {
  switch (commandName) {
    case 'status':
      return validateStatusArgs(args);
    case 'log':
      return validateLogArgs(args);
    case 'branches':
    case 'protectedBranches':
    case 'statusPorcelain':
    case 'mergeContinue':
    case 'mergeAbort':
    case 'rebaseContinue':
    case 'rebaseAbort':
    case 'cherryPickContinue':
    case 'cherryPickAbort':
    case 'submoduleStatus':
    case 'submoduleUpdateInitRecursive':
    case 'submoduleSyncRecursive':
      if (args.length > 0) throw new NativeMessageError('backend.gitCommandPolicy.gitCommandNameDoesNotAcceptArguments', { commandName });
      return;
    case 'commitDetails':
      if (args.length !== 1) throw new NativeMessageError('backend.gitCommandPolicy.commitHashRequired');
      return assertCommitHash(args[0]);
    case 'conflictTakeOurs':
    case 'conflictTakeTheirs':
    case 'conflictTakeDeleted':
    case 'conflictMarkResolved':
      if (args.length !== 1) throw new NativeMessageError('backend.gitCommandPolicy.repositoryRelativeFilePathRequired');
      return void normalizeRepositoryRelativePath(args[0]);
    case 'branch':
      return validateBranchArgs(args);
    case 'config':
      return validateConfigArgs(args);
    case 'remote':
      return validateRemoteArgs(args);
    case 'tag':
      return validateTagArgs(args);
    case 'forEachRef':
      return validateForEachRefArgs(args);
    case 'adoptRemoteTag':
      return validateAdoptRemoteTagArgs(args);
    case 'fetch':
      return validateFetchArgs(args);
    case 'pull':
      return validatePullArgs(args);
    case 'push':
    case 'prepareForcePush':
      return validatePushArgs(args);
    case 'checkout':
      return validateCheckoutArgs(args);
    case 'commit':
      return validateCommitArgs(args);
    case 'reset':
      return validateResetArgs(args);
    case 'rm': {
      const { before } = splitPathspecTail(args, 'rm');
      if (before.length !== 2 || !before.includes('--cached') || !before.includes('-f')) {
        throw new NativeMessageError('backend.gitCommandPolicy.onlyForcedCachedRemovalSupportedGitRm');
      }
      return;
    }
    case 'clean': {
      const { before } = splitPathspecTail(args, 'clean');
      return assertAllOptions(before, new Set(['-f', '-d', '-x', '-X']), 'clean');
    }
    case 'stash':
      return validateStashArgs(args);
    case 'diff':
      return validateDiffArgs(args);
    case 'show':
      return validateShowArgs(args);
    case 'add':
      return validateAddArgs(args);
    case 'cherry-pick':
      if (args.length !== 1) throw new NativeMessageError('backend.gitCommandPolicy.commitHashRequired');
      return assertCommitHash(args[0]);
    case 'revert':
      return validateRevertArgs(args);
    case 'merge':
      return validateMergeArgs(args);
    case 'mergeIntoBranch':
      return void parseMergeIntoBranchArgs(args);
    case 'reflog':
      return validateReflogArgs(args);
    case 'forensicHistory':
      return validateForensicHistoryArgs(args);
  }
};

export function validateCommandArgs(commandName: GitCommandName, args: string[]): void {
  const max = MAX_ARGS_BY_GIT_COMMAND[commandName];
  if (typeof max === 'number' && args.length > max) {
    throw new NativeMessageError('backend.gitCommandPolicy.tooManyArgs', { commandName });
  }
  validateCommandSpecificArgs(commandName, args);
}

/** Validates IPC operands and keeps Git revisions separate from literal pathspecs. */
export function normalizeCommandArgs(commandName: GitCommandName, rawArgs: unknown[]): string[] {
  const args = normalizeArgs(rawArgs);
  validateCommandArgs(commandName, args);
  return normalizeGitPathspecs(args, commandName);
}
