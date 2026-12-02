import type { ReleaseNotesOptions } from '@/types/releaseNotes';
import { useI18n } from '@/i18n';
export function HostingNotesOptions({ options, onChange }: { options: ReleaseNotesOptions; onChange: (options: ReleaseNotesOptions) => void }) {
  const { t } = useI18n();
  const labels: Record<keyof ReleaseNotesOptions, string> = {
    omitMergeCommits: t('ui.hostingNotesOptions.excludeMergeCommits'),
    preferGroupedSections: t('ui.hostingNotesOptions.groupIntoSections'),
    includeTechnicalDetails: t('ui.hostingNotesOptions.technicalDetails'),
    includeBreakingChangesSection: t('ui.hostingNotesOptions.includeBreakingChanges'),
    appendAlgorithmicChangeList: t('ui.hostingNotesOptions.appendAutomaticCommitList'),
    includeHashesInAlgorithmicList: t('ui.hostingNotesOptions.includeCommitHashes'),
  };
  return (
    <details>
      <summary>{t('ui.hostingNotesOptions.tuneAiNotes')}</summary>
      {(Object.keys(labels) as (keyof ReleaseNotesOptions)[]).map((key) => (
        <label className="hosting-checkbox" key={key}>
          <input type="checkbox" checked={options[key]} onChange={(event) => onChange({ ...options, [key]: event.target.checked })} />
          {labels[key]}
        </label>
      ))}
    </details>
  );
}
