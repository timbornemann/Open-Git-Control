import { lessonText, tutorialKeywords } from './messages';
import type { TutorialArea, TutorialChapter, TutorialStep, TutorialText } from './types';
import { repoStep as s, repoMenu, lessonElement } from './repositoryLessonHelpers';

type Destination = { id: string; name: TutorialText; area: TutorialArea; route: string; openView?: TutorialStep['openView']; description: TutorialText };
const destinations: readonly Destination[] = [
  {
    id: 'open',
    name: lessonText('repositoryShortcuts', 'openName'),
    area: 'repo',
    route: 'graph',
    description: lessonText('repositoryShortcuts', 'openDescription'),
  },
  {
    id: 'analytics',
    name: lessonText('repositoryShortcuts', 'analyticsName'),
    area: 'analytics',
    route: 'analytics',
    description: lessonText('repositoryShortcuts', 'analyticsDescription'),
  },
  {
    id: 'run',
    name: lessonText('repositoryShortcuts', 'runName'),
    area: 'repo',
    route: 'runConfig',
    openView: 'runConfig',
    description: lessonText('repositoryShortcuts', 'runDescription'),
  },
  {
    id: 'allowlist',
    name: lessonText('repositoryShortcuts', 'allowlistName'),
    area: 'repo',
    route: 'secretScanAllowlist',
    openView: 'secretScanAllowlist',
    description: lessonText('repositoryShortcuts', 'allowlistDescription'),
  },
  {
    id: 'remote',
    name: lessonText('repositoryShortcuts', 'remoteName'),
    area: 'repo',
    route: 'remoteConfig',
    openView: 'remoteConfig',
    description: lessonText('repositoryShortcuts', 'remoteDescription'),
  },
  {
    id: 'publish',
    name: lessonText('repositoryShortcuts', 'publishName'),
    area: 'repo',
    route: 'repositoryPublication',
    openView: 'repositoryPublication',
    description: lessonText('repositoryShortcuts', 'publishDescription'),
  },
];
const routeTarget = (route: string) => `[data-tutorial="primary"][data-tutorial-route="${route}"]`;
export const REPOSITORY_SHORTCUTS_LESSON: TutorialChapter = {
  id: 'repository-shortcuts',
  section: 'localRepos',
  title: lessonText('repositoryShortcuts', 'repositoryShortcutsTitle'),
  description: lessonText('repositoryShortcuts', 'repositoryShortcutsDescription'),
  question: lessonText('repositoryShortcuts', 'repositoryShortcutsQuestion'),
  keywords: tutorialKeywords(lessonText('repositoryShortcuts', 'repositoryShortcutsKeywords')),
  steps: [
    s('overview', lessonText('repositoryShortcuts', 'overviewTitle'), lessonText('repositoryShortcuts', 'overviewDescription'), repoMenu, { continue: false }),
    ...destinations.flatMap((destination) => [
      s(
        `open-${destination.id}`,
        lessonText('repositoryShortcuts', 'openTitle', { name: destination.name }),
        lessonText('repositoryShortcuts', 'openDescriptionOpenOgcLernprojektSthreeDotMenu', { name: destination.name }),
        repoMenu,
        { completion: lessonElement(routeTarget(destination.route)) },
      ),
      s(`inspect-${destination.id}`, destination.name, destination.description, routeTarget(destination.route), {
        area: destination.area,
        openView: destination.openView,
      }),
      s(
        `return-${destination.id}`,
        lessonText('repositoryShortcuts', 'returnTitle'),
        lessonText('repositoryShortcuts', 'returnDescription'),
        '[data-tutorial="nav-localRepos"]',
        { area: destination.area, openView: destination.openView, action: 'navigate:localRepos' },
      ),
    ]),
    s('finish', lessonText('repositoryShortcuts', 'finishTitle'), lessonText('repositoryShortcuts', 'finishDescription')),
  ],
};
