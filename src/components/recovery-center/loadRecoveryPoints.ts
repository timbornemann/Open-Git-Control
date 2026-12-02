import { gitClient } from '@/services/gitClient';
import { parseGitReflog } from '@/utils/gitParsing';
import type { CatalogTranslateFn } from '@/i18n';
import type { IpcResult } from '@/types/ipc';
import { identifyRecoveryEntries, messageBackupEntries, sortRecoveryEntries, type RecoveryIssue } from './recoveryCenterUtils';

function failureDetail(result: PromiseSettledResult<IpcResult<unknown>>): string {
  if (result.status === 'rejected') return result.reason instanceof Error ? result.reason.message : String(result.reason);
  return result.value.success ? '' : result.value.error;
}

export async function loadRecoveryPoints(repoPath: string, t: CatalogTranslateFn) {
  const [history, backups] = await Promise.allSettled([
    gitClient.runGitCommandForRepo(repoPath, 'reflog', '300'),
    gitClient.getCommitMessageEditBackups(repoPath),
  ]);
  const historyResult = history.status === 'fulfilled' ? history.value : null;
  const backupResult = backups.status === 'fulfilled' ? backups.value : null;
  const historyAvailable = Boolean(historyResult?.success);
  const backupsAvailable = Boolean(backupResult?.success);
  let issue: RecoveryIssue | null = null;
  if (!historyAvailable || !backupsAvailable) {
    let message = t('ui.loadRecoveryPoints.recoveryPointsCouldNotBeLoaded');
    if (historyAvailable) message = t('ui.loadRecoveryPoints.savedBackupsCouldNotBeLoadedGit');
    else if (backupsAvailable) message = t('ui.loadRecoveryPoints.gitHistoryCouldNotBeRefreshedAvailable');
    issue = { message, details: [failureDetail(history), failureDetail(backups)].filter(Boolean).join('\n') };
  }
  const entries = sortRecoveryEntries(
    identifyRecoveryEntries([
      ...messageBackupEntries(backupResult?.success ? backupResult.data : [], t('ui.loadRecoveryPoints.messageBackup')),
      ...parseGitReflog(historyResult?.success ? String(historyResult.data || '') : ''),
    ]),
  );
  return { entries, issue, historyAvailable, backupsAvailable };
}
