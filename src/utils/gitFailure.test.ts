import { describe, expect, it } from 'vitest';
import { createLanguageTranslations } from '@/i18nCore';
import { describeGitFailure, explainGitNotification, notificationCopyText } from './gitFailure';
import { createRepoUnavailableErrorMessage, formatGitOutput } from '@/shared/git/errors';
import { isMissingRemoteBranchError } from '@/shared/git/pullErrors';
import { parseFirstConflictPathFromGitError } from './gitParsing/conflicts';

const { t: en } = createLanguageTranslations('en');
describe('Git failure explanations', () => {
  it('classifies German diagnostic headings even after a language change', () => {
    const raw = 'Befehl fehlgeschlagen: git add "Authentication failed"\n' + formatGitOutput('custom Git error', 'de');
    expect(raw).toContain('\nGit-Ausgabe: custom Git error');
    expect(describeGitFailure(raw, en)?.kind).toBe('unknown');
    expect(createRepoUnavailableErrorMessage('ENOENT', 'de')).toContain('\nGit-Ausgabe: ENOENT');
    expect(isMissingRemoteBranchError(formatGitOutput("fatal: couldn't find remote ref topic", 'de'))).toBe(true);
    expect(parseFirstConflictPathFromGitError(formatGitOutput('CONFLICT (content): Merge conflict in src/example.ts', 'de'))).toBe('src/example.ts');
  });
  it.each(['de', 'en'] as const)('uses the final diagnostic when a multiline filename contains a %s heading', (language) => {
    const path = 'example\n' + formatGitOutput('Authentication failed for demo', language);
    const raw = 'Command failed: git add "' + path + '"\n' + formatGitOutput('fatal: index.lock: File exists', 'en');
    expect(describeGitFailure(raw, en)?.kind).toBe('locked');
  });
  it.each([
    ['spawn git ENOENT', 'git-missing'],
    ["'git' is not recognized as an internal or external command", 'git-missing'],
    ["git: 'lfs' is not a git command. See 'git --help'.", 'lfs-missing'],
    ['fatal: Authentication failed for https://example.test/repo.git', 'authentication'],
    ['fatal: could not read Username: terminal prompts disabled', 'authentication'],
    ['fatal: git@example.test: Permission denied (publickey).', 'authentication'],
    ['fatal: unable to access https://example.test/repo.git: The requested URL returned error: 403', 'authentication'],
    ['fatal: unable to access https://example.test/repo.git: The requested URL returned error: 502', 'connection'],
    ['refs/heads/main: [remote rejected] (Internal Server Error)', 'connection'],
    ['fatal: SSL certificate problem: certificate has expired', 'connection'],
    ['fatal: Could not resolve host: example.test', 'connection'],
    ['CONFLICT (content): Merge conflict in file.txt', 'conflict'],
    ['fatal: Author identity unknown', 'identity'],
    ['error: Your local changes would be overwritten by merge', 'local-changes'],
    ['! [rejected] main -> main (non-fast-forward)', 'diverged'],
    ["fatal: Unable to create '/repo/.git/index.lock': File exists", 'locked'],
    ['[REPO_UNAVAILABLE] fatal: not a git repository', 'repository'],
    ['Git operation was aborted.', 'cancelled'],
    ['[PROTECTED_BRANCH] Local primary branch "master" cannot be deleted.', 'protected-branch'],
    ["fatal: couldn't find remote ref test-branch", 'remote-branch-missing'],
    ["Your configuration specifies to merge with the ref 'refs/heads/test-branch'\nfrom the remote, but no such ref was fetched.", 'remote-branch-missing'],
  ])('explains %s', (raw, kind) => {
    expect(describeGitFailure(raw, en, true)?.kind).toBe(kind);
    expect(describeGitFailure(raw, createLanguageTranslations('de').t, true)?.explanation).not.toBe(raw);
  });

  it('does not confuse local permissions or command filenames with remote authentication', () => {
    expect(describeGitFailure('fatal: unable to write /repo/file: Permission denied', en)?.kind).toBe('unknown');
    expect(describeGitFailure('Command failed: git add "Authentication failed for example.txt"\nGit Output: fatal: index.lock: File exists', en)?.kind).toBe(
      'locked',
    );
    expect(describeGitFailure('Command failed: git add "Internal Server Error.txt"\nfatal: disk full', en)?.kind).toBe('unknown');
    expect(
      describeGitFailure('Command failed: git add "fatal: couldn\'t find remote ref test-branch"\nGit Output: fatal: index.lock: File exists', en)?.kind,
    ).toBe('locked');
  });

  it.each(['de', 'en'] as const)('explains a refused fast-forward without prescribing a server or push in %s', (language) => {
    const raw = 'fatal: Not possible to fast-forward, aborting.';
    const { t: tr } = createLanguageTranslations(language);
    expect(describeGitFailure(raw, tr)?.kind).toBe('fast-forward');
    const output = explainGitNotification({ msg: raw, isError: true }, tr);
    expect(output.msg).toContain(language === 'de' ? 'nicht nur vorziehen' : 'advancing alone');
    expect(output.msg).not.toMatch(/Server|server|Push|push|Fetch|fetch/);
    expect(output.technicalDetails).toBe(raw);
    expect(output.isError).toBe(true);
  });

  it('explains a deleted pull source without claiming that its local branch was removed', () => {
    const input = {
      msg: "fatal: couldn't find remote ref test-branch",
      isError: true,
      gitContext: { repoPath: '/repo', remote: 'origin', branch: 'test-branch' },
    };
    const output = explainGitNotification(input, en);
    expect(output.msg).toContain('local branch and commits are preserved');
    expect(output.msg).toContain('default branch');
    expect(output.technicalDetails).toBe(input.msg);
  });

  it.each(["fatal: could not read 'src/AbortError.ts': bad object", "fatal: could not write 'operation was aborted.txt': Permission denied"])(
    'does not downgrade a real Git failure containing cancellation words: %s',
    (message) => {
      expect(describeGitFailure(message, en)?.kind).toBe('unknown');
      expect(explainGitNotification({ msg: message, isError: true }, en).isError).toBe(true);
    },
  );
  it('leaves unrelated app/hosting errors and active progress unchanged', () => {
    const input = { msg: 'AI provider returned HTTP 503', isError: true };
    expect(explainGitNotification(input, en)).toBe(input);
    const progress = { msg: 'fatal: example progress', isError: false, kind: 'progress' as const };
    expect(explainGitNotification(progress, en)).toBe(progress);
    const prerequisite = { msg: 'Select a source or targets and a branch.', isError: true, gitContext: { repoPath: '/repo' } };
    expect(explainGitNotification(prerequisite, en)).toBe(prerequisite);
  });
  it('keeps the original diagnostic, redacts secrets, and retains partial-result context', () => {
    const input = {
      msg: 'Push partially completed.',
      isError: true,
      detail: '1 of 2 targets completed.',
      gitContext: { repoPath: '/repo' },
      technicalDetails: 'fatal: Authentication failed for https://secret-user:secret-password@example.test/repo.git?token=private-value',
    };
    const output = explainGitNotification(input, en);
    expect(output.msg).toContain('Push partially completed.');
    expect(output.msg).toContain('permissions');
    expect(output.technicalDetails).toContain('fatal: Authentication failed');
    expect(explainGitNotification(output, en)).toBe(output);
    const copied = notificationCopyText(output);
    expect(copied).toContain('1 of 2 targets completed.');
    expect(copied).toContain('[REDACTED]');
    for (const secret of ['secret-user', 'secret-password', 'private-value']) expect(copied).not.toContain(secret);
  });
  it('makes aborted reads informational and expiring', () => {
    expect(explainGitNotification({ msg: 'Git operation was aborted.', isError: true }, en)).toMatchObject({ isError: false, kind: 'info', autoHideMs: 3000 });
  });
});
