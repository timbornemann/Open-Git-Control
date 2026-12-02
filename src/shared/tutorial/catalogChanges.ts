import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialStep, TutorialText } from './types';
import { step } from './catalogSteps';

const scene = (id: string, title: TutorialText, text: TutorialText, target = '[data-tutorial="staging"]', extra: Partial<TutorialStep> = {}) =>
  step(id, title, text, 'repo', target, { scenario: 'mixed', continue: true, ...extra });
const readme = (section: string) => `[data-tutorial="${section}-files"] .staging-file-row[aria-label="README.md"]`;
const element = (selector: string) => ({ kind: 'element' as const, selector });

export const TUTORIAL_CHANGES_LESSON: TutorialChapter = {
  id: 'changes',
  section: 'repo',
  title: lessonText('changes', 'changesTitle'),
  description: lessonText('changes', 'changesDescription'),
  question: lessonText('changes', 'changesQuestion'),
  keywords: tutorialKeywords(lessonText('changes', 'changesKeywords')),
  steps: [
    scene('overview', lessonText('changes', 'overviewTitle'), lessonText('changes', 'overviewDescription'), '[data-tutorial="staging"]', { continue: false }),
    scene('unstaged', lessonText('changes', 'unstagedTitle'), lessonText('changes', 'unstagedDescription'), '[data-tutorial="unstaged-files"]'),
    scene('untracked', lessonText('changes', 'untrackedTitle'), lessonText('changes', 'untrackedDescription'), '[data-tutorial="untracked-files"]'),
    scene('index', lessonText('changes', 'indexTitle'), lessonText('changes', 'indexDescription'), '[data-tutorial="staged-files"]'),
    scene('open-diff', lessonText('changes', 'openDiffTitle'), lessonText('changes', 'openDiffDescription'), readme('unstaged'), { action: 'inspect:diff' }),
    scene('diff-viewer', lessonText('changes', 'diffViewerTitle'), lessonText('changes', 'diffViewerDescription'), '.file-viewer', { openView: 'diff' }),
    scene('removed', lessonText('changes', 'removedTitle'), lessonText('changes', 'removedDescription'), '.file-viewer-diff', { openView: 'diff' }),
    scene('added', lessonText('changes', 'addedTitle'), lessonText('changes', 'addedDescription'), '.file-viewer-diff', { openView: 'diff' }),
    scene('split', lessonText('changes', 'splitTitle'), lessonText('changes', 'splitDescription'), '[data-tutorial="diff-split"]', {
      openView: 'diff',
      completion: element('[data-tutorial="diff-split"].active:not(:disabled)'),
    }),
    scene('unified', lessonText('changes', 'unifiedTitle'), lessonText('changes', 'unifiedDescription'), '[data-tutorial="diff-unified"]', {
      openView: 'diff',
      prepare: { click: ['[data-tutorial="diff-split"]:not(:disabled)'] },
      completion: element('[data-tutorial="diff-unified"].active:not(:disabled)'),
    }),
    scene('close-diff', lessonText('changes', 'closeDiffTitle'), lessonText('changes', 'closeDiffDescription'), '.file-viewer', {
      openView: 'diff',
      action: 'diff-closed',
    }),
    scene('stage', lessonText('changes', 'stageTitle'), lessonText('changes', 'stageDescription'), readme('unstaged'), {
      completion: element(readme('staged')),
    }),
    scene('staged', lessonText('changes', 'stagedTitle'), lessonText('changes', 'stagedDescription'), '[data-tutorial="staged-files"]', {
      scenario: 'mixed-staged',
    }),
    scene('unstage', lessonText('changes', 'unstageTitle'), lessonText('changes', 'unstageDescription'), readme('staged'), {
      scenario: 'mixed-staged',
      completion: element(readme('unstaged')),
    }),
    scene('bulk', lessonText('changes', 'bulkTitle'), lessonText('changes', 'bulkDescription')),
    scene('finish', lessonText('changes', 'finishTitle'), lessonText('changes', 'finishDescription')),
  ],
};
