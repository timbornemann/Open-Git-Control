import { useMemo } from 'react';
import { useI18n } from '@/i18n';
import { MarkdownPreviewPane } from '@/components/diff-viewer/MarkdownPreviewPane';
import { useMarkdownPreviewNavigation } from '@/components/ui/markdownPreviewNavigation';
import { applyMarkdownPreviewImageDataUrls, renderMarkdownToSanitizedHtml } from '@/utils/markdownPreview';
import '@/styles/markdown-preview.css';

export function HostingReleaseNotes({ body }: { body?: string }) {
  const { t, language } = useI18n();
  const handleMarkdownPreviewClick = useMarkdownPreviewNavigation();
  const html = useMemo(() => applyMarkdownPreviewImageDataUrls(renderMarkdownToSanitizedHtml(body || ''), {}, true, language), [body, language]);
  return (
    <div className="hosting-release-notes">
      <MarkdownPreviewPane
        markdownPreview={{ loading: false, error: null, html }}
        onPreviewClick={handleMarkdownPreviewClick}
        emptyMessage={t('ui.hostingReleaseNotes.noReleaseNotesAreAvailableForThis')}
      />
    </div>
  );
}
