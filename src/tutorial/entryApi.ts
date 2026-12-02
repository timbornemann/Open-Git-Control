import { normalizeAppLanguage } from '@/shared/languages';
import { tutorialUiText } from '@/shared/tutorial/messages';
import { getElectronApi } from '@/services/electronApi';
import type { TutorialLaunchRequest, TutorialProgressDto } from '@/shared/tutorial/types';

export const tutorialAvailable = () => typeof getElectronApi()?.app?.getTutorialProgress === 'function';
export const tutorialProgress = (): Promise<TutorialProgressDto> => {
  const api = getElectronApi()?.app;
  if (!api?.getTutorialProgress) return Promise.resolve({ version: 1, welcomeSeen: true, completedChapters: [] });
  return api.getTutorialProgress();
};
export async function launchTutorial(request: TutorialLaunchRequest): Promise<void> {
  const api = getElectronApi()?.app;
  const language = normalizeAppLanguage(typeof document === 'undefined' ? undefined : document.documentElement.lang);
  if (!api?.startTutorial) throw new Error(tutorialUiText(language, 'desktopRequired'));
  const result = await api.startTutorial(request);
  if (!result.success) throw new Error(result.error || tutorialUiText(language, 'openFailed'));
}
