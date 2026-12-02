import { useId, useMemo, useState } from 'react';
import { Eye, FileText } from 'lucide-react';
import { useI18n } from '@/i18n';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useMarkdownPreviewNavigation } from '@/components/ui/markdownPreviewNavigation';
import { MarkdownPreviewPane } from '@/components/diff-viewer/MarkdownPreviewPane';
import { applyMarkdownPreviewImageDataUrls, renderMarkdownToSanitizedHtml } from '@/utils/markdownPreview';
import '@/styles/markdown-preview.css';
import './releaseNotesEditor.css';

type Props = {
  body: string;
  disabled: boolean;
  onChange: (body: string) => void;
};

export function ReleaseNotesEditor({ body, disabled, onChange }: Props) {
  const { t, language } = useI18n();
  const handleMarkdownPreviewClick = useMarkdownPreviewNavigation();
  const editorId = useId();
  const [preview, setPreview] = useState(false);
  const html = useMemo(
    () => (preview ? applyMarkdownPreviewImageDataUrls(renderMarkdownToSanitizedHtml(body), {}, true, language) : ''),
    [body, preview, language],
  );
  const label = t('generated.components.releasecreator.release_notes_markdown_3ec01efd');

  return (
    <div className="release-notes-editor">
      <div className="release-notes-editor-toolbar">
        <label className="release-field-label" htmlFor={editorId}>
          {label}
        </label>
        <SegmentedControl<'edit' | 'preview'>
          className="release-notes-view-switch"
          ariaLabel={t('ui.releaseNotesEditor.notesView')}
          size="xs"
          value={preview ? 'preview' : 'edit'}
          onChange={(view) => setPreview(view === 'preview')}
          options={[
            {
              value: 'edit',
              label: (
                <>
                  <FileText size={13} aria-hidden="true" />
                  {t('ui.releaseNotesEditor.edit')}
                </>
              ),
            },
            {
              value: 'preview',
              label: (
                <>
                  <Eye size={13} aria-hidden="true" />
                  {t('ui.releaseNotesEditor.preview')}
                </>
              ),
            },
          ]}
        />
      </div>

      {preview ? (
        <div className="release-notes-preview" role="region" aria-label={t('ui.releaseNotesEditor.releaseNotesPreview')} tabIndex={0}>
          <MarkdownPreviewPane
            markdownPreview={{ loading: false, error: null, html }}
            onPreviewClick={handleMarkdownPreviewClick}
            emptyMessage={t('ui.releaseNotesEditor.noReleaseNotesYetSwitchToEdit')}
          />
        </div>
      ) : (
        <textarea
          id={editorId}
          className="release-textarea release-textarea--editor"
          value={body}
          onChange={(event) => onChange(event.target.value)}
          rows={20}
          disabled={disabled}
          placeholder={t('generated.components.releasecreator.added_changed_fixed_4361f5e9')}
        />
      )}
    </div>
  );
}
