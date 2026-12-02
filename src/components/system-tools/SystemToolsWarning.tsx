import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/i18n';
import { openSystemTools, useSystemTools } from '@/app/state/systemToolsStore';

export function SystemToolsWarning() {
  const { t } = useI18n();
  const git = useSystemTools((state) => state.status?.tools.find((tool) => tool.id === 'git'));
  if (!git || git.state === 'checking' || git.state === 'available') return null;
  const label = t('ui.systemToolsWarning.gitIsNotUsableOpenSystemTools');
  return (
    <button type="button" className="icon-btn activity-tools-warning" title={label} aria-label={label} onClick={() => openSystemTools()}>
      <AlertTriangle size={21} aria-hidden="true" />
    </button>
  );
}
