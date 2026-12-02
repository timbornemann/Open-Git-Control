import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { editor, element, fileTab } from './fileLessonHelpers';

/** Expand only the named file-opening steps; existing step IDs stay stable. */
export function withTextViewSteps(paths: Readonly<Record<string, string>>) {
  return (step: TutorialStep): TutorialStep[] => (paths[step.id] ? withTextViewStep(step, paths[step.id]) : [step]);
}

/** Teach the real Preview → Text navigation when opening a previewable file. */
export function withTextViewStep(open: TutorialStep, path: string): TutorialStep[] {
  const viewer = `.file-viewer[data-path=${JSON.stringify(path)}]`;
  return [
    {
      ...open,
      description: lessonText('fileTextViewSteps', 'description', { path }),
      completion: element(viewer),
    },
    {
      ...open,
      id: `${open.id}-text`,
      title: lessonText('fileTextViewSteps', 'textTitle'),
      description: lessonText('fileTextViewSteps', 'textDescription'),
      target: fileTab('text'),
      prepare: {
        ...open.prepare,
        actions: [...(open.prepare?.actions || []), { click: open.target }],
        ready: `${viewer} [data-file-tab="text"]`,
      },
      completion: {
        kind: 'all',
        conditions: [...(open.completion ? [open.completion] : []), element(`${viewer}[data-tab="text"] ${editor}`)],
      },
    },
  ];
}
