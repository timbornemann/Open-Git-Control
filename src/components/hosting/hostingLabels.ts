import type { CatalogTranslateFn } from '@/i18n';
import type { HostingCapabilities, HostingProvider } from '@/types/hostingDtos';
import type { GitPushBatchDto } from '@/types/remoteTransfers';

export function pushBatchMessageKey(batch: GitPushBatchDto) {
  switch (batch.state) {
    case 'success':
      return batch.targets.length > 0 && batch.targets.every((target) => target.status === 'up-to-date')
        ? 'ui.remoteTransferCoordinator.allSelectedPushTargetsAreAlreadyUp'
        : 'ui.remoteTransferCoordinator.pushCompleted';
    case 'cancelled':
      return 'ui.remoteTransferCoordinator.pushCancelled';
    case 'partial':
      return 'ui.remoteTransferCoordinator.pushPartiallyCompletedSomeTargetsWereNot';
    case 'failed':
      return 'ui.remoteTransferCoordinator.pushFailed';
  }
}

const ciLabels: Record<HostingProvider, string> = {
  github: 'GitHub Actions',
  forgejo: 'Forgejo Actions',
  gitlab: 'GitLab CI/CD',
  'bitbucket-cloud': 'Bitbucket Pipelines',
  'bitbucket-data-center': 'CI / build status',
};

export function changeRequestLabel(label: string | undefined, t: CatalogTranslateFn) {
  if (label?.toLowerCase() === 'merge requests') return t('ui.hostingLabels.mergeRequests');
  if (label?.toLowerCase() === 'pull requests') return t('ui.hostingLabels.pullRequests');
  return label;
}

export function hostingRepositoryLabels(provider: HostingProvider | undefined, capabilities: HostingCapabilities | null | undefined, t: CatalogTranslateFn) {
  const releases = capabilities?.releases ?? (provider === 'bitbucket-cloud' ? 'downloads' : provider === 'bitbucket-data-center' ? 'tags' : 'native');
  const ci = capabilities?.ciLabel ?? (provider ? ciLabels[provider] : 'CI');
  return {
    changes:
      changeRequestLabel(capabilities?.changeRequestLabel, t) ??
      (provider === 'gitlab' ? t('ui.hostingLabels.mergeRequests') : t('ui.hostingLabels.pullRequests')),
    ci:
      ci === 'External CI build status'
        ? t('ui.hostingLabels.externalCiStatus')
        : ci === ciLabels['bitbucket-data-center']
          ? t('ui.hostingLabels.ciBuildStatus')
          : ci,
    releases:
      releases === 'downloads' ? t('ui.hostingLabels.tagsDownloads') : releases === 'tags' ? t('ui.hostingLabels.tagsNotes') : t('ui.hostingLabels.releases'),
  };
}

const resultLabels: Record<string, string> = {
  success: 'ui.resultStates.success',
  successful: 'ui.resultStates.successful',
  passed: 'ui.resultStates.passed',
  failed: 'ui.resultStates.failed',
  failure: 'ui.resultStates.failure',
  error: 'ui.resultStates.error',
  cancelled: 'ui.resultStates.cancelled',
  canceled: 'ui.resultStates.canceled',
  declined: 'ui.resultStates.declined',
  running: 'ui.resultStates.running',
  in_progress: 'ui.resultStates.in_progress',
  pending: 'ui.resultStates.pending',
  queued: 'ui.resultStates.queued',
  waiting: 'ui.resultStates.waiting',
  manual: 'ui.resultStates.manual',
  completed: 'ui.resultStates.completed',
  neutral: 'ui.resultStates.neutral',
  skipped: 'ui.resultStates.skipped',
  stale: 'ui.resultStates.stale',
  stopped: 'ui.resultStates.stopped',
  scheduled: 'ui.resultStates.scheduled',
  waiting_for_resource: 'ui.resultStates.waiting_for_resource',
  preparing: 'ui.resultStates.preparing',
  blocked: 'ui.resultStates.blocked',
  expired: 'ui.resultStates.expired',
  notrun: 'ui.resultStates.notrun',
  superseded: 'ui.resultStates.superseded',
  inprogress: 'ui.resultStates.in_progress',
  unknown: 'ui.resultStates.unknown',
  timed_out: 'ui.resultStates.timed_out',
  action_required: 'ui.resultStates.action_required',
  partial: 'ui.resultStates.partial',
  'up-to-date': 'ui.resultStates.up-to-date',
  rejected: 'ui.resultStates.rejected',
  created: 'ui.resultStates.created',
  existing: 'ui.resultStates.existing',
  conflict: 'ui.resultStates.conflict',
  open: 'ui.resultStates.open',
  closed: 'ui.resultStates.closed',
  merged: 'ui.resultStates.merged',
};

// Hosting providers can add events. Keep unrecognized identifiers available for diagnosis.
export function workflowEventLabel(event: string, t: CatalogTranslateFn) {
  const name = event.toLowerCase();
  if (!/^[a-z_]+$/.test(name)) return event;
  const key = 'ui.workflowEvents.' + name;
  const label = t(key);
  return label === key ? event : label;
}

export function hostingResultLabel(state: string, t: CatalogTranslateFn) {
  const key = resultLabels[state.toLowerCase()];
  return key ? t(key) : state;
}
