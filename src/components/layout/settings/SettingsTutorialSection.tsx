import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BookOpen, Cloud, FolderOpen, GitBranch, Layers, ListTodo, Search, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { TUTORIAL_CHAPTERS } from '@/shared/tutorial/catalog';
import { TUTORIAL_SECTIONS, tutorialSection, tutorialSearchText } from '@/shared/tutorial/curriculum';
import { tutorialText } from '@/shared/tutorial/types';
import { launchTutorial, tutorialProgress, tutorialAvailable } from '@/tutorial/entryApi';
import { getElectronApi } from '@/services/electronApi';
import { TutorialLessonRow } from './TutorialLessonRow';
import './settingsTutorial.css';

const topicIcons = {
  overview: BookOpen,
  repo: GitBranch,
  localRepos: FolderOpen,
  planner: ListTodo,
  hosting: Cloud,
  analytics: BarChart3,
  settings: Settings2,
};
type Topic = (typeof TUTORIAL_SECTIONS)[number]['id'] | 'all';
type Props = { query?: string; onClearSearch?: () => void };
const searchableChapters = TUTORIAL_CHAPTERS.map((chapter) => ({ chapter, text: tutorialSearchText(chapter) }));

export function SettingsTutorialSection({ query = '', onClearSearch }: Props) {
  const { language, t, locale } = useI18n();
  const [completed, setCompleted] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const starting = useRef(false);
  const [topic, setTopic] = useState<Topic>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void tutorialProgress()
        .then((progress) => {
          if (active) setCompleted(progress.completedChapters);
        })
        .catch(() => undefined);
    refresh();
    const unsubscribe = getElectronApi()?.app?.onTutorialClosed?.(refresh);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      unsubscribe?.();
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const start = (chapterId: string, stepId?: string) => {
    if (starting.current || !tutorialAvailable()) return;
    starting.current = true;
    setBusy(true);
    setError('');
    void launchTutorial({ chapterId, ...(stepId ? { stepId } : {}) })
      .catch(() => setError(t('ui.settingsTutorialSection.theIntroductionCouldNotBeOpenedPlease')))
      .finally(() => {
        starting.current = false;
        setBusy(false);
      });
  };
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return searchableChapters.filter(({ text }) => words.every((word) => text.includes(word))).map(({ chapter }) => chapter);
  }, [query]);
  const chapters = matches.filter((chapter) => topic === 'all' || tutorialSection(chapter) === topic);
  const completedCount = TUTORIAL_CHAPTERS.filter((chapter) => completed.includes(chapter.id)).length;
  const topicLabel = (id: Topic) =>
    id === 'all'
      ? t('ui.settingsTutorialSection.allLessons')
      : id === 'repo'
        ? t('ui.settingsTutorialSection.gitFiles')
        : id === 'settings'
          ? t('ui.settingsTutorialSection.aiSettings')
          : tutorialText(TUTORIAL_SECTIONS.find((section) => section.id === id)!.title, language);
  const selectTopic = (value: Topic) => {
    setTopic(value);
    setExpanded(null);
    resultsRef.current?.scrollIntoView?.({ block: 'start' });
  };
  const available = tutorialAvailable();
  return (
    <section className="tutorial-catalog" aria-labelledby="settings-tutorial-title" data-tutorial="help">
      <header className="tutorial-catalog-intro">
        <div>
          <h3 id="settings-tutorial-title" tabIndex={-1}>
            {t('ui.settingsTutorialSection.practiceWithSampleData')}
          </h3>
          <p>{t('ui.settingsTutorialSection.chooseATopicOrSearchForA')}</p>
        </div>
        <div className="tutorial-catalog-progress">
          <span>
            {t('ui.settingsTutorialSection.completedCountOfTutorialChaptersCountCompleted', {
              completedCount,
              tutorialChaptersCount: TUTORIAL_CHAPTERS.length,
            })}
          </span>
          <div
            role="progressbar"
            aria-label={t('ui.settingsTutorialSection.learningProgress')}
            aria-valuemin={0}
            aria-valuemax={TUTORIAL_CHAPTERS.length}
            aria-valuenow={completedCount}
          >
            <span style={{ width: `${(completedCount / TUTORIAL_CHAPTERS.length) * 100}%` }} />
          </div>
        </div>
      </header>
      {!available && <p className="tutorial-catalog-notice">{t('ui.settingsTutorialSection.theInteractiveIntroductionIsAvailableInThe')}</p>}
      {error && (
        <p role="alert" className="tutorial-catalog-error">
          {error}
        </p>
      )}
      <div className="tutorial-catalog-layout">
        <nav className="tutorial-topics" aria-label={t('ui.settingsTutorialSection.lessonTopics')}>
          <span className="tutorial-topics-label">{t('ui.settingsTutorialSection.topics')}</span>
          {[{ id: 'all' as const }, ...TUTORIAL_SECTIONS].map(({ id }) => {
            const Icon = id === 'all' ? Layers : topicIcons[id];
            const count = matches.filter((chapter) => id === 'all' || tutorialSection(chapter) === id).length;
            return (
              <button
                type="button"
                key={id}
                className={`tutorial-topic${topic === id ? ' is-active' : ''}`}
                aria-pressed={topic === id}
                onClick={() => selectTopic(id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{topicLabel(id)}</span>
                <span className="tutorial-topic-count">{count.toLocaleString(locale)}</span>
              </button>
            );
          })}
        </nav>
        <div className="tutorial-catalog-results" ref={resultsRef}>
          <div className="tutorial-catalog-results-heading">
            <h3>{topicLabel(topic)}</h3>
            <span role="status">
              {terms.length
                ? t('ui.settingsTutorialSection.resultCount', { count: chapters.length })
                : t('ui.settingsTutorialSection.lessonCount', { count: chapters.length })}
            </span>
          </div>
          {TUTORIAL_SECTIONS.map((section) => {
            const lessons = chapters.filter((chapter) => tutorialSection(chapter) === section.id);
            return (
              lessons.length > 0 && (
                <section className="tutorial-catalog-group" key={section.id} aria-label={tutorialText(section.title, language)}>
                  {topic === 'all' && <h4 className="tutorial-catalog-group-title">{tutorialText(section.title, language)}</h4>}
                  <div className="tutorial-lesson-list">
                    {lessons.map((chapter) => (
                      <TutorialLessonRow
                        key={chapter.id}
                        chapter={chapter}
                        completed={completed.includes(chapter.id)}
                        expanded={expanded === chapter.id}
                        disabled={busy || !available}
                        onToggle={() => setExpanded((previous) => (previous === chapter.id ? null : chapter.id))}
                        onStart={start}
                      />
                    ))}
                  </div>
                </section>
              )
            );
          })}
          {!chapters.length && (
            <div className="tutorial-catalog-empty">
              <Search size={24} aria-hidden="true" />
              <h4>{t('ui.settingsTutorialSection.noMatchingLessons')}</h4>
              <p>{t('ui.settingsTutorialSection.tryAnotherSearchTermOrChooseA')}</p>
              <div>
                {topic !== 'all' && (
                  <Button variant="ghost" onClick={() => selectTopic('all')}>
                    {t('ui.settingsTutorialSection.searchAllTopics')}
                  </Button>
                )}
                {query && onClearSearch && (
                  <Button variant="ghost" onClick={onClearSearch}>
                    {t('ui.settingsTutorialSection.clearSearch')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
