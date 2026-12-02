import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { repoStep as s, repoControl as c, repoRow, recipe, lessonValue as value, lessonElement as element } from './repositoryLessonHelpers';
const search = c('search');
const filtered = recipe({}, [], [{ selector: search, value: ['Lernprojekt', 'Lernprojekt'] }]);
export const REPOSITORY_CATALOG_LESSON: TutorialChapter = {
  id: 'repositories',
  section: 'localRepos',
  title: lessonText('repositoryCatalog', 'repositoriesTitle'),
  description: lessonText('repositoryCatalog', 'repositoriesDescription'),
  question: lessonText('repositoryCatalog', 'repositoriesQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryCatalog', 'repositoriesKeywords')),
  steps: [
    s('overview', lessonText('repositoryCatalog', 'overviewTitle'), lessonText('repositoryCatalog', 'overviewDescription'), undefined, { continue: false }),
    s('search-explained', lessonText('repositoryCatalog', 'searchExplainedTitle'), lessonText('repositoryCatalog', 'searchExplainedDescription'), search),
    s('search', lessonText('repositoryCatalog', 'searchTitle'), lessonText('repositoryCatalog', 'searchDescription'), search, {
      completion: value(search, ['Lernprojekt', 'Lernprojekt']),
    }),
    s('result', lessonText('repositoryCatalog', 'resultTitle'), lessonText('repositoryCatalog', 'resultDescription'), repoRow(), { prepare: filtered }),
    s('clear-search', lessonText('repositoryCatalog', 'clearSearchTitle'), lessonText('repositoryCatalog', 'clearSearchDescription'), search, {
      prepare: filtered,
      completion: value(search, ['', '']),
    }),
    s(
      'pin-explained',
      lessonText('repositoryCatalog', 'pinExplainedTitle'),
      lessonText('repositoryCatalog', 'pinExplainedDescription'),
      `${repoRow()} ${c('pin')}`,
    ),
    s('pin', lessonText('repositoryCatalog', 'pinTitle'), lessonText('repositoryCatalog', 'pinDescription'), `${repoRow()} ${c('pin')}`, {
      completion: element(`${repoRow()} ${c('pin')}[aria-pressed="true"]`),
    }),
    s('pinned-only', lessonText('repositoryCatalog', 'pinnedOnlyTitle'), lessonText('repositoryCatalog', 'pinnedOnlyDescription'), c('pinned-filter'), {
      prepare: recipe({ pinned: true }),
      completion: element(`${c('pinned-filter')}[aria-pressed="true"]`),
    }),
    s(
      'pinned-result',
      lessonText('repositoryCatalog', 'pinnedResultTitle'),
      lessonText('repositoryCatalog', 'pinnedResultDescription'),
      '.local-repositories-view__toolbar',
      { prepare: recipe({ pinned: true }, [`${c('pinned-filter')}[aria-pressed="false"]`]) },
    ),
    s('all-again', lessonText('repositoryCatalog', 'allAgainTitle'), lessonText('repositoryCatalog', 'allAgainDescription'), c('pinned-filter'), {
      prepare: recipe({ pinned: true }, [`${c('pinned-filter')}[aria-pressed="false"]`]),
      completion: element(`${c('pinned-filter')}[aria-pressed="false"]`),
    }),
    s('sort', lessonText('repositoryCatalog', 'sortTitle'), lessonText('repositoryCatalog', 'sortDescription'), c('sort'), {
      prepare: recipe({ pinned: true }),
      completion: value(c('sort'), ['nameDesc', 'nameDesc']),
    }),
    s(
      'switch',
      lessonText('repositoryCatalog', 'switchTitle'),
      lessonText('repositoryCatalog', 'switchDescription'),
      `${repoRow('Notizbuch')} .local-repositories-view__row-main`,
      { prepare: recipe({ pinned: true }), action: 'repo-second-selected' },
    ),
    s(
      'switched',
      lessonText('repositoryCatalog', 'switchedTitle'),
      lessonText('repositoryCatalog', 'switchedDescription'),
      '[data-tutorial="nav-localRepos"]',
      { area: 'repo', prepare: recipe({ active: 'second' }), action: 'navigate:localRepos' },
    ),
    s('finish', lessonText('repositoryCatalog', 'finishTitle'), lessonText('repositoryCatalog', 'finishDescription')),
  ],
};
