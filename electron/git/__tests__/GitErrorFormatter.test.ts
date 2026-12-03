import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { rememberNativeLanguage } from '../../main-process/settingsFile';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXPECTED_NON_FATAL_GIT_ERROR_NAME, GitErrorFormatter, isMissingOriginGitError } from '../GitErrorFormatter';
import { getGitDiagnostic } from '../GitProcessFailure';
import { registerHostingSecrets } from '../../hosting/hostingRedaction';

afterEach(() => vi.restoreAllMocks());

describe('GitErrorFormatter', () => {
  it('records only the redacted process output and the numeric exit code', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const secret = 'opaque-test-credential';
    const unregister = registerHostingSecrets([secret]);
    try {
      const stderr = `fatal: Authentication failed for https://user:example@forge.test/repo\nGit output: ${secret}`;
      const error = Object.assign(new Error('Command failed: git push'), { code: 128, stderr, stdout: 'unused stdout' });
      const normalized = new GitErrorFormatter().normalizeGitError(error, ['push']);
      expect(getGitDiagnostic(normalized)).toEqual({
        kind: 'authentication',
        exitCode: 128,
        output: 'fatal: Authentication failed for https://[REDACTED]@forge.test/repo\nGit output: [REDACTED]',
      });
      expect(normalized.message).not.toContain(secret);
      expect(getGitDiagnostic(Object.assign(new Error('other error'), { gitError: getGitDiagnostic(normalized) }))).toBeUndefined();
    } finally {
      unregister();
    }
  });

  it('prefers stdout to the command description when stderr is empty, and never classifies filenames', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const args = ['add', '--', 'not a git repository\nGit output: fatal: Authentication failed'];
    const error = Object.assign(new Error('Command failed: git ' + args.join(' ')), { code: 1, stderr: '', stdout: 'nothing matched' });
    const formatter = new GitErrorFormatter();
    expect(getGitDiagnostic(formatter.normalizeGitError(error, args))).toEqual({ kind: 'unknown', exitCode: 1, output: 'nothing matched' });
    error.stdout = '';
    expect(getGitDiagnostic(formatter.normalizeGitError(error, args))).toEqual({ kind: 'unknown', exitCode: 1, output: '' });
  });

  it('distinguishes launch errors from numeric Git exits and ignores missing-origin text in command operands', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const args = ['add', '--', "no such remote 'origin'"];
    const error = Object.assign(new Error('spawn git EACCES ' + args.join(' ')), { code: 'EACCES' });
    const normalized = new GitErrorFormatter().normalizeGitError(error, args);
    expect(getGitDiagnostic(normalized)).toEqual({ kind: 'unknown', exitCode: null, output: '' });
    expect(normalized.message).toContain('EACCES');
    expect(isMissingOriginGitError(normalized)).toBe(false);
    expect(isMissingOriginGitError("error: No such remote 'origin'")).toBe(true);
  });

  it('distinguishes a pathspec diagnostic from Git reporting a missing repository', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const formatter = new GitErrorFormatter();
    const args = ['add', '--', 'not a git repository'];
    const error = Object.assign(new Error('Command failed: git ' + args.join(' ')), {
      code: 128,
      stderr: "fatal: pathspec 'not a git repository' did not match any files",
    });
    const pathspecFailure = formatter.normalizeGitError(error, args);
    expect(getGitDiagnostic(pathspecFailure)).toEqual({ kind: 'unknown', exitCode: 128, output: error.stderr });
    expect(pathspecFailure.message).not.toContain('[REPO_UNAVAILABLE]');

    error.stderr = 'fatal: not a git repository (or any of the parent directories): .git';
    const missingRepository = formatter.normalizeGitError(error, args);
    expect(getGitDiagnostic(missingRepository)).toEqual({ kind: 'repository', exitCode: 128, output: error.stderr });
    expect(missingRepository.message).toContain('[REPO_UNAVAILABLE]');
  });

  it.each(['git', 'C:\\Program Files\\Git\\cmd\\git.exe', '/usr/local/bin/git'])(
    'treats a quiet missing-ref exit from %s as an expected lookup result',
    (executable) => {
      const args = ['rev-parse', '--verify', '--quiet', 'refs/heads/task/missing^{commit}'];
      const error = Object.assign(new Error(`Command failed: ${executable} ${args.join(' ')}`), { code: 1, stdout: '', stderr: '' });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const normalized = new GitErrorFormatter().normalizeGitError(error, args);
      expect(normalized.name).toBe(EXPECTED_NON_FATAL_GIT_ERROR_NAME);
      expect(consoleError).not.toHaveBeenCalled();
    },
  );
  it.each([
    [128, 'fatal: corrupt object file'],
    [1, 'fatal: permission denied'],
    [137, ''],
  ])('keeps real quiet-ref failures visible (exit %s, %s)', (code, stderr) => {
    const args = ['rev-parse', '--verify', '--quiet', 'refs/heads/task/example^{commit}'];
    const error = Object.assign(new Error(`Command failed: git ${args.join(' ')}`), { code, stdout: '', stderr });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(new GitErrorFormatter().normalizeGitError(error, args).name).toBe('Error');
    expect(consoleError).toHaveBeenCalledOnce();
  });

  it.each([
    ['--get', 'remote.pushDefault'],
    ['--get-all', 'remote.origin.push'],
  ])('does not log an absent optional config key read with %s', (flag, key) => {
    const error = new Error(`Command failed: git config ${flag} ${key}`);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const normalized = new GitErrorFormatter().normalizeGitError(error, ['config', flag, key]);

    expect(normalized.name).toBe(EXPECTED_NON_FATAL_GIT_ERROR_NAME);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('still logs malformed config queries', () => {
    const error = Object.assign(new Error('Command failed: git config --get invalid key'), { stderr: 'error: invalid key: invalid key' });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const normalized = new GitErrorFormatter().normalizeGitError(error, ['config', '--get', 'invalid key']);

    expect(normalized.name).toBe('Error');
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });

  it('uses the real config lookup exit code when Git has a custom executable path', () => {
    const args = ['config', '--get', 'branch.main.remote'];
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const formatter = new GitErrorFormatter();
    const error = Object.assign(new Error('/opt/tools/git'), { code: 1 });
    expect(formatter.normalizeGitError(error, args).name).toBe(EXPECTED_NON_FATAL_GIT_ERROR_NAME);
    expect(log).not.toHaveBeenCalled();
    error.code = 128;
    expect(formatter.normalizeGitError(error, args).name).toBe('Error');
    expect(log).toHaveBeenCalledOnce();
  });
});

it('recognizes an optional Git configuration lookup while presenting its localized error', () => {
  const args = ['config', '--get', 'branch.main.remote'];
  const error = Object.assign(
    new NativeMessageError('backend.gitExecFileProcess.commandFailedFileArgsStderr', { file: 'git', args: args.join(' '), stderr: '' }),
    { code: 1 },
  );
  try {
    rememberNativeLanguage('de');
    const formatted = new GitErrorFormatter().normalizeGitError(error, args);
    expect(formatted.name).toBe(EXPECTED_NON_FATAL_GIT_ERROR_NAME);
    expect(formatted.message).toContain('Befehl fehlgeschlagen: git config --get branch.main.remote');
  } finally {
    rememberNativeLanguage('en');
  }
});
