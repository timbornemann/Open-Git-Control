import type { AppLanguage } from '@/shared/languages';
import { tutorialUiText } from '@/shared/tutorial/messages';
import { useEffect, useRef } from 'react';
import { CheckCircle2, ChevronRight, X } from 'lucide-react';
import { TUTORIAL_CHAPTERS } from '@/shared/tutorial/catalog';
import { TUTORIAL_SECTIONS, tutorialSection } from '@/shared/tutorial/curriculum';
import { tutorialText } from '@/shared/tutorial/types';

export function ChapterChooser({
  language,
  completed,
  finished,
  currentChapter,
  onSelect,
  onDismiss,
}: {
  language: AppLanguage;
  completed: string[];
  finished: boolean;
  currentChapter: string;
  onSelect: (index: number) => void;
  onDismiss: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const overviewDone = finished && currentChapter === 'basics';
  const nextIndex = TUTORIAL_CHAPTERS.findIndex((chapter) => chapter.id === currentChapter) + 1;
  const recommended = nextIndex < TUTORIAL_CHAPTERS.length ? nextIndex : 1;
  useEffect(() => {
    const focused = document.activeElement as HTMLElement | null;
    (
      root.current?.querySelector<HTMLButtonElement>('[data-tutorial="continue-learning"]') || root.current?.querySelector<HTMLButtonElement>('button')
    )?.focus();
    return () => focused?.focus();
  }, []);
  return (
    <div
      className="tutorial-welcome-backdrop"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDismiss();
        if (event.key === 'Tab') {
          const buttons = [...root.current!.querySelectorAll<HTMLButtonElement>('button')];
          const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
          event.preventDefault();
          buttons[(index + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus();
        }
      }}
    >
      <div className="tutorial-chapter-chooser" ref={root} role="dialog" aria-modal="true" aria-labelledby="tutorial-chapters-title">
        <header>
          <div>
            <p className="tutorial-eyebrow">{tutorialUiText(language, 'learningPath')}</p>
            <h2 id="tutorial-chapters-title">
              {overviewDone
                ? tutorialUiText(language, 'overviewComplete')
                : finished
                  ? tutorialUiText(language, 'lessonComplete')
                  : tutorialUiText(language, 'chooseLesson')}
            </h2>
          </div>
          <button type="button" className="tutorial-button" aria-label={tutorialUiText(language, 'closeChooser')} onClick={onDismiss}>
            <X size={16} />
          </button>
        </header>
        {finished && (
          <div className="tutorial-learning-choice">
            <p>{overviewDone ? tutorialUiText(language, 'continueIntroduction') : tutorialUiText(language, 'continueLesson')}</p>
            <div className="tutorial-entry-actions">
              <button type="button" className="tutorial-button primary" data-tutorial="continue-learning" onClick={() => onSelect(recommended)}>
                {tutorialUiText(language, 'keepLearning')}: {tutorialText(TUTORIAL_CHAPTERS[recommended].title, language)}
              </button>
              <button type="button" className="tutorial-button" data-tutorial="finish-learning" onClick={() => void window.tutorialHost!.close()}>
                {tutorialUiText(language, 'continueLater')}
              </button>
            </div>
          </div>
        )}
        {TUTORIAL_SECTIONS.map((section) => {
          const lessons = TUTORIAL_CHAPTERS.filter((chapter) => tutorialSection(chapter) === section.id);
          return (
            lessons.length > 0 && (
              <section className="tutorial-lesson-section" key={section.id}>
                <h3>{tutorialText(section.title, language)}</h3>
                <div className="tutorial-chapter-list">
                  {lessons.map((chapter) => (
                    <button type="button" key={chapter.id} onClick={() => onSelect(TUTORIAL_CHAPTERS.indexOf(chapter))}>
                      <span>
                        <strong>{tutorialText(chapter.title, language)}</strong>
                        <small>{tutorialText(chapter.description, language)}</small>
                        <small>
                          {chapter.steps.length} {tutorialUiText(language, 'steps')}
                        </small>
                      </span>
                      {completed.includes(chapter.id) ? (
                        <CheckCircle2 size={18} aria-label={tutorialUiText(language, 'completed')} />
                      ) : (
                        <ChevronRight size={18} aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )
          );
        })}
        {!finished && (
          <button type="button" className="tutorial-button" onClick={() => void window.tutorialHost!.close()}>
            {tutorialUiText(language, 'returnToApp')}
          </button>
        )}
      </div>
    </div>
  );
}
