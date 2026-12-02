import { useOptionalActiveRepository } from '@/contexts/AppStateContext';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { GitIdentityFields } from './GitIdentityFields';
import { useGitIdentityForm } from './useGitIdentityForm';

function IdentitySettings({ repoPath }: { repoPath: string | null }) {
  const form = useGitIdentityForm(repoPath, undefined, { rememberScope: true });
  const { t } = useI18n();
  return (
    <div className="git-identity-settings">
      <GitIdentityFields form={form} repoPath={repoPath} />
      <div className="git-identity-actions">
        <Button disabled={!form.canSave} onClick={() => void form.save()}>
          {form.saving ? t('ui.gitIdentitySettings.saving') : t('ui.common.save')}
        </Button>
        <Button variant="ghost" disabled={form.loading || form.saving || !form.available} onClick={form.reload}>
          {t('ui.gitIdentitySettings.reload')}
        </Button>
      </div>
    </div>
  );
}
export function GitIdentitySettings() {
  const repoPath = useOptionalActiveRepository();
  return <IdentitySettings key={repoPath || 'global'} repoPath={repoPath} />;
}
