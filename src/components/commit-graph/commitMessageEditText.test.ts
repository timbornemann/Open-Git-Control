import { createLanguageTranslations } from '@/i18nCore';
import { describe, expect, it } from 'vitest';
import { commitEditErrorText } from './commitMessageEditText';

const t = createLanguageTranslations('en').t;
describe('commit edit failure reasons', () => {
  it.each([
    "fatal: cannot lock ref 'refs/heads/abort-release': expected a different object",
    "fatal: unable to write 'abort-controller.ts': Permission denied",
    'Remote verification was cancelled by the server.',
    'Remote rejected a file named blocked (dirty): permission denied.',
    'Git operation was aborted.',
  ])('keeps the failure reason without a confirmed cancellation: %s', (message) => {
    expect(commitEditErrorText(message, t)).toBe(message);
  });
  it('translates a rejection using its reason code after the language changes', () => {
    const german = createLanguageTranslations('de').t;
    const block = { reason: 'worktree', detail: 'C:/Work Trees/release: copy' } as const;
    expect(commitEditErrorText('Original provider message', german, false, block)).toBe(
      'Ein anderer Worktree verwendet diesen Abschnitt. C:/Work Trees/release: copy',
    );
  });
  it('explains only an explicitly confirmed cancellation', () => {
    expect(commitEditErrorText('Git operation was aborted.', t, true)).toContain('Your draft has been kept');
  });
});
