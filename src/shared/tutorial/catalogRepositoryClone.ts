import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialStep } from './types';
import { repoStep as s, repoControl as c, dialogField as f, recipe, lessonValue as value, lessonElement as element } from './repositoryLessonHelpers';

const url = 'https://git.example.invalid/lernen/OGC-Kopie.git';
const picker = '.tutorial-directory-picker';
const choice = `${picker} .tutorial-directory-choice`;
const confirm = `${picker} .dialog-btn-primary`;
const progress = '.clone-progress-dialog';
const cloneRecipe = (stage = 0): TutorialStep['prepare'] => ({
  ...recipe(
    {},
    [c('clone')],
    stage > 0
      ? [
          { selector: `${f('cloneSource')} input`, value: [url, url] },
          ...(stage > 1 ? [{ selector: `${f('targetName')} input`, value: ['OGC-Kopie', 'OGC-Kopie'] as const }] : []),
        ]
      : [],
  ),
  ...(stage > 2 ? { submit: '.dialog-btn-primary', ready: picker } : {}),
  ...(stage > 3 ? { after: [choice, confirm], ready: progress } : {}),
});
export const REPOSITORY_CLONE_LESSON: TutorialChapter = {
  id: 'repository-clone',
  section: 'localRepos',
  title: lessonText('repositoryClone', 'repositoryCloneTitle'),
  description: lessonText('repositoryClone', 'repositoryCloneDescription'),
  question: lessonText('repositoryClone', 'repositoryCloneQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryClone', 'repositoryCloneKeywords')),
  steps: [
    s('overview', lessonText('repositoryClone', 'overviewTitle'), lessonText('repositoryClone', 'overviewDescription'), undefined, { continue: false }),
    s('open', lessonText('repositoryClone', 'openTitle'), lessonText('repositoryClone', 'openDescription'), c('clone'), {
      completion: element(f('cloneSource')),
    }),
    s(
      'source-explained',
      lessonText('repositoryClone', 'sourceExplainedTitle'),
      lessonText('repositoryClone', 'sourceExplainedDescription'),
      f('cloneSource'),
      { prepare: cloneRecipe() },
    ),
    s('source', lessonText('repositoryClone', 'sourceTitle'), lessonText('repositoryClone', 'sourceDescription', { url }), f('cloneSource'), {
      prepare: cloneRecipe(),
      completion: value(`${f('cloneSource')} input`, [url, url]),
    }),
    s('account', lessonText('repositoryClone', 'accountTitle'), lessonText('repositoryClone', 'accountDescription'), f('connectionId'), {
      prepare: cloneRecipe(1),
    }),
    s('name', lessonText('repositoryClone', 'nameTitle'), lessonText('repositoryClone', 'nameDescription'), f('targetName'), {
      prepare: cloneRecipe(1),
      completion: value(`${f('targetName')} input`, ['OGC-Kopie', 'OGC-Kopie']),
    }),
    s('destination', lessonText('repositoryClone', 'destinationTitle'), lessonText('repositoryClone', 'destinationDescription'), '.dialog-btn-primary', {
      prepare: cloneRecipe(2),
      completion: element(picker),
    }),
    s('choose-parent', lessonText('repositoryClone', 'chooseParentTitle'), lessonText('repositoryClone', 'chooseParentDescription'), choice, {
      prepare: cloneRecipe(3),
      completion: element(`${choice}[aria-pressed="true"]`),
    }),
    s('clone', lessonText('repositoryClone', 'cloneTitle'), lessonText('repositoryClone', 'cloneDescription'), confirm, {
      prepare: { ...cloneRecipe(3), after: [choice], ready: `${choice}[aria-pressed="true"]` },
      action: 'repo-cloned',
    }),
    s('progress', lessonText('repositoryClone', 'progressTitle'), lessonText('repositoryClone', 'progressDescription'), progress, { prepare: cloneRecipe(4) }),
    s('close', lessonText('repositoryClone', 'closeTitle'), lessonText('repositoryClone', 'closeDescription'), `${progress} [data-dialog-action="cancel"]`, {
      prepare: cloneRecipe(4),
      completion: { kind: 'absent', selector: progress },
    }),
    s('finish', lessonText('repositoryClone', 'finishTitle'), lessonText('repositoryClone', 'finishDescription'), '[data-tutorial="primary"]', {
      area: 'repo',
      prepare: recipe({ cloned: true, active: 'clone' }),
    }),
  ],
};
