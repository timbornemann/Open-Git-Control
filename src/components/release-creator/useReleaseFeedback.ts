import { useEffect, useRef } from 'react';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import type { HostingRelease } from '@/types/hostingDtos';

type Feedback = {
  targetLoading: boolean;
  missingTarget: boolean;
  targetError: string | null;
  contextLoading: boolean;
  contextError: string;
  contextWarning?: string;
  fallbackUsed: boolean;
  notesMessage: string;
  notesError: boolean;
  publicationError: string;
  created: HostingRelease | null;
};

/** Loading is not a missing configuration; feedback uses the app's single viewport. */
export function useReleaseFeedback(feedback: Feedback) {
  const toast = useAppToast();
  const { t } = useI18n();
  const previous = useRef(new Map<string, string>());
  const createdId = useRef(feedback.created?.id);
  useEffect(() => {
    const messages: [string, string, boolean][] = [
      ['target', feedback.targetLoading ? '' : feedback.targetError || '', true],
      [
        'missing',
        feedback.missingTarget && !feedback.targetLoading && !feedback.targetError ? t('ui.useReleaseFeedback.hostingTargetMissingConnectAnAccountAnd') : '',
        true,
      ],
      ['context', feedback.contextError, true],
      ['context-warning', feedback.contextLoading ? '' : feedback.contextWarning || '', false],
      ['baseline', feedback.fallbackUsed && !feedback.contextLoading ? t('ui.useReleaseFeedback.theReleaseBaselineOrCompleteHistoryIs') : '', false],
      ['notes', feedback.notesMessage, feedback.notesError],
      ['publication', feedback.publicationError, true],
    ];
    for (const [kind, message, isError] of messages) {
      if (message && previous.current.get(kind) !== message) toast(message, isError);
      previous.current.set(kind, message);
    }
    if (feedback.created && feedback.created.id !== createdId.current) {
      const release = feedback.created;
      const tag =
        release.localTag && ['created', 'existing'].includes(release.localTag.status)
          ? t('ui.useReleaseFeedback.localTagNameIsAvailable', { name: release.localTag.name })
          : '';
      toast(
        release.draft
          ? t('ui.useReleaseFeedback.releaseDraftSavedNameTagANew', { name: release.name, tag })
          : t('ui.useReleaseFeedback.releasePublishedNameTagANewDraft', { name: release.name, tag }),
        false,
      );
    }
    createdId.current = feedback.created?.id;
  }, [feedback, toast, t]);
}
