import { useState } from 'react';
import { Loader2, Unlink } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { VirtualList } from '@/components/VirtualList';
import { useI18n } from '@/i18n';
import type { UntrackScope } from '@/shared/ipc/untrackFiles';
import type { useUntrackFiles } from './useUntrackFiles';
import { untrackBlockText, untrackErrorText, untrackPhaseText, untrackScopeText } from './untrackFilesText';
import './untrackFiles.css';

export function UntrackFilesDialog({ model }: { model: ReturnType<typeof useUntrackFiles> }) {
  const { t } = useI18n();
  const [focusRequest, setFocusRequest] = useState<{ index: number; id: number; planId: string }>();
  const { inspection, selected, busy, result } = model;
  const candidates = inspection?.candidates ?? [];
  const chosen = candidates.filter((candidate) => selected.has(candidate.id));
  const added = chosen.filter((candidate) => candidate.added).length;
  const nonIgnored = chosen.filter((candidate) => !candidate.ignored).length;
  return (
    <DialogFrame
      open={model.visible}
      title={t('ui.untrackFilesDialog.stopTrackingFiles')}
      onClose={model.close}
      onConfirm={result ? undefined : () => void model.execute()}
      confirmDisabled={Boolean(busy) || !inspection || !selected.size}
      confirmLabel={t('ui.untrackFilesDialog.stopTrackingSelectedCountFiles', { selectedCount: selected.size })}
      secondaryActionLabel={t('ui.untrackFilesDialog.inspectAgain')}
      onSecondaryAction={!busy && !result ? model.refresh : undefined}
      cancelLabel={model.cancelling ? t('ui.untrackFilesDialog.cancelling') : busy === 'execute' ? t('ui.common.cancel') : t('ui.common.close')}
      closeOnBackdrop={!busy}
    >
      <p className="dialog-message">{t('ui.untrackFilesDialog.localFilesAreKeptGitignoreIsNot')}</p>
      {busy && (
        <p className="untrack-progress" role="status">
          <Loader2 size={16} className="untrack-spinner" />
          {model.cancelling ? t('ui.untrackFilesDialog.cancellingAndCheckingTheActualOutcome') : untrackPhaseText(model.phase, t)}
        </p>
      )}
      {model.error && (
        <p role="alert" className="untrack-error">
          {untrackErrorText(model.error, t)}
        </p>
      )}
      {result ? (
        <div role="status">
          <p>{t('ui.untrackFilesDialog.stoppedTrackingResultCountFilesLocalContentsWere', { resultCount: result.length })}</p>
          <p className="dialog-impact">{t('ui.untrackFilesDialog.forPreviouslyCommittedFilesTheRemovalIs')}</p>
        </div>
      ) : inspection ? (
        <>
          <label className="dialog-field">
            <span>{t('ui.untrackFilesDialog.scope')}</span>
            <select
              value={model.scope}
              disabled={Boolean(busy)}
              onChange={(event) => {
                setFocusRequest(undefined);
                model.changeScope(event.target.value as UntrackScope);
              }}
            >
              {inspection.scopes.map((option) => (
                <option key={option.kind} value={option.kind}>
                  {untrackScopeText(option, t)}
                </option>
              ))}
            </select>
          </label>
          {model.scope !== 'file' && <p className="dialog-impact">{t('ui.untrackFilesDialog.onlyFilesAlreadyIgnoredArePreselectedYou')}</p>}
          <div
            className="untrack-files"
            role="group"
            aria-label={t('ui.untrackFilesDialog.trackedFiles')}
            onKeyDown={(event) => {
              const input = (event.target as HTMLElement).closest<HTMLInputElement>('input[data-untrack-index]');
              if (!input || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const current = Number(input.dataset.untrackIndex);
              const enabled = candidates.map((candidate, index) => (candidate.blocked ? -1 : index)).filter((index) => index >= 0);
              const position = enabled.indexOf(current);
              const next =
                event.key === 'Home'
                  ? enabled[0]
                  : event.key === 'End'
                    ? enabled.at(-1)
                    : enabled[Math.max(0, Math.min(enabled.length - 1, position + (event.key === 'ArrowDown' ? 1 : -1)))];
              if (next !== undefined) setFocusRequest((previous) => ({ index: next, id: (previous?.id ?? 0) + 1, planId: inspection.planId }));
            }}
          >
            <VirtualList
              key={inspection.planId}
              items={candidates}
              rowHeight={70}
              maxHeight={280}
              focusRequest={focusRequest?.planId === inspection.planId ? focusRequest : undefined}
              getKey={(candidate) => candidate.id}
              renderItem={(candidate, index) => {
                const description = candidate.blocked
                  ? untrackBlockText(candidate.blocked, t)
                  : candidate.ignored
                    ? t('ui.untrackFilesDialog.ignored')
                    : t('ui.untrackFilesDialog.notIgnoredWillAppearAsUntracked');
                return (
                  <label className={`untrack-file${candidate.blocked ? ' untrack-file--blocked' : ''}`} title={`${candidate.path}\n${description}`}>
                    <input
                      type="checkbox"
                      data-untrack-index={index}
                      tabIndex={0}
                      aria-label={candidate.path}
                      aria-describedby={`untrack-reason-${candidate.id}`}
                      checked={selected.has(candidate.id)}
                      disabled={Boolean(busy) || Boolean(candidate.blocked)}
                      onChange={() => model.toggle(candidate.id)}
                    />
                    <span className="untrack-file-text">
                      <strong>{candidate.path}</strong>
                      <span id={`untrack-reason-${candidate.id}`}>{description}</span>
                    </span>
                    {candidate.blocked && <Unlink size={15} aria-hidden="true" />}
                  </label>
                );
              }}
            />
          </div>
          {!candidates.length && <p>{t('ui.untrackFilesDialog.noTrackedFilesInThisScope')}</p>}
          <div className="dialog-impact" aria-live="polite">
            <strong>
              {t('ui.untrackFilesDialog.selectedCountOfCandidatesCountFilesSelected', { selectedCount: selected.size, candidatesCount: candidates.length })}
            </strong>
            {chosen.length > added && (
              <span>{t('ui.untrackFilesDialog.chosenCountPreviouslyCommittedFilesRemovalWillBe', { chosenCount: chosen.length - added })}</span>
            )}
            {added > 0 && <span>{t('ui.untrackFilesDialog.addedNewlyStagedFilesWillBeRemoved', { added })}</span>}
            {nonIgnored > 0 && <span className="untrack-warning">{t('ui.untrackFilesDialog.nonIgnoredFilesAreNotIgnoredAndCan', { nonIgnored })}</span>}
          </div>
        </>
      ) : null}
    </DialogFrame>
  );
}
