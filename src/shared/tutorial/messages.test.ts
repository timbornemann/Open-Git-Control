import { expect, it, vi } from 'vitest';
import type { AppLanguage } from '../languages';
import { lessonText } from './messages';
import { tutorialText } from './types';

// Exercise an added language without shipping sample text in a production catalog.
vi.mock('../languages', () => ({ APP_LANGUAGES: ['fr', 'en', 'de'] }));
vi.mock('../localization/tutorialCatalogs', () => ({
  tutorialCatalogs: {
    de: { lessonExamples: { commitTitle: 'Titel: {commitMessage}' } },
    en: { lessonExamples: { commitTitle: 'Title: {commitMessage}' } },
    fr: { lessonExamples: { commitTitle: '{commitMessage} (titre)' } },
  },
}));

it('resolves translated variables in each registered language and reads existing two-language lessons', () => {
  const language = 'fr' as AppLanguage;
  const title = lessonText('lessonExamples', 'commitTitle', { commitMessage: ['bereit', 'ready', 'prêt'] });
  expect(title).toEqual(['Titel: bereit', 'Title: ready', 'prêt (titre)']);
  expect(tutorialText(title, language)).toBe('prêt (titre)');
  expect(tutorialText(['bestehend', 'existing'], language)).toBe('existing');
});
