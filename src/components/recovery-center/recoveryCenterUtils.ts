import type { AppSettingsDto } from '@/types/appDtos';
import type { GitReflogEntryDto } from '@/types/git';
import { formatDateTime } from '@/utils/dateTime';
import type { CommitMessageEditBackup } from '@/shared/ipc/commitMessageEdit';
import type { CatalogTranslateFn } from '@/i18n';

export const messageBackupEntries = (backups: CommitMessageEditBackup[], label: string): GitReflogEntryDto[] =>
  backups.map((backup) => ({
    hash: backup.hash,
    abbrevHash: backup.hash.slice(0, 7),
    selector: backup.ref,
    subject: `${label}: ${backup.branch.replace(/^refs\/heads\//, '')}`,
    date: new Date(backup.createdAt).toISOString(),
  }));

export type RecoveryCenterProps = {
  repoPath: string | null;
  refreshTrigger: number;
  onRepoChanged: () => void;
  settings: AppSettingsDto;
};

export type RecoveryActionId = 'branch' | 'checkout' | 'reset';
export type RecoveryEntryKind = 'backup' | 'commit' | 'checkout' | 'reset' | 'merge' | 'rebase' | 'other';
export type RecoveryEntryFilter = 'all' | 'backup' | 'history';
export type RecoveryEntry = GitReflogEntryDto & { id: string };
export type RecoveryIssue = { message: string; details: string };

export type RecoveryDangerAction = {
  title: string;
  message: string;
  confirmLabel: string;
  consequences: string;
  irreversible: boolean;
  contextItems: Array<{ label: string; value: string }>;
  run: () => Promise<void>;
} | null;

export function identifyRecoveryEntries(entries: GitReflogEntryDto[]): RecoveryEntry[] {
  const occurrences = new Map<string, number>();
  const identified = new Array<RecoveryEntry>(entries.length);
  // Git reports newest first. Start with the oldest so a newer identical event keeps existing IDs stable.
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    const selector = entry.selector.replace(/@\{\d+\}$/, '@{}');
    const subject = getRecoveryEntryKind(entry) === 'backup' ? '' : entry.subject;
    const signature = JSON.stringify([selector, entry.hash, entry.date, subject]);
    const occurrence = (occurrences.get(signature) ?? 0) + 1;
    occurrences.set(signature, occurrence);
    identified[index] = { ...entry, id: `${signature}:${occurrence}` };
  }
  return identified;
}

export const filterRecoveryEntries = (entries: RecoveryEntry[], filter: string, source: RecoveryEntryFilter = 'all'): RecoveryEntry[] => {
  const query = filter.trim().toLowerCase();
  return entries.filter((entry) => {
    const backup = getRecoveryEntryKind(entry) === 'backup';
    if ((source === 'backup' && !backup) || (source === 'history' && backup)) return false;
    return !query || [entry.selector, entry.subject, entry.hash, entry.abbrevHash, entry.date].join(' ').toLowerCase().includes(query);
  });
};

export const sortRecoveryEntries = (entries: RecoveryEntry[]): RecoveryEntry[] =>
  [...entries].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

export const getRecoveryEntryKind = (entry: GitReflogEntryDto): RecoveryEntryKind => {
  if (entry.selector.startsWith('refs/ogc/commit-reword/')) return 'backup';
  const action = getRecoverySubjectParts(entry.subject).action.toLowerCase();
  if (action.startsWith('commit')) return 'commit';
  if (action.startsWith('checkout')) return 'checkout';
  if (action.startsWith('reset')) return 'reset';
  if (action.startsWith('merge') || action.startsWith('pull')) return 'merge';
  if (action.startsWith('rebase')) return 'rebase';
  return 'other';
};

export const getRecoveryActionLabel = (entry: GitReflogEntryDto, t: CatalogTranslateFn): string => {
  switch (getRecoveryEntryKind(entry)) {
    case 'backup':
      return t('ui.recoveryCenterUtils.messageBackup');
    case 'commit':
      return t('ui.recoveryCenterUtils.commitSaved');
    case 'checkout':
      return t('ui.recoveryCenterUtils.branchOrCommitSwitched');
    case 'reset':
      return t('ui.recoveryCenterUtils.branchReset');
    case 'merge':
      return t('ui.recoveryCenterUtils.changesMerged');
    case 'rebase':
      return t('ui.recoveryCenterUtils.historyReorganized');
    default:
      return t('ui.recoveryCenterUtils.recordedGitState');
  }
};

export const getRecoveryDescription = (entry: GitReflogEntryDto, t: CatalogTranslateFn): string => {
  const description = getRecoverySubjectParts(entry.subject).description;
  const kind = getRecoveryEntryKind(entry);
  if (kind === 'backup') return t('ui.recoveryCenterUtils.originalCommitOnDescription', { description });
  const checkout = kind === 'checkout' && /^moving from (.+) to (.+)$/.exec(description);
  if (checkout) return t('ui.recoveryCenterUtils.fromValueToValue2', { value: checkout[1], value2: checkout[2] });
  const reset = kind === 'reset' && /^moving to (.+)$/.exec(description);
  if (reset) return t('ui.recoveryCenterUtils.resetToValue', { value: reset[1] });
  return description;
};

export const getRecoveryLoadViewState = (isLoading: boolean, entryCount: number, hasLoadError: boolean, filteredCount: number) => {
  const isInitialLoading = isLoading && entryCount === 0;
  const showLoadError = !isLoading && hasLoadError && entryCount === 0;
  return {
    isInitialLoading,
    showLoadError,
    noResults: !isInitialLoading && !showLoadError && filteredCount === 0,
  };
};

export const getRecoverySubjectParts = (subject: string): { action: string; description: string } => {
  const normalized = subject.trim();
  if (!normalized) return { action: 'reflog', description: '-' };

  const separatorIndex = normalized.indexOf(':');
  if (separatorIndex <= 0) return { action: 'reflog', description: normalized };

  return {
    action: normalized.slice(0, separatorIndex).trim(),
    description: normalized.slice(separatorIndex + 1).trim() || normalized,
  };
};

export const formatRecoveryDate = (value: string, locale: string): string => {
  const formatted = formatDateTime(value, locale, { dateStyle: 'medium', timeStyle: 'short' });
  return formatted === '-' ? value || '-' : formatted;
};
