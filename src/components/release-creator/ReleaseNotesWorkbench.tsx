import { ReleaseSubmitLabel } from '@/components/release-creator/ReleaseSubmitLabel';
import { AlertCircle, Check, FileText, Sparkles } from 'lucide-react';
import type { ReleaseDraft, ReleaseSubmissionPhase, ReleaseNotesOptions } from '@/types/releaseNotes';
import { useI18n } from '@/i18n';
import type { ReleaseVersionBump } from '@/utils/releaseTagSuggestion';
import { AiOptionToggle } from './AiOptionToggle';
import type { HostingCapabilities } from '@/types/hostingDtos';
import { ReleaseNotesActions } from './ReleaseNotesActions';
import { ReleaseNotesEditor } from './ReleaseNotesEditor';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { ReleaseNotesInstructions, type ReleaseNotesInstructionsModel } from './ReleaseNotesInstructions';

type ReleaseNotesWorkbenchProps = {
  releaseForm: ReleaseDraft;
  setReleaseForm: (updater: (prev: ReleaseDraft) => ReleaseDraft) => void;
  hasRepository: boolean;
  capabilities: HostingCapabilities | null;
  published?: boolean;
  uploadedAssets?: string[];
  releaseSubmitting: boolean;
  releasePhase?: ReleaseSubmissionPhase;
  notesGenerating: boolean;
  notesGenerationMode?: 'ai' | 'offline' | null;
  notesOptions: ReleaseNotesOptions;
  setNotesOptions: (updater: (prev: ReleaseNotesOptions) => ReleaseNotesOptions) => void;
  notesInstructions?: ReleaseNotesInstructionsModel;
  canGenerateNotes: boolean;
  notesRequirement?: string | null;
  onRefreshNotesContext?: () => Promise<void>;
  effectiveVersionBump: ReleaseVersionBump;
  onGenerateNotes: (versionBump: ReleaseVersionBump) => Promise<void>;
  canGenerateOfflineNotes: boolean;
  onGenerateOfflineNotes: (versionBump: ReleaseVersionBump) => Promise<void>;
  canCreateRelease: boolean;
  createHint: string;
  onCreateRelease: () => Promise<void>;
  bodyLineCount: number;
  bodyCharCount: number;
  pendingAssets: string[];
  onAddPendingAssets: () => Promise<void>;
  onRemovePendingAsset: (filePath: string) => void;
};

export const ReleaseNotesWorkbench = ({
  releaseForm,
  setReleaseForm,
  hasRepository,
  capabilities,
  published = false,
  uploadedAssets = [],
  releaseSubmitting,
  releasePhase,
  notesGenerating,
  notesGenerationMode,
  notesOptions,
  setNotesOptions,
  notesInstructions,
  canGenerateNotes,
  notesRequirement,
  onRefreshNotesContext,
  effectiveVersionBump,
  onGenerateNotes,
  canGenerateOfflineNotes,
  onGenerateOfflineNotes,
  canCreateRelease,
  createHint,
  onCreateRelease,
  bodyLineCount,
  bodyCharCount,
  pendingAssets,
  onAddPendingAssets,
  onRemovePendingAsset,
}: ReleaseNotesWorkbenchProps) => {
  const { t } = useI18n();
  const isEditorDisabled = !hasRepository || releaseSubmitting || notesGenerating || published;

  return (
    <section className="release-step-clean release-step-clean--notes-workbench">
      <header className="release-step-title-row">
        <h2>{t('generated.components.releasecreator.2_release_notes_and_publish_033f84f8')}</h2>
      </header>

      <div className="release-notes-workbench">
        <aside className="release-notes-side" tabIndex={0} aria-label={t('generated.components.releasecreator.2_release_notes_and_publish_033f84f8')}>
          <div className="release-ai-panel">
            <div className="release-ai-headline">
              <div className="release-ai-headline-copy">
                <strong>{t('ui.releaseNotesWorkbench.releaseNotes')}</strong>
                <span>{t('ui.releaseNotesWorkbench.generateWithATemplateOrAi')}</span>
              </div>
            </div>

            <div className="release-ai-options-list">
              <AiOptionToggle
                label={t('generated.components.releasecreator.exclude_merge_commits_e56e6d3a')}
                description={t('generated.components.releasecreator.reduce_noise_in_ai_notes_cd0e4926')}
                checked={notesOptions.omitMergeCommits}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, omitMergeCommits: next }))}
                disabled={isEditorDisabled}
              />
              <AiOptionToggle
                label={t('generated.components.releasecreator.group_into_sections_620bb32f')}
                description={t('generated.components.releasecreator.e_g_added_changed_fixed_3d11f99e')}
                checked={notesOptions.preferGroupedSections}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, preferGroupedSections: next }))}
                disabled={isEditorDisabled}
              />
              <AiOptionToggle
                label={t('generated.components.releasecreator.more_technical_details_b1a60fbc')}
                description={t('generated.components.releasecreator.focus_on_technical_changes_ee92f5fb')}
                checked={notesOptions.includeTechnicalDetails}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, includeTechnicalDetails: next }))}
                disabled={isEditorDisabled}
              />
              <AiOptionToggle
                label={t('generated.components.releasecreator.breaking_changes_section_ccb42c05')}
                description={t('ui.releaseNotesWorkbench.separateSectionWhenIncompatibleChangesAreDocumented')}
                checked={notesOptions.includeBreakingChangesSection}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, includeBreakingChangesSection: next }))}
                disabled={isEditorDisabled}
              />
              <AiOptionToggle
                label={t('generated.components.releasecreator.append_automatic_commit_list_53700f8a')}
                description={t('ui.releaseNotesWorkbench.alsoAppendToAiNotesAlwaysIncluded')}
                checked={notesOptions.appendAlgorithmicChangeList}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, appendAlgorithmicChangeList: next }))}
                disabled={isEditorDisabled}
              />
              <AiOptionToggle
                label={t('generated.components.releasecreator.show_commit_hashes_0ea4fe30')}
                description={t('generated.components.releasecreator.only_for_the_automatic_commit_list_1677c88d')}
                checked={notesOptions.includeHashesInAlgorithmicList}
                onChange={(next) => setNotesOptions((prev) => ({ ...prev, includeHashesInAlgorithmicList: next }))}
                disabled={isEditorDisabled}
              />
            </div>

            {notesInstructions && <ReleaseNotesInstructions model={notesInstructions} disabled={isEditorDisabled} />}

            <div className="release-ai-main-actions">
              <button
                type="button"
                className="release-offline-generate-btn"
                onClick={() => void onGenerateOfflineNotes(effectiveVersionBump)}
                disabled={!canGenerateOfflineNotes}
                aria-label={t('ui.releaseNotesWorkbench.generateNotesFromTemplate')}
                title={t('ui.releaseNotesWorkbench.patchMinorOrMajorTextWithCommit')}
              >
                <FileText size={15} aria-hidden="true" />
                <span>
                  {notesGenerating && notesGenerationMode === 'offline' ? t('ui.releaseNotesWorkbench.generating') : t('ui.releaseNotesWorkbench.fromTemplate')}
                </span>
              </button>
              <ActionRequirement
                reason={notesRequirement}
                remedy={
                  onRefreshNotesContext ? { label: t('ui.releaseNotesWorkbench.refreshHistory'), onClick: () => void onRefreshNotesContext() } : undefined
                }
              >
                <button
                  type="button"
                  className="release-ai-generate-btn"
                  onClick={() => void onGenerateNotes(effectiveVersionBump)}
                  disabled={!canGenerateNotes}
                  aria-label={t('generated.components.releasecreator.generate_release_notes_with_ai_2905a726')}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>
                    {notesGenerating && notesGenerationMode !== 'offline'
                      ? t('ui.releaseNotesWorkbench.generating')
                      : t('ui.releaseNotesWorkbench.generateWithAi')}
                  </span>
                </button>
              </ActionRequirement>
            </div>
            <small className="release-generation-hint">{t('ui.releaseNotesWorkbench.templatesAreGeneratedLocallyCustomInstructionsApply')}</small>
          </div>

          <div className="release-publish-panel">
            <header className="release-publish-head">
              <h3>{t('generated.components.releasecreator.3_publish_6d56d575')}</h3>
            </header>

            <div className="release-options-grid release-options-grid--compact">
              {capabilities?.draftRelease && (
                <label className="release-option-card">
                  <input
                    type="checkbox"
                    checked={Boolean(releaseForm.draft)}
                    onChange={(event) => setReleaseForm((prev) => ({ ...prev, draft: event.target.checked }))}
                    disabled={isEditorDisabled}
                  />
                  <span className="release-option-copy">
                    <strong>{t('generated.components.layout.sidebar.repogithubactionscontent.draft_4fc4eecc')}</strong>
                    <small>{t('ui.releaseNotesWorkbench.saveWithoutPublishing')}</small>
                  </span>
                </label>
              )}
              {capabilities?.prerelease && (
                <label className="release-option-card">
                  <input
                    type="checkbox"
                    checked={Boolean(releaseForm.prerelease)}
                    onChange={(event) => setReleaseForm((prev) => ({ ...prev, prerelease: event.target.checked }))}
                    disabled={isEditorDisabled}
                  />
                  <span className="release-option-copy">
                    <strong>{t('generated.components.layout.sidebar.githubconnectedcontent.pre_release_4bb763f1')}</strong>
                    <small>{t('ui.releaseNotesWorkbench.earlyPreviewBetaRc')}</small>
                  </span>
                </label>
              )}
            </div>

            {capabilities?.releaseAssets && (
              <div className="release-assets-panel">
                <div className="release-publish-head" style={{ marginBottom: 8 }}>
                  <h4 style={{ margin: 0 }}>{t('generated.components.releasecreator.assets_9d2f6ef0')}</h4>
                </div>
                <button type="button" className="staging-tool-btn" onClick={() => void onAddPendingAssets()} disabled={isEditorDisabled}>
                  {t('generated.components.releasecreator.add_assets_48c9f10a')}
                </button>
                {pendingAssets.length > 0 && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                    {pendingAssets.map((filePath) => {
                      const fileName = filePath.replace(/^.*[\\/]/, '');
                      return (
                        <li key={filePath} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                          <span title={filePath}>{fileName}</span>
                          {uploadedAssets.includes(filePath) && <Check size={14} aria-label={t('ui.releaseNotesWorkbench.uploaded')} />}
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => onRemovePendingAsset(filePath)}
                            disabled={isEditorDisabled || uploadedAssets.includes(filePath)}
                            aria-label={t('generated.components.releasecreator.remove_asset_5371d6b7')}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <button className="release-primary-btn" onClick={() => void onCreateRelease()} disabled={!canCreateRelease}>
              <Check size={14} />
              <ReleaseSubmitLabel
                submitting={releaseSubmitting}
                phase={releasePhase}
                label={
                  published
                    ? t('ui.releaseNotesWorkbench.published')
                    : capabilities?.releases === 'native'
                      ? undefined
                      : t('ui.releaseNotesWorkbench.createTag')
                }
              />
            </button>

            <p className={`release-inline ${canCreateRelease ? 'release-inline--muted' : 'release-inline--warning'}`}>
              {canCreateRelease ? <Check size={13} /> : <AlertCircle size={13} />}
              {createHint}
            </p>
          </div>
        </aside>

        <div className="release-notes-editor-pane">
          <ReleaseNotesEditor body={releaseForm.body || ''} disabled={isEditorDisabled} onChange={(body) => setReleaseForm((prev) => ({ ...prev, body }))} />

          <div className="release-notes-meta">
            <span>
              {t('generated.components.releasecreator.lines_ec6b4722')}: {bodyLineCount}
            </span>
            <span>
              {t('generated.components.releasecreator.characters_f141ff5c')}: {bodyCharCount}
            </span>
          </div>
          <ReleaseNotesActions body={releaseForm.body} tagName={releaseForm.tagName} />
        </div>
      </div>
    </section>
  );
};
