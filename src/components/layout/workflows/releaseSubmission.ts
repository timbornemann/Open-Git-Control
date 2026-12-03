import type { GitHubCreateReleaseParamsDto, GitHubReleaseDto, GitHubReleaseTargetDto } from '@/types/githubDtos';
import type { IpcResult } from '@/types/ipc';
import type { CatalogTranslateFn } from '@/i18nCore';
import { formatGitFailureMessage } from '@/utils/gitFailure';
import { formatReleaseGitFailure, getCreateReleaseErrorMessage } from './releaseWorkflowMessages';

export type ReleaseSubmissionInput = {
  generation: number;
  githubEpoch: number;
  params: GitHubCreateReleaseParamsDto & { repoPath: string };
  pendingAssets: readonly string[];
};

type TargetDecision = NonNullable<GitHubCreateReleaseParamsDto['targetInspection']>;
export type ReleasePublicationResult =
  { kind: 'created'; release: GitHubReleaseDto } | { kind: 'failed'; message: string } | { kind: 'stale' } | { kind: 'ignored' };
type InspectionResult = ReleasePublicationResult | { kind: 'needs-confirmation'; target: GitHubReleaseTargetDto };

type Dependencies = {
  readCurrent: () => ReleaseSubmissionInput | null;
  authorize: (repoPath: string) => Promise<IpcResult<string | null>>;
  inspect: (params: ReleaseSubmissionInput['params']) => Promise<IpcResult<GitHubReleaseTargetDto>>;
  create: (params: GitHubCreateReleaseParamsDto) => Promise<IpcResult<GitHubReleaseDto>>;
  invalidate: (repoPath: string) => void;
  refresh: () => void;
  t: CatalogTranslateFn;
};

const fingerprint = (input: ReleaseSubmissionInput) => JSON.stringify([input.params, input.pendingAssets]);

/** Owns one inspection and the single publication decision that can consume it. */
export function createReleaseSubmission(input: ReleaseSubmissionInput, deps: Dependencies) {
  const params = { ...input.params };
  const draft = fingerprint(input);
  const { generation, githubEpoch } = input;
  let started = false;
  let cancelled = false;
  let pending: GitHubReleaseTargetDto | null = null;
  let inspectionId: string | null = null;

  const sameScope = (current: ReleaseSubmissionInput | null): current is ReleaseSubmissionInput =>
    !cancelled && current !== null && current.generation === generation && current.githubEpoch === githubEpoch && current.params.repoPath === params.repoPath;
  const isCurrentDraft = () => {
    const current = deps.readCurrent();
    return sameScope(current) && fingerprint(current) === draft;
  };
  const isCurrentScope = () => sameScope(deps.readCurrent());

  function checkAndPublish(): Promise<InspectionResult>;
  function checkAndPublish(decision: TargetDecision): Promise<ReleasePublicationResult>;
  async function checkAndPublish(decision?: TargetDecision): Promise<InspectionResult> {
    try {
      if (!isCurrentDraft()) return { kind: 'stale' };
      const authorization = await deps.authorize(params.repoPath);
      if (!isCurrentDraft()) return { kind: 'stale' };
      if (!authorization.success) {
        return {
          kind: 'failed',
          message: authorization.gitError
            ? formatGitFailureMessage(authorization.gitError, deps.t, authorization.error)
            : authorization.error || deps.t('ui.useReleaseWorkflow.theAssociatedRepositoryIsNoLongerActive'),
        };
      }

      if (!decision) {
        const inspection = await deps.inspect(params);
        if (!isCurrentDraft()) return { kind: 'stale' };
        if (!inspection.success)
          return {
            kind: 'failed',
            message: inspection.gitError
              ? formatGitFailureMessage(inspection.gitError, deps.t, inspection.error)
              : inspection.error || deps.t('generated.components.layout.workflows.usereleaseworkflow.could_not_create_release_7ed5aef0'),
          };
        const target = inspection.data;
        inspectionId = target.inspectionId;
        if (target.ahead > 0) {
          if (!target.canPush && !target.canReleaseRemote)
            return { kind: 'failed', message: target.pushBlockedReason || deps.t('ui.useReleaseWorkflow.noValidReleaseTargetIsAvailable') };
          pending = target;
          return { kind: 'needs-confirmation', target };
        }
        decision = { id: target.inspectionId, mode: 'remote' };
      }

      // The main process binds this inspection ID to the original repository, account and commit.
      const result = await deps.create({ ...params, targetInspection: decision }).finally(() => deps.invalidate(params.repoPath));
      if (!isCurrentScope()) return { kind: 'stale' };
      // A push may have succeeded even when release creation failed.
      deps.refresh();
      if (result.success) return { kind: 'created', release: result.data };
      return {
        kind: 'failed',
        message: result.gitError
          ? formatReleaseGitFailure(result.gitError, deps.t, result.error, result.code)
          : result.code === 'RELEASE_PUSHED_UNCONFIRMED'
            ? result.error
            : getCreateReleaseErrorMessage(result.error || '', deps.t),
      };
    } catch (error) {
      if (!isCurrentScope()) return { kind: 'stale' };
      return {
        kind: 'failed',
        message:
          (error instanceof Error && error.message) || deps.t('generated.components.layout.workflows.usereleaseworkflow.could_not_create_release_7ed5aef0'),
      };
    }
  }

  return {
    isCurrentDraft,
    isCurrentScope,
    get inspectionId() {
      return inspectionId;
    },
    get awaitingTarget() {
      return pending !== null;
    },
    async start(): Promise<InspectionResult> {
      if (started || cancelled) return { kind: 'ignored' };
      started = true;
      return checkAndPublish();
    },
    async confirmTarget(mode: TargetDecision['mode']): Promise<ReleasePublicationResult> {
      const target = pending;
      if (!target || cancelled) return { kind: 'ignored' };
      pending = null;
      if (!isCurrentDraft()) return { kind: 'stale' };
      if (mode === 'push-local' ? !target.canPush : !target.canReleaseRemote)
        return { kind: 'failed', message: target.pushBlockedReason || deps.t('ui.useReleaseWorkflow.noValidReleaseTargetIsAvailable') };
      return checkAndPublish({ id: target.inspectionId, mode });
    },
    cancel() {
      cancelled = true;
      pending = null;
    },
  };
}
