import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { repoStep as s, repoRow, repoControl as c, repoMenu, recipe, lessonElement as element } from './repositoryLessonHelpers';
const dialog = '.repository-icon-dialog';
const candidate = '.repository-icon-candidate[title="assets/ogc.svg"]';
const control = (name: string) => c(`icon-${name}`);
const logoRecipe = (...click: string[]) => recipe({}, [repoMenu, c('action-icon'), ...click]);
export const REPOSITORY_APPEARANCE_LESSON: TutorialChapter = {
  id: 'repository-appearance',
  section: 'localRepos',
  title: lessonText('repositoryAppearance', 'repositoryAppearanceTitle'),
  description: lessonText('repositoryAppearance', 'repositoryAppearanceDescription'),
  question: lessonText('repositoryAppearance', 'repositoryAppearanceQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryAppearance', 'repositoryAppearanceKeywords')),
  steps: [
    s('overview', lessonText('repositoryAppearance', 'overviewTitle'), lessonText('repositoryAppearance', 'overviewDescription'), repoRow(), {
      continue: false,
    }),
    s('open', lessonText('repositoryAppearance', 'openTitle'), lessonText('repositoryAppearance', 'openDescription'), repoMenu, {
      completion: element(dialog),
    }),
    s('modes', lessonText('repositoryAppearance', 'modesTitle'), lessonText('repositoryAppearance', 'modesDescription'), '.repository-icon-modes', {
      prepare: logoRecipe(),
    }),
    s(
      'cancel',
      lessonText('repositoryAppearance', 'cancelTitle'),
      lessonText('repositoryAppearance', 'cancelDescription'),
      `${dialog} [data-dialog-action="cancel"]`,
      { prepare: logoRecipe(), completion: { kind: 'absent', selector: dialog } },
    ),
    s('reopen', lessonText('repositoryAppearance', 'reopenTitle'), lessonText('repositoryAppearance', 'reopenDescription'), repoMenu, {
      completion: element(dialog),
    }),
    s('auto', lessonText('repositoryAppearance', 'autoTitle'), lessonText('repositoryAppearance', 'autoDescription'), control('auto'), {
      prepare: logoRecipe(),
      completion: element(`${control('auto')} input:checked`),
    }),
    s('initials', lessonText('repositoryAppearance', 'initialsTitle'), lessonText('repositoryAppearance', 'initialsDescription'), control('initials'), {
      prepare: logoRecipe(`${control('auto')} input`),
      completion: element(`${control('initials')} input:checked`),
    }),
    s('candidate', lessonText('repositoryAppearance', 'candidateTitle'), lessonText('repositoryAppearance', 'candidateDescription'), candidate, {
      prepare: logoRecipe(),
      completion: element(`${candidate}.is-selected`),
    }),
    s('selected', lessonText('repositoryAppearance', 'selectedTitle'), lessonText('repositoryAppearance', 'selectedDescription'), candidate, {
      prepare: logoRecipe(candidate),
    }),
    s('browse', lessonText('repositoryAppearance', 'browseTitle'), lessonText('repositoryAppearance', 'browseDescription'), control('browse'), {
      prepare: logoRecipe(candidate),
      action: 'repo-icon-browsed',
    }),
    s('rescan', lessonText('repositoryAppearance', 'rescanTitle'), lessonText('repositoryAppearance', 'rescanDescription'), control('rescan'), {
      prepare: logoRecipe(candidate),
      action: 'repo-icon-scanned',
    }),
    s(
      'save',
      lessonText('repositoryAppearance', 'saveTitle'),
      lessonText('repositoryAppearance', 'saveDescription'),
      `${dialog} [data-dialog-action="confirm"]`,
      {
        prepare: logoRecipe(candidate),
        action: 'repo-icon-saved',
      },
    ),
    s('finish', lessonText('repositoryAppearance', 'finishTitle'), lessonText('repositoryAppearance', 'finishDescription'), repoRow(), {
      prepare: recipe({ iconMode: 'manual' }),
    }),
  ],
};
