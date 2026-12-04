import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { GithubCatalog } from '../GithubCatalog';

describe('GitHub catalog update dates', () => {
  it.each([
    ['de', 'de-DE'],
    ['en', 'en-US'],
  ] as const)('formats valid dates and keeps incomplete snapshots readable in %s', (language, locale) => {
    const updatedAt = '2026-02-04T12:15:00Z';
    const repos = [updatedAt, '', 'invalid'].map((value, id) => ({
      id,
      name: `repo-${id}`,
      fullName: `owner/repo-${id}`,
      htmlUrl: `https://github.com/owner/repo-${id}`,
      cloneUrl: `https://github.com/owner/repo-${id}.git`,
      description: null,
      private: false,
      updatedAt: value,
    }));
    const html = renderToStaticMarkup(
      <I18nProvider language={language}>
        <GithubCatalog
          repos={repos}
          localRepos={new Map()}
          pinnedIds={new Set()}
          online={false}
          loading={false}
          onOpen={vi.fn()}
          onOpenLocalTab={vi.fn()}
          onTogglePin={vi.fn()}
          onClone={vi.fn()}
          onCreate={vi.fn()}
        />
      </I18nProvider>,
    );
    const labels = Array.from(html.matchAll(/class="github-repo-card__updated">([^<]+)</g), (match) => match[1]);
    expect(labels).toEqual([new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(updatedAt)), '—', '—']);
  });
});
