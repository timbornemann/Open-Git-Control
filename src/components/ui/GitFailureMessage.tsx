import { useOptionalNotifications } from '@/contexts/NotificationContext';
import { useI18n } from '@/i18n';
import type { GitErrorContext } from '@/types/notifications';
import type { GitDiagnostic } from '@/shared/git/gitDiagnostic';
import { explainGitNotification } from '@/utils/gitFailure';
import { Button } from './Button';
import { TechnicalDetails } from './TechnicalDetails';

/** The same explanation/remedies as notifications, for retained operation results. */
export function GitFailureMessage({
  message,
  gitError,
  technicalDetails,
  context,
  detailsOnly = false,
}: {
  message: string;
  gitError?: GitDiagnostic;
  technicalDetails?: string;
  context?: GitErrorContext;
  detailsOnly?: boolean;
}) {
  const { t } = useI18n();
  const notifications = useOptionalNotifications();
  const input = { msg: message, isError: true, gitError, gitContext: context };
  const presentation = explainGitNotification(notifications?.prepare?.(input) ?? input, t);
  const details = technicalDetails ?? presentation.technicalDetails;
  if (detailsOnly) return <TechnicalDetails>{details || presentation.msg}</TechnicalDetails>;
  return (
    <div className="git-failure-message">
      <p className="hosting-error" role="alert">
        {presentation.msg}
      </p>
      <TechnicalDetails>{details}</TechnicalDetails>
      {presentation.actions?.length ? (
        <div className="hosting-actions">
          {presentation.actions.map((action) => (
            <Button key={action.label} onClick={action.onClick} disabled={action.disabled}>
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
