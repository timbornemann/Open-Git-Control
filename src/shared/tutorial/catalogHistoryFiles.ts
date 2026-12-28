import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  commitInspectorClosed,
  historyStep as s,
  historyRecipeFromTree as seed,
  historyTreeRecipe as tree,
  historyEntry as entry,
  historyList as list,
  commitPanel as panel,
  commitFile as file,
  historyViewer as viewer,
  fileTab as tab,
  fileRow as row,
  c,
  element,
} from './historyLessonHelpers';
export const TUTORIAL_HISTORY_FILES: TutorialChapter = {
  id: 'history-files',
  section: 'repo',
  title: lessonText('historyFiles', 'historyFilesTitle'),
  description: lessonText('historyFiles', 'historyFilesDescription'),
  question: lessonText('historyFiles', 'historyFilesQuestion'),
  keywords: tutorialKeywords(lessonText('historyFiles', 'historyFilesKeywords')),
  steps: [
    s('overview', lessonText('historyFiles', 'overviewTitle'), lessonText('historyFiles', 'overviewDescription'), c('open-files'), {
      continue: false,
      prepare: seed(),
    }),
    s('open-tree', lessonText('historyFiles', 'openTreeTitle'), lessonText('historyFiles', 'openTreeDescription'), c('open-files'), {
      prepare: seed(),
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('open-readme', lessonText('historyFiles', 'openReadmeTitle'), lessonText('historyFiles', 'openReadmeDescription'), row(), {
      prepare: tree(),
      completion: element(viewer()),
    }),
    s('history', lessonText('historyFiles', 'historyTitle'), lessonText('historyFiles', 'historyDescription'), tab('history'), {
      prepare: seed({ file: 'README.md', tab: 'text' }),
      completion: element(entry(1)),
    }),
    s('entries', lessonText('historyFiles', 'entriesTitle'), lessonText('historyFiles', 'entriesDescription'), `${viewer()} .file-history-panel`, {
      prepare: seed({ file: 'README.md', tab: 'history' }),
    }),
    s('entry-hash', lessonText('historyFiles', 'entryHashTitle'), lessonText('historyFiles', 'entryHashDescription'), `${entry(4)} .file-history-entry__hash`, {
      prepare: seed({ file: 'README.md', tab: 'history' }),
    }),
    s(
      'entry-subject',
      lessonText('historyFiles', 'entrySubjectTitle'),
      lessonText('historyFiles', 'entrySubjectDescription'),
      `${entry(4)} .file-history-entry__subject`,
      { prepare: seed({ file: 'README.md', tab: 'history' }) },
    ),
    s(
      'entry-author',
      lessonText('historyFiles', 'entryAuthorTitle'),
      lessonText('historyFiles', 'entryAuthorDescription'),
      `${entry(2)} .file-history-entry__author`,
      { prepare: seed({ file: 'README.md', tab: 'history' }) },
    ),
    s('entry-date', lessonText('historyFiles', 'entryDateTitle'), lessonText('historyFiles', 'entryDateDescription'), `${entry(1)} .file-history-entry__date`, {
      prepare: seed({ file: 'README.md', tab: 'history' }),
    }),
    s('oldest', lessonText('historyFiles', 'oldestTitle'), lessonText('historyFiles', 'oldestDescription'), entry(1), {
      prepare: seed({ file: 'README.md', tab: 'history' }),
      completion: element(`${panel(1)} ${file()}`),
    }),
    s('open-old', lessonText('historyFiles', 'openOldTitle'), lessonText('historyFiles', 'openOldDescription'), `${panel(1)} ${file()}`, {
      prepare: seed({ commit: 1 }),
      completion: element(viewer(1)),
    }),
    s('old-text', lessonText('historyFiles', 'oldTextTitle'), lessonText('historyFiles', 'oldTextDescription'), tab('text'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'diff' }),
      completion: element(`${viewer(1)}[data-tab="text"] .cm-content[contenteditable="false"]`),
    }),
    s('old-source', lessonText('historyFiles', 'oldSourceTitle'), lessonText('historyFiles', 'oldSourceDescription'), c('file-source'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'text' }),
    }),
    s('past-history', lessonText('historyFiles', 'pastHistoryTitle'), lessonText('historyFiles', 'pastHistoryDescription'), tab('history'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'text' }),
      completion: element(list(1)),
    }),
    s(
      'history-scope',
      lessonText('historyFiles', 'historyScopeTitle'),
      lessonText('historyFiles', 'historyScopeDescription'),
      `${viewer(1)} .file-history-panel`,
      { prepare: seed({ commit: 1, file: 'README.md', tab: 'history' }) },
    ),
    s(
      'future-history',
      lessonText('historyFiles', 'futureHistoryTitle'),
      lessonText('historyFiles', 'futureHistoryDescription'),
      `${panel(1)} .file-history-panel`,
      { prepare: seed({ commit: 1, file: 'README.md', tab: 'history', sideTab: 'history' }) },
    ),
    s('next-version', lessonText('historyFiles', 'nextVersionTitle'), lessonText('historyFiles', 'nextVersionDescription'), entry(2, panel(1)), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'history', sideTab: 'history' }),
      completion: element(`${viewer(2)}[data-tab="diff"]`),
    }),
    s('second-text', lessonText('historyFiles', 'secondTextTitle'), lessonText('historyFiles', 'secondTextDescription'), tab('text'), {
      prepare: seed({ commit: 2, file: 'README.md', tab: 'diff' }),
      completion: element(`${viewer(2)}[data-tab="text"] .cm-content`),
    }),
    s('close-old', lessonText('historyFiles', 'closeOldTitle'), lessonText('historyFiles', 'closeOldDescription'), c('close-inspector'), {
      prepare: seed({ commit: 2, file: 'README.md', tab: 'text' }),
      completion: commitInspectorClosed,
    }),
    s('code-folder', lessonText('historyFiles', 'codeFolderTitle'), lessonText('historyFiles', 'codeFolderDescription'), row('src'), {
      prepare: tree(),
      completion: element(row('src/app.ts')),
    }),
    s('code-file', lessonText('historyFiles', 'codeFileTitle'), lessonText('historyFiles', 'codeFileDescription'), row('src/app.ts'), {
      prepare: tree('src'),
      completion: element(viewer('unstaged', 'src/app.ts')),
    }),
    s('code-history', lessonText('historyFiles', 'codeHistoryTitle'), lessonText('historyFiles', 'codeHistoryDescription'), tab('history'), {
      prepare: seed({ file: 'src/app.ts', tab: 'text' }),
      completion: element(list(4, 2)),
    }),
    s(
      'omitted',
      lessonText('historyFiles', 'omittedTitle'),
      lessonText('historyFiles', 'omittedDescription'),
      `${viewer('unstaged', 'src/app.ts')} .file-history-panel`,
      { prepare: seed({ file: 'src/app.ts', tab: 'history' }) },
    ),
    s('close-code', lessonText('historyFiles', 'closeCodeTitle'), lessonText('historyFiles', 'closeCodeDescription'), c('close-file'), {
      prepare: seed({ file: 'src/app.ts', tab: 'history' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('license', lessonText('historyFiles', 'licenseTitle'), lessonText('historyFiles', 'licenseDescription'), row('LICENSE'), {
      prepare: tree(),
      completion: element(viewer('unstaged', 'LICENSE')),
    }),
    s('license-history', lessonText('historyFiles', 'licenseHistoryTitle'), lessonText('historyFiles', 'licenseHistoryDescription'), tab('history'), {
      prepare: seed({ file: 'LICENSE', tab: 'text' }),
      completion: element(list(1)),
    }),
    s('close-license', lessonText('historyFiles', 'closeLicenseTitle'), lessonText('historyFiles', 'closeLicenseDescription'), c('close-file'), {
      prepare: seed({ file: 'LICENSE', tab: 'history' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('finish', lessonText('historyFiles', 'finishTitle'), lessonText('historyFiles', 'finishDescription'), '[data-tutorial="graph"]', { prepare: seed() }),
  ],
};
