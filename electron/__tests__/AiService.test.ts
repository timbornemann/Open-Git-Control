import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiService } from '../AiService';
import { baseSettings, createFakeGitService, okJsonResponse } from './helpers/aiServiceTestUtils';

const fakeGitService = createFakeGitService();

describe('AiService gemini secret access', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fails when no gemini api key is available', async () => {
    const service = new AiService(fakeGitService);
    await expect(service.testConnection(baseSettings, () => '')).rejects.toThrow('Der API-Schlüssel für Gemini fehlt.');
  });

  it('fails when secure key access throws', async () => {
    const service = new AiService(fakeGitService);
    await expect(
      service.listModels(baseSettings, () => {
        throw new Error('secret backend unavailable');
      }),
    ).rejects.toThrow('secret backend unavailable');
  });

  it('uses secure key when present', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ models: [] }),
    }));
    vi.stubGlobal('fetch', fetchMock as any);

    const service = new AiService(fakeGitService);
    await service.listModels(baseSettings, () => 'secure-key-123');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('secure-key-123');
    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ headers: { 'x-goog-api-key': 'secure-key-123' } });
  });
});

describe('AiService release notes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('passes the semantic release classification to the AI prompt', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: any) =>
      okJsonResponse({
        candidates: [
          {
            content: {
              parts: [{ text: '# Release v2.0.0\n\nThis major release adds the new workflow.' }],
            },
          },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetchMock as any);

    const service = new AiService(fakeGitService);
    const generated = await service.generateReleaseNotes({ ...baseSettings, aiCommitMessageLanguage: 'en' }, () => 'secure-key-123', {
      tagName: 'v2.0.0',
      releaseName: 'Release v2.0.0',
      lastReleaseTag: 'v1.4.2',
      commits: [
        {
          hash: 'abc123',
          shortHash: 'abc123',
          subject: 'feat: neuen Ablauf hinzufügen',
          description: 'BREAKING CHANGE: rename config.json to settings.json.\nPreserve existing values.',
          author: 'Tim',
          date: '2026-06-14',
          htmlUrl: 'https://github.com/acme/project/commit/abc123',
        },
      ],
      repositoryHtmlUrl: 'https://github.com/acme/project',
      language: 'en',
      versionBump: 'major',
      projectInstructions: 'Write in a friendly tone.\nUse short paragraphs.',
      releaseInstructions: 'Focus on the new workflow and its migration steps.',
    });

    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    const systemPrompt = requestBody.systemInstruction.parts[0].text;
    const userPrompt = requestBody.contents[0].parts[0].text;

    expect(systemPrompt).toContain('Write in English.');
    expect(systemPrompt).toContain('semantic version classification');
    expect(systemPrompt).toContain('Do not invent URLs');
    expect(systemPrompt).toContain('Otherwise omit the entire section');
    expect(userPrompt).toContain('BREAKING CHANGE: rename config.json to settings.json.');
    expect(userPrompt).toContain('Description (repository data)');
    expect(userPrompt).toContain('Semantic version change: major');
    expect(userPrompt).toContain('Project instructions (apply to every release):\nWrite in a friendly tone.\nUse short paragraphs.');
    expect(userPrompt).toContain('Instructions for this release only:\nFocus on the new workflow and its migration steps.');
    expect(systemPrompt).toContain('take precedence when they conflict');
    expect(userPrompt).toContain('Explicitly call this a major release');
    expect(userPrompt).toContain('breaking changes and migration requirements');
    expect(userPrompt).toContain('Repository URL: https://github.com/acme/project');
    expect(userPrompt).toContain('url=https://github.com/acme/project/commit/abc123');
    expect(userPrompt).toContain('Never write example.com');
    expect(generated.markdown).toContain('This major release');
    expect(generated.source).toBe('ai');
    expect(generated.warning).toBeUndefined();
  });

  it('links only explicit commit urls in the deterministic fallback', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('provider unavailable');
    });
    vi.stubGlobal('fetch', fetchMock as any);

    const service = new AiService(fakeGitService);
    const generated = await service.generateReleaseNotes(baseSettings, () => 'secure-key-123', {
      tagName: 'v1.3.1',
      releaseName: 'Release v1.3.1',
      lastReleaseTag: 'v1.3.0',
      commits: [
        {
          hash: 'abc123',
          shortHash: 'abc123',
          subject: 'fix: keep release links real',
          description: 'Use the original repository URL.',
          author: 'Tim',
          date: '2026-06-14',
          htmlUrl: 'https://github.com/acme/project/commit/abc123',
        },
        {
          hash: 'def456',
          shortHash: 'def456',
          subject: 'docs: update changelog',
          author: 'Tim',
          date: '2026-06-15',
        },
      ],
      repositoryHtmlUrl: 'https://github.com/acme/project',
      language: 'en',
      versionBump: 'patch',
    });

    expect(generated.markdown).toContain('- fix: keep release links real ([abc123](https://github.com/acme/project/commit/abc123))');
    expect(generated.markdown).toContain('This patch release');
    expect(generated.markdown).toContain('- docs: update changelog (def456)');
    expect(generated.markdown).not.toContain('example.com');
    expect(generated.markdown).toContain('  Use the original repository URL.');
    expect(generated.source).toBe('fallback');
    expect(generated.warning).toContain('Die KI-Generierung ist fehlgeschlagen.');
    expect(generated.warning).toContain('provider unavailable');
  });

  it('names the release type in the deterministic fallback without commits', async () => {
    const service = new AiService(fakeGitService);
    const generated = await service.generateReleaseNotes(baseSettings, () => '', {
      tagName: 'v1.3.0',
      releaseName: 'Release v1.3.0',
      lastReleaseTag: 'v1.2.4',
      commits: [],
      language: 'en',
      versionBump: 'minor',
    });

    expect(generated.markdown).toContain('This minor release');
    expect(generated.source).toBe('fallback');
    expect(generated.warning).toContain('keine Commits');
  });

  it('removes an empty breaking section from the AI result and preserves a documented one', async () => {
    const response = vi
      .fn()
      .mockResolvedValueOnce(
        okJsonResponse({ candidates: [{ content: { parts: [{ text: '# Release\n\n## Breaking Changes\nNone\n\n## Fixed\n- Content.' }] } }] }),
      )
      .mockResolvedValueOnce(
        okJsonResponse({ candidates: [{ content: { parts: [{ text: '# Release\n\n## Breaking Changes\n- Rename config.json; keep existing values.' }] } }] }),
      );
    vi.stubGlobal('fetch', response);
    const service = new AiService(fakeGitService);
    const params = {
      tagName: 'v1',
      releaseName: 'Release v1',
      commits: [
        { hash: 'abc', shortHash: 'abc', subject: 'fix: content', description: 'Rename config.json; keep existing values.', author: 'Tim', date: '2026-10-06' },
      ],
      language: 'en' as const,
      versionBump: 'patch' as const,
    };
    expect((await service.generateReleaseNotes(baseSettings, () => 'key', params)).markdown).toBe('# Release\n\n## Fixed\n- Content.');
    expect((await service.generateReleaseNotes(baseSettings, () => 'key', params)).markdown).toContain('## Breaking Changes\n- Rename config.json');
  });
});
