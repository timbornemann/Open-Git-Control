import { describe, expect, it, vi } from 'vitest';
import type { GitHubCreateReleaseParamsDto, GitHubReleaseDto, GitHubReleaseTargetDto } from '@/types/githubDtos';
import type { IpcResult } from '@/types/ipc';
import { createReleaseSubmission } from '../releaseSubmission';
import { createLanguageTranslations, type CatalogTranslateFn } from '@/i18nCore';

type Input = Parameters<typeof createReleaseSubmission>[0];

const target: GitHubReleaseTargetDto = {
  inspectionId: 'target-for-project',
  target: 'main',
  targetBranch: 'main',
  localSha: 'b'.repeat(40),
  remoteSha: 'a'.repeat(40),
  ahead: 1,
  behind: 0,
  canPush: true,
  canReleaseRemote: true,
  pushBlockedReason: null,
};
const release: GitHubReleaseDto = { id: 8, tagName: 'v1', name: 'Release v1', draft: false, prerelease: false, htmlUrl: '', publishedAt: null };

function fixture(inspection = target, t: CatalogTranslateFn = (key) => key) {
  const input: Input = {
    generation: 1,
    githubEpoch: 0,
    params: { owner: 'team', repo: 'project', repoPath: '/work/project', tagName: 'v1', targetCommitish: 'main', releaseName: 'Release v1', body: 'Notes' },
    pendingAssets: [],
  };
  const current = { value: input };
  const deps = {
    readCurrent: () => current.value,
    authorize: vi.fn<(path: string) => Promise<IpcResult<string | null>>>().mockResolvedValue({ success: true, data: 'https://github.com/team/project.git' }),
    inspect: vi.fn<() => Promise<IpcResult<GitHubReleaseTargetDto>>>().mockResolvedValue({ success: true, data: inspection }),
    create: vi.fn<(params: GitHubCreateReleaseParamsDto) => Promise<IpcResult<GitHubReleaseDto>>>().mockResolvedValue({ success: true, data: release }),
    invalidate: vi.fn(),
    refresh: vi.fn(),
    t,
  };
  return { input, current, ...deps, submission: createReleaseSubmission(input, deps) };
}

function otherRepository(input: Input): Input {
  return { ...input, generation: input.generation + 1, params: { ...input.params, repo: 'other', repoPath: '/work/other' } };
}

function pausedRequest<T>() {
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let finish!: (value: T) => void;
  const reply = new Promise<T>((resolve) => {
    finish = resolve;
  });
  return {
    started,
    finish,
    run: () => {
      entered();
      return reply;
    },
  };
}

describe('GitHub release submission', () => {
  it('keeps the successful push visible when creation fails and translates the structured cause in the renderer', async () => {
    const { t } = createLanguageTranslations('de');
    const app = fixture(target, t);
    app.create.mockResolvedValue({
      success: false,
      code: 'RELEASE_PUSHED_UNCONFIRMED',
      gitError: { kind: 'connection', output: 'fatal: sample', exitCode: 128 },
      error: 'unknown old message',
    });
    await app.submission.start();
    const result = await app.submission.confirmTarget('push-local');
    expect(result).toEqual({
      kind: 'failed',
      message: t('native.github.release.pushedUnconfirmed', {
        message: [t('utils.gitFailure.connection'), t('utils.gitFailure.exitCode', { code: 128 }), t('utils.gitFailure.outputLabel') + ' fatal: sample'].join(
          '\n',
        ),
      }),
    });
  });
  it('creates a synchronized release directly with the inspected target', async () => {
    const app = fixture({ ...target, localSha: target.remoteSha, ahead: 0 });
    await expect(app.submission.start()).resolves.toEqual({ kind: 'created', release });
    expect(app.create).toHaveBeenCalledWith({ ...app.input.params, targetInspection: { id: target.inspectionId, mode: 'remote' } });
    expect(app.invalidate).toHaveBeenCalledWith(app.input.params.repoPath);
    expect(app.refresh).toHaveBeenCalledOnce();
  });

  it.each(['remote', 'push-local'] as const)('creates once after an explicit %s decision and rechecks the captured repository', async (mode) => {
    const app = fixture();
    const attempts = await Promise.all([app.submission.start(), app.submission.start()]);
    expect(attempts.map((result) => result.kind)).toEqual(['needs-confirmation', 'ignored']);
    expect(attempts[0]).toMatchObject({ target });
    expect(app.create).not.toHaveBeenCalled();
    const answers = await Promise.all([app.submission.confirmTarget(mode), app.submission.confirmTarget(mode)]);
    expect(answers.map((result) => result.kind)).toEqual(['created', 'ignored']);
    expect(app.authorize.mock.calls).toEqual([[app.input.params.repoPath], [app.input.params.repoPath]]);
    expect(app.inspect).toHaveBeenCalledOnce();
    expect(app.create.mock.calls).toEqual([[{ ...app.input.params, targetInspection: { id: target.inspectionId, mode } }]]);
  });

  it.each([0, 1])('discards an inspection reporting %i unpushed commits after switching repositories', async (ahead) => {
    const app = fixture();
    const inspection = pausedRequest<IpcResult<GitHubReleaseTargetDto>>();
    app.inspect.mockImplementationOnce(inspection.run);
    const inspecting = app.submission.start();
    await inspection.started;
    app.current.value = otherRepository(app.input);
    inspection.finish({ success: true, data: { ...target, ahead } });
    await expect(inspecting).resolves.toMatchObject({ kind: 'stale' });
    await app.submission.confirmTarget('push-local');
    expect(app.create).not.toHaveBeenCalled();
    expect(app.invalidate).not.toHaveBeenCalled();
    expect(app.refresh).not.toHaveBeenCalled();
  });

  const changes: [string, (input: Input) => Input][] = [
    ['repository', otherRepository],
    ['switch away and back to the same repository', (input) => ({ ...input, generation: input.generation + 2 })],
    ['account session', (input) => ({ ...input, githubEpoch: input.githubEpoch + 1 })],
    ['release draft', (input) => ({ ...input, params: { ...input.params, tagName: 'v2' } })],
    ['selected assets', (input) => ({ ...input, pendingAssets: ['new.zip'] })],
  ];
  it.each(changes)('invalidates an unanswered decision after a change of %s', async (_label, change) => {
    const app = fixture();
    await expect(app.submission.start()).resolves.toMatchObject({ kind: 'needs-confirmation' });
    app.current.value = change(app.input);
    await expect(app.submission.confirmTarget('remote')).resolves.toMatchObject({ kind: 'stale' });
    expect(app.authorize).toHaveBeenCalledOnce();
    expect(app.create).not.toHaveBeenCalled();
  });

  it('checks the repository again after authorization of a confirmed release completes', async () => {
    const app = fixture();
    await app.submission.start();
    const authorization = pausedRequest<IpcResult<string | null>>();
    app.authorize.mockImplementationOnce(authorization.run);
    const publishing = app.submission.confirmTarget('push-local');
    await authorization.started;
    app.current.value = otherRepository(app.input);
    authorization.finish({ success: true, data: null });
    await expect(publishing).resolves.toMatchObject({ kind: 'stale' });
    expect(app.create).not.toHaveBeenCalled();
  });

  it('preserves the error from an unavailable release target and does not invalidate Git data', async () => {
    const app = fixture({ ...target, canPush: false, canReleaseRemote: false, pushBlockedReason: 'Target missing' });
    await expect(app.submission.start()).resolves.toEqual({ kind: 'failed', message: 'Target missing' });
    expect(app.create).not.toHaveBeenCalled();
    expect(app.invalidate).not.toHaveBeenCalled();
  });

  it('invalidates the original repository after a write even when its result arrives in another repository', async () => {
    const app = fixture({ ...target, ahead: 0 });
    const creation = pausedRequest<IpcResult<GitHubReleaseDto>>();
    app.create.mockImplementationOnce(creation.run);
    const publishing = app.submission.start();
    await creation.started;
    app.current.value = otherRepository(app.input);
    creation.finish({ success: true, data: release });
    await expect(publishing).resolves.toMatchObject({ kind: 'stale' });
    expect(app.invalidate.mock.calls).toEqual([[app.input.params.repoPath]]);
    expect(app.refresh).not.toHaveBeenCalled();
  });

  it('ignores a saved decision after cancellation', async () => {
    const app = fixture();
    await expect(app.submission.start()).resolves.toMatchObject({ kind: 'needs-confirmation' });
    app.submission.cancel();
    await app.submission.confirmTarget('remote');
    expect(app.create).not.toHaveBeenCalled();
    expect(app.authorize).toHaveBeenCalledOnce();
  });
});
