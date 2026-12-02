import { formatTranslated } from '@/shared/formatTranslated';
import { useI18n } from '@/i18n';

type Props = { source: 'staged' | 'unstaged'; count: number; disabled: boolean; onApply: () => void; onClear: () => void };
export function DiffSelectionBar({ source, count, disabled, onApply, onClear }: Props) {
  const { tr } = useI18n();
  return (
    <div className="diff-selection-bar" data-selection-count={count} aria-label={tr('Zeilenauswahl', 'Line selection')}>
      <div className="diff-selection-summary">
        <span role="status">
          {formatTranslated(tr, '{0} {2} ausgewählt', '{0} {1} selected', count, count === 1 ? 'change' : 'changes', count === 1 ? 'Änderung' : 'Änderungen')}
        </span>
        <small>
          {tr(
            'Alt und Neu einer Ersetzung werden gemeinsam ausgewählt. Umschalt-Klick wählt einen Bereich.',
            'Old and new lines of a replacement are selected together. Shift-click selects a range.',
          )}
        </small>
      </div>
      <button data-tutorial="apply-line-selection" className="diff-hunk-action-btn" disabled={disabled || !count} onClick={onApply}>
        {source === 'unstaged' ? tr('Auswahl stagen', 'Stage selection') : tr('Auswahl unstagen', 'Unstage selection')}
      </button>
      <button data-tutorial="clear-line-selection" className="diff-hunk-action-btn" disabled={disabled || !count} onClick={onClear}>
        {tr('Auswahl aufheben', 'Clear selection')}
      </button>
    </div>
  );
}
