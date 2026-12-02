import { useI18n } from '@/i18n';
import { redactGitCredentials } from '@/shared/git/redaction';
import './technical-details.css';

export function TechnicalDetails({ children }: { children?: string }) {
  const { t } = useI18n();
  if (!children) return null;
  return (
    <details className="technical-details">
      <summary tabIndex={0}>{t('ui.technicalDetails.technicalDetails')}</summary>
      <pre>{redactGitCredentials(children)}</pre>
    </details>
  );
}
