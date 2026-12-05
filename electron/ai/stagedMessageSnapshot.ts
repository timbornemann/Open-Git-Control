import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { copyIndexIfPresent, resolveWorktreeIndexPath } from '../git/IndexFileIO';
import { cleanupPrivateTempDirAsync, createPrivateTempDir } from '../git/PrivateTempFiles';
import { RepositoryHeadService } from '../git/RepositoryHeadService';
import type { GitRunner } from '../git/GitRunner';

async function* readPatch(patch: string, signal: AbortSignal) {
  // readline starts consuming immediately. Open it only when the generator asks for the first diff line.
  const stream = createReadStream(patch, { encoding: 'utf8', signal });
  const lines = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    yield* lines;
  } finally {
    lines.close();
    stream.destroy();
  }
}

/** Git writes trees from a private copy. Neither the live index nor the working tree is refreshed. */
export async function withStagedMessageSnapshot<T>(
  git: GitRunner,
  repo: string,
  signal: AbortSignal,
  generate: (lines: AsyncIterable<string>) => Promise<T>,
): Promise<T | null> {
  const options = { signal, requestedKind: 'interactive' as const };
  const heads = new RepositoryHeadService(git);
  const readHead = async () => {
    const head = await heads.read(repo, options);
    if (head.kind === 'unborn') return { oid: null, ref: head.ref };
    const ref = await git.run(repo, ['rev-parse', '--symbolic-full-name', 'HEAD'], options);
    return { oid: head.oid, ref };
  };
  const start = await readHead();
  const directory = createPrivateTempDir('ogc-staged-message');
  let tree: string;
  let result: T;
  try {
    const index = await resolveWorktreeIndexPath(repo, (args) => git.run(repo, args, options));
    const privateIndex = join(directory, 'staged.index');
    await copyIndexIfPresent(index, privateIndex);
    const env = { GIT_INDEX_FILE: privateIndex, GIT_OPTIONAL_LOCKS: '0' };
    tree = await git.run(repo, ['-c', 'core.splitIndex=false', 'write-tree'], { ...options, envOverrides: env });
    const base = start.oid ?? (await git.runWithInput(repo, ['hash-object', '-t', 'tree', '--stdin'], '', options)).trim();
    const patch = join(directory, 'staged.patch');
    // Let Git stream the entire patch to disk. The scheduler lane is released before any provider call.
    await git.run(
      repo,
      [
        '-c',
        'core.quotePath=false',
        'diff',
        '--patch',
        '--no-color',
        '--no-ext-diff',
        '--no-textconv',
        '--no-relative',
        '--ignore-submodules=none',
        '--submodule=short',
        '--find-renames',
        '--src-prefix=a/',
        '--dst-prefix=b/',
        '--output=' + patch,
        base,
        tree,
        '--',
      ],
      { ...options, envOverrides: { ...env, GIT_ATTR_SOURCE: tree } },
    );
    if ((await stat(patch)).size === 0) throw new NativeMessageError('autoCommit.noStagedChanges');
    result = await generate(readPatch(patch, signal));
  } finally {
    await cleanupPrivateTempDirAsync(directory);
  }
  const current = await readHead();
  if (current.oid !== start.oid || current.ref !== start.ref) return null;
  const comparison = await git.runResult(
    repo,
    ['diff', '--cached', '--quiet', '--no-ext-diff', '--ignore-submodules=none', '--ita-invisible-in-index', tree, '--'],
    { ...options, envOverrides: { GIT_OPTIONAL_LOCKS: '0' } },
  );
  if (comparison.exitCode === 1) return null;
  if (comparison.exitCode !== 0) throw new NativeMessageError('autoCommit.generationFailed');
  return result;
}
