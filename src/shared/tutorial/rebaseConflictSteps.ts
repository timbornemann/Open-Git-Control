import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe as recipe, rebaseControl } from './rebasePauseLessonHelpers';
import { conflictControl as c, conflictStage } from './conflictLessonHelpers';
import { element } from './mergeLessonHelpers';
import { tree } from './stagingLessonHelpers';
const incoming = { example: 'history-readme' as const, version: 'latest' as const };
export function rebaseConflictSteps(): TutorialStep[] {
  return [
    s(
      'conflict-open',
      lessonText('rebaseConflictSteps', 'conflictOpenTitle'),
      lessonText('rebaseConflictSteps', 'conflictOpenDescription'),
      c('open') + '[data-conflict-path="README.md"]',
      { prepare: recipe('conflict', 'staging'), completion: element(c('editor')) },
    ),
    s('conflict-ours', lessonText('rebaseConflictSteps', 'conflictOursTitle'), lessonText('rebaseConflictSteps', 'conflictOursDescription'), c('ours'), {
      prepare: recipe('conflict', 'conflicts'),
    }),
    s(
      'conflict-theirs',
      lessonText('rebaseConflictSteps', 'conflictTheirsTitle'),
      lessonText('rebaseConflictSteps', 'conflictTheirsDescription'),
      c('theirs'),
      { prepare: recipe('conflict', 'conflicts') },
    ),
    s(
      'conflict-markers',
      lessonText('rebaseConflictSteps', 'conflictMarkersTitle'),
      lessonText('rebaseConflictSteps', 'conflictMarkersDescription'),
      c('content'),
      { prepare: recipe('conflict', 'conflicts') },
    ),
    s(
      'conflict-choose',
      lessonText('rebaseConflictSteps', 'conflictChooseTitle'),
      lessonText('rebaseConflictSteps', 'conflictChooseDescription'),
      c('take-theirs'),
      { prepare: recipe('conflict', 'conflicts'), completion: { kind: 'value', selector: c('content'), value: incoming } },
    ),
    s(
      'conflict-draft',
      lessonText('rebaseConflictSteps', 'conflictDraftTitle'),
      lessonText('rebaseConflictSteps', 'conflictDraftDescription'),
      conflictStage('true'),
      { prepare: recipe('conflict', 'chosen') },
    ),
    s(
      'conflict-save-purpose',
      lessonText('rebaseConflictSteps', 'conflictSavePurposeTitle'),
      lessonText('rebaseConflictSteps', 'conflictSavePurposeDescription'),
      c('save'),
      { prepare: recipe('conflict', 'chosen') },
    ),
    s('conflict-save', lessonText('rebaseConflictSteps', 'conflictSaveTitle'), lessonText('rebaseConflictSteps', 'conflictSaveDescription'), c('save'), {
      prepare: recipe('conflict', 'chosen'),
      completion: {
        kind: 'all',
        conditions: [
          element(conflictStage('false')),
          element(c('section') + '[data-conflict-files="1"]'),
          tree(['src/app.ts'], ['README.md'], [], { content: [{ path: 'README.md', source: 'worktree', value: incoming }] }),
        ],
      },
    }),
    s('conflict-saved', lessonText('rebaseConflictSteps', 'conflictSavedTitle'), lessonText('rebaseConflictSteps', 'conflictSavedDescription'), c('editor'), {
      prepare: recipe('conflict', 'resolution-saved'),
    }),
    s(
      'conflict-mark-purpose',
      lessonText('rebaseConflictSteps', 'conflictMarkPurposeTitle'),
      lessonText('rebaseConflictSteps', 'conflictMarkPurposeDescription'),
      c('mark'),
      { prepare: recipe('conflict', 'resolution-saved') },
    ),
    s('conflict-mark', lessonText('rebaseConflictSteps', 'conflictMarkTitle'), lessonText('rebaseConflictSteps', 'conflictMarkDescription'), c('mark'), {
      prepare: recipe('conflict', 'resolution-saved'),
      completion: {
        kind: 'all',
        conditions: [
          { kind: 'absent', selector: c('editor') },
          element(rebaseControl('continue')),
          tree(['README.md', 'src/app.ts'], [], [], { content: [{ path: 'README.md', source: 'index', value: incoming }] }),
        ],
      },
    }),
    s(
      'conflict-resolved',
      lessonText('rebaseConflictSteps', 'conflictResolvedTitle'),
      lessonText('rebaseConflictSteps', 'conflictResolvedDescription'),
      rebaseControl('actions'),
      { prepare: recipe('conflict', 'resolved') },
    ),
  ];
}
