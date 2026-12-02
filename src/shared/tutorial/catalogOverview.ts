import { lessonText, tutorialKeywords } from './messages';
import type { TutorialArea, TutorialChapter, TutorialText } from './types';
import { nav, step } from './catalogSteps';

function visit(id: string, from: TutorialArea, to: TutorialArea, title: TutorialText, description: TutorialText) {
  return [
    step(id, title, lessonText('overview', 'description', { title }), from, nav(to), { action: `navigate:${to}` }),
    step(`${id}-overview`, title, description, to, '[data-tutorial="primary"]', to === 'settings' ? { settingsTab: 'help' } : {}),
  ];
}

export const TUTORIAL_OVERVIEW: TutorialChapter = {
  id: 'basics',
  section: 'overview',
  title: lessonText('overview', 'basicsTitle'),
  description: lessonText('overview', 'basicsDescription'),
  question: lessonText('overview', 'basicsQuestion'),
  keywords: tutorialKeywords(lessonText('overview', 'basicsKeywords')),
  steps: [
    step('orientation', lessonText('overview', 'orientationTitle'), lessonText('overview', 'orientationDescription'), 'localRepos', '.activity-bar'),
    ...visit('workspace', 'localRepos', 'repo', lessonText('overview', 'workspaceTitle'), lessonText('overview', 'workspaceDescription')),
    ...visit('analytics', 'repo', 'analytics', lessonText('overview', 'analyticsTitle'), lessonText('overview', 'analyticsDescription')),
    ...visit('planning', 'analytics', 'planner', lessonText('overview', 'planningTitle'), lessonText('overview', 'planningDescription')),
    ...visit('repositories', 'planner', 'localRepos', lessonText('overview', 'repositoriesTitle'), lessonText('overview', 'repositoriesDescription')),
    ...visit('hosting', 'localRepos', 'hosting', lessonText('overview', 'hostingTitle'), lessonText('overview', 'hostingDescription')),
    ...visit('settings', 'hosting', 'settings', lessonText('overview', 'settingsTitle'), lessonText('overview', 'settingsDescription')),
    step('help', lessonText('overview', 'helpTitle'), lessonText('overview', 'helpDescription'), 'settings', '[data-tutorial="help"]', { settingsTab: 'help' }),
  ],
};
