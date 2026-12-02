import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialStep, TutorialText } from './types';
import { step } from './catalogSteps';
import { COMMIT_DESCRIPTION, COMMIT_MESSAGE, commitSetup } from './lessonExamples';

const commitStep = (id: string, title: TutorialText, text: TutorialText, target: string, stage = 0, extra: Partial<TutorialStep> = {}) =>
  step(id, title, text, 'repo', target, { scenario: 'staged', continue: true, prepare: { commit: commitSetup(stage) }, ...extra });
const field = (name: string) => `[data-tutorial="commit-${name}"]`;
const value = (name: string, expected: TutorialText) => ({ kind: 'value' as const, selector: field(name), value: expected });

export const TUTORIAL_COMMIT_LESSON: TutorialChapter = {
  id: 'commit',
  section: 'repo',
  title: lessonText('commit', 'commitTitle'),
  description: lessonText('commit', 'commitDescription'),
  question: lessonText('commit', 'commitQuestion'),
  keywords: tutorialKeywords(lessonText('commit', 'commitKeywords')),
  steps: [
    commitStep('overview', lessonText('commit', 'overviewTitle'), lessonText('commit', 'overviewDescription'), '.staging-commit-area', 0, { continue: false }),
    commitStep('type-explained', lessonText('commit', 'typeExplainedTitle'), lessonText('commit', 'typeExplainedDescription'), field('type')),
    commitStep('type', lessonText('commit', 'typeTitle'), lessonText('commit', 'typeDescription'), field('type'), 0, {
      completion: value('type', ['docs', 'docs']),
    }),
    commitStep('prefix-explained', lessonText('commit', 'prefixExplainedTitle'), lessonText('commit', 'prefixExplainedDescription'), field('prefix'), 1),
    commitStep('prefix', lessonText('commit', 'prefixTitle'), lessonText('commit', 'prefixDescription'), field('prefix'), 1, {
      completion: value('prefix', ['lernen', 'lernen']),
    }),
    commitStep('message-explained', lessonText('commit', 'messageExplainedTitle'), lessonText('commit', 'messageExplainedDescription'), field('message'), 2),
    commitStep(
      'message',
      lessonText('commit', 'messageTitle'),
      lessonText('commit', 'messageDescription', { commitMessage: COMMIT_MESSAGE }),
      field('message'),
      2,
      { completion: value('message', COMMIT_MESSAGE) },
    ),
    commitStep(
      'description-explained',
      lessonText('commit', 'descriptionExplainedTitle'),
      lessonText('commit', 'descriptionExplainedDescription'),
      field('description'),
      3,
    ),
    commitStep(
      'description',
      lessonText('commit', 'descriptionTitle'),
      lessonText('commit', 'descriptionDescription', { commitDescription: COMMIT_DESCRIPTION }),
      field('description'),
      3,
      { completion: value('description', COMMIT_DESCRIPTION) },
    ),
    commitStep('preview', lessonText('commit', 'previewTitle'), lessonText('commit', 'previewDescription'), '.staging-commit-preview', 4),
    commitStep(
      'signoff-explained',
      lessonText('commit', 'signoffExplainedTitle'),
      lessonText('commit', 'signoffExplainedDescription'),
      '[data-tutorial="commit-signoff"]',
      4,
    ),
    commitStep('signoff', lessonText('commit', 'signoffTitle'), lessonText('commit', 'signoffDescription'), '[data-tutorial="commit-signoff"]', 4, {
      completion: { kind: 'value', selector: '[data-tutorial="commit-signoff"] input', value: ['true', 'true'] },
    }),
    commitStep(
      'amend-explained',
      lessonText('commit', 'amendExplainedTitle'),
      lessonText('commit', 'amendExplainedDescription'),
      '[data-tutorial="commit-amend"]',
      5,
    ),
    commitStep(
      'commit',
      lessonText('commit', 'commitTitleNowCreateTheLocalCommit'),
      lessonText('commit', 'commitDescriptionCheckReadmeMdInTheIndexThe'),
      '.staging-commit-btn',
      5,
      { action: 'committed' },
    ),
    commitStep('result', lessonText('commit', 'resultTitle'), lessonText('commit', 'resultDescription'), '[data-tutorial="graph"]', 5, {
      scenario: 'committed',
    }),
  ],
};
