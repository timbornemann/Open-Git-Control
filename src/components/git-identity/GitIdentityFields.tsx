import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { useGitIdentityForm } from './useGitIdentityForm';
import './git-identity.css';

export function GitIdentityFields({ form, repoPath }: { form: ReturnType<typeof useGitIdentityForm>; repoPath: string | null }) {
  const { t } = useI18n();
  const disabled = !form.available || form.loading || form.saving;
  return (
    <div className="git-identity-fields" aria-busy={form.loading || form.saving}>
      <p className="git-identity-hint">{t('ui.gitIdentityFields.nameAndEmailAreRecordedInNew')}</p>
      <label className="git-identity-scope">
        <span>{t('ui.gitIdentityFields.appliesTo')}</span>
        <select
          className="ui-field ui-field--sm"
          value={form.scope}
          disabled={disabled}
          onChange={(event) => form.setScope(event.target.value as 'repository' | 'global')}
        >
          {repoPath && <option value="repository">{t('ui.gitIdentityFields.thisRepository')}</option>}
          <option value="global">{t('ui.gitIdentityFields.globallyOnThisComputer')}</option>
        </select>
      </label>
      <p className="git-identity-hint git-identity-context">
        {form.scope === 'repository' ? repoPath : t('ui.gitIdentityFields.defaultForAllRepositoriesRepositorySettingsTake')}
      </p>
      <div className="git-identity-inputs">
        <label>
          <span>{t('ui.gitIdentityFields.gitName')}</span>
          <TextField
            value={form.name}
            disabled={disabled}
            maxLength={200}
            autoComplete="name"
            spellCheck={false}
            onChange={(event) => form.setName(event.target.value)}
          />
        </label>
        <label>
          <span>{t('ui.gitIdentityFields.gitEmail')}</span>
          <TextField
            type="email"
            value={form.email}
            disabled={disabled}
            maxLength={254}
            autoComplete="email"
            spellCheck={false}
            placeholder={t('ui.inputExamples.identityEmail')}
            onChange={(event) => form.setEmail(event.target.value)}
          />
        </label>
      </div>
      {form.loading && (
        <p className="git-identity-hint" role="status">
          {t('ui.gitIdentityFields.checkingGitConfiguration')}
        </p>
      )}
      {!form.available && <p className="git-identity-hint">{t('ui.gitIdentityFields.gitConfigurationIsUnavailableHere')}</p>}
      {form.failed && <Button onClick={form.reload}>{t('ui.gitIdentityFields.checkAgain')}</Button>}
    </div>
  );
}
