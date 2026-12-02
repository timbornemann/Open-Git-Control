import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { repoStep as s, repoRow, repoControl as c, repoMenu, recipe, lessonElement as element } from './repositoryLessonHelpers';
const action = (name: string) => c(`action-${name}`);
const menu = '[role="menu"].local-repository-context-menu';
const second = repoRow('Notizbuch');
export const REPOSITORY_MANAGE_LESSON: TutorialChapter = {
  id: 'repository-manage',
  section: 'localRepos',
  title: lessonText('repositoryManage', 'repositoryManageTitle'),
  description: lessonText('repositoryManage', 'repositoryManageDescription'),
  question: lessonText('repositoryManage', 'repositoryManageQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryManage', 'repositoryManageKeywords')),
  steps: [
    s('overview', lessonText('repositoryManage', 'overviewTitle'), lessonText('repositoryManage', 'overviewDescription'), repoMenu, { continue: false }),
    s('open', lessonText('repositoryManage', 'openTitle'), lessonText('repositoryManage', 'openDescription'), repoMenu, { completion: element(menu) }),
    s('menu', lessonText('repositoryManage', 'menuTitle'), lessonText('repositoryManage', 'menuDescription'), menu, { prepare: recipe({}, [repoMenu]) }),
    s('copy', lessonText('repositoryManage', 'copyTitle'), lessonText('repositoryManage', 'copyDescription'), action('copy'), {
      prepare: recipe({}, [repoMenu]),
      action: 'clipboard-copied',
    }),
    s('folder', lessonText('repositoryManage', 'folderTitle'), lessonText('repositoryManage', 'folderDescription'), repoMenu, {
      prepare: recipe({}, [repoMenu]),
      action: 'folder-opened',
    }),
    s('browser', lessonText('repositoryManage', 'browserTitle'), lessonText('repositoryManage', 'browserDescription'), repoMenu, {
      prepare: recipe({}, [repoMenu]),
      action: 'external-opened',
    }),
    s('pin', lessonText('repositoryManage', 'pinTitle'), lessonText('repositoryManage', 'pinDescription'), repoMenu, {
      prepare: recipe({}, [repoMenu]),
      completion: element(`${repoRow()} ${c('pin')}[aria-pressed="true"]`),
    }),
    s('unpin', lessonText('repositoryManage', 'unpinTitle'), lessonText('repositoryManage', 'unpinDescription'), repoMenu, {
      prepare: recipe({ pinned: true }, [repoMenu]),
      completion: element(`${repoRow()} ${c('pin')}[aria-pressed="false"]`),
    }),
    s('remove-explained', lessonText('repositoryManage', 'removeExplainedTitle'), lessonText('repositoryManage', 'removeExplainedDescription'), second),
    s('remove', lessonText('repositoryManage', 'removeTitle'), lessonText('repositoryManage', 'removeDescription'), `${second} ${c('menu')}`, {
      prepare: recipe({}, [`${second} ${c('menu')}`]),
      completion: { kind: 'absent', selector: second },
    }),
    s('finish', lessonText('repositoryManage', 'finishTitle'), lessonText('repositoryManage', 'finishDescription'), repoRow(), {
      prepare: recipe({ entries: 'one' }),
    }),
  ],
};
