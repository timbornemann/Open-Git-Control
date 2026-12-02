import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import {
  tagStep as s,
  tagRecipe as seed,
  tagPanel as panel,
  tagControl as c,
  tagRow as row,
  tagName as name,
  tagMessage,
  tagField as field,
  tagDialog,
  tagConfirm,
  tagCancel,
  element,
  value,
} from './tagLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';

function createTagLesson(annotated: boolean): TutorialChapter {
  const named = () => seed({ dialog: true, name });
  const filled = () => seed({ dialog: true, name, message: annotated });
  const created = (selected = false, file = false) =>
    seed({ created: true, message: annotated, ...(selected ? { selected: 'new' as const } : {}), ...(file ? { file: 'diff' as const } : {}) });
  const messageTitle: TutorialText = annotated
    ? lessonText('tagsCreate', 'messageTitle')
    : lessonText('tagsCreate', 'messageTitleLeaveTheOptionalTagMessageEmpty');
  const messageText: TutorialText = annotated ? lessonText('tagsCreate', 'messageText') : lessonText('tagsCreate', 'messageTextLeaveTheMessageEmptyTheAppWill');
  return {
    id: annotated ? 'tags-annotated' : 'tags-lightweight',
    section: 'repo',
    title: annotated ? lessonText('tagsCreate', 'title') : lessonText('tagsCreate', 'titleCreateAlightweightTagAtTheCurrent'),
    description: lessonText('tagsCreate', 'description'),
    question: annotated ? lessonText('tagsCreate', 'question') : lessonText('tagsCreate', 'questionHowDoImarkTheCurrentCommit'),
    keywords: annotated
      ? tutorialKeywords(lessonText('tagsCreate', 'keywords'))
      : tutorialKeywords(lessonText('tagsCreate', 'keywordsTagLightweightEinfachNameVersionErstellenLokal')),
    steps: [
      s(
        'overview',
        annotated ? lessonText('tagsCreate', 'overviewTitle') : lessonText('tagsCreate', 'overviewTitleALightweightTagMarksTheCurrentCommit'),
        annotated ? lessonText('tagsCreate', 'overviewDescription') : lessonText('tagsCreate', 'overviewDescriptionWeWillMarkTheFourthCommitOn'),
        branchControl('sidebar-toggle'),
        { continue: false, prepare: seed({ sidebarCollapsed: true }) },
      ),
      s('sidebar', lessonText('tagsCreate', 'sidebarTitle'), lessonText('tagsCreate', 'sidebarDescription'), branchControl('sidebar-toggle'), {
        prepare: seed({ sidebarCollapsed: true }),
        completion: element(panel),
      }),
      s('card', lessonText('tagsCreate', 'cardTitle'), lessonText('tagsCreate', 'cardDescription'), panel, { prepare: seed() }),
      s('open', lessonText('tagsCreate', 'openTitle'), lessonText('tagsCreate', 'openDescription'), c('create'), {
        prepare: seed(),
        completion: element(tagDialog),
      }),
      s('branch', lessonText('tagsCreate', 'branchTitle'), lessonText('tagsCreate', 'branchDescription'), tagDialog + ' .dialog-context-list', {
        prepare: seed({ dialog: true }),
      }),
      s('name', lessonText('tagsCreate', 'nameTitle'), lessonText('tagsCreate', 'nameDescription'), field('name'), {
        prepare: seed({ dialog: true }),
        completion: value(field('name'), name),
      }),
      s('message', messageTitle, messageText, field('message'), {
        prepare: named(),
        ...(annotated ? { completion: { kind: 'value' as const, selector: field('message'), value: tagMessage } } : {}),
      }),
      s('impact', lessonText('tagsCreate', 'impactTitle'), lessonText('tagsCreate', 'impactDescription'), tagDialog + ' .dialog-impact', { prepare: filled() }),
      s('cancel', lessonText('tagsCreate', 'cancelTitle'), lessonText('tagsCreate', 'cancelDescription'), tagCancel, {
        prepare: filled(),
        completion: { kind: 'all', conditions: [{ kind: 'absent', selector: tagDialog }, element(row('v1.0.0'))] },
      }),
      s('unchanged', lessonText('tagsCreate', 'unchangedTitle'), lessonText('tagsCreate', 'unchangedDescription'), panel, { prepare: seed() }),
      s('retry-open', lessonText('tagsCreate', 'retryOpenTitle'), lessonText('tagsCreate', 'retryOpenDescription'), c('create'), {
        prepare: seed(),
        completion: element(tagDialog),
      }),
      s('retry-name', lessonText('tagsCreate', 'retryNameTitle'), lessonText('tagsCreate', 'retryNameDescription'), field('name'), {
        prepare: seed({ dialog: true }),
        completion: value(field('name'), name),
      }),
      s('retry-message', messageTitle, messageText, field('message'), {
        prepare: named(),
        ...(annotated ? { completion: { kind: 'value' as const, selector: field('message'), value: tagMessage } } : {}),
      }),
      s('review', lessonText('tagsCreate', 'reviewTitle'), lessonText('tagsCreate', 'reviewDescription'), tagDialog, { prepare: filled() }),
      s('create', lessonText('tagsCreate', 'createTitle'), lessonText('tagsCreate', 'createDescription'), tagConfirm, {
        prepare: filled(),
        completion: {
          kind: 'all',
          conditions: [
            element(row(name)),
            element(graphRow(4) + '[data-commit-head="true"]'),
            { kind: 'working-tree', staged: [], unstaged: [], untracked: [] },
          ],
        },
      }),
      s('saved', lessonText('tagsCreate', 'savedTitle'), lessonText('tagsCreate', 'savedDescription'), row(name), { prepare: created() }),
      s('reference', lessonText('tagsCreate', 'referenceTitle'), lessonText('tagsCreate', 'referenceDescription'), graphRow(4) + ' .commit-refs', {
        prepare: created(),
      }),
      s('select', lessonText('tagsCreate', 'selectTitle'), lessonText('tagsCreate', 'selectDescription'), row(name), {
        prepare: created(),
        completion: element(commitPanel(4)),
      }),
      s(
        'commit',
        lessonText('tagsCreate', 'commitTitle'),
        annotated ? lessonText('tagsCreate', 'commitDescription') : lessonText('tagsCreate', 'commitDescriptionTheCommitViewShowsTheSameFourth'),
        commitPanel(4),
        { prepare: created(true) },
      ),
      s('open-file', lessonText('tagsCreate', 'openFileTitle'), lessonText('tagsCreate', 'openFileDescription'), commitPanel(4) + ' ' + commitFile(), {
        prepare: created(true),
        completion: element(historyViewer(4)),
      }),
      s('diff', lessonText('tagsCreate', 'diffTitle'), lessonText('tagsCreate', 'diffDescription'), historyViewer(4), { prepare: created(true, true) }),
      s('close-file', lessonText('tagsCreate', 'closeFileTitle'), lessonText('tagsCreate', 'closeFileDescription'), fileControl('close-file'), {
        prepare: created(true, true),
        completion: { kind: 'absent', selector: historyViewer(4) },
      }),
      s('finish', lessonText('tagsCreate', 'finishTitle'), lessonText('tagsCreate', 'finishDescription'), panel, { prepare: created() }),
    ],
  };
}
export const TUTORIAL_TAGS_LIGHTWEIGHT = createTagLesson(false);
export const TUTORIAL_TAGS_ANNOTATED = createTagLesson(true);
