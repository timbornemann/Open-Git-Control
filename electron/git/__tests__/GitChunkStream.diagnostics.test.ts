import { expect, it, vi } from 'vitest';
import { nativeMessage } from '../../main-process/nativeMessage';
import { runGitChunkStream } from '../GitChunkStream';
import { getGitDiagnostic } from '../GitProcessFailure';

it('names only the Git subcommand when a streamed command exits without stderr', async () => {
  const args = ['-c', 'ogc.fixture=private', '--git-dir', '.private-directory', '--work-tree=.', '--no-pager', 'config', '--file', '-', '--get', 'ogc.missing'];
  const command = runGitChunkStream(process.cwd(), args, vi.fn(), new AbortController().signal, '');
  await expect(command).rejects.toMatchObject({ message: nativeMessage('output.gitChunkStream.gitValueFailedCode', { value: 'config', code: 1 }) });
  await expect(command.catch(getGitDiagnostic)).resolves.toEqual({ kind: 'unknown', exitCode: 1, output: '' });
});
