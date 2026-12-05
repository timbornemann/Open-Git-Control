import { useEffect, useRef, useState } from 'react';
import { BookOpen, ArrowRight, Languages } from 'lucide-react';
import { useI18n, useLanguageTranslations, type AppLanguage } from '@/i18n';
import { AppLanguageSelect } from '@/components/ui/AppLanguageSelect';
import type { SettingsStateContract } from '@/app/state/contracts';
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

export function TutorialWelcome({ onClose, onUpdateSettings }: { onClose: () => void } & Pick<SettingsStateContract, 'onUpdateSettings'>) {
  const { language } = useI18n();
  const [savingLanguage, setSavingLanguage] = useState<AppLanguage | null>(null);
  const displayLanguage = savingLanguage ?? language;
  const { t } = useLanguageTranslations(displayLanguage);
  const root = useRef<HTMLDivElement>(null);
  const [failedAction, setFailedAction] = useState<'language' | 'tutorial' | null>(null);
  const [starting, setStarting] = useState(false);
  const busy = starting || savingLanguage !== null;
  const changeLanguage = async (next: AppLanguage) => {
    if (busy || next === language) return;
    setFailedAction(null);
    setSavingLanguage(next);
    try {
      if (!(await onUpdateSettings({ language: next })).success) setFailedAction('language');
    } catch {
      setFailedAction('language');
    } finally {
      setSavingLanguage(null);
    }
  };
  useEffect(() => {
    if (busy) root.current?.focus();
    else if (document.activeElement === root.current) root.current?.querySelector('select')?.focus();
  }, [busy]);
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    root.current?.querySelector('select')?.focus();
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
        if (event.key === 'Escape' && !busy) onClose();
        if (event.key === 'Tab') {
          const controls = [...(root.current?.querySelectorAll<HTMLElement>('select:not(:disabled), button:not(:disabled)') || [])];
          event.preventDefault();
          if (!controls.length) return;
          const index = controls.indexOf(document.activeElement as HTMLElement);
          controls[(index + (event.shiftKey ? controls.length - 1 : 1)) % controls.length]?.focus();
        }
      }}
    >
      <div
        ref={root}
        className="tutorial-welcome"
        role="dialog"
        lang={displayLanguage}
        tabIndex={-1}
        aria-busy={busy}
        aria-modal="true"
        aria-labelledby="tutorial-welcome-title"
        aria-describedby="tutorial-welcome-description"
      >
        <div className="tutorial-welcome-header">
          <div className="tutorial-welcome-icon">
            <BookOpen size={32} aria-hidden="true" />
          </div>
          <label className="tutorial-welcome-language">
            <span>
              <Languages size={16} aria-hidden="true" />
              {t('generated.components.layout.settingsmaincontent.language_738d5882')}
            </span>
            <AppLanguageSelect className="ui-field ui-field--md" value={displayLanguage} onChange={changeLanguage} disabled={busy} />
          </label>
        </div>
        <p className="tutorial-eyebrow">Open-Git-Control</p>
        <h1 id="tutorial-welcome-title">{t('ui.tutorialWelcome.yourProjectYourNextStep')}</h1>
        <p id="tutorial-welcome-description">{t('ui.tutorialWelcome.startWithAnOverviewOfEveryArea')}</p>
        <p className="tutorial-entry-muted">{t('ui.tutorialWelcome.withSampleDataAndNoSignIn')}</p>
        {failedAction && (
          <p role="alert" className="tutorial-entry-error">
            {failedAction === 'language' ? t('ui.tutorialWelcome.languageSaveFailed') : t('ui.tutorialWelcome.theIntroductionCouldNotBeOpenedPlease')}
          </p>
        )}
        <div className="tutorial-entry-actions">
          <button
            type="button"
            className="tutorial-button primary"
            disabled={busy}
            onClick={() => {
              setStarting(true);
              setFailedAction(null);
              void launchTutorial({ chapterId: 'basics' })
                .then(onClose)
                .catch(() => setFailedAction('tutorial'))
                .finally(() => setStarting(false));
            }}
          >
            {t('ui.tutorialWelcome.startIntroduction')}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="tutorial-button" disabled={busy} onClick={onClose}>
            {t('ui.tutorialWelcome.skip')}
          </button>
        </div>
      </div>
    </div>
  );
}
