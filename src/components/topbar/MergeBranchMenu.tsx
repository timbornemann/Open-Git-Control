import { useId, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { BranchInfo, GitMergeDirection, GitMergeMode } from '@/types/git';
import { MERGE_MODES } from '@/shared/git/merge';
import { normalizeBranchRefForMerge } from '@/utils/gitParsing';
import { mergeModePresentation } from '@/utils/mergePresentation';
import { useI18n } from '@/i18n';

type Props = {
  branches: BranchInfo[];
  currentBranch: string;
  onMerge: (branchName: string, mode: GitMergeMode, direction: GitMergeDirection) => void;
};

export function MergeBranchMenu({ branches, currentBranch, onMerge }: Props) {
  const { t } = useI18n();
  const id = useId();
  const [direction, setDirection] = useState<GitMergeDirection>('intoCurrent');
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState<GitMergeMode>('default');
  const outward = direction === 'intoSelected';
  const candidates = branches
    .filter((b) => !b.isHead && b.name !== currentBranch && (!outward || b.scope === 'local'))
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedBranch = candidates.find((branch) => branch.name === selected);
  const activeLabel = currentBranch || t('ui.mergeBranchMenu.detachedHead');
  const otherLabel = selectedBranch ? normalizeBranchRefForMerge(selectedBranch.name) : t('ui.mergeBranchMenu.chooseABranch');
  const behavior = mergeModePresentation(mode, t);

  return (
    <div className="merge-branch-menu" data-tutorial="merge-menu">
      <div className="merge-branch-heading">{t('ui.mergeBranchMenu.mergeBranches')}</div>
      <fieldset className="merge-direction">
        <legend>{t('ui.mergeBranchMenu.whichDirection')}</legend>
        <div className="merge-direction-options">
          <button
            type="button"
            aria-pressed={!outward}
            data-tutorial="merge-inward"
            onClick={() => {
              setDirection('intoCurrent');
              setSelected('');
            }}
          >
            {t('ui.mergeBranchMenu.intoCurrentBranch')}
          </button>
          <button
            type="button"
            aria-pressed={outward}
            data-tutorial="merge-outward"
            disabled={!currentBranch}
            onClick={() => {
              setDirection('intoSelected');
              setSelected('');
            }}
          >
            {t('ui.mergeBranchMenu.currentIntoAnother')}
          </button>
        </div>
        <p>{outward ? t('ui.mergeBranchMenu.theAppSwitchesToTheTargetBranch') : t('ui.mergeBranchMenu.takeChangesFromAnotherBranchYourCurrent')}</p>
        {!currentBranch && <p>{t('ui.mergeBranchMenu.chooseALocalBranchFirstToMerge')}</p>}
      </fieldset>
      <label className="merge-menu-field">
        <span>{outward ? t('ui.mergeBranchMenu.targetBranchReceivesChanges') : t('ui.mergeBranchMenu.sourceBranchProvidesChanges')}</span>
        <select data-tutorial="merge-source" value={selectedBranch?.name || ''} onChange={(event) => setSelected(event.target.value)} autoFocus>
          <option value="">{candidates.length ? t('ui.mergeBranchMenu.chooseABranch2') : t('ui.mergeBranchMenu.noOtherBranchesAvailable')}</option>
          {(['local', 'remote'] as const).map((scope) => {
            const options = candidates.filter((b) => b.scope === scope);
            return options.length ? (
              <optgroup key={scope} label={scope === 'local' ? t('ui.mergeBranchMenu.localBranches') : t('ui.mergeBranchMenu.remoteBranches')}>
                {options.map((branch) => (
                  <option key={branch.name} value={branch.name}>
                    {normalizeBranchRefForMerge(branch.name)}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
      </label>
      <div className="merge-flow" data-tutorial="merge-flow" aria-label={t('ui.mergeBranchMenu.mergeDirection')}>
        <strong title={outward ? activeLabel : otherLabel}>{outward ? activeLabel : otherLabel}</strong>
        <ArrowRight size={16} aria-hidden="true" />
        <strong title={outward ? otherLabel : activeLabel}>{outward ? otherLabel : activeLabel}</strong>
      </div>
      <label className="merge-menu-field">
        <span>{t('ui.mergeBranchMenu.howToCombine')}</span>
        <select data-tutorial="merge-mode" value={mode} onChange={(event) => setMode(event.target.value as GitMergeMode)} aria-describedby={`${id}-behavior`}>
          {MERGE_MODES.map((value) => (
            <option key={value} value={value}>
              {mergeModePresentation(value, t).label}
            </option>
          ))}
        </select>
      </label>
      <p id={`${id}-behavior`} className="merge-menu-explanation" data-tutorial="merge-behavior">
        {behavior.description}
      </p>
      <p className="merge-menu-note">
        {outward ? t('ui.mergeBranchMenu.commitOrStashFirstTheTargetStays') : t('ui.mergeBranchMenu.theSourceBranchStaysUnchangedNothingIs')}
      </p>
      <button
        type="button"
        className="dialog-btn dialog-btn-primary merge-menu-continue"
        data-tutorial="merge-review"
        disabled={!selectedBranch}
        onClick={() => onMerge(selected, mode, direction)}
      >
        {t('ui.mergeBranchMenu.continueReviewMerge')}
      </button>
    </div>
  );
}
