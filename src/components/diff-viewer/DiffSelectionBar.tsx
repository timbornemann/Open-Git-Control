import { useI18n } from '@/i18n';

type Props = { source: 'staged' | 'unstaged'; count: number; disabled: boolean; onApply: () => void; onClear: () => void };
export function DiffSelectionBar({ source, count, disabled, onApply, onClear }: Props) {
  const { t } = useI18n();
  return (
    <div className="diff-selection-bar" data-selection-count={count} aria-label={t('ui.diffSelectionBar.lineSelection')}>
      <div className="diff-selection-summary">
        <span role="status">{t('ui.diffSelectionBar.changesSelected', { count })}</span>
        <small>{t('ui.diffSelectionBar.oldAndNewLinesOfAReplacement')}</small>
      </div>
      <button data-tutorial="apply-line-selection" className="diff-hunk-action-btn" disabled={disabled || !count} onClick={onApply}>
        {source === 'unstaged' ? t('ui.diffSelectionBar.stageSelection') : t('ui.diffSelectionBar.unstageSelection')}
      </button>
      <button data-tutorial="clear-line-selection" className="diff-hunk-action-btn" disabled={disabled || !count} onClick={onClear}>
        {t('ui.diffSelectionBar.clearSelection')}
      </button>
    </div>
  );
}
