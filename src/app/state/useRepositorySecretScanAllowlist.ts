import { useEffect } from 'react';
import { repositorySecretScanAllowlistClient } from '@/services/repositorySecretScanAllowlistClient';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { formatCount } from '@/utils/numberFormatting';
import { OPEN_SECRET_SCAN_ALLOWLIST_EVENT } from '@/components/repository-security/secretScanAllowlistNavigation';

export function useRepositorySecretScanAllowlist(
  activeRepo: string | null,
  language: AppLanguage,
  notify: (toast: { msg: string; isError: boolean }) => void,
  openEditor: () => void,
) {
  const { t, locale } = useLanguageTranslations(language);
  useEffect(() => {
    if (!activeRepo || !repositorySecretScanAllowlistClient.isAvailable()) return;
    const open = (event: Event) => {
      if ((event as CustomEvent<{ repoPath: string }>).detail?.repoPath === activeRepo) openEditor();
    };
    window.addEventListener(OPEN_SECRET_SCAN_ALLOWLIST_EVENT, open);
    const unsubscribe = repositorySecretScanAllowlistClient.onMigration((repoPath, report) => {
      if (repoPath !== activeRepo) return;
      if (!report.importedRules && !report.discardedRules) return;
      const name = activeRepo.split(/[\\/]/).pop();
      notify({
        msg: t('ui.useRepositorySecretScanAllowlist.migrationSummary', {
          name: String(name),
          imported: t('ui.useRepositorySecretScanAllowlist.importedRules', { count: report.importedRules, number: formatCount(report.importedRules, locale) }),
          omitted: t('ui.useRepositorySecretScanAllowlist.omittedRules', { count: report.discardedRules, number: formatCount(report.discardedRules, locale) }),
        }),
        isError: false,
      });
    });
    // Preparation migrates before the first scan, even if the editor is never
    // opened. Errors are presented by the editor or scan that requires policy.
    void repositorySecretScanAllowlistClient.get(activeRepo).catch(() => {});
    void repositorySecretScanAllowlistClient.watch(activeRepo).catch(() => {});
    return () => {
      window.removeEventListener(OPEN_SECRET_SCAN_ALLOWLIST_EVENT, open);
      unsubscribe();
      void repositorySecretScanAllowlistClient.watch(null).catch(() => {});
    };
  }, [activeRepo, locale, notify, t, openEditor]);
}
