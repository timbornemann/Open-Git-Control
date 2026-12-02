import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { Button } from '@/components/ui/Button';
import { useMarkdownPreviewNavigation } from '@/components/ui/markdownPreviewNavigation';
import { useI18n } from '@/i18n';
import { appClient } from '@/services/appClient';
import type { UserNoteSummaryDto } from '@/shared/userNotes';
import { renderMarkdownToSanitizedHtml } from '@/utils/markdownPreview';
import '@/styles/markdown-preview.css';
import './userNotes.css';

type Props = { open: boolean; pages: UserNoteSummaryDto[]; initialId?: string; onClose: () => void };

export function UserNotesDialog({ open, pages, initialId, onClose }: Props) {
  const { t, locale } = useI18n();
  const handleMarkdownPreviewClick = useMarkdownPreviewNavigation();
  const [index, setIndex] = useState(0);
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const article = useRef<HTMLElement>(null);
  const page = pages[Math.min(index, Math.max(0, pages.length - 1))];
  const pageId = page?.id;
  const pageRevision = page?.revision;
  useEffect(() => {
    if (open)
      setIndex(
        Math.max(
          0,
          pages.findIndex((note) => note.id === initialId),
        ),
      );
  }, [open, initialId, pages]);
  useEffect(() => {
    if (!open || !pageId || !pageRevision) return;
    let active = true;
    setLoading(true);
    setHtml('');
    setError('');
    void appClient
      .getUserNote({ id: pageId, revision: pageRevision })
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.error);
        setHtml(renderMarkdownToSanitizedHtml(result.data.markdown, { dataUrls: result.data.images, missingLabel: t('ui.userNotesDialog.imageUnavailable') }));
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : t('ui.userNotesDialog.couldNotLoadThisNotice'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, pageId, pageRevision, t]);
  useEffect(() => {
    article.current?.closest('.dialog-content')?.scrollTo?.({ top: 0 });
  }, [html]);

  const acknowledge = async () => {
    if (working) return;
    setWorking(true);
    setError('');
    try {
      const result = await appClient.acknowledgeUserNotes(pages.map(({ id, revision }) => ({ id, revision })));
      if (!result.success) throw new Error(result.error);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t('ui.userNotesDialog.couldNotSaveTheAcknowledgement'));
    } finally {
      setWorking(false);
    }
  };

  const hasUnread = pages.some((note) => !note.acknowledged);
  return (
    <DialogFrame
      open={open}
      title={page ? t('ui.userNotesDialog.userNoticesTitle', { title: page.title }) : t('ui.userNotesDialog.userNotices')}
      onClose={() => {
        if (!working) onClose();
      }}
      closeOnBackdrop={false}
      onConfirm={hasUnread ? () => void acknowledge() : undefined}
      confirmDisabled={working}
      confirmLabel={working ? t('ui.userNotesDialog.saving') : t('ui.userNotesDialog.acknowledgeAll')}
      cancelLabel={hasUnread ? t('ui.userNotesDialog.later') : t('ui.common.close')}
    >
      <div className="user-notes-reader">
        <nav className="user-notes-pagination" aria-label={t('ui.userNotesDialog.noticePages')}>
          <Button variant="secondary" icon={<ChevronLeft size={16} />} disabled={index === 0} onClick={() => setIndex((current) => current - 1)}>
            {t('ui.userNotesDialog.previous')}
          </Button>
          <span aria-live="polite">
            {Math.min(index + 1, pages.length).toLocaleString(locale)} / {pages.length.toLocaleString(locale)}
          </span>
          <Button variant="secondary" icon={<ChevronRight size={16} />} disabled={index >= pages.length - 1} onClick={() => setIndex((current) => current + 1)}>
            {t('ui.common.next')}
          </Button>
        </nav>
        {loading && <p role="status">{t('ui.userNotesDialog.loadingNotice')}</p>}
        {error && (
          <p className="user-notes-error" role="alert">
            {error}
          </p>
        )}
        {!loading && html && (
          <article
            ref={article}
            className="markdown-preview-content user-notes-content"
            onClick={handleMarkdownPreviewClick}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
    </DialogFrame>
  );
}
