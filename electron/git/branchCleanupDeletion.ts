import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { randomUUID } from 'node:crypto';
import type { BranchCleanupCandidate } from '../../src/shared/ipc/branchCleanup';
import type { GitRunner } from './GitRunner';
import { gitConfigurationEntries } from './GitConfigurationEntries';
import { readCleanupLocal } from './branchCleanupLocal';
import { CLEANUP_OID, type CleanupContext, type CleanupEndpoint, type CleanupInternalTarget, type CleanupLocalState } from './branchCleanupModel';
import { physicalPathKey } from './RepositoryCommonDirectory';

/** Hold the HEAD locks understood by checkout/switch while publishing a checked ref deletion. */
function lockCleanupHeads(commonDir: string, gitDir: string) {
  const worktreesDir = path.join(commonDir, 'worktrees');
  const registered = fs.existsSync(worktreesDir) ? fs.readdirSync(worktreesDir).map((name) => path.join(worktreesDir, name)) : [];
  if (registered.some((directory) => fs.lstatSync(directory).isSymbolicLink()))
    throw new NativeMessageError('backend.branchCleanupDeletion.refusingLockRedirectedWorktreeRegistration');
  // Git may report the same directory through OS aliases (8.3 paths, /var, junctions).
  const directories = [...new Map([commonDir, gitDir, ...registered].map((directory) => [physicalPathKey(directory), directory])).values()];
  const owned: string[] = [];
  const token = `Open-Git-Control branch cleanup ${randomUUID()}\n`;
  const release = () => {
    for (const file of owned.reverse()) {
      if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === token) fs.unlinkSync(file);
    }
  };
  try {
    for (const directory of directories) {
      if (!fs.existsSync(path.join(directory, 'HEAD'))) continue;
      const lock = path.join(directory, 'HEAD.lock');
      fs.writeFileSync(lock, token, { flag: 'wx', mode: 0o600 });
      owned.push(lock);
    }
  } catch (error) {
    release();
    throw error;
  }
  return release;
}

export async function deleteCleanupLocal(
  runner: GitRunner,
  repo: string,
  snapshot: CleanupLocalState,
  candidate: BranchCleanupCandidate,
  target: CleanupInternalTarget,
  context: CleanupContext,
  validatePreferences: () => void | Promise<void>,
): Promise<void> {
  await runner.withExclusiveWrite(
    repo,
    'branch-cleanup',
    async (git) => {
      context.ensureActive();
      await validatePreferences();
      const release = lockCleanupHeads(snapshot.commonDir, snapshot.gitDir);
      try {
        const current = await readCleanupLocal(git, repo);
        const branch = current.branches.find((entry) => entry.ref === candidate.ref);
        if (
          physicalPathKey(current.commonDir) !== physicalPathKey(snapshot.commonDir) ||
          current.config !== snapshot.config ||
          current.worktreeVersion !== snapshot.worktreeVersion ||
          current.operation ||
          branch?.oid !== candidate.oid ||
          current.current === candidate.name ||
          current.worktrees.some((worktree) => worktree.branch === candidate.name)
        )
          throw new Error('changed');
        const transaction = ['start'];
        if (target.localRef) transaction.push(`verify ${target.localRef} ${target.oid}`);
        transaction.push(`delete ${candidate.ref} ${candidate.oid}`, 'prepare', 'commit', '');
        context.ensureActive();
        // Await the commit point even if the window/repository changes during publication.
        // A detached, private Git directory prevents update-ref from implicitly locking the real HEAD again when verifying its branch.
        const privateGitDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-branch-cleanup-ref-'));
        try {
          fs.writeFileSync(path.join(privateGitDir, 'HEAD'), `${candidate.oid}\n`);
          fs.writeFileSync(path.join(privateGitDir, 'commondir'), `${current.commonDir.replace(/\\/g, '/')}\n`);
          try {
            await git.input(repo, [`--git-dir=${privateGitDir}`, 'update-ref', '--no-deref', '--stdin'], transaction.join('\n'), true, {
              GIT_COMMON_DIR: current.commonDir,
              GIT_NO_REPLACE_OBJECTS: '1',
            });
          } catch (error) {
            // Read the refs after a rejected transaction without depending on Git's translated error text.
            const expected = [[candidate.ref, candidate.oid]];
            if (target.localRef) expected.push([target.localRef, target.oid]);
            const refs = await git.run(repo, ['for-each-ref', '--format=%(objectname) %(refname)', ...expected.map(([ref]) => ref)]).catch(() => null);
            if (refs !== null) {
              const actual = new Set(refs.split(/\r?\n/));
              if (expected.some(([ref, oid]) => !actual.has(`${oid} ${ref}`))) throw new Error('changed');
            }
            throw error;
          }
        } finally {
          try {
            for (const file of ['HEAD', 'commondir']) if (fs.existsSync(path.join(privateGitDir, file))) fs.unlinkSync(path.join(privateGitDir, file));
            fs.rmdirSync(privateGitDir);
          } catch {
            /* Temporary metadata cleanup must not hide a confirmed ref transaction. */
          }
        }
      } finally {
        release();
      }
    },
    context.signal,
  );
}

/** Delay config cleanup until all refs are processed so the batch's configuration guard remains valid. */
export async function cleanupDeletedBranchConfiguration(runner: GitRunner, repo: string, names: string[]) {
  if (!names.length) return;
  await runner.withExclusiveWrite(repo, 'branch-cleanup-config', async (git) => {
    for (const name of names) {
      const recreated = await git.run(repo, ['for-each-ref', '--format=%(objectname)', `refs/heads/${name}`]);
      if (!recreated.trim()) {
        try {
          await git.run(repo, ['config', '--local', '--remove-section', `branch.${name}`]);
        } catch {
          /* A missing section or concurrent config edit does not undo a successful deletion. */
        }
      }
    }
  });
}

function mappedRef(source: string, destination: string, branchRef: string) {
  if (!source.includes('*')) return source === branchRef ? destination : null;
  const [prefix, suffix] = source.split('*');
  if (branchRef.length < prefix.length + suffix.length || !branchRef.startsWith(prefix) || !branchRef.endsWith(suffix)) return null;
  return destination.replace('*', () => branchRef.slice(prefix.length, suffix ? -suffix.length : undefined));
}

function trackingRefs(mappings: string[], name: string) {
  const branchRef = `refs/heads/${name}`;
  if (mappings.some((mapping) => mapping.startsWith('^') && mappedRef(mapping.slice(1), '', branchRef) !== null)) return [];
  return mappings
    .filter((mapping) => !mapping.startsWith('^'))
    .flatMap((mapping) => {
      const [source, destination] = mapping.replace(/^\+/, '').split(':');
      const ref = destination ? mappedRef(source, destination, branchRef) : null;
      return ref?.startsWith('refs/remotes/') ? [ref] : [];
    });
}

/** Only the fetch endpoint can authorize pruning its matching tracking refs. */
export async function pruneCleanupTracking(
  runner: GitRunner,
  repo: string,
  endpoint: CleanupEndpoint,
  branches: Array<{ name: string; oid: string }>,
  config: string,
) {
  if (!endpoint.fetchUrl || !branches.length) return;
  const mappings = gitConfigurationEntries(config)
    .filter(([key]) => key === `remote.${endpoint.remoteName}.fetch`)
    .map(([, value]) => value);
  const expected = new Map<string, string | null>();
  for (const { name, oid } of branches) {
    for (const ref of trackingRefs(mappings, name)) {
      expected.set(ref, expected.has(ref) && expected.get(ref) !== oid ? null : oid);
    }
  }
  if (!expected.size) return;
  try {
    await runner.withExclusiveWrite(repo, 'branch-cleanup-tracking', async (git) => {
      if ((await git.run(repo, ['config', '--null', '--list'])) !== config) return;
      const inventory = await git.run(repo, ['for-each-ref', '--format=%(objectname)%00%(refname)%00%(symref)', 'refs/remotes/']);
      const deletes: string[] = [];
      for (const line of inventory.split(/\r?\n/)) {
        const [oid, ref, symbolicTarget] = line.split('\0');
        if (symbolicTarget === '' && CLEANUP_OID.test(oid) && expected.get(ref) === oid) deletes.push(`delete ${ref}\0${oid}\0`);
      }
      // One transaction keeps each old-OID check and avoids command line limits on Windows.
      if (deletes.length) await git.input(repo, ['update-ref', '--no-deref', '--stdin', '-z'], deletes.join(''), true);
    });
  } catch {
    /* A concurrent ref change can reject the transaction. Leave tracking refs for the next ordinary fetch. */
  }
}
