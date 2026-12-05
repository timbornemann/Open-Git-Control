import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitIntegrationLifecycle } from '../../git/__tests__/gitIntegrationLifecycle';
import { withStagedMessageSnapshot } from '../stagedMessageSnapshot';
import { DEFAULT_SETTINGS } from '../../settings';
import { generateStagedMessage } from '../stagedMessageGenerator';
import type { MessageSection } from '../stagedMessageSections';

async function patchText(lines: AsyncIterable<string>) {
  const patch: string[] = [];
  for await (const line of lines) patch.push(line);
  return patch.join('\n');
}

describe('read-only AI message snapshot', () => {
  let root: string;
  let repo: string;
  let life: GitIntegrationLifecycle;
  const git = (...args: string[]) => life.git(repo, ...args);
  const write = (name: string, value: string | Buffer) => writeFile(join(repo, name), value);
  const capture = (work = patchText) => life.track(withStagedMessageSnapshot(life.runner, repo, life.signal, work));
  beforeEach(async () => {
    life = new GitIntegrationLifecycle();
    root = await mkdtemp(join(tmpdir(), 'ogc-staged-message-test-'));
    repo = join(root, 'main');
    await mkdir(repo);
    await git('init', '-b', 'main');
    await git('config', 'user.name', 'Staging Test');
    await git('config', 'user.email', 'staging@example.test');
    await git('config', 'commit.gpgSign', 'false');
    await write('.git/info/attributes', '* -filter -text\n');
  }, 30_000);
  afterEach(async () => {
    await life.close();
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }, 30_000);

  it('handles empty and partially staged initial commits without changing the index, refs or worktree', async () => {
    const generate = vi.fn(patchText);
    await expect(capture(generate)).rejects.toThrow();
    expect(generate).not.toHaveBeenCalled();
    await expect(readFile(join(repo, '.git/index'))).rejects.toMatchObject({ code: 'ENOENT' });
    await write('partial.txt', 'index-only\n');
    await git('add', 'partial.txt');
    await write('partial.txt', 'index-only\nprivate-worktree-edit\n');
    await write('untracked.txt', 'untracked-content\n');
    const before = await readFile(join(repo, '.git/index'));
    const entries = await git('ls-files', '--stage');
    const result = await capture(generate);
    expect(result).toContain('+index-only');
    expect(result).not.toMatch(/private-worktree-edit|untracked/);
    expect(await readFile(join(repo, '.git/index'))).toEqual(before);
    expect(await git('ls-files', '--stage')).toBe(entries);
    expect(await git('for-each-ref')).toBe('');
    expect(await readFile(join(repo, 'partial.txt'), 'utf8')).toBe('index-only\nprivate-worktree-edit\n');
  }, 30_000);

  it('reads the linked worktree index, including renames, deletions and binary metadata', async () => {
    await write('original.txt', 'same content\n');
    await write('removed.txt', 'removed content\n');
    await git('add', '-A');
    await git('commit', '-m', 'base');
    const linked = join(root, 'linked');
    await git('worktree', 'add', '-b', 'linked', linked);
    await write('main-only.txt', 'other worktree\n');
    await git('add', 'main-only.txt');
    repo = linked;
    await git('mv', 'original.txt', 'renamed ü.txt');
    await git('rm', 'removed.txt');
    await write('graphic.bin', Buffer.from([0, 0, 65, 66, 67, 68]));
    await git('add', 'graphic.bin');
    await git('update-index', '--split-index');
    const index = await git('rev-parse', '--path-format=absolute', '--git-path', 'index');
    const before = await readFile(index);
    const refs = await git('show-ref', '--head');
    const result = await capture(async (lines) => {
      await write('renamed ü.txt', 'unstaged during generation\n');
      // The provider may already have processed extensive notes before it starts consuming the patch.
      await git('rev-parse', 'HEAD');
      return patchText(lines);
    });
    expect(result).toContain('rename from original.txt');
    expect(result).toContain('rename to renamed ü.txt');
    expect(result).toContain('-removed content');
    expect(result).toMatch(/Binary files .*graphic.bin differ/);
    expect(result).not.toMatch(/main-only|unstaged during generation|ABCD/);
    expect(await readFile(index)).toEqual(before);
    expect(await git('show-ref', '--head')).toBe(refs);
  }, 30_000);

  it('carries the end of a large staged file into the final suggestion after processing long notes', async () => {
    await write('large.txt', 'repeated change '.repeat(1850) + 'staged-tail\n');
    await git('add', 'large.txt');
    await write('large.txt', 'private-worktree-version\n');
    const ask = vi.fn(async (_system: string, user: string) => {
      expect(user).not.toContain('private-worktree-version');
      const { notes, sections } = JSON.parse(user) as { notes?: string; sections: MessageSection[] };
      const summary = ['hint-tail', 'staged-tail'].filter((word) => sections.some((s) => s.text.includes(word))).join(' ') || 'earlier changes';
      if (notes !== undefined) return JSON.stringify({ title: summary, description: '' });
      await setImmediate();
      return JSON.stringify({ ids: sections.map((s) => s.id), summary });
    });
    const result = await withStagedMessageSnapshot(life.runner, repo, life.signal, (lines) =>
      generateStagedMessage(lines, 'context '.repeat(1400) + 'hint-tail', { ...DEFAULT_SETTINGS, aiCommitMessageLanguage: 'auto' }, ask, 3900),
    );
    expect(result).toEqual({ title: 'hint-tail staged-tail', description: '' });
    expect(ask.mock.calls.length).toBeGreaterThan(2);
    expect(await git('for-each-ref')).toBe('');
  }, 30_000);

  it.each(['index', 'HEAD', 'branch', 'conflicts'])(
    'discards a suggestion when %s changes during generation',
    async (change) => {
      await git('commit', '--allow-empty', '-m', 'base');
      await write('staged.txt', 'first\n');
      await git('add', 'staged.txt');
      const result = await capture(async (lines) => {
        expect(await patchText(lines)).toContain('+first');
        if (change === 'index') {
          await write('staged.txt', 'second\n');
          await git('add', 'staged.txt');
        } else if (change === 'conflicts') {
          const blob = await git('rev-parse', ':staged.txt');
          const entries = ['0 ' + '0'.repeat(blob.length) + '\tstaged.txt', '100644 ' + blob + ' 2\tstaged.txt', ''].join('\n');
          await life.runner.runWithInput(repo, ['update-index', '--index-info'], entries, { signal: life.signal });
        } else if (change === 'HEAD') await git('commit', '--allow-empty', '--only', '-m', 'new head');
        else await git('switch', '-c', 'same-tip');
        return 'stale message';
      });
      expect(result).toBeNull();
    },
    30_000,
  );
});
