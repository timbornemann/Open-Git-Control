import { useI18n } from '@/i18n';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { plannerWorkReferenceKey } from '@/shared/plannerWork';
import type { PlannerChangeRequestReference } from '@/types/projectPlanner';
import type { PlannerWorkDetails } from '@/types/plannerWork';

export function PlannerWorkRequests({
  references,
  details,
  busy,
  onAttach,
  onDetach,
}: {
  references: PlannerChangeRequestReference[];
  details?: PlannerWorkDetails;
  busy: boolean;
  onAttach(reference: PlannerChangeRequestReference): void;
  onDetach(id: string): void;
}) {
  const { t, locale } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const candidates = details?.requests.filter((entry) => !references.some((ref) => plannerWorkReferenceKey(ref) === plannerWorkReferenceKey(entry))) || [];
  const labels = { open: t('ui.plannerWorkRequests.open'), closed: t('ui.plannerWorkRequests.closed'), merged: t('ui.plannerWorkRequests.merged') };
  return (
    <>
      <h4>{t('ui.plannerWorkRequests.pullMergeRequests')}</h4>
      <ul>
        {references.map((reference) => {
          const checked = details?.requests.find((entry) => plannerWorkReferenceKey(entry) === plannerWorkReferenceKey(reference));
          return (
            <li key={plannerWorkReferenceKey(reference)}>
              <button type="button" onClick={() => void openExternalUrl(reference.url)}>
                #{reference.number} {checked?.title || reference.fullPath}
              </button>{' '}
              · {checked ? labels[checked.state] : t('ui.plannerWorkRequests.savedLink')}{' '}
              <button type="button" disabled={busy} onClick={() => onDetach(plannerWorkReferenceKey(reference))}>
                {t('ui.plannerWorkRequests.unlink')}
              </button>
            </li>
          );
        })}
      </ul>
      {candidates.length > 0 && (
        <label>
          {t('ui.plannerWorkRequests.explicitlyLinkAVerifiedPr')}
          <select
            value=""
            disabled={busy}
            onChange={(event) => {
              const reference = candidates.find((entry) => plannerWorkReferenceKey(entry) === event.target.value);
              if (reference) onAttach(reference);
            }}
          >
            <option value="">{t('ui.plannerWorkRequests.choosePr')}</option>
            {candidates.map((entry) => (
              <option key={plannerWorkReferenceKey(entry)} value={plannerWorkReferenceKey(entry)}>
                #{entry.number} {entry.title} · {entry.headSha.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>
      )}
      {details?.remoteCheckedAt && (
        <small>{t('ui.plannerWorkRequests.lastCheckedAt', { date: new Date(details.remoteCheckedAt).toLocaleString(locale) })}</small>
      )}
    </>
  );
}
