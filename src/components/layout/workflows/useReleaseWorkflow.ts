import { isSuggestedReleaseName, suggestedReleaseName } from '@/components/release-creator/releaseName';
import { preload, peekResource, getGithubCacheEpoch, subscribeGithubScope, invalidateResources } from '@/data/clientCache';
import { gitMutationAffects } from '@/data/mutationEffects';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { formatGitFailureMessage } from '@/utils/gitFailure';
import type { IpcResult } from '@/types/ipc';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { GitHubCreateReleaseParamsDto, GitHubReleaseContextDto, GitHubReleaseDto, ReleaseSubmissionPhase } from '@/types/githubDtos';
import { emptyReleaseNotesDialog, releaseTargetDialog } from './releaseTargetDialog';
import { createReleaseSubmission, type ReleasePublicationResult, type ReleaseSubmissionInput } from './releaseSubmission';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { appClient } from '@/services/appClient';
import { gitClient } from '@/services/gitClient';
import { githubClient } from '@/legacy/github/githubClient';
import type { ReleaseNotesOptions } from '@/types/releaseNotes';
import type { RepoOwnerRef } from '@/types/git';
import { validateGithubReleaseInput } from '@/utils/githubReleaseValidation';
import {
  buildAlgorithmicChangeListMarkdown,
  buildReleaseNotesPromptHints,
  filterCommitsForReleaseNotes,
  stripEmptyBreakingChangesSections,
} from '@/utils/releaseNotes';
import { type ReleaseVersionBump, suggestNextReleaseTag } from '@/utils/releaseTagSuggestion';
import type { AppTabId } from '@/app/state/contracts';
import { requestWorkingDirectoryNavigation } from '@/components/working-directory/workingDirectoryNavigationGuard';
import type { ConfirmDialogState } from '@/components/layout/layoutTypes';
import { getReleaseAssetErrorMessage, getReleaseValidationErrorMessage } from './releaseWorkflowMessages';

type Toast = { msg: string; isError: boolean };

const buildReleaseCreateParams = (
  form: GitHubCreateReleaseParamsDto,
  ownerRepo: RepoOwnerRef,
  currentBranch: string,
  repoPath: string,
): ReleaseSubmissionInput['params'] => ({
  owner: ownerRepo.owner,
  repo: ownerRepo.repo,
  repoPath,
  tagName: (form.tagName || '').trim(),
  targetCommitish: (form.targetCommitish || '').trim() || currentBranch,
  releaseName: (form.releaseName || '').trim(),
  body: (form.body || '').trim(),
  draft: Boolean(form.draft),
  prerelease: Boolean(form.prerelease),
});

type Params = {
  activeRepo: string | null;
  isGithubAuthenticated: boolean;
  ownerRepo: RepoOwnerRef | null;
  currentBranch: string;
  releaseForm: GitHubCreateReleaseParamsDto;
  setReleaseFormState: Dispatch<SetStateAction<GitHubCreateReleaseParamsDto>>;
  releaseContext: GitHubReleaseContextDto | null;
  setReleaseContext: Dispatch<SetStateAction<GitHubReleaseContextDto | null>>;
  setReleaseContextError: Dispatch<SetStateAction<string | null>>;
  setReleaseContextLoading: Dispatch<SetStateAction<boolean>>;
  setReleaseError: Dispatch<SetStateAction<string | null>>;
  setReleaseSuccess: Dispatch<SetStateAction<GitHubReleaseDto | null>>;
  setReleaseSubmitting: Dispatch<SetStateAction<boolean>>;
  showReleaseCreator: boolean;
  setShowReleaseCreator: Dispatch<SetStateAction<boolean>>;
  releaseNotesGenerating: boolean;
  setReleaseNotesGenerating: Dispatch<SetStateAction<boolean>>;
  releaseNotesLanguage: AppLanguage;
  releaseNotesOptions: ReleaseNotesOptions;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setGitActionToast: (toast: Toast) => void;
  setActiveTab: (tab: AppTabId) => void;
  triggerRefresh: () => void;
  language: AppLanguage;
};

export const useReleaseWorkflow = ({
  activeRepo,
  isGithubAuthenticated,
  ownerRepo,
  currentBranch,
  releaseForm,
  setReleaseFormState,
  releaseContext,
  setReleaseContext,
  setReleaseContextError: setReleaseContextErrorState,
  setReleaseContextLoading,
  setReleaseError: setReleaseErrorState,
  setReleaseSuccess,
  setReleaseSubmitting,
  showReleaseCreator,
  setShowReleaseCreator,
  releaseNotesGenerating,
  setReleaseNotesGenerating,
  releaseNotesLanguage,
  releaseNotesOptions,
  setConfirmDialog,
  setGitActionToast,
  setActiveTab,
  triggerRefresh,
  language,
}: Params) => {
  const { t } = useLanguageTranslations(language);
  const generationRef = useRef(0);
  const activeRepoRef = useRef<string | null>(activeRepo);
  const draftRef = useRef<Pick<ReleaseSubmissionInput, 'params' | 'pendingAssets'> | null>(null);
  // Distinguishes successive refreshReleaseContext calls (e.g. while typing
  // targetCommitish) within one repo/branch generation, so a slower earlier
  // request cannot overwrite the context produced by a newer one.
  const refreshContextRequestRef = useRef(0);
  const releaseNotesGeneratingRef = useRef(releaseNotesGenerating);
  const releaseContextLoadingRef = useRef(false);
  const [releasePendingAssets, setReleasePendingAssets] = useState<string[]>([]);
  const [releasePhase, setReleasePhase] = useState<ReleaseSubmissionPhase>('idle');
  const submissionRef = useRef<ReturnType<typeof createReleaseSubmission> | null>(null);
  const cancelSubmission = useCallback(() => {
    submissionRef.current?.cancel();
    submissionRef.current = null;
  }, []);

  useEffect(() => {
    if (!gitClient.isAvailable()) return;
    return gitClient.onJobEvent((event) => {
      if (event.operation !== 'github:createRelease' || event.id !== submissionRef.current?.inspectionId) return;
      const phase = event.details?.releasePhase;
      if (phase === 'checking' || phase === 'pushing' || phase === 'creating') setReleasePhase(phase);
    });
  }, []);

  useEffect(
    () =>
      subscribeGithubScope(() => {
        generationRef.current++;
        cancelSubmission();
        setReleasePhase('idle');
        setReleaseSubmitting(false);
        setConfirmDialog(null);
      }),
    [cancelSubmission, setConfirmDialog, setReleaseSubmitting],
  );

  const setReleaseContextError = useCallback(
    (message: string | null) => {
      setReleaseContextErrorState(null);
      if (message) setGitActionToast({ msg: message, isError: true });
    },
    [setGitActionToast, setReleaseContextErrorState],
  );

  const setReleaseError = useCallback(
    (message: string | null) => {
      setReleaseErrorState(null);
      if (message) setGitActionToast({ msg: message, isError: true });
    },
    [setGitActionToast, setReleaseErrorState],
  );

  useLayoutEffect(() => {
    releaseNotesGeneratingRef.current = releaseNotesGenerating;
  }, [releaseNotesGenerating]);

  const renderedDraft = useMemo(
    () =>
      activeRepo && ownerRepo && isGithubAuthenticated
        ? { params: buildReleaseCreateParams(releaseForm, ownerRepo, currentBranch, activeRepo), pendingAssets: releasePendingAssets }
        : null,
    [activeRepo, ownerRepo, isGithubAuthenticated, currentBranch, releaseForm, releasePendingAssets],
  );
  useLayoutEffect(() => {
    draftRef.current = renderedDraft;
    return () => {
      draftRef.current = null;
    };
  }, [renderedDraft]);

  useLayoutEffect(() => {
    activeRepoRef.current = activeRepo;
    cancelSubmission();
    setReleasePhase('idle');
    generationRef.current += 1;
    refreshContextRequestRef.current += 1;
    releaseNotesGeneratingRef.current = false;
    releaseContextLoadingRef.current = false;
    setReleaseContextLoading(false);
    setReleaseNotesGenerating(false);
    setReleaseSubmitting(false);
    setReleasePendingAssets([]);
    setConfirmDialog(null);
    return cancelSubmission;
  }, [
    activeRepo,
    cancelSubmission,
    currentBranch,
    ownerRepo?.owner,
    ownerRepo?.repo,
    setConfirmDialog,
    setReleaseContextLoading,
    setReleaseNotesGenerating,
    setReleaseSubmitting,
  ]);

  const isCurrentGeneration = useCallback((generation: number, repoPath: string | null) => {
    return generation === generationRef.current && activeRepoRef.current === repoPath;
  }, []);

  const readCurrentSubmission = useCallback((): ReleaseSubmissionInput | null => {
    const draft = draftRef.current;
    return draft && { ...draft, generation: generationRef.current, githubEpoch: getGithubCacheEpoch() };
  }, []);

  const setReleaseForm = useCallback(
    (updater: (prev: GitHubCreateReleaseParamsDto) => GitHubCreateReleaseParamsDto) => {
      setReleaseFormState((prev) => {
        const next = updater(prev);
        return {
          ...next,
          owner: ownerRepo?.owner || '',
          repo: ownerRepo?.repo || '',
        };
      });
    },
    [ownerRepo, setReleaseFormState],
  );

  const resetReleaseDraft = useCallback(
    (options?: { clearContext?: boolean; clearSuccess?: boolean }) => {
      const clearContext = options?.clearContext ?? false;
      const clearSuccess = options?.clearSuccess ?? false;

      setReleaseFormState({
        owner: ownerRepo?.owner || '',
        repo: ownerRepo?.repo || '',
        tagName: '',
        targetCommitish: currentBranch || '',
        releaseName: '',
        body: '',
        draft: false,
        prerelease: false,
      });
      setReleaseError(null);
      setReleasePendingAssets([]);
      if (clearSuccess) {
        setReleaseSuccess(null);
      }
      if (clearContext) {
        setReleaseContext(null);
        setReleaseContextError(null);
      }
    },
    [currentBranch, ownerRepo?.owner, ownerRepo?.repo, setReleaseContext, setReleaseContextError, setReleaseError, setReleaseFormState, setReleaseSuccess],
  );

  useEffect(() => {
    setReleaseFormState((prev) => ({
      ...prev,
      owner: ownerRepo?.owner || '',
      repo: ownerRepo?.repo || '',
      targetCommitish: prev.targetCommitish || currentBranch,
    }));
  }, [currentBranch, ownerRepo, setReleaseFormState]);

  useEffect(() => {
    if (!activeRepo || !isGithubAuthenticated || !ownerRepo || !githubClient.isAvailable()) return;
    void preload(() => githubClient.getReleaseContext({ owner: ownerRepo.owner, repo: ownerRepo.repo, repoPath: activeRepo, targetCommitish: currentBranch }));
  }, [activeRepo, currentBranch, isGithubAuthenticated, ownerRepo]);

  const refreshReleaseContext = useCallback(
    async (targetCommitishOverride?: string) => {
      if (releaseNotesGeneratingRef.current) return;
      if (!githubClient.isAvailable() || !isGithubAuthenticated || !ownerRepo) {
        refreshContextRequestRef.current += 1;
        releaseContextLoadingRef.current = false;
        setReleaseContextLoading(false);
        setReleaseContext(null);
        setReleaseContextError(t('generated.components.layout.workflows.usereleaseworkflow.github_connection_or_repository_mapping_is_missing_58d8b5a1'));
        return;
      }

      releaseContextLoadingRef.current = true;
      const cachedContext = peekResource<IpcResult<GitHubReleaseContextDto>>('github', 'getReleaseContext', [
        {
          owner: ownerRepo.owner,
          repo: ownerRepo.repo,
          repoPath: activeRepoRef.current || undefined,
          targetCommitish: (targetCommitishOverride ?? releaseForm.targetCommitish ?? '').trim() || currentBranch,
        },
      ]);
      if (cachedContext?.success) setReleaseContext(cachedContext.data);
      setReleaseContextLoading(!cachedContext?.success);
      setReleaseContextError(null);
      const generation = generationRef.current;
      const repoPath = activeRepoRef.current;
      const requestId = ++refreshContextRequestRef.current;
      const isCurrentRefresh = () => isCurrentGeneration(generation, repoPath) && refreshContextRequestRef.current === requestId;

      try {
        const targetCommitish = (targetCommitishOverride ?? releaseForm.targetCommitish ?? '').trim() || currentBranch;
        const result = await githubClient.getReleaseContext({
          owner: ownerRepo.owner,
          repo: ownerRepo.repo,
          targetCommitish,
          repoPath: repoPath || undefined,
        });
        if (!isCurrentRefresh()) return;

        if (!result.success) {
          setReleaseContextError(
            result.gitError
              ? formatGitFailureMessage(result.gitError, t, result.error)
              : result.error || t('generated.components.layout.workflows.usereleaseworkflow.could_not_load_release_context_410f4bdf'),
          );
          return;
        }

        setReleaseContext(result.data);
        const suggestion = suggestNextReleaseTag(result.data.existingTags || []);
        const existingTags = new Set((result.data.existingTags || []).map((tag) => tag.toLowerCase()));

        setReleaseFormState((prev) => {
          const currentTag = (prev.tagName || '').trim();
          const currentTagExists = Boolean(currentTag && existingTags.has(currentTag.toLowerCase()));
          const shouldSuggestTag = !currentTag || currentTagExists;
          if (!shouldSuggestTag) {
            return prev;
          }

          const currentReleaseName = (prev.releaseName || '').trim();
          const shouldSuggestReleaseName = !currentReleaseName || isSuggestedReleaseName(currentReleaseName, currentTag) || currentTagExists;
          return {
            ...prev,
            tagName: suggestion,
            releaseName: shouldSuggestReleaseName ? suggestedReleaseName(suggestion, language) : prev.releaseName,
          };
        });
      } catch (error: any) {
        if (!isCurrentRefresh()) return;
        setReleaseContextError(error?.message || t('generated.components.layout.workflows.usereleaseworkflow.could_not_load_release_context_410f4bdf'));
      } finally {
        if (isCurrentRefresh()) {
          releaseContextLoadingRef.current = false;
          setReleaseContextLoading(false);
        }
      }
    },
    [
      isCurrentGeneration,
      language,
      currentBranch,
      isGithubAuthenticated,
      ownerRepo,
      releaseForm.targetCommitish,
      setReleaseContext,
      setReleaseContextError,
      setReleaseContextLoading,
      setReleaseFormState,
      t,
    ],
  );

  const handleCreateRelease = useCallback(
    async (confirmedEmptyReleaseNotes = false) => {
      if (submissionRef.current || draftRef.current !== renderedDraft) return;
      if (!githubClient.isAvailable() || !isGithubAuthenticated || !ownerRepo) {
        setReleaseError(t('generated.components.layout.workflows.usereleaseworkflow.github_connection_or_repository_mapping_is_missing_58d8b5a1'));
        return;
      }
      if (releaseNotesGeneratingRef.current) {
        setReleaseError(t('ui.useReleaseWorkflow.pleaseWaitUntilReleaseNoteGenerationHas'));
        return;
      }
      const input = readCurrentSubmission();
      if (!input) {
        setReleaseError(t('ui.useReleaseWorkflow.theAssociatedRepositoryIsNoLongerActive'));
        return;
      }
      const { params, pendingAssets } = input;
      const validationError = getReleaseValidationErrorMessage(validateGithubReleaseInput(params), t);
      if (validationError) {
        setReleaseError(validationError);
        return;
      }
      if (releaseContext?.existingTags.some((tag) => tag.toLowerCase() === params.tagName.toLowerCase())) {
        setReleaseError(t('generated.components.layout.workflows.usereleaseworkflow.this_tag_already_exists_choose_a_different_tag_d5563f8a'));
        return;
      }

      const submission = createReleaseSubmission(input, {
        readCurrent: readCurrentSubmission,
        authorize: async (repoPath) => {
          if (releaseNotesGeneratingRef.current) return { success: false, error: t('ui.useReleaseWorkflow.pleaseWaitUntilReleaseNoteGenerationHas') };
          if (!gitClient.isAvailable()) return { success: false, error: t('ui.useReleaseWorkflow.theAssociatedRepositoryIsNoLongerActive') };
          return gitClient.getRepoOriginUrl(repoPath);
        },
        inspect: githubClient.inspectReleaseTarget,
        create: githubClient.createRelease,
        invalidate: (repoPath) => invalidateResources('git', normalizeRepoPathKey(repoPath), undefined, (key) => gitMutationAffects('push', [], key)),
        refresh: triggerRefresh,
        t,
      });
      submissionRef.current = submission;

      const finish = () => {
        if (submissionRef.current !== submission) return;
        cancelSubmission();
        setReleasePhase('idle');
        setReleaseSubmitting(false);
      };
      const complete = async (result: ReleasePublicationResult) => {
        if (submissionRef.current !== submission || result.kind === 'ignored') return;
        try {
          if (result.kind === 'stale') {
            setConfirmDialog(null);
            return;
          }
          if (!submission.isCurrentScope()) return;
          if (result.kind === 'failed') {
            setReleaseError(result.message);
            return;
          }

          const { release } = result;
          for (const filePath of pendingAssets) {
            const upload = await githubClient.uploadReleaseAsset({
              owner: params.owner,
              repo: params.repo,
              repoPath: params.repoPath,
              releaseId: release.id,
              filePath,
            });
            if (!submission.isCurrentScope()) return;
            if (!upload.success) {
              setReleaseError(getReleaseAssetErrorMessage(upload.error || '', t));
              setReleaseSuccess(release);
              return;
            }
          }
          setReleaseSuccess(release);
          setGitActionToast({ msg: t('ui.useReleaseWorkflow.releaseTagNameCreated', { tagName: release.tagName }), isError: false });
          resetReleaseDraft({ clearContext: true, clearSuccess: false });
          await refreshReleaseContext(currentBranch || undefined);
        } catch (error) {
          if (submission.isCurrentScope())
            setReleaseError(
              (error instanceof Error && error.message) || t('generated.components.layout.workflows.usereleaseworkflow.could_not_create_release_7ed5aef0'),
            );
        } finally {
          finish();
        }
      };
      const checkTarget = async () => {
        if (submissionRef.current !== submission) return;
        if (!submission.isCurrentDraft()) return complete({ kind: 'stale' });
        setReleasePhase('checking');
        setReleaseSubmitting(true);
        setReleaseError(null);
        setReleaseSuccess(null);
        const result = await submission.start();
        if (result.kind !== 'needs-confirmation') return complete(result);
        if (submissionRef.current !== submission) return;
        if (!submission.isCurrentDraft()) return complete({ kind: 'stale' });
        setReleasePhase('awaiting-decision');
        setConfirmDialog(
          releaseTargetDialog(
            result.target,
            `${params.owner}/${params.repo}`,
            t,
            async (mode) => {
              if (!submission.awaitingTarget) return;
              if (!submission.isCurrentDraft()) return complete({ kind: 'stale' });
              setReleasePhase('checking');
              await complete(await submission.confirmTarget(mode));
            },
            () => {
              if (submission.awaitingTarget) finish();
            },
          ),
        );
      };

      if (!params.body && !confirmedEmptyReleaseNotes) {
        let answered = false;
        setConfirmDialog(
          emptyReleaseNotesDialog(
            params,
            t,
            async () => {
              if (answered) return;
              answered = true;
              await checkTarget();
            },
            () => {
              if (!answered) finish();
              answered = true;
            },
          ),
        );
        return;
      }
      await checkTarget();
    },
    [
      cancelSubmission,
      currentBranch,
      isGithubAuthenticated,
      ownerRepo,
      readCurrentSubmission,
      refreshReleaseContext,
      renderedDraft,
      releaseContext?.existingTags,
      resetReleaseDraft,
      setConfirmDialog,
      setGitActionToast,
      setReleaseError,
      setReleaseSubmitting,
      setReleaseSuccess,
      t,
      triggerRefresh,
    ],
  );

  const generateReleaseNotesWithAI = useCallback(
    async (versionBump: ReleaseVersionBump) => {
      if (!githubClient.isAvailable()) return;
      if (!isGithubAuthenticated || !ownerRepo) {
        setReleaseError(t('generated.components.layout.workflows.usereleaseworkflow.github_connection_or_repository_mapping_is_missing_58d8b5a1'));
        return;
      }
      if (releaseContextLoadingRef.current) {
        setReleaseError(t('ui.useReleaseWorkflow.pleaseWaitUntilTheReleaseContextHas'));
        return;
      }

      const sourceCommits = releaseContext?.commitsSinceLastRelease || [];
      if (sourceCommits.length === 0) {
        setReleaseError(t('generated.components.layout.workflows.usereleaseworkflow.no_commit_base_for_ai_generation_available_9a0535af'));
        return;
      }
      const commits = filterCommitsForReleaseNotes(sourceCommits, releaseNotesOptions);
      const promptHints = buildReleaseNotesPromptHints(releaseNotesOptions, releaseNotesLanguage);

      const tagName = (releaseForm.tagName || '').trim();
      if (!tagName) {
        setReleaseError(t('generated.components.layout.workflows.usereleaseworkflow.please_set_a_tag_name_first_9512c3ad'));
        return;
      }
      const releaseName = (releaseForm.releaseName || '').trim() || suggestedReleaseName(tagName, releaseNotesLanguage);
      const effectiveTarget = (releaseForm.targetCommitish || '').trim() || currentBranch;
      if (!releaseContext || releaseContext.commitsTarget !== effectiveTarget) {
        setReleaseError(t('ui.useReleaseWorkflow.theReleaseContextNoLongerMatchesThe'));
        return;
      }

      setReleaseNotesGenerating(true);
      releaseNotesGeneratingRef.current = true;
      setConfirmDialog(null);
      setReleaseError(null);
      const generation = generationRef.current;
      const repoPath = activeRepoRef.current;

      const runGeneration = async (): Promise<void> => {
        const result = await githubClient.generateReleaseNotes({
          tagName,
          releaseName,
          lastReleaseTag: releaseContext?.lastReleaseTag || null,
          commits,
          repositoryHtmlUrl: releaseContext?.repositoryHtmlUrl || null,
          language: releaseNotesLanguage,
          versionBump,
          hints: promptHints,
        });
        if (!isCurrentGeneration(generation, repoPath)) return;

        if (!result.success) {
          setReleaseError(result.error || t('generated.components.layout.workflows.usereleaseworkflow.could_not_generate_ai_release_notes_0402ba88'));
          return;
        }

        if (!repoPath || !gitClient.isAvailable()) return;
        const authorization = await gitClient.getRepoOriginUrl(repoPath);
        if (!isCurrentGeneration(generation, repoPath)) return;
        if (!authorization.success) {
          setReleaseError(
            authorization.gitError
              ? formatGitFailureMessage(authorization.gitError, t, authorization.error)
              : authorization.error || t('ui.useReleaseWorkflow.theAssociatedRepositoryIsNoLongerActive'),
          );
          return;
        }

        let markdown = stripEmptyBreakingChangesSections(result.data.markdown || '');
        if (result.data.source === 'ai' && releaseNotesOptions.appendAlgorithmicChangeList) {
          const automaticList = buildAlgorithmicChangeListMarkdown(commits, releaseNotesLanguage, releaseNotesOptions.includeHashesInAlgorithmicList);
          if (automaticList) {
            markdown = `${markdown.trim()}\n\n${automaticList}`.trim();
          }
        }

        setReleaseFormState((prev) => ({
          ...prev,
          releaseName: prev.releaseName || releaseName,
          body: markdown,
        }));
        // Only an explicit backend AI provenance may show the AI-success toast.
        // Missing/legacy metadata is treated conservatively as fallback.
        const usedFallback = result.data.source !== 'ai';
        setGitActionToast({
          msg: usedFallback
            ? result.data.warning || t('ui.useReleaseWorkflow.aiUnavailableDeterministicReleaseNotesWereGenerated')
            : t('generated.components.layout.workflows.usereleaseworkflow.ai_release_notes_generated_c784fbf3'),
          isError: usedFallback,
        });
      };

      try {
        await runGeneration();
      } catch (error: any) {
        if (!isCurrentGeneration(generation, repoPath)) return;
        setReleaseError(error?.message || t('generated.components.layout.workflows.usereleaseworkflow.could_not_generate_ai_release_notes_0402ba88'));
      } finally {
        if (isCurrentGeneration(generation, repoPath)) {
          releaseNotesGeneratingRef.current = false;
          setReleaseNotesGenerating(false);
        }
      }
    },
    [
      isCurrentGeneration,
      isGithubAuthenticated,
      currentBranch,
      ownerRepo,
      releaseContext,
      releaseNotesOptions,
      releaseNotesLanguage,
      releaseForm.tagName,
      releaseForm.releaseName,
      releaseForm.targetCommitish,
      setReleaseNotesGenerating,
      setConfirmDialog,
      setReleaseError,
      t,
      setReleaseFormState,
      setGitActionToast,
    ],
  );

  const addReleasePendingAssets = useCallback(async () => {
    if (!appClient.isAvailable()) return;
    const generation = generationRef.current;
    const repoPath = activeRepoRef.current;
    const selected = await appClient.selectFiles();
    if (!isCurrentGeneration(generation, repoPath) || !selected || selected.length === 0) return;
    setReleasePendingAssets((prev) => [...new Set([...prev, ...selected])]);
  }, [isCurrentGeneration]);

  const removeReleasePendingAsset = useCallback((filePath: string) => {
    setReleasePendingAssets((prev) => prev.filter((path) => path !== filePath));
  }, []);

  const openReleaseCreator = useCallback(() => {
    requestWorkingDirectoryNavigation({ kind: 'view', label: t('ui.useReleaseWorkflow.release') }, () => {
      setActiveTab('repo');
      setReleaseSubmitting(false);
      resetReleaseDraft({ clearContext: true, clearSuccess: true });
      setShowReleaseCreator(true);
    });
  }, [resetReleaseDraft, setActiveTab, setReleaseSubmitting, setShowReleaseCreator, t]);

  const closeReleaseCreator = useCallback(() => {
    cancelSubmission();
    setReleasePhase('idle');
    setConfirmDialog(null);
    generationRef.current += 1;
    refreshContextRequestRef.current += 1;
    releaseNotesGeneratingRef.current = false;
    releaseContextLoadingRef.current = false;
    setReleaseContextLoading(false);
    setReleaseNotesGenerating(false);
    setReleaseSubmitting(false);
    setShowReleaseCreator(false);
  }, [cancelSubmission, setConfirmDialog, setReleaseContextLoading, setReleaseNotesGenerating, setReleaseSubmitting, setShowReleaseCreator]);

  useEffect(() => {
    if (!showReleaseCreator) return;
    void refreshReleaseContext();
  }, [showReleaseCreator, refreshReleaseContext]);

  return {
    releasePhase,
    closeReleaseCreator,
    generateReleaseNotesWithAI,
    handleCreateRelease,
    openReleaseCreator,
    refreshReleaseContext,
    resetReleaseDraft,
    setReleaseForm,
    releasePendingAssets,
    addReleasePendingAssets,
    removeReleasePendingAsset,
  };
};
