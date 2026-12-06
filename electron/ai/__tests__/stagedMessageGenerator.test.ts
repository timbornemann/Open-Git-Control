import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../settings';
import { buildCommitMessageLanguageInstruction, buildCommitMessageStyleInstruction, hasMismatchedCommitTitleLanguage } from '../commitMessageGenerator';
import { generateStagedMessage } from '../stagedMessageGenerator';
import type { MessageSection } from '../stagedMessageSections';

async function* lines(values: string[]) {
  yield* values;
}
const patch = ['diff --git a/readme b/readme', '@@ -1 +1 @@', '-old', '+changed'];
const proposed = { title: 'Update the guide', description: '' };
const settings = { ...DEFAULT_SETTINGS, aiProvider: 'ollama' as const, aiCommitMessageLanguage: 'auto' as const };

describe('staged commit message generation', () => {
  it('recognizes known Chinese verbs in titles without spaces after a conventional prefix', () => {
    expect(hasMismatchedCommitTitleLanguage('fix(auth): 修复登录错误', 'en')).toBe(true);
    expect(hasMismatchedCommitTitleLanguage('fix(auth): 修复登录错误', 'zh-CN')).toBe(false);
    expect(hasMismatchedCommitTitleLanguage('fix(auth): fix login', 'zh-CN')).toBe(true);
  });
  it('recognizes Spanish imperative verbs with accents in commit titles', () => {
    expect(hasMismatchedCommitTitleLanguage('feat: añade un filtro', 'es')).toBe(false);
    expect(hasMismatchedCommitTitleLanguage('feat: añade un filtro', 'en')).toBe(true);
    expect(hasMismatchedCommitTitleLanguage('fix: update the filter', 'es')).toBe(true);
  });
  it.each([
    ['en', 'plain', 'Behebt #42'],
    ['de', 'detailed', 'Fixes #42'],
    ['auto', 'conventional', ''],
  ] as const)('uses one request with the configured %s language and %s style', async (language, style, note) => {
    const secret = 'sk-proj-' + 'x'.repeat(40);
    const keyKind = 'PRIVATE KEY';
    const message = language === 'de' ? { title: 'Aktualisiere den Leitfaden', description: 'Ergänzt ein Beispiel.' } : proposed;
    const ask = vi.fn(async () => JSON.stringify(message));
    const result = await generateStagedMessage(
      lines([...patch, '+token=' + secret, '------BEGIN ' + keyKind + '-----', '-private-body-marker', '------END ' + keyKind + '-----', '+replacement-code']),
      note,
      { ...settings, aiCommitMessageLanguage: language, aiCommitMessageStyle: style },
      ask,
    );
    expect(result).toEqual(message);
    expect(ask).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledWith(expect.stringContaining(buildCommitMessageLanguageInstruction(language)), expect.stringContaining('+changed'));
    expect(ask).toHaveBeenCalledWith(
      expect.stringContaining(buildCommitMessageStyleInstruction(style, language)),
      expect.stringContaining(JSON.stringify(note)),
    );
    expect(ask).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('[REDACTED_SECRET]'));
    expect(ask).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining(secret));
    expect(ask).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining('private-body-marker'));
    expect(ask).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('+replacement-code'));
  });

  it('covers every file and every part of a large hunk through multiple bounded reduction levels', async () => {
    const budget = 3900;
    const fileCount = 100;
    const paths = new Set<string>();
    const seen = new Set<string>();
    const largeParts: string[] = [];
    let reductionLevels = 0;
    let finals = 0;
    // Include a long single line with quotes, backslashes and non-BMP characters.
    const large = '+FIRST ' + 'ä😀"\\'.repeat(2300) + ' MIDDLE ' + 'ä😀"\\'.repeat(2300) + ' LAST';
    const diff = Array.from({ length: fileCount }, (_, i) => ['diff --git a/file-' + i + ' b/file-' + i, '+change-' + i + ' ' + 'value '.repeat(185)]).flat();
    diff.push('diff --git a/large b/large', '@@ -1 +1 @@', large);
    const ask = async (system: string, user: string) => {
      expect(Buffer.byteLength(system) + Buffer.byteLength(user) + 1024).toBeLessThanOrEqual(budget);
      const { notes, sections } = JSON.parse(user) as { notes?: string; sections: MessageSection[] };
      const markers = ['FIRST', 'MIDDLE', 'LAST'].filter((marker) => sections.some((s) => s.text.includes(marker)));
      for (const section of sections) {
        expect(seen.has(section.id)).toBe(false);
        seen.add(section.id);
        if (section.path) paths.add(section.path);
        if (section.path === 'a/large b/large') largeParts.push(section.text);
      }
      if (notes !== undefined) {
        finals++;
        expect(notes).toBe('issue 42');
        return JSON.stringify({ title: markers.join(' '), description: 'issue 42' });
      }
      if (sections.some((s) => s.id.startsWith('g'))) reductionLevels++;
      return JSON.stringify({ ids: sections.map((s) => s.id).reverse(), summary: markers.join(' ') + ' summary' + ' details'.repeat(44) });
    };
    expect(await generateStagedMessage(lines(diff), 'issue 42', settings, ask, budget)).toEqual({ title: 'FIRST MIDDLE LAST', description: 'issue 42' });
    expect(paths.size).toBe(fileCount + 1);
    expect(largeParts.join('')).toBe('@@ -1 +1 @@\n' + large + '\n');
    expect(reductionLevels).toBeGreaterThan(1);
    expect(finals).toBe(1);
  });

  it.each(['missing', 'duplicate', 'extra', 'failure'])('rejects a %s summary and never requests a final message', async (mode) => {
    const ask = vi.fn(async (system: string, user: string) => {
      expect(system).toContain('Summarize');
      if (mode === 'failure') throw new Error('test provider unavailable');
      const ids = JSON.parse(user).sections.map((s: MessageSection) => s.id);
      const invalid = mode === 'missing' ? ids.slice(1) : mode === 'extra' ? [...ids, 'unknown'] : [...ids, ids[0]];
      return JSON.stringify({ ids: invalid, summary: 'partial' });
    });
    await expect(generateStagedMessage(lines([...patch, '+' + 'word '.repeat(2500)]), '', settings, ask)).rejects.toThrow();
    expect(ask).toHaveBeenCalledOnce();
  });

  it('includes the end of notes that themselves exceed a single request', async () => {
    const hint = 'user context '.repeat(900) + 'issue-495';
    const ask = async (_system: string, user: string) => {
      const { notes, sections } = JSON.parse(user) as { notes?: string; sections: MessageSection[] };
      const summary = sections.some((s) => s.text.includes('issue-495')) ? 'issue-495' : 'other context';
      return JSON.stringify(notes === undefined ? { ids: sections.map((s) => s.id), summary } : { title: 'Update ' + summary });
    };
    expect(await generateStagedMessage(lines(patch), hint, settings, ask)).toEqual({ title: 'Update issue-495', description: '' });
  });

  it.each(['{}', '{"title":"fix: behebe die Suche"}', '{"title":"Fix title","description":23}'])('rejects an unusable final response', async (raw) => {
    await expect(generateStagedMessage(lines(patch), '', { ...settings, aiCommitMessageLanguage: 'en' }, async () => raw)).rejects.toThrow();
  });
});
