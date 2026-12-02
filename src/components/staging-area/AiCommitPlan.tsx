import type { AiAutoCommitGroupDto } from '@/types/aiDtos';
import { useI18n } from '@/i18n';

export function AiCommitPlan({ groups }: { groups: AiAutoCommitGroupDto[] }) {
  const { t, locale } = useI18n();
  if (!groups.length) return null;
  return (
    <details className="ai-commit-plan">
      <summary>
        {t('ui.aiCommitPlan.commitPlanProgress', { completed: groups.filter((group) => group.status === 'committed').length, total: groups.length })}
      </summary>
      <ol>
        {groups.map((group) => (
          <li key={group.id}>
            <details>
              <summary>
                <span className={group.status === 'committed' ? 'ai-commit-plan-done' : ''}>
                  {group.status === 'committed' ? '✓ ' : ''}
                  {group.title}
                </span>
                <span className="ai-commit-plan-meta">
                  {group.source === 'staged' ? t('ui.aiCommitPlan.stagedSnapshot') : t('ui.aiCommitPlan.workingChanges')}
                  {' · '}
                  {t('ui.counts.files', { count: group.paths.length, value: group.paths.length.toLocaleString(locale) })}
                  {group.messageSource === 'fallback' && (
                    <strong>
                      {' · '}
                      {t('ui.aiCommitPlan.fallbackCommit')}
                    </strong>
                  )}
                </span>
              </summary>
              <p>{group.rationale}</p>
              {group.description && <pre>{group.description}</pre>}
              <ul>
                {group.paths.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
              {group.hash && <code>{group.hash.slice(0, 12)}</code>}
            </details>
          </li>
        ))}
      </ol>
    </details>
  );
}
