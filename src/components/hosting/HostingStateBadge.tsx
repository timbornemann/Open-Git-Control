import { hostingResultLabel } from './hostingLabels';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useI18n } from '@/i18n';

const stateLabels: Record<string, string> = {
  success: 'ui.hostingStateBadge.success',
  successful: 'ui.hostingStateBadge.success',
  passed: 'ui.hostingStateBadge.passed',
  completed: 'ui.hostingStateBadge.completed',
  failed: 'ui.common.failed',
  failure: 'ui.common.failed',
  error: 'ui.hostingStateBadge.error',
  cancelled: 'ui.hostingStateBadge.cancelled',
  canceled: 'ui.hostingStateBadge.cancelled',
  declined: 'ui.hostingStateBadge.declined',
  running: 'ui.hostingStateBadge.running',
  in_progress: 'ui.hostingStateBadge.inProgress',
  pending: 'ui.hostingStateBadge.pending',
  queued: 'ui.hostingStateBadge.queued',
  waiting: 'ui.hostingStateBadge.waiting',
  manual: 'ui.hostingStateBadge.manual',
  merged: 'ui.hostingStateBadge.merged',
  open: 'ui.hostingStateBadge.open',
  closed: 'ui.hostingStateBadge.closed',
};

export function HostingStateBadge({ state }: { state: string }) {
  const { t } = useI18n();
  const normalized = state.toLowerCase();
  const tone = ['success', 'successful', 'passed'].includes(normalized)
    ? 'success'
    : ['failed', 'failure', 'error', 'cancelled', 'canceled', 'declined'].includes(normalized)
      ? 'danger'
      : ['running', 'in_progress', 'pending', 'queued', 'waiting', 'manual'].includes(normalized)
        ? 'warning'
        : normalized === 'merged'
          ? 'merged'
          : normalized === 'open'
            ? 'info'
            : 'neutral';
  const label = stateLabels[normalized];
  return <StatusBadge tone={tone}>{label ? t(label) : hostingResultLabel(state, t)}</StatusBadge>;
}
