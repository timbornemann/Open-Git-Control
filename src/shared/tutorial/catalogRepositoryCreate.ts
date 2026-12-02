import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialStep, TutorialText } from './types';
import { repoStep as s, repoControl as c, dialogField as f, recipe, lessonValue as value, lessonElement as element } from './repositoryLessonHelpers';
const sampleProgramName = lessonText('repositoryCreate', 'sampleProgramName');
const picker = '.tutorial-directory-picker';
const choice = `${picker} .tutorial-directory-choice`;
const choose = `${picker} .dialog-btn-primary`;
const add = c('add');
const initRecipe = (stage = 0) =>
  recipe(
    { directory: 'empty' },
    [add, choice, choose],
    stage === 0
      ? []
      : ([
          { selector: `${f('createReadme')} input`, value: ['true', 'true'] },
          ...(stage >= 2 ? [{ selector: `${f('license')} select`, value: ['GPL-3.0-only', 'GPL-3.0-only'] as TutorialText }] : []),
          ...(stage >= 3 ? [{ selector: `${f('copyrightHolder')} input`, value: lessonText('repositoryCreate', 'value') }] : []),
          ...(stage >= 4 ? [{ selector: `${f('programName')} input`, value: sampleProgramName }] : []),
          ...(stage >= 5 ? [{ selector: `${f('programDescription')} input`, value: lessonText('repositoryCreate', 'valueALearningProject') }] : []),
        ] as { selector: string; value: TutorialText }[]),
  );
const init = (id: string, title: TutorialText, text: TutorialText, target: string, stage = 0, extra: Partial<TutorialStep> = {}) =>
  s(id, title, text, target, { prepare: initRecipe(stage), ...extra });
export const REPOSITORY_OPEN_LESSON: TutorialChapter = {
  id: 'repository-open',
  section: 'localRepos',
  title: lessonText('repositoryCreate', 'repositoryOpenTitle'),
  description: lessonText('repositoryCreate', 'repositoryOpenDescription'),
  question: lessonText('repositoryCreate', 'repositoryOpenQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryCreate', 'repositoryOpenKeywords')),
  steps: [
    s('overview', lessonText('repositoryCreate', 'overviewTitle'), lessonText('repositoryCreate', 'overviewDescription'), undefined, { continue: false }),
    s('open-picker', lessonText('repositoryCreate', 'openPickerTitle'), lessonText('repositoryCreate', 'openPickerDescription'), add, {
      completion: element(picker),
    }),
    s('picker-explained', lessonText('repositoryCreate', 'pickerExplainedTitle'), lessonText('repositoryCreate', 'pickerExplainedDescription'), picker, {
      prepare: recipe({}, [add]),
    }),
    s('cancel', lessonText('repositoryCreate', 'cancelTitle'), lessonText('repositoryCreate', 'cancelDescription'), picker, {
      prepare: recipe({}, [add]),
      completion: { kind: 'absent', selector: picker },
    }),
    s('open-again', lessonText('repositoryCreate', 'openAgainTitle'), lessonText('repositoryCreate', 'openAgainDescription'), add, {
      completion: element(picker),
    }),
    s('select', lessonText('repositoryCreate', 'selectTitle'), lessonText('repositoryCreate', 'selectDescription'), choice, {
      prepare: recipe({}, [add]),
      completion: element(`${choice}[aria-pressed="true"]`),
    }),
    s('confirm', lessonText('repositoryCreate', 'confirmTitle'), lessonText('repositoryCreate', 'confirmDescription'), choose, {
      prepare: recipe({}, [add, choice]),
      action: 'repo-opened',
    }),
    s('finish', lessonText('repositoryCreate', 'finishTitle'), lessonText('repositoryCreate', 'finishDescription'), '[data-tutorial="primary"]', {
      area: 'repo',
    }),
  ],
};
export const REPOSITORY_INIT_LESSON: TutorialChapter = {
  id: 'repository-init',
  section: 'localRepos',
  title: lessonText('repositoryCreate', 'repositoryInitTitle'),
  description: lessonText('repositoryCreate', 'repositoryInitDescription'),
  question: lessonText('repositoryCreate', 'repositoryInitQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryCreate', 'repositoryInitKeywords')),
  steps: [
    s(
      'overview',
      lessonText('repositoryCreate', 'overviewTitleInitializationBeginsWithoutCommits'),
      lessonText('repositoryCreate', 'overviewDescriptionAFolderWithoutGitHistoryCanBecome'),
      undefined,
      { continue: false, prepare: recipe({ directory: 'empty' }) },
    ),
    s('open', lessonText('repositoryCreate', 'openTitle'), lessonText('repositoryCreate', 'openDescription'), add, {
      prepare: recipe({ directory: 'empty' }),
      completion: element(f('createReadme')),
    }),
    init('options', lessonText('repositoryCreate', 'optionsTitle'), lessonText('repositoryCreate', 'optionsDescription'), '[role="dialog"]'),
    init('readme', lessonText('repositoryCreate', 'readmeTitle'), lessonText('repositoryCreate', 'readmeDescription'), f('createReadme'), 0, {
      completion: value(`${f('createReadme')} input`, ['true', 'true']),
    }),
    init('license', lessonText('repositoryCreate', 'licenseTitle'), lessonText('repositoryCreate', 'licenseDescription'), f('license'), 1, {
      completion: value(`${f('license')} select`, ['GPL-3.0-only', 'GPL-3.0-only']),
    }),
    init('holder', lessonText('repositoryCreate', 'holderTitle'), lessonText('repositoryCreate', 'holderDescription'), f('copyrightHolder'), 2, {
      completion: value(`${f('copyrightHolder')} input`, lessonText('repositoryCreate', 'inputValue')),
    }),
    init(
      'program',
      lessonText('repositoryCreate', 'programTitle'),
      lessonText('repositoryCreate', 'programDescription', { name: sampleProgramName }),
      f('programName'),
      3,
      {
        completion: value(`${f('programName')} input`, sampleProgramName),
      },
    ),
    init(
      'description',
      lessonText('repositoryCreate', 'descriptionTitle'),
      lessonText('repositoryCreate', 'descriptionDescription'),
      f('programDescription'),
      4,
      { completion: value(`${f('programDescription')} input`, lessonText('repositoryCreate', 'inputValueALearningProject')) },
    ),
    init('review', lessonText('repositoryCreate', 'reviewTitle'), lessonText('repositoryCreate', 'reviewDescription'), '[role="dialog"]', 5),
    init('initialize', lessonText('repositoryCreate', 'initializeTitle'), lessonText('repositoryCreate', 'initializeDescription'), '.dialog-btn-primary', 5, {
      action: 'repo-initialized',
    }),
    s(
      'finish',
      lessonText('repositoryCreate', 'finishTitleNewFilesAreNotAcommit'),
      lessonText('repositoryCreate', 'finishDescriptionTheNewProjectListsReadmeMdLicense'),
      '[data-tutorial="untracked-files"]',
      { area: 'repo', prepare: recipe({ initialized: true, active: 'new' }) },
    ),
  ],
};
