import { lessonText, tutorialKeywords } from './messages';
import { expectedUiText } from './expectedUiText';
import type { TutorialChapter } from './types';
import { step, nav } from './catalogSteps';

const runMenus = { overflow: expectedUiText('ui', 'topbarMoreMenu.run'), toolbar: expectedUiText('ui', 'repositoryRunMenu.run') };

export const TUTORIAL_TOPIC_CHAPTERS: readonly TutorialChapter[] = [
  {
    id: 'planning',
    title: lessonText('topics', 'planningTitle'),
    description: lessonText('topics', 'planningDescription'),
    question: lessonText('topics', 'planningQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'planningKeywords')),
    steps: [
      step('navigate', lessonText('topics', 'navigateTitle'), lessonText('topics', 'navigateDescription'), 'repo', nav('planner'), {
        action: 'navigate:planner',
      }),
      step('create', lessonText('topics', 'createTitle'), lessonText('topics', 'createDescription'), 'planner', '[data-tutorial="primary"]', {
        action: 'task-created',
      }),
      step('move', lessonText('topics', 'moveTitle'), lessonText('topics', 'moveDescription'), 'planner', '[data-tutorial="primary"]', {
        action: 'task-updated',
      }),
    ],
  },
  {
    id: 'hosting',
    title: lessonText('topics', 'hostingTitle'),
    description: lessonText('topics', 'hostingDescription'),
    question: lessonText('topics', 'hostingQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'hostingKeywords')),
    steps: [
      step(
        'navigate',
        lessonText('topics', 'navigateTitleOpenHosting'),
        lessonText('topics', 'navigateDescriptionOpenHostingInTheActivityBarThe'),
        'repo',
        nav('hosting'),
        { action: 'navigate:hosting' },
      ),
      step('repositories', lessonText('topics', 'repositoriesTitle'), lessonText('topics', 'repositoriesDescription'), 'hosting', '[data-tutorial="primary"]', {
        action: 'hosting-inspected',
      }),
      step('publish', lessonText('topics', 'publishTitle'), lessonText('topics', 'publishDescription'), 'repo', '[data-tutorial="topbar"]', {
        scenario: 'clean',
      }),
    ],
  },
  {
    id: 'analytics',
    title: lessonText('topics', 'analyticsTitle'),
    description: lessonText('topics', 'analyticsDescription'),
    question: lessonText('topics', 'analyticsQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'analyticsKeywords')),
    steps: [
      step(
        'navigate',
        lessonText('topics', 'navigateTitleOpenStatistics'),
        lessonText('topics', 'navigateDescriptionClickStatisticsAnalyticsOnTheLeftThis'),
        'repo',
        nav('analytics'),
        { action: 'navigate:analytics' },
      ),
      step('filters', lessonText('topics', 'filtersTitle'), lessonText('topics', 'filtersDescription'), 'analytics', '[data-tutorial="primary"]', {
        action: 'analytics-filtered',
      }),
      step('timeline', lessonText('topics', 'timelineTitle'), lessonText('topics', 'timelineDescription'), 'repo', '[data-tutorial="graph"]', {
        scenario: 'clean',
      }),
    ],
  },
  {
    id: 'run',
    title: lessonText('topics', 'runTitle'),
    description: lessonText('topics', 'runDescription'),
    question: lessonText('topics', 'runQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'runKeywords')),
    steps: [
      step(
        'config',
        lessonText('topics', 'configTitle'),
        lessonText('topics', 'configDescription', { ...runMenus, config: expectedUiText('ui', 'repositoryRunMenu.runConfiguration') }),
        'repo',
        '[data-tutorial="topbar"]',
      ),
      step(
        'start',
        lessonText('topics', 'startTitle'),
        lessonText('topics', 'startDescription', { ...runMenus, test: expectedUiText('ui', 'repositoryRunActionEditor.test') }),
        'repo',
        '[data-tutorial="topbar"]',
        {
          action: 'run-started',
        },
      ),
    ],
  },
  {
    id: 'ai',
    title: lessonText('topics', 'aiTitle'),
    description: lessonText('topics', 'aiDescription'),
    question: lessonText('topics', 'aiQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'aiKeywords')),
    steps: [
      step('message', lessonText('topics', 'messageTitle'), lessonText('topics', 'messageDescription'), 'repo', '.staging-commit-area', {
        scenario: 'staged',
        action: 'ai-generated',
      }),
      step('interfaces', lessonText('topics', 'interfacesTitle'), lessonText('topics', 'interfacesDescription'), 'settings', '[data-tutorial="primary"]', {
        settingsTab: 'api',
      }),
    ],
  },
  {
    id: 'settings',
    title: lessonText('topics', 'settingsTitle'),
    description: lessonText('topics', 'settingsDescription'),
    question: lessonText('topics', 'settingsQuestion'),
    keywords: tutorialKeywords(lessonText('topics', 'settingsKeywords')),
    steps: [
      step('general', lessonText('topics', 'generalTitle'), lessonText('topics', 'generalDescription'), 'settings', '[data-tutorial="primary"]', {
        settingsTab: 'general',
        action: 'setting-changed',
      }),
      step('shortcuts', lessonText('topics', 'shortcutsTitle'), lessonText('topics', 'shortcutsDescription'), 'settings', '[data-tutorial="primary"]', {
        settingsTab: 'shortcuts',
      }),
      step('security', lessonText('topics', 'securityTitle'), lessonText('topics', 'securityDescription'), 'settings', '[data-tutorial="primary"]', {
        settingsTab: 'security',
      }),
      step('system', lessonText('topics', 'systemTitle'), lessonText('topics', 'systemDescription'), 'settings', '[data-tutorial="primary"]', {
        settingsTab: 'system',
      }),
    ],
  },
];
