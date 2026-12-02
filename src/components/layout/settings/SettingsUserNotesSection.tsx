import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useNotificationDialog } from '@/components/ui/notificationDialogs';
import { UserNotesDialog } from '@/components/user-notes/UserNotesDialog';
import { useUserNotesStatus } from '@/components/user-notes/useUserNotesStatus';
import { useI18n } from '@/i18n';
import { appClient } from '@/services/appClient';
import type { UserNoteSummaryDto } from '@/shared/userNotes';
import { actionRowClass, SettingsSection, SettingsSwitch, type SettingsSectionProps } from './SettingsSectionPrimitives';

export function SettingsUserNotesSection({ settings, onUpdateSettings, variant }: SettingsSectionProps) {
  const { t, locale } = useI18n();
  const status = useUserNotesStatus();
  const { dialogOpen, openDialog, closeDialog } = useNotificationDialog(1);
  const [pages, setPages] = useState<UserNoteSummaryDto[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const check = async () => {
    setChecking(true);
    setError('');
    try {
      const result = await appClient.checkUserNotes();
      if (!result.success) setError(result.error || t('ui.settingsUserNotesSection.checkFailed'));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setChecking(false);
    }
  };
  return (
    <SettingsSection group="user-notes" variant={variant}>
      <SettingsSwitch
        variant={variant}
        checked={settings.userNotesCheckEnabled !== false}
        label={t('ui.settingsUserNotesSection.automaticallyCheckForUserNotices')}
        description={t('ui.settingsUserNotesSection.checkGitHubAtStartupAndEveryFour')}
        onChange={(checked) => void onUpdateSettings({ userNotesCheckEnabled: checked })}
      />
      <p role="status">
        {checking || status?.state === 'checking'
          ? t('ui.settingsUserNotesSection.checkingNotices')
          : status?.lastCheckedAt
            ? t('ui.settingsUserNotesSection.lastSuccessfulCheckLastCheckedAt', { lastCheckedAt: new Date(status.lastCheckedAt).toLocaleString(locale) })
            : t('ui.settingsUserNotesSection.noSuccessfulCheckYet')}
      </p>
      {(error || status?.error) && (
        <p role="alert" className="user-notes-error">
          {error || status?.error}
        </p>
      )}
      <div className={actionRowClass(variant)}>
        <Button onClick={() => void check()} disabled={checking || status?.state === 'checking' || !appClient.isAvailable()}>
          {t('ui.settingsUserNotesSection.checkNow')}
        </Button>
      </div>
      <div className="user-notes-list">
        {!status?.notes.length && <p>{t('ui.settingsUserNotesSection.noSavedUserNotices')}</p>}
        {status?.notes.map((note) => (
          <Button
            key={note.id}
            variant="secondary"
            onClick={() => {
              setPages(status.notes);
              setSelectedId(note.id);
              openDialog();
            }}
          >
            {note.title} · {note.acknowledged ? t('ui.settingsUserNotesSection.acknowledged') : t('ui.settingsUserNotesSection.new')}
          </Button>
        ))}
      </div>
      <UserNotesDialog open={dialogOpen} pages={pages} initialId={selectedId} onClose={closeDialog} />
    </SettingsSection>
  );
}
