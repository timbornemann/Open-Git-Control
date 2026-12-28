import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { amendStep as s, amendRecipe as recipe } from './amendLessonHelpers';
import {
  AMEND_ORIGINAL_MESSAGE,
  AMEND_ORIGINAL_DESCRIPTION,
  AMEND_CONTENT,
  AMEND_FILE_MESSAGE,
  AMEND_FILE_DESCRIPTION,
  AMEND_MESSAGE_ONLY,
  AMEND_DESCRIPTION_ONLY,
} from './amendLessonExamples';
import { mergeHead, mergeField as field, element, value } from './mergeLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
function amendLesson(files: boolean): TutorialChapter {
  const seed = (stage: Parameters<typeof recipe>[0] = 'start', form = 0) => recipe(stage, files, form);
  const message = files ? AMEND_FILE_MESSAGE : AMEND_MESSAGE_ONLY,
    description = files ? AMEND_FILE_DESCRIPTION : AMEND_DESCRIPTION_ONLY;
  const title: TutorialText = lessonText('amend', 'title', { type: files ? 'fix' : 'feat', message });
  return {
    id: files ? 'amend-files' : 'amend-message',
    section: 'repo',
    title: files ? lessonText('amend', 'titleAmendIncludeAstagedCorrectionInThe') : lessonText('amend', 'titleAmendCorrectOnlyTheLastLocalCommit'),
    description: lessonText('amend', 'description'),
    question: files ? lessonText('amend', 'question') : lessonText('amend', 'questionHowDoIchangeOnlyTheLast'),
    keywords: tutorialKeywords(lessonText('amend', 'keywords')),
    steps: [
      s(
        'overview',
        lessonText('amend', 'overviewTitle'),
        files ? lessonText('amend', 'overviewDescription') : lessonText('amend', 'overviewDescriptionTheWorkingTreeIsCleanWeWill'),
        '[data-tutorial="graph"]',
        { continue: false, prepare: seed() },
      ),
      s('head', lessonText('amend', 'headTitle'), lessonText('amend', 'headDescription'), mergeHead(4), { prepare: seed() }),
      s('remote', lessonText('amend', 'remoteTitle'), lessonText('amend', 'remoteDescription'), graphRow(3) + ' .commit-refs', { prepare: seed() }),
      ...(files
        ? [
            s('index', lessonText('amend', 'indexTitle'), lessonText('amend', 'indexDescription'), '[data-tutorial="staged-files"]', { prepare: seed() }),
            s('open-diff', lessonText('amend', 'openDiffTitle'), lessonText('amend', 'openDiffDescription'), stagingRow('staged', 'README.md'), {
              prepare: seed(),
              completion: element(historyViewer('staged')),
            }),
            s('staged-diff', lessonText('amend', 'stagedDiffTitle'), lessonText('amend', 'stagedDiffDescription'), historyViewer('staged'), {
              prepare: seed('diff'),
            }),
            s('close-staged', lessonText('amend', 'closeStagedTitle'), lessonText('amend', 'closeStagedDescription'), fileControl('close-file'), {
              prepare: seed('diff'),
              completion: { kind: 'absent' as const, selector: historyViewer('staged') },
            }),
          ]
        : [s('clean', lessonText('amend', 'cleanTitle'), lessonText('amend', 'cleanDescription'), '[data-tutorial="staging"]', { prepare: seed() })]),
      s('toggle', lessonText('amend', 'toggleTitle'), lessonText('amend', 'toggleDescription'), field('amend'), {
        prepare: seed(),
        completion: {
          kind: 'all',
          conditions: [
            value(field('amend') + ' input', 'true'),
            { kind: 'value', selector: field('message'), value: AMEND_ORIGINAL_MESSAGE },
            { kind: 'value', selector: field('description'), value: AMEND_ORIGINAL_DESCRIPTION },
          ],
        },
      }),
      s('prefill', lessonText('amend', 'prefillTitle'), lessonText('amend', 'prefillDescription'), '.staging-commit-fields', { prepare: seed('amend') }),
      s(
        'type',
        files ? lessonText('amend', 'typeTitle') : lessonText('amend', 'typeTitleTheExistingFeatTypeIsRetained'),
        files ? lessonText('amend', 'typeDescription') : lessonText('amend', 'typeDescriptionFeatWasRecognizedFromTheOldTitle'),
        field('type'),
        { prepare: seed('amend'), ...(files ? { completion: value(field('type'), 'fix') } : {}) },
      ),
      s('scope', lessonText('amend', 'scopeTitle'), lessonText('amend', 'scopeDescription'), field('prefix'), {
        prepare: seed('amend', 1),
        completion: value(field('prefix'), 'lernen'),
      }),
      s(
        'message',
        lessonText('amend', 'messageTitle'),
        files ? lessonText('amend', 'messageDescription') : lessonText('amend', 'messageDescriptionEnterAddTheGreetingToTheHome'),
        field('message'),
        { prepare: seed('amend', 2), completion: { kind: 'value', selector: field('message'), value: message } },
      ),
      s(
        'description',
        lessonText('amend', 'descriptionTitle'),
        files ? lessonText('amend', 'descriptionDescription') : lessonText('amend', 'descriptionDescriptionEnterTheMessageDescribesTheExistingFile'),
        field('description'),
        { prepare: seed('amend', 3), completion: { kind: 'value', selector: field('description'), value: description } },
      ),
      s('preview', lessonText('amend', 'previewTitle'), lessonText('amend', 'previewDescription'), '.staging-commit-preview', { prepare: seed('amend', 4) }),
      s(
        'review-amend',
        lessonText('amend', 'reviewAmendTitle'),
        files ? lessonText('amend', 'reviewAmendDescription') : lessonText('amend', 'reviewAmendDescriptionWithoutAmendThereAreNoNewlyStaged'),
        field('amend'),
        { prepare: seed('amend', 4) },
      ),
      s('commit', lessonText('amend', 'commitTitle'), lessonText('amend', 'commitDescription'), '.staging-commit-btn', {
        prepare: seed('amend', 4),
        completion: {
          kind: 'all',
          conditions: [
            element(mergeHead(5)),
            { kind: 'absent', selector: graphRow(4) },
            { kind: 'text', selector: graphRow(5) + ' .commit-subject', value: title },
            {
              kind: 'working-tree',
              staged: [],
              unstaged: [],
              untracked: [],
              content: [{ path: 'README.md', source: 'head', value: files ? AMEND_CONTENT : { example: 'history-readme', version: 'latest' } }],
            },
          ],
        },
      }),
      s('parent', lessonText('amend', 'parentTitle'), lessonText('amend', 'parentDescription'), mergeHead(5), { prepare: seed('result') }),
      s('refs', lessonText('amend', 'refsTitle'), lessonText('amend', 'refsDescription'), graphRow(3) + ' .commit-refs', { prepare: seed('result') }),
      s('select', lessonText('amend', 'selectTitle'), lessonText('amend', 'selectDescription'), graphRow(5), {
        prepare: seed('result'),
        completion: element(commitPanel(5)),
      }),
      s('description-saved', lessonText('amend', 'descriptionSavedTitle'), lessonText('amend', 'descriptionSavedDescription'), '.commit-details-description', {
        prepare: seed('commit'),
      }),
      s(
        'comparison',
        lessonText('amend', 'comparisonTitle'),
        files ? lessonText('amend', 'comparisonDescription') : lessonText('amend', 'comparisonDescriptionTheListStillContainsTheSameOriginal'),
        commitPanel(5),
        { prepare: seed('commit') },
      ),
      s('open-result', lessonText('amend', 'openResultTitle'), lessonText('amend', 'openResultDescription'), commitPanel(5) + ' ' + commitFile(), {
        prepare: seed('commit'),
        completion: element(historyViewer(5)),
      }),
      s(
        'result-diff',
        lessonText('amend', 'resultDiffTitle'),
        files ? lessonText('amend', 'resultDiffDescription') : lessonText('amend', 'resultDiffDescriptionTheWorldGreetingIsSavedUnchangedThe'),
        historyViewer(5),
        { prepare: seed('file') },
      ),
      s('close-result', lessonText('amend', 'closeResultTitle'), lessonText('amend', 'closeResultDescription'), fileControl('close-inspector'), {
        prepare: seed('file'),
        completion: commitInspectorClosed,
      }),
      s('amend-reset', lessonText('amend', 'amendResetTitle'), lessonText('amend', 'amendResetDescription'), field('amend'), { prepare: seed('result') }),
      s('finish', lessonText('amend', 'finishTitle'), lessonText('amend', 'finishDescription'), '[data-tutorial="graph"]', { prepare: seed('result') }),
    ],
  };
}
export const TUTORIAL_AMEND_MESSAGE = amendLesson(false);
export const TUTORIAL_AMEND_FILES = amendLesson(true);
