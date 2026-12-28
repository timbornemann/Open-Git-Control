import React, { useMemo } from 'react';
import { useI18n } from '@/i18n';
import type { UpdateReleaseDto, UpdaterStatusDto } from '@/types/appDtos';
import './releaseNotesContent.css';

export const releaseNotesForUpdate = (status: UpdaterStatusDto | null): UpdateReleaseDto[] | string | null =>
  status?.releaseHistory?.length ? status.releaseHistory : (status?.releaseNotes ?? null);

type ParsedReleaseNotes = { type: 'html'; html: string } | { type: 'text'; text: string };

const ALLOWED_TAGS = new Set(['a', 'blockquote', 'br', 'code', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p', 'pre', 'strong', 'ul']);

const BLOCKED_TAGS = new Set(['button', 'embed', 'form', 'iframe', 'img', 'input', 'link', 'meta', 'object', 'script', 'style', 'svg', 'template']);

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const SANITIZE_BASE_URL = 'https://github.com';

function isLikelyHtml(input: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(input);
}

function sanitizeAnchor(element: HTMLElement): void {
  const href = element.getAttribute('href');
  for (const { name } of Array.from(element.attributes)) {
    if (name !== 'href' && name !== 'title') {
      element.removeAttribute(name);
    }
  }

  if (!href) {
    element.removeAttribute('href');
    return;
  }

  const trimmedHref = href.trim();
  if (!trimmedHref) {
    element.removeAttribute('href');
    return;
  }

  try {
    const parsed = new URL(trimmedHref, SANITIZE_BASE_URL);
    if (!SAFE_LINK_PROTOCOLS.has(parsed.protocol)) {
      element.removeAttribute('href');
      return;
    }
    element.setAttribute('href', parsed.toString());
    element.setAttribute('target', '_blank');
    element.setAttribute('rel', 'noopener noreferrer');
  } catch {
    element.removeAttribute('href');
  }
}

function sanitizeNode(node: Node): void {
  if (node.nodeType === Node.COMMENT_NODE) {
    node.parentNode?.removeChild(node);
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return;
  }

  const element = node as HTMLElement;
  const tagName = element.tagName.toLowerCase();

  if (BLOCKED_TAGS.has(tagName)) {
    element.remove();
    return;
  }

  if (!ALLOWED_TAGS.has(tagName)) {
    const parent = element.parentNode;
    if (!parent) return;

    while (element.firstChild) {
      const child = element.firstChild;
      parent.insertBefore(child, element);
      sanitizeNode(child);
    }
    parent.removeChild(element);
    return;
  }

  if (tagName === 'a') {
    sanitizeAnchor(element);
  } else {
    for (const { name } of Array.from(element.attributes)) {
      element.removeAttribute(name);
    }
  }

  for (const child of Array.from(element.childNodes)) {
    sanitizeNode(child);
  }
  if (tagName === 'a' && !element.textContent.trim()) element.remove();
}

function sanitizeReleaseNotesHtml(input: string, versionTitle?: string): string {
  if (typeof DOMParser === 'undefined') return '';

  const document = new DOMParser().parseFromString(input, 'text/html');
  for (const child of Array.from(document.body.childNodes)) {
    sanitizeNode(child);
  }
  const first = Array.from(document.body.childNodes).find((child) => child.textContent?.trim());
  if (versionTitle && first instanceof HTMLElement && first.matches('h1,h2,h3,h4,h5,h6') && first.textContent.trim().toLowerCase() === versionTitle) {
    first.remove();
  }
  return document.body.textContent.trim() ? document.body.innerHTML.trim() : '';
}

function parseReleaseNotes(input: string, version?: string): ParsedReleaseNotes {
  const versionTitle = version && `release v${version}`.toLowerCase();
  let trimmed = input.trim();
  // Some releases supply their own version heading. Keep any title containing extra context.
  const heading = trimmed.match(/^#{1,6}[ \t]+([^\r\n]+)/);
  if (versionTitle && heading?.[1].trim().toLowerCase() === versionTitle) trimmed = trimmed.slice(heading[0].length).trimStart();
  if (!trimmed) {
    return { type: 'text', text: '' };
  }

  if (!isLikelyHtml(trimmed)) {
    return { type: 'text', text: trimmed };
  }

  const sanitizedHtml = sanitizeReleaseNotesHtml(trimmed, versionTitle);
  if (!sanitizedHtml) {
    return { type: 'text', text: version ? '' : trimmed };
  }

  return { type: 'html', html: sanitizedHtml };
}

const ReleaseNoteBody = React.memo(function ReleaseNoteBody({ notes, version, className }: { notes: string | null; version?: string; className?: string }) {
  const { t } = useI18n();
  const parsed = useMemo(() => parseReleaseNotes(notes ?? '', version), [notes, version]);

  if (parsed.type === 'html') {
    return <div className={className} dangerouslySetInnerHTML={{ __html: parsed.html }} />;
  }

  return <div className={`${className || ''} release-notes-plain`.trim()}>{parsed.text || t('updates.noReleaseNotes')}</div>;
});

export function ReleaseNotesContent({ releaseNotes, className }: { releaseNotes: string | UpdateReleaseDto[]; className?: string }) {
  const { t } = useI18n();
  if (typeof releaseNotes === 'string') return <ReleaseNoteBody className={className} notes={releaseNotes} />;
  return (
    <div className={className}>
      {releaseNotes.map(({ version, notes }) => (
        <details
          key={version}
          className="update-release-section"
          open
          onToggle={({ currentTarget }) => {
            // Collapsing a pinned heading should leave the next release visible from its beginning.
            if (!currentTarget.open) currentTarget.scrollIntoView?.({ block: 'nearest' });
          }}
        >
          <summary>
            <h5>{t('updates.releaseVersion', { version })}</h5>
          </summary>
          <ReleaseNoteBody version={version} notes={notes} />
        </details>
      ))}
    </div>
  );
}
