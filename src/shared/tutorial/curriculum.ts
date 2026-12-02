import { lessonText } from './messages';
import type { TutorialArea, TutorialChapter, TutorialText } from './types';
import { TUTORIAL_QUESTION_STEPS } from './catalogSteps';

export const TUTORIAL_SECTIONS: readonly { id: TutorialArea | 'overview'; title: TutorialText }[] = [
  { id: 'overview', title: lessonText('curriculum', 'overviewTitle') },
  { id: 'repo', title: lessonText('curriculum', 'repoTitle') },
  { id: 'localRepos', title: lessonText('curriculum', 'localReposTitle') },
  { id: 'planner', title: lessonText('curriculum', 'plannerTitle') },
  { id: 'hosting', title: lessonText('curriculum', 'hostingTitle') },
  { id: 'analytics', title: lessonText('curriculum', 'analyticsTitle') },
  { id: 'settings', title: lessonText('curriculum', 'settingsTitle') },
];
const legacySections: Record<string, TutorialArea> = {
  repositories: 'localRepos',
  planning: 'planner',
  hosting: 'hosting',
  analytics: 'analytics',
  ai: 'settings',
  settings: 'settings',
};
export const tutorialSection = (chapter: TutorialChapter) => chapter.section || legacySections[chapter.id] || 'repo';
export const tutorialSearchText = (chapter: TutorialChapter) =>
  [chapter.title, chapter.description, chapter.question, chapter.keywords, ...chapter.steps.flatMap((step) => [step.title, step.description])]
    .flat()
    .join(' ')
    .toLocaleLowerCase();
export function tutorialSearchStep(chapter: TutorialChapter, query: string) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (
    (terms.length
      ? chapter.steps.find((step) => terms.every((term) => step.title.join(' ').toLocaleLowerCase().includes(term))) ||
        chapter.steps.find((step) => terms.every((term) => `${step.title.join(' ')} ${step.description.join(' ')}`.toLocaleLowerCase().includes(term)))
      : undefined
    )?.id || TUTORIAL_QUESTION_STEPS[chapter.id]
  );
}
