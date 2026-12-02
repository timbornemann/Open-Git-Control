import { I18nProvider } from '@/i18n';
import { tutorialUiText } from '@/shared/tutorial/messages';
import { practiceText } from './practiceText';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/data/queryClient';
import { startDataRuntime } from '@/data/bootstrap';
import { setIsolatedElectronApi } from '@/services/electronApi';
import { TUTORIAL_CHAPTERS, resolveTutorialRequest } from '@/shared/tutorial/catalog';
import { createDemoApi } from './demoApi';
import { TutorialApp } from './TutorialApp';
import { prepareTutorialUi } from './prepareTutorialUi';
import { prepareTutorialCache } from './prepareTutorialCache';
import '@/index.css';

async function start() {
  const host = window.tutorialHost;
  if (!host || window.electronAPI) throw new Error(practiceText('theTutorialMustRunInItsIsolatedHost'));
  const context = await host.getContext();
  document.documentElement.lang = context.language;
  document.title = tutorialUiText(context.language, 'windowTitle');
  const request = resolveTutorialRequest(context.request, context.language);
  const chapter = TUTORIAL_CHAPTERS.find((entry) => entry.id === request.chapterId)!;
  const step = chapter.steps.find((entry) => entry.id === request.stepId) || chapter.steps[0];
  const initial = createDemoApi(context, step);
  prepareTutorialUi(step, context.language);
  setIsolatedElectronApi(initial.api);
  await startDataRuntime();
  prepareTutorialCache(initial.repo);
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider language={context.language}>
        <TutorialApp context={context} initial={initial} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}
void start().catch(() => {
  document.getElementById('root')!.textContent = practiceText('theIntroductionCouldNotBeLoaded');
  void window.tutorialHost?.close(true);
});
