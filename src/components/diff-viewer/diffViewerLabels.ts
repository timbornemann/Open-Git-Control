import type { DiffRequest } from '@/types/diff';
import type { CatalogTranslateFn } from '@/i18n';
import { toShortHash } from './diffViewerConstants';

export const formatBlameDate = (dateStr: string, t: CatalogTranslateFn) => {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;

  const diffMs = Date.now() - parsed.getTime();
  const absMs = Math.abs(diffMs);

  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const month = 30 * day;
  const year = 365 * day;

  if (absMs < minute) {
    return t('diffViewer.labels.justNow');
  }
  if (absMs < hour) {
    const mins = Math.max(1, Math.round(absMs / minute));
    return t('ui.diffViewerLabels.minsM', { mins });
  }
  if (absMs < day) {
    const hrs = Math.max(1, Math.round(absMs / hour));
    return t('ui.diffViewerLabels.hrsH', { hrs });
  }
  if (absMs < month) {
    const days = Math.max(1, Math.round(absMs / day));
    return t('ui.diffViewerLabels.daysD', { days });
  }
  if (absMs < year) {
    const mos = Math.max(1, Math.round(absMs / month));
    return t('ui.diffViewerLabels.mosMo', { mos });
  }
  const yrs = Math.max(1, Math.round(absMs / year));
  return t('ui.diffViewerLabels.yrsY', { yrs });
};

export const readableSourceLabel = (request: DiffRequest, t: CatalogTranslateFn): string => {
  if (request.source === 'staged') return t('diffViewer.labels.stagingArea');
  if (request.source === 'unstaged') return t('diffViewer.labels.workingTree');
  return t('ui.diffViewerLabels.commitCommitHash', { commitHash: toShortHash(request.commitHash) });
};
