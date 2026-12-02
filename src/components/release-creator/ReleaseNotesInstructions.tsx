import { useId, useRef, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import { MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH } from '@/shared/releaseNotesInstructions';
import type { useReleaseProjectInstructions } from './useReleaseProjectInstructions';
import './releaseNotesInstructions.css';

export type ReleaseNotesInstructionsModel = {
  project: ReturnType<typeof useReleaseProjectInstructions>;
  releaseInstructions: string;
  onReleaseChange: (value: string) => void;
};

export function ReleaseNotesInstructions({ model, disabled }: { model: ReleaseNotesInstructionsModel; disabled: boolean }) {
  const { t } = useI18n();
  const { project } = model;
  const id = useId();
  const projectInput = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const close = () => {
    if (!project.saving) setOpen(false);
  };
  const save = async () => {
    if (await project.save(draft)) setOpen(false);
  };
  return (
    <div className="release-ai-instructions">
      <div className="release-ai-project-instructions">
        <div>
          <strong>{t('ui.releaseNotesInstructions.projectInstructions')}</strong>
          <small>{project.value ? t('ui.releaseNotesInstructions.savedForEveryRelease') : t('ui.releaseNotesInstructions.toneAndStyleForEveryRelease')}</small>
        </div>
        <button
          type="button"
          className="release-ai-instructions-button"
          disabled={disabled || !project.available || project.loading || project.saving}
          onClick={() => {
            setDraft(project.value);
            setOpen(true);
          }}
          aria-label={t('ui.releaseNotesInstructions.editProjectInstructions')}
        >
          <Settings2 size={14} aria-hidden="true" />
          {t('ui.releaseNotesInstructions.configure')}
        </button>
      </div>
      {project.error && !open && (
        <div className="release-ai-instructions-error" role="alert">
          {t('ui.releaseNotesInstructions.projectInstructionFailure', { error: project.error ?? '' })}
          <button type="button" className="release-ai-instructions-button" onClick={project.reload}>
            {t('ui.releaseNotesInstructions.reload')}
          </button>
        </div>
      )}
      <label className="release-ai-instructions-field" htmlFor={`${id}-release`}>
        <span>{t('ui.releaseNotesInstructions.instructionsForThisRelease')}</span>
        <textarea
          id={`${id}-release`}
          className="release-input release-ai-instructions-input"
          data-release-instructions="release"
          rows={3}
          maxLength={MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH}
          disabled={disabled}
          value={model.releaseInstructions}
          onChange={(event) => model.onReleaseChange(event.target.value)}
          placeholder={t('ui.releaseNotesInstructions.eGHighlightTheNewDashboardAnd')}
          aria-describedby={`${id}-release-help`}
        />
        <small id={`${id}-release-help`}>{t('ui.releaseNotesInstructions.optionalAppliesOnlyToThisRelease')}</small>
      </label>
      <DialogFrame
        open={open}
        title={t('ui.releaseNotesInstructions.projectInstructionsForReleaseNotes')}
        onClose={close}
        onConfirm={() => void save()}
        confirmLabel={project.saving ? t('ui.releaseNotesInstructions.saving') : t('ui.releaseNotesInstructions.saveForThisProject')}
        confirmDisabled={project.saving || draft === project.value}
        cancelLabel={t('ui.common.cancel')}
        closeOnBackdrop={!project.saving}
        initialFocusRef={projectInput}
      >
        <p className="dialog-message">{t('ui.releaseNotesInstructions.theseInstructionsAreSavedPermanentlyForThis')}</p>
        <label className="release-ai-instructions-field" htmlFor={`${id}-project`}>
          <span>{t('ui.releaseNotesInstructions.customInstructions')}</span>
          <textarea
            ref={projectInput}
            id={`${id}-project`}
            className="release-input release-ai-instructions-input"
            data-release-instructions="project"
            rows={8}
            maxLength={MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH}
            disabled={project.saving}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('ui.releaseNotesInstructions.eGWriteInAFriendlyDirect')}
          />
        </label>
        {project.error && (
          <p className="release-ai-instructions-error" role="alert">
            {project.error}
          </p>
        )}
      </DialogFrame>
    </div>
  );
}
