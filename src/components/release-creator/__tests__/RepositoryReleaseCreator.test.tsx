// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import type { AiCommitMessageLanguageDto } from '@/types/aiDtos';
import type { HostedRepository, HostingCapabilities } from '@/types/hostingDtos';
import { RepositoryReleaseCreator } from '../RepositoryReleaseCreator';
import { releaseDraftKey, useReleaseDraftState } from '../releaseDraftState';
import { storageClient } from '@/services/storageClient';
import type { RepositoryUiPreferences } from '@/shared/ipc/repositoryUiPreferences';

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  generate: vi.fn(),
  target: null as unknown,
  config: vi.fn(),
  tab: vi.fn(),
  toast: vi.fn(),
  openExternal: vi.fn(),
  branch: 'main',
  language: 'en' as 'de' | 'en',
  aiLanguage: 'auto' as AiCommitMessageLanguageDto,
}));
vi.mock('@/hooks/useAppToast', () => ({ useAppToast: () => mocks.toast }));
vi.mock('../useReleaseTarget', () => ({ useReleaseTarget: () => mocks.target }));
vi.mock('@/services/hostingClient', () => ({ hostingClient: { request: mocks.request, sessionVersion: () => 0 } }));
vi.mock('@/services/aiClient', () => ({ aiClient: { generateReleaseNotes: mocks.generate } }));
vi.mock('@/services/appClient', () => ({ appClient: { selectFiles: async () => [], isAvailable: () => true, openExternalUrl: mocks.openExternal } }));
vi.mock('@/contexts/AppStateContext', () => ({
  useGitStore: (select: (state: unknown) => unknown) => select({ currentBranch: mocks.branch, refreshTrigger: 0, triggerRefresh: vi.fn() }),
  useSettingsStore: (select: (state: unknown) => unknown) => select({ settings: { language: mocks.language, aiCommitMessageLanguage: mocks.aiLanguage } }),
  useUIStore: (select: (state: unknown) => unknown) => select({ onOpenRemoteConfig: mocks.config, setActiveTab: mocks.tab, setConfirmDialog: vi.fn() }),
  useAppStateReader: () => () => ({ repository: { activeRepo: 'C:/repo' } }),
}));

const repository = (id: string): HostedRepository => ({
  ref: { connectionId: id, repositoryId: '1', fullPath: 'team/repo' },
  name: 'repo',
  fullName: 'team/repo',
  description: null,
  cloneUrl: 'https://forge.example/team/repo.git',
  htmlUrl: 'https://forge.example/team/repo',
  defaultBranch: 'main',
  private: true,
  fork: false,
});
const capabilities = { releases: 'native', releaseAssets: true, draftRelease: true, prerelease: true } as HostingCapabilities;
const history = {
  existingTags: ['v1.0.0'],
  lastReleaseTag: 'v1.0.0',
  repositoryHtmlUrl: 'https://forge.example/team/repo',
  targetOid: 'a'.repeat(40),
  commitsTarget: 'main',
  fallbackUsed: false,
  commitsSinceLastRelease: [
    {
      hash: 'a'.repeat(40),
      shortHash: 'aaaaaaa',
      subject: 'after last release',
      description: 'Preserve existing settings.\n\n- Include migration details.',
      author: 'Author',
      date: '2026-10-06',
    },
  ],
};
function target(id: string, caps = capabilities) {
  const repo = repository(id);
  const endpoint = { repoPath: 'C:/repo', remoteName: 'origin', url: repo.cloneUrl, repository: repo.ref };
  return { scope: id, repository: repo, endpoint, choices: [endpoint], capabilities: caps, loading: false, missingTarget: false, error: '', choose: vi.fn() };
}
let root: Root;
let host: HTMLDivElement;
const render = async (repoPath = 'C:/repo') =>
  act(async () => {
    root.render(createElement(I18nProvider, { language: mocks.language }, createElement(RepositoryReleaseCreator, { repoPath, requestedTarget: null })));
  });
const click = async (text: string) =>
  act(async () => {
    const button = [...host.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === text || item.textContent?.trim() === text);
    expect(button).toBeTruthy();
    button!.click();
  });
async function notes(value: string) {
  await act(async () => {
    const input = host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function instructions(kind: 'release' | 'project', value: string) {
  await act(async () => {
    const input = host.querySelector<HTMLTextAreaElement>(`textarea[data-release-instructions="${kind}"]`)!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  return {
    promise: new Promise<T>((done) => {
      resolve = done;
    }),
    resolve: (value: T) => resolve(value),
  };
}
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useReleaseDraftState.setState({ sessions: {} });
  mocks.target = target('forgejo');
  mocks.branch = 'main';
  mocks.language = 'en';
  mocks.aiLanguage = 'auto';
  mocks.request.mockReset();
  mocks.generate.mockReset();
  mocks.request.mockResolvedValue(history);
  mocks.generate.mockResolvedValue({ success: true, data: { markdown: 'AI notes', source: 'ai' } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('full repository release creator', () => {
  it('uses the app language for templates and for AI set to Auto while keeping the existing draft', async () => {
    await render();
    await notes('Keep this draft while changing settings.');
    await instructions('release', 'Focus on search.');
    mocks.language = 'de';
    await render();
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('Keep this draft while changing settings.');
    expect(host.querySelector<HTMLTextAreaElement>('[data-release-instructions="release"]')!.value).toBe('Focus on search.');

    await click('Notes aus Vorlage erstellen');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('Dieses Patch-Release');
    await click('Release Notes mit KI generieren');
    expect(mocks.generate).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'de', releaseInstructions: 'Focus on search.' }));

    mocks.language = 'en';
    await render();
    await click('Generate notes from template');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('This patch release');
    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'en' }));
  });

  it('requests English notes and appends an English changelog when the app is in German and AI is set to English', async () => {
    mocks.language = 'de';
    mocks.aiLanguage = 'en';
    await render();
    await click('Notes aus Vorlage erstellen');
    const body = host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!;
    expect(body.value).toContain('Dieses Patch-Release');

    await click('Release Notes mit KI generieren');
    expect(mocks.generate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ language: 'en', hints: expect.arrayContaining(['Group changes into clear sections like Added, Changed, Fixed.']) }),
    );
    expect(body.value).toContain('## Commit List (Automatic)');
    expect(body.value).not.toContain('## Commit-Liste (automatisch)');
  });

  it('keeps the draft when the AI language changes before the result arrives', async () => {
    const pending = deferred<unknown>();
    mocks.generate.mockReturnValueOnce(pending.promise);
    await render();
    await notes('Keep this draft');
    await click('Generate release notes with AI');
    mocks.aiLanguage = 'de';
    await render();
    await act(async () => pending.resolve({ success: true, data: { markdown: 'Old English result', source: 'ai' } }));
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('Keep this draft');

    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'de' }));
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('## Commit-Liste (automatisch)');
  });

  it('saves project instructions durably, combines them with release hints and restores only the project defaults in a fresh session', async () => {
    const saved: Record<string, RepositoryUiPreferences> = {};
    vi.spyOn(storageClient, 'hasUiPreferences').mockReturnValue(true);
    vi.spyOn(storageClient, 'uiPreferences').mockImplementation(async () => ({ success: true, data: structuredClone(saved) }));
    const persist = vi.spyOn(storageClient, 'updateUiPreferences').mockImplementation(async ({ repoPath, patch }) => {
      saved[repoPath] = { ...saved[repoPath], ...patch };
      return { success: true, data: structuredClone(saved) };
    });
    await render();
    await click('Configure');
    await instructions('project', 'Friendly tone.\nExplain benefits first.');
    await click('Save for this project');
    expect(persist).toHaveBeenCalledExactlyOnceWith({ repoPath: 'C:/repo', patch: { releaseNotesInstructions: 'Friendly tone.\nExplain benefits first.' } });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).toContain('Saved · for every release');
    await instructions('release', 'Highlight the new search.');
    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        projectInstructions: 'Friendly tone.\nExplain benefits first.',
        releaseInstructions: 'Highlight the new search.',
      }),
    );
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('AI notes');

    act(() => root.unmount());
    useReleaseDraftState.setState({ sessions: {} });
    root = createRoot(host);
    await render();
    expect(host.querySelector<HTMLTextAreaElement>('[data-release-instructions="release"]')!.value).toBe('');
    await click('Configure');
    expect(host.querySelector<HTMLTextAreaElement>('[data-release-instructions="project"]')!.value).toBe('Friendly tone.\nExplain benefits first.');
    await click('Cancel');
    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenLastCalledWith(
      expect.objectContaining({ projectInstructions: 'Friendly tone.\nExplain benefits first.', releaseInstructions: '' }),
    );

    await render('C:/other');
    await click('Configure');
    expect(host.querySelector<HTMLTextAreaElement>('[data-release-instructions="project"]')!.value).toBe('');
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('keeps failed project edits in the dialog and does not treat them as saved instructions', async () => {
    vi.spyOn(storageClient, 'hasUiPreferences').mockReturnValue(true);
    vi.spyOn(storageClient, 'uiPreferences').mockResolvedValue({ success: true, data: { 'C:/repo': { releaseNotesInstructions: 'Existing tone.' } } });
    vi.spyOn(storageClient, 'updateUiPreferences').mockResolvedValue({ success: false, error: 'Settings file is read-only.' });
    await render();
    await click('Configure');
    await instructions('project', 'Unsaved replacement.');
    await click('Save for this project');
    expect(host.querySelector('[role="dialog"]')).toBeTruthy();
    expect(host.querySelector<HTMLTextAreaElement>('[data-release-instructions="project"]')!.value).toBe('Unsaved replacement.');
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('read-only');
    expect(mocks.generate).not.toHaveBeenCalled();
    await click('Cancel');
    await click('Reload');
    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ projectInstructions: 'Existing tone.' }));
  });

  it('previews the current draft without publishing or losing text and refreshes after notes generation', async () => {
    await render();
    const body = '## Fixed\n\n- **Keep the draft**\n\n[Details](https://forge.example/team/repo/commit/aaaaaaa)\n\n<script>unsafe()</script>';
    await notes(body);
    mocks.request.mockClear();
    await click('Preview');
    const preview = host.querySelector('.release-notes-preview')!;
    expect(preview.querySelector('h2')?.textContent).toBe('Fixed');
    expect(preview.querySelector('strong')?.textContent).toBe('Keep the draft');
    expect(preview.querySelector('script')).toBeNull();
    expect(host.querySelector('.release-textarea--editor')).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
    await act(async () => preview.querySelector<HTMLAnchorElement>('a')!.click());
    expect(mocks.openExternal).toHaveBeenCalledWith('https://forge.example/team/repo/commit/aaaaaaa');
    await click('Edit');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe(body);

    await click('Preview');
    mocks.generate.mockResolvedValue({ success: true, data: { markdown: '## Generated\n\nUpdated notes.', source: 'ai' } });
    await click('Generate release notes with AI');
    expect(host.querySelector('.release-notes-preview h2')?.textContent).toBe('Generated');
    expect(host.querySelector('.release-notes-preview')?.textContent).toContain('Updated notes.');
    await click('Edit');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('## Generated');
  });

  it('offers an offline empty preview and keeps preview contents isolated when changing repositories', async () => {
    mocks.target = { ...target('offline'), repository: null, capabilities: null };
    await render();
    await click('Preview');
    expect(host.querySelector('.release-notes-preview')?.textContent).toContain('No release notes yet.');
    expect(mocks.request).not.toHaveBeenCalled();
    await click('Edit');
    await notes('# Private draft');
    await click('Preview');
    expect(host.querySelector('.release-notes-preview h1')?.textContent).toBe('Private draft');
    await render('C:/other');
    await click('Preview');
    expect(host.querySelector('.release-notes-preview')?.textContent).not.toContain('Private draft');
    await render();
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('# Private draft');
  });

  it.each(['Patch', 'Minor', 'Major'])('generates the %s template and a full commit list without an AI or network request', async (version) => {
    await render();
    await click(version);
    mocks.request.mockClear();
    await click('Generate notes from template');
    const body = host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value;
    expect(body).toContain(`This ${version.toLowerCase()} release`);
    expect(body).toContain('  Preserve existing settings.\n\n  - Include migration details.');
    expect(body.match(/## Commit List/g)).toHaveLength(1);
    expect(body).not.toContain('Breaking Changes');
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('can prepare editable local notes without hosting metadata, using an explicit local baseline and no AI', async () => {
    mocks.target = { ...target('offline'), repository: null, capabilities: null, error: 'Network unavailable' };
    mocks.request.mockImplementation(async (operation) => {
      if (operation === 'releaseNotesCommits')
        return [{ sha: 'b'.repeat(40), message: 'fix: offline notes', description: 'Preserve configuration.', author: 'Author', date: '2026-10-06' }];
      throw new Error('Unexpected network request');
    });
    await render();
    await click('Patch');
    await act(async () => {
      const key = releaseDraftKey('C:/repo', repository('offline').ref, 'origin');
      useReleaseDraftState.getState().update(key, (previous) => ({ ...previous!, form: { ...previous!.form, fromRef: 'v1.0.0' } }));
    });
    await click('Generate notes from template');
    expect(mocks.request).toHaveBeenCalledWith('releaseNotesCommits', { repoPath: 'C:/repo', toRef: 'main', fromRef: 'v1.0.0' });
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('  Preserve configuration.');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.disabled).toBe(false);
    expect((host.querySelector('.release-primary-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('passes descriptions to AI and omits placeholder breaking sections from the result', async () => {
    await render();
    mocks.generate.mockResolvedValue({ success: true, data: { markdown: '# Release\n\n## Breaking Changes\n- None\n\n## Fixed\n- Content.', source: 'ai' } });
    await click('Generate release notes with AI');
    expect(mocks.generate).toHaveBeenCalledWith(
      expect.objectContaining({ commits: [expect.objectContaining({ description: history.commitsSinceLastRelease[0].description })] }),
    );
    const body = host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value;
    expect(body).not.toContain('Breaking Changes');
    expect(body).not.toContain('None');
    expect(body).toContain('  Preserve existing settings.');
  });

  it('does not append a second automatic list to the backend offline fallback', async () => {
    await render();
    mocks.generate.mockResolvedValue({
      success: true,
      data: { markdown: '# Release\n\n## Commit List (Automatic)\n- after last release', source: 'fallback' },
    });
    await click('Generate release notes with AI');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value.match(/## Commit List/g)).toHaveLength(1);
  });

  it('preserves the draft on local history failure and ignores late local history after a repository switch', async () => {
    mocks.target = { ...target('offline'), repository: null, capabilities: null, error: 'Network unavailable' };
    mocks.request.mockRejectedValue(new Error('Notes baseline not found'));
    await render();
    await click('Patch');
    await notes('Keep my draft');
    await click('Generate notes from template');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('Keep my draft');
    expect(mocks.toast).toHaveBeenCalledWith('Notes baseline not found', true);
    const late = deferred<unknown>();
    mocks.request.mockReturnValue(late.promise);
    await click('Generate notes from template');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.disabled).toBe(true);
    await render('C:/other');
    await act(async () => late.resolve([{ sha: 'a'.repeat(40), message: 'private old changes', description: 'Do not cross repositories.' }]));
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('');
    const key = releaseDraftKey('C:/repo', repository('offline').ref, 'origin');
    expect(useReleaseDraftState.getState().sessions[key].form.body).toBe('Keep my draft');
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it('retains the original version, AI options, history, notes and asset tools without publishing when opened', async () => {
    await render();
    expect(host.querySelector('.release-creator')).toBeTruthy();
    expect([...host.querySelectorAll('.release-version-bump-btn')].map((node) => node.textContent)).toEqual(['Major', 'Minor', 'Patch']);
    expect(host.querySelector<HTMLInputElement>('input')!.value).toBe('v1.0.1');
    expect(host.querySelector('.release-history')?.textContent || host.textContent).toContain('after last release');
    expect(host.querySelectorAll('.release-ai-option')).toHaveLength(6);
    expect(host.textContent).toContain('Add assets');
    expect(host.textContent).toContain('Draft');
    expect(host.textContent).toContain('Pre-release');
    await click('Minor');
    expect(host.querySelector<HTMLInputElement>('input')!.value).toBe('v1.1.0');
    expect(mocks.request.mock.calls.every(([operation]) => operation === 'releaseContext')).toBe(true);
  });

  it('keeps notes and options in independent session drafts across repositories and complete hosting identities', async () => {
    await render();
    await notes('private notes');
    mocks.target = target('github');
    await render();
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('');
    await notes('backup notes');
    mocks.target = target('forgejo');
    await render('C:/other');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('');
    await render();
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('private notes');
    await click('Refresh');
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('private notes');
  });

  it('uses provider capabilities for draft, prerelease, uploads and the publication label', async () => {
    mocks.target = target('gitlab', { ...capabilities, draftRelease: false, prerelease: false });
    await render();
    expect(host.querySelectorAll('.release-option-card')).toHaveLength(0);
    expect(host.textContent).toContain('Add assets');
    mocks.target = target('bitbucket', { ...capabilities, releases: 'tags', draftRelease: false, prerelease: false, releaseAssets: false });
    await render();
    expect(host.querySelector('.release-assets-panel')).toBeNull();
    expect(host.querySelector('.release-primary-btn')?.textContent).toContain('Create tag');
    expect(host.textContent).toContain('Copy notes');
    expect(host.textContent).toContain('Save notes as file');
  });

  it('keeps the creator reachable with configuration actions when no hosting target is mapped', async () => {
    mocks.target = { ...target('missing'), endpoint: null, choices: [], repository: null, capabilities: null, missingTarget: true };
    await render();
    expect(host.querySelector('.release-creator')).toBeTruthy();
    expect(host.textContent).toContain('No target configured');
    expect(host.textContent).toContain('Accounts & servers');
    await click('Remote configuration');
    expect(mocks.config).toHaveBeenCalled();
    expect((host.querySelector('.release-primary-btn') as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.toast).toHaveBeenCalledWith(expect.stringContaining('Hosting target missing'), true);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('routes context errors and AI fallback feedback to the central toast without inline messages or repeats on form edits', async () => {
    mocks.request.mockRejectedValueOnce(new Error('Release history access denied'));
    await render();
    expect(mocks.toast).toHaveBeenCalledWith('Release history access denied', true);
    expect(host.textContent).not.toContain('Release history access denied');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    mocks.request.mockResolvedValue({ ...history, fallbackUsed: true, warning: 'Only the latest 150 commits are included.' });
    await click('Refresh');
    expect(mocks.toast).toHaveBeenCalledWith('Only the latest 150 commits are included.', false);
    expect(mocks.toast).toHaveBeenCalledWith(expect.stringContaining('Showing recent commits'), false);
    const count = mocks.toast.mock.calls.length;
    await click('Minor');
    expect(mocks.toast).toHaveBeenCalledTimes(count);
    mocks.generate.mockResolvedValue({ success: true, data: { markdown: 'fallback notes', source: 'deterministic', warning: 'AI unavailable' } });
    await click('Generate release notes with AI');
    expect(mocks.toast).toHaveBeenCalledWith('AI unavailable', false);
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toContain('fallback notes');
    expect(host.querySelector('.release-page-message')).toBeNull();
  });

  it('rejects late history and AI results after selecting another hosting account', async () => {
    const late = deferred<typeof history>();
    mocks.request.mockReturnValueOnce(late.promise);
    await render();
    mocks.target = target('github');
    await render();
    await act(async () => late.resolve({ ...history, lastReleaseTag: 'v99.0.0', existingTags: ['v99.0.0'] }));
    expect(host.textContent).not.toContain('v99.0.0');
    const ai = deferred<unknown>();
    mocks.generate.mockReturnValueOnce(ai.promise);
    await click('Generate release notes with AI');
    mocks.target = target('forgejo');
    await render();
    await act(async () => ai.resolve({ success: true, data: { markdown: 'late private notes', source: 'ai' } }));
    expect(host.querySelector<HTMLTextAreaElement>('.release-textarea--editor')!.value).toBe('');
    expect(useReleaseDraftState.getState().sessions[releaseDraftKey('C:/repo', repository('github').ref, 'origin')].form.body).toBe('');
  });
});
