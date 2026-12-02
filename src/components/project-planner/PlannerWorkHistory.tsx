import { useI18n } from '@/i18n';
import type { PlannerWorkDetails } from '@/types/plannerWork';

export function PlannerWorkHistory({ details, onOpen }: { details?: PlannerWorkDetails; onOpen(sha: string): void }) {
  const { t } = useI18n();
  return (
    <>
      <h4>{t('ui.plannerWorkHistory.commitHistory')}</h4>
      {details?.historyIncomplete && <p>{t('ui.plannerWorkHistory.incompleteHistoryAutomaticCompletionIsBlocked')}</p>}
      <ol className="planner-work-history">
        {details?.commits.map((commit) => (
          <li key={commit.sha}>
            <button type="button" disabled={commit.state === 'unavailable'} onClick={() => onOpen(commit.sha)}>
              <code>{commit.sha.slice(0, 10)}</code> {commit.subject}
            </button>
            {commit.state !== 'current' && (
              <small>{commit.state === 'replaced' ? t('ui.plannerWorkHistory.replaced') : t('ui.plannerWorkHistory.unavailable')}</small>
            )}
          </li>
        ))}
      </ol>
      {details?.truncated && <p>{t('ui.plannerWorkHistory.theDisplayedHistoryIsLimited')}</p>}
    </>
  );
}
