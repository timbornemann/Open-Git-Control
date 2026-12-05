import { afterEach, expect, it, vi } from 'vitest';
import { aiClient } from '@/services/aiClient';

afterEach(() => vi.unstubAllGlobals());

it('returns a staged commit message suggestion for the requested repository and hint without starting auto-commit', async () => {
  const request = { repoPath: 'C:/repo', notes: 'Mention the offline cache' };
  const reply = { success: true, data: { title: 'Reuse cached reports', description: 'Show saved statistics while offline.' } };
  const aiGenerateCommitMessageFromStaged = vi.fn().mockResolvedValue(reply);
  const runAiAutoCommit = vi.fn();
  vi.stubGlobal('window', { electronAPI: { ai: { aiGenerateCommitMessageFromStaged, runAiAutoCommit } } });

  await expect(aiClient.generateCommitMessageFromStaged(request)).resolves.toEqual(reply);
  expect(aiGenerateCommitMessageFromStaged).toHaveBeenCalledExactlyOnceWith(request);
  expect(runAiAutoCommit).not.toHaveBeenCalled();
});
