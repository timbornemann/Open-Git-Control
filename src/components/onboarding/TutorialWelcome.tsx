import { useEffect, useRef, useState } from 'react';
import { BookOpen, ArrowRight } from 'lucide-react';
import { useI18n } from '@/i18n';
import { getElectronApi } from '@/services/electronApi';
import { launchTutorial, tutorialAvailable, tutorialProgress } from '@/tutorial/entryApi';
import './tutorialEntry.css';

export function useTutorialWelcome() {
  const [pending, setPending] = useState(tutorialAvailable);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    let active = true;
    void tutorialProgress()
      .then((progress) => {
        if (active) {
          setVisible(!progress.welcomeSeen);
          setPending(false);
        }
      })
      .catch(() => {
        if (active) setPending(false);
      });
    return () => {
      active = false;
    };
  }, []);
  return { visible, pending, dismiss: () => setVisible(false) };
}

export function TutorialWelcome({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLButtonElement>('button')?.focus();
    // Record only after the welcome actually mounted, including when the app
    // closes without choosing either option. StrictMode retries are idempotent.
    void getElectronApi()
      ?.app?.acknowledgeTutorialWelcome?.()
      .catch(() => undefined);
    return () => previouslyFocused?.focus();
  }, []);
  return (
    <div
      className="tutorial-welcome-backdrop"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
        if (event.key === 'Tab') {
          const buttons = [...(root.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])];
          if (!buttons.length) return;
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          event.preventDefault();
          buttons[(index + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length]?.focus();
        }
      }}
    >
      <div
        ref={root}
        className="tutorial-welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-welcome-title"
        aria-describedby="tutorial-welcome-description"
      >
        <div className="tutorial-welcome-icon">
          <BookOpen size={32} aria-hidden="true" />
        </div>
        <p className="tutorial-eyebrow">Open-Git-Control</p>
        <h1 id="tutorial-welcome-title">{t('ui.tutorialWelcome.yourProjectYourNextStep')}</h1>
        <p id="tutorial-welcome-description">{t('ui.tutorialWelcome.startWithAnOverviewOfEveryArea')}</p>
        <p className="tutorial-entry-muted">{t('ui.tutorialWelcome.withSampleDataAndNoSignIn')}</p>
        {error && (
          <p role="alert" className="tutorial-entry-error">
            {error}
          </p>
        )}
        <div className="tutorial-entry-actions">
          <button
            type="button"
            className="tutorial-button primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError('');
              void launchTutorial({ chapterId: 'basics' })
                .then(onClose)
                .catch(() => setError(t('ui.tutorialWelcome.theIntroductionCouldNotBeOpenedPlease')))
                .finally(() => setBusy(false));
            }}
          >
            {t('ui.tutorialWelcome.startIntroduction')}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="tutorial-button" onClick={onClose}>
            {t('ui.tutorialWelcome.skip')}
          </button>
        </div>
      </div>
    </div>
  );
}
