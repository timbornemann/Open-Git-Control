import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerAiHandlers } from '../registerAiHandlers';
import { RepoJobRegistry } from '../../repoJobRegistry';
import { IpcChannel } from '../../../../src/types/ipcContract';

const { handleMock, policy } = vi.hoisted(() => ({
  handleMock: vi.fn(),
  policy: { text: '', version: 'v1' },
}));

vi.mock('../../repositorySecretScanAllowlist', () => ({
  repositorySecretScanAllowlistService: {
    prepare: async () => ({ ...policy }),
    assertVersion: (_repoPath: string, version: string) => {
      if (version !== policy.version) throw new Error('Secret-scan allowlist changed.');
    },
  },
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: handleMock,
  },
}));

describe('registerAiHandlers', () => {
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();

  beforeEach(() => {
    handlers.clear();
    handleMock.mockReset();
    policy.text = 'path:docs/example.env';
    policy.version = 'v1';
    handleMock.mockImplementation((channel: string, callback: (...args: any[]) => Promise<any>) => {
      handlers.set(channel, callback);
    });
  });

  it('pins staged suggestions to the active repository and drops a late response after switching away and back', async () => {
    const registry = new RepoJobRegistry();
    const repo = '/tmp/active-repo';
    registry.cancelForRepoChange(repo);
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const generate = vi.fn(async () => {
      await gate;
      return { title: 'stale', description: '' };
    });
    const settings = { aiCommitMessageLanguage: 'de', aiCommitMessageStyle: 'detailed' };
    const gemini = () => '';
    const openai = () => '';
    registerAiHandlers({
      aiService: { generateCommitMessageFromStaged: generate } as any,
      readSettingsWithMigration: () => settings as any,
      getGeminiApiKeyFromSecureStore: gemini,
      getOpenAiApiKeyFromSecureStore: openai,
      getActiveRepoPath: () => repo,
      repoJobRegistry: registry,
      secretScanService: {} as any,
    });
    const invoke = (repoPath: string) => handlers.get(IpcChannel.AiGenerateCommitMessageFromStaged)!({}, { repoPath, notes: 'hint' });
    expect(await invoke('')).toMatchObject({ success: false });
    expect(await invoke('/tmp/other')).toMatchObject({ success: false });
    expect(generate).not.toHaveBeenCalled();
    const result = invoke(repo);
    expect(generate).toHaveBeenCalledExactlyOnceWith(repo, 'hint', settings, gemini, openai, expect.any(AbortSignal));
    expect(registry.isRepositoryBusy(repo)).toBe(true);
    registry.cancelForRepoChange('/tmp/other');
    registry.cancelForRepoChange(repo);
    finish();
    expect(await result).toEqual({ success: true, data: null });
    expect(registry.isRepositoryBusy(repo)).toBe(false);
  });

  it('restores only a running AI auto-commit state', async () => {
    const runControl: { resolve?: () => void } = {};
    const aiService = {
      testConnection: vi.fn(),
      listModels: vi.fn(),
      generateCommitMessageFromUserNotes: vi.fn(),
      runAutoCommitWithOptions: vi.fn(async (_repoPath: string, _settings: any, _getKey: any, onProgress: any) => {
        onProgress({
          phase: 'grouping',
          message: 'KI gruppiert Dateien...',
          details: { mode: 'normal', processedFiles: 1 },
        });
        await new Promise<void>((resolve) => {
          runControl.resolve = resolve;
        });
        return {
          commits: [{ hash: 'abc123', subject: 'chore: test' }],
          summary: 'KI Auto-Commit abgeschlossen: 1 Commit(s) erstellt.',
          modeTransitions: ['normal'],
          processedFiles: 1,
          remainingFiles: 0,
          commitPlanStats: { totalCommits: 1 },
          warnings: [],
          diagnostics: [],
        };
      }),
    } as any;

    registerAiHandlers({
      aiService,
      readSettingsWithMigration: vi.fn(() => ({ aiAutoCommitEnabled: true })) as any,
      getGeminiApiKeyFromSecureStore: vi.fn(() => ''),
      getOpenAiApiKeyFromSecureStore: vi.fn(() => ''),
      getActiveRepoPath: () => '/tmp/repo',
      secretScanService: { scanStagedDiffs: vi.fn() } as any,
    });

    const autoCommitHandler = handlers.get('git:aiAutoCommit');
    const getStateHandler = handlers.get('git:getAiAutoCommitState');
    expect(autoCommitHandler).toBeTruthy();
    expect(getStateHandler).toBeTruthy();

    const runPromise = autoCommitHandler!({ sender: { send: vi.fn() } }, { repoPath: '/tmp/repo' });
    await Promise.resolve();

    const runningState = await getStateHandler!();
    expect(runningState.success).toBe(true);
    expect(runningState.data).toEqual(
      expect.objectContaining({
        operation: 'git:aiAutoCommit',
        status: 'progress',
        message: 'KI gruppiert Dateien...',
      }),
    );

    const completeRun = runControl.resolve;
    expect(completeRun).toBeTruthy();
    if (!completeRun) {
      throw new Error('AI auto-commit resolver was not registered.');
    }
    completeRun();
    await runPromise;

    const finishedState = await getStateHandler!();
    expect(finishedState).toEqual({ success: true, data: null });
  });

  it('rejects an auto-commit request for a renderer-selected non-active repository', async () => {
    const aiService = { runAutoCommitWithOptions: vi.fn() } as any;
    registerAiHandlers({
      aiService,
      readSettingsWithMigration: vi.fn(() => ({})) as any,
      getGeminiApiKeyFromSecureStore: vi.fn(() => ''),
      getOpenAiApiKeyFromSecureStore: vi.fn(() => ''),
      getActiveRepoPath: () => '/tmp/active-repo',
      secretScanService: { scanStagedDiffs: vi.fn() } as any,
    });

    const result = await handlers.get('git:aiAutoCommit')!({ sender: { send: vi.fn() } }, { repoPath: '/tmp/private-other-repo' });

    expect(result).toEqual({
      success: false,
      error:
        'Requested repository is not the active repository while handling "git:aiAutoCommit". Requested repository: "/tmp/private-other-repo". Active repository: "/tmp/active-repo".',
    });
    expect(aiService.runAutoCommitWithOptions).not.toHaveBeenCalled();
  });

  it.each(['Git operation was aborted.', 'AI provider request was cancelled by the server.', 'AI Auto-Commit exceeded the 10-minute time limit.'])(
    'keeps an unrequested interruption as a failed job: %s',
    async (message) => {
      registerAiHandlers({
        aiService: { runAutoCommitWithOptions: vi.fn().mockRejectedValue(new Error(message)) } as any,
        readSettingsWithMigration: () => ({}) as any,
        getGeminiApiKeyFromSecureStore: () => '',
        getOpenAiApiKeyFromSecureStore: () => '',
        getActiveRepoPath: () => '/tmp/repo',
        secretScanService: {} as any,
      });
      const send = vi.fn();

      expect(await handlers.get('git:aiAutoCommit')!({ sender: { send } }, { repoPath: '/tmp/repo' })).toEqual({ success: false, error: message });
      expect(send).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ status: 'failed', message }));
    },
  );

  it.each(['scan', 'publication'])('keeps AI commits bound to the repository policy during %s', async (phase) => {
    const publish = vi.fn();
    const scan = vi.fn(async (input) => {
      expect(input).toMatchObject({ repoPath: '/tmp/repo', allowlistText: policy.text, envOverrides: { GIT_INDEX_FILE: '/private-index' } });
      if (phase === 'scan') policy.version = 'v2';
      return { findings: [], notes: [], historyScanIncomplete: false };
    });
    const aiService = {
      runAutoCommitWithOptions: vi.fn(async (_repo: string, _settings: any, _key: any, _progress: any, _cancel: any, _openAi: any, options: any) => {
        await options.beforeCommit('/private-index', 'base-tree');
        policy.version = 'v2';
        options.verifySecretScanContext();
        publish();
      }),
    } as any;
    registerAiHandlers({
      aiService,
      readSettingsWithMigration: () => ({ secretScanBeforeCommitEnabled: true, secretScanStrictness: 'balanced' }) as any,
      getGeminiApiKeyFromSecureStore: () => '',
      getOpenAiApiKeyFromSecureStore: () => '',
      getActiveRepoPath: () => '/tmp/repo',
      secretScanService: { scanStagedDiffs: scan } as any,
    });
    const result = await handlers.get('git:aiAutoCommit')!({ sender: { send: vi.fn() } }, { repoPath: '/tmp/repo' });
    expect(result).toEqual({ success: false, error: 'Secret-scan allowlist changed.' });
    expect(publish).not.toHaveBeenCalled();
  });

  it.each([
    ['de', 'de', 'en', 'en'],
    ['de', 'en', undefined, 'en'],
    ['en', 'auto', undefined, 'en'],
    ['de', 'auto', 'unsupported', 'de'],
  ])('resolves release-note language from app %s, AI %s, and request %s', async (appLanguage, aiLanguage, requestedLanguage, expectedLanguage) => {
    const generated = {
      markdown: '# v1.0.1\n\n## Changelog\n- fix',
      source: 'fallback' as const,
      warning: 'AI generation failed; deterministic release notes were generated instead.',
    };
    const aiService = { generateReleaseNotes: vi.fn().mockResolvedValue(generated) } as any;
    registerAiHandlers({
      aiService,
      readSettingsWithMigration: vi.fn(() => ({ language: appLanguage, aiCommitMessageLanguage: aiLanguage })) as any,
      getGeminiApiKeyFromSecureStore: vi.fn(() => ''),
      getOpenAiApiKeyFromSecureStore: vi.fn(() => ''),
      getActiveRepoPath: () => '/tmp/repo',
      secretScanService: { scanStagedDiffs: vi.fn() } as any,
    });

    const result = await handlers.get('ai:generateReleaseNotes')!(
      {},
      {
        tagName: 'v1.0.1',
        releaseName: 'v1.0.1',
        commits: [{ hash: 'abc', shortHash: 'abc', subject: 'fix', description: 'Preserve settings and migrate keys.', author: 'A', date: '2026-07-11' }],
        language: requestedLanguage,
        versionBump: 'patch',
        projectInstructions: '  Keep a friendly tone.  ',
        releaseInstructions: '  Emphasize the new search.  ',
      },
    );

    expect(result).toEqual({ success: true, data: generated });
    expect(aiService.generateReleaseNotes).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        language: expectedLanguage,
        commits: [expect.objectContaining({ description: 'Preserve settings and migrate keys.' })],
        projectInstructions: 'Keep a friendly tone.',
        releaseInstructions: 'Emphasize the new search.',
      }),
      expect.anything(),
    );
  });
});
