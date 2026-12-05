import { describe, expect, it } from 'vitest';
import { TUTORIAL_CHAPTERS } from '@/shared/tutorial/catalog';
import type { TutorialLaunchContext } from '@/shared/tutorial/types';
import { parseGitLog, parseGitStatusDetailed } from '@/utils/gitParsing';
import { createDemoApi } from './demoApi';
import { DEMO_REPO } from './demoRepository';

const context: TutorialLaunchContext = {
  request: { chapterId: 'basics' },
  language: 'de',
  theme: 'copper-night',
  progress: { version: 1, welcomeSeen: true, completedChapters: [] },
};
const create = (id = 'stage') =>
  createDemoApi(context, { ...TUTORIAL_CHAPTERS.find((chapter) => chapter.id === 'changes')!.steps[0], scenario: id === 'branch' ? 'clean' : undefined });

describe('the isolated learning project', () => {
  it('uses the language of each practice session for unavailable actions, Git feedback and unnamed stashes', async () => {
    const { api, repo } = create();
    expect(await api.git.runGitCommandForRepo('/outside', 'status')).toEqual({ success: false, error: 'Diese Aktion ist in der Übung nicht verfügbar.' });
    expect(repo.command('revert', '-m', 'invalid')).toEqual({ success: false, error: 'Wähle eine positive Nummer für den Hauptlinien-Elterncommit.' });
    expect(repo.command('stash', 'push').success).toBe(true);
    expect(repo.stashes[0].subject).toBe('Übungsänderungen');
  });
  it('uses the selected AI language for the practice commit suggestion', async () => {
    const { api, repo } = create();
    await api.settings.setSettings({ aiCommitMessageLanguage: 'en' });

    const expected = {
      success: true,
      data: { title: 'docs: improve the welcome in the learning project', description: 'Add a friendly welcome.' },
    };
    expect(await api.ai.aiGenerateCommitMessage({ notes: 'Begrüßung ergänzen.' })).toEqual(expected);
    repo.staged.clear();
    expect(await api.ai.aiGenerateCommitMessageFromStaged({ repoPath: DEMO_REPO, notes: '' })).toMatchObject({ success: false });
    repo.staged.add('README.md');
    expect(await api.ai.aiGenerateCommitMessageFromStaged({ repoPath: '/outside', notes: '' })).toMatchObject({ success: false });
    expect(await api.ai.aiGenerateCommitMessageFromStaged({ repoPath: DEMO_REPO, notes: '' })).toEqual(expected);
  });
  it('uses the practice language for shared search, replacement and rebase validation', async () => {
    const { api, repo } = create('branch');
    expect(await api.git.searchWorkingDirectory({ query: '', mode: 'content' }, DEMO_REPO)).toEqual({ success: false, error: 'Gib einen Suchtext ein.' });
    expect(await api.git.replaceWorkingDirectory({ query: 'x', replacement: '\0', all: true }, DEMO_REPO)).toEqual({
      success: false,
      error: 'Der Ersatztext enthält ein ungültiges Zeichen.',
    });
    expect(await api.git.startInteractiveRebase(repo.commits[0].hash, [], DEMO_REPO)).toEqual({
      success: false,
      error: 'Die Aufgabenliste für den Rebase ist leer.',
    });
  });
  it('keeps sidebar preferences within the current practice facade without importing personal preferences', async () => {
    const { api } = create('branch');
    const first = await api.app.updateRepositoryUiPreferences({ repoPath: DEMO_REPO, patch: { branchPanelCollapsed: true } });
    expect(first).toMatchObject({ success: true, data: { [DEMO_REPO]: { branchPanelCollapsed: true } } });
    const next = await api.app.updateRepositoryUiPreferences({ repoPath: DEMO_REPO, patch: { tagPanelCollapsed: true } });
    expect(next).toMatchObject({ success: true, data: { [DEMO_REPO]: { branchPanelCollapsed: true, tagPanelCollapsed: true } } });
    if (first.success) first.data[DEMO_REPO].branchPanelCollapsed = false;
    expect(await api.app.getRepositoryUiPreferences({ 'C:/personal': { branchPanelCollapsed: true } })).toEqual(next);
    expect(await api.app.updateRepositoryUiPreferences({ repoPath: 'C:/personal', patch: { branchPanelCollapsed: false } })).toMatchObject({ success: false });
    expect(await create('branch').api.app.getRepositoryUiPreferences()).toMatchObject({ success: true, data: {} });
  });
  it('provides publication context and account destinations without credentials or a network request', async () => {
    const { api, repo } = create('branch');
    expect(await api.hosting.hostingRequest('publicationContext', { repoPath: DEMO_REPO })).toMatchObject({
      success: true,
      data: { snapshot: { repoPath: DEMO_REPO }, dirtyFiles: 0, publications: [] },
    });
    expect(await api.hosting.hostingRequest('creationTargets', { connectionId: 'demo-hosting' })).toMatchObject({
      success: true,
      data: { items: [{ namespace: 'alex-beispiel' }] },
    });
    expect(await api.hosting.hostingRequest('cancelPublication', { repoPath: DEMO_REPO })).toMatchObject({ success: true, data: true });
    expect(repo.events.has('pushed')).toBe(false);
  });
  it('keeps tracked, new and staged files distinct and unstages only the requested file', async () => {
    const mixed = TUTORIAL_CHAPTERS.find((chapter) => chapter.id === 'changes')!.steps[0];
    const { api, repo } = createDemoApi(context, mixed);
    expect(parseGitStatusDetailed(repo.status()).untracked.map((file) => file.path)).toEqual(['notes.txt']);
    await api.git.stagePaths(['README.md']);
    await api.git.runGitCommand('reset', 'HEAD', '--', 'README.md');
    expect([...repo.staged]).toEqual(['src/app.ts']);
    await api.git.stagePaths(['notes.txt']);
    expect(repo.status()).toContain('A  notes.txt');
    await api.git.runGitCommand('reset', 'HEAD', '--', 'notes.txt');
    expect(repo.status()).toContain('?? notes.txt');
  });
  it('stores the actual commit title, description and signoff and can amend without adding history', async () => {
    const { api, repo } = create();
    await api.git.stagePaths(['README.md']);
    await api.git.createCommit({ title: 'docs(guide): explain setup', description: 'A detailed reason', signoff: true });
    expect(repo.commits[0].body).toContain('A detailed reason');
    expect(repo.commits[0].body).toContain('Signed-off-by: Alex Beispiel');
    const before = repo.commits[0].hash;
    await api.git.createCommit({ title: 'docs: corrected', amend: true });
    const history = await api.git.getCommitLogPage({ repoPath: DEMO_REPO, scope: 'head', offset: 0, limit: 200 });
    expect(history.success && parseGitLog(history.data.raw)).toHaveLength(5);
    expect(repo.commits.some((commit) => commit.hash === before)).toBe(true);
    expect(repo.commits[0].hash).not.toBe(before);
  });
  it('returns coherent Git history, status, staging and commits', async () => {
    const { api, repo } = create();
    const log = await api.git.getCommitLogPage({ limit: 100, offset: 0, scope: 'all' });
    expect(log.success && parseGitLog(log.data.raw)).toHaveLength(4);
    expect(parseGitStatusDetailed(repo.status()).unstaged).toHaveLength(1);
    expect((await api.git.createCommit({ title: 'Empty index' })).success).toBe(false);
    await api.git.stagePaths(['README.md']);
    expect(parseGitStatusDetailed(repo.status()).staged).toHaveLength(1);
    expect(repo.events.has('staged')).toBe(true);
    expect((await api.git.createCommit({ title: '   ' })).success).toBe(false);
    expect((await api.git.createCommit({ title: 'docs: Practice commit' })).success).toBe(true);
    expect(repo.commits[0].subject).toBe('docs: Practice commit');
    expect(repo.status()).toBe('');
    expect(repo.events.has('committed')).toBe(true);
    expect(create().repo.commits).toHaveLength(4);
  });
  it('resets each checkpoint and changes only the simulated branch/remote state', async () => {
    const { api, repo } = create('branch');
    await api.git.runGitCommand('branch', 'feature/practice');
    await api.git.runGitCommand('checkout', 'feature/practice');
    expect(repo.branch).toBe('feature/practice');
    expect(repo.events.has('branch-created')).toBe(true);
    await api.transfers.remoteTransferRequest('fetch', { repoPath: DEMO_REPO, remote: 'origin', background: true });
    expect(repo.events.has('fetched')).toBe(false);
    await api.transfers.remoteTransferRequest('fetch', { repoPath: DEMO_REPO, remote: 'origin' });
    expect(repo.events.has('fetched')).toBe(true);
    expect(create('branch').repo.branches).not.toContain('feature/practice');
    expect(await api.git.runGitCommand('clean', '-fd')).toMatchObject({ success: false });
  });
  // Keep the timeout scoped to one lesson as the catalog grows. Every
  // checkpoint is still loaded independently; failures name its exact entry.
  it.each(TUTORIAL_CHAPTERS)('loads every checkpoint of $id without a native bridge, credentials or real repositories', async (chapter) => {
    for (const step of chapter.steps) {
      const checkpoint = `${chapter.id}/${step.id}`;
      const { api, repo } = createDemoApi(context, step);
      const boot = await api.app.getBootstrap();
      expect(boot.snapshots, checkpoint).toEqual([]);
      expect(boot.settings.hasOpenAiApiKey, checkpoint).toBe(false);
      expect(boot.repositories.activeRepo, checkpoint).toBe(repo.activeRepo);
      expect(repo.conflicted, checkpoint).toBe(step.scenario === 'conflict');
      expect((await api.app.getTutorialProgress()).welcomeSeen, checkpoint).toBe(true);
    }
  });
  it('tracks planning and hosting changes in memory', async () => {
    const { api, repo } = create();
    const created = await api.planner.plannerCreateItem('learning', { title: 'Practice', description: '', priority: 'medium', status: 'planned', tags: [] });
    expect(created.success).toBe(true);
    if (!created.success) throw new Error(created.error);
    await api.planner.plannerUpdateItem(created.data.id, { status: 'done' });
    const data = await api.planner.plannerGetData();
    expect(data.success && data.data.items.find((item) => item.id === created.data.id)?.status).toBe('done');
    expect(repo.events.has('task-updated')).toBe(true);
    const hosting = await api.hosting.hostingRequest('connections', undefined);
    expect(hosting.success && hosting.data[0].baseUrl).toBe('https://git.example.invalid');
    expect((await api.app.openExternalUrl('https://example.com')).success).toBe(false);
  });
  it('keeps settings and run commands inside the simulation', async () => {
    const { api, repo } = create();
    await api.settings.setSettings({ defaultBranch: 'practice' });
    expect((await api.settings.getSettings()).defaultBranch).toBe('practice');
    expect((await create().api.settings.getSettings()).defaultBranch).toBe('main');
    await api.runs.startRepositoryRun(DEMO_REPO, 'test');
    const run = await api.runs.getRepositoryRunState();
    expect(run.success && run.data?.status).toBe('succeeded');
    expect(repo.events.has('run-started')).toBe(true);
    const configured = await api.runs.getRepositoryRunConfig(DEMO_REPO);
    if (!configured.success || !configured.data.config) throw new Error('Missing practice run configuration.');
    const next = structuredClone(configured.data.config);
    next.actions.build.steps = [...next.actions.test.steps];
    await api.runs.saveRepositoryRunConfig(DEMO_REPO, next);
    const updated = await api.runs.getRepositoryRunConfig(DEMO_REPO);
    expect(updated.success && updated.data.availableActions.build).toBe(true);
  });
  it('notifies and cleans up simulated subscriptions', () => {
    const { repo } = create();
    let notifications = 0;
    const dispose = repo.subscribe(() => notifications++);
    repo.mark('staged');
    dispose();
    repo.mark('committed');
    expect(notifications).toBe(1);
  });
  it('simulates credential settings without retaining the entered keys', async () => {
    const { api } = create();
    expect((await api.settings.setGeminiApiKey('example-sensitive-value')).hasGeminiApiKey).toBe(true);
    expect((await api.settings.setOpenAiApiKey('example-sensitive-value')).hasOpenAiApiKey).toBe(true);
    expect(JSON.stringify(await api.app.getBootstrap())).not.toContain('example-sensitive-value');
    expect((await api.settings.clearGeminiApiKey()).hasGeminiApiKey).toBe(false);
    expect((await api.settings.clearOpenAiApiKey()).hasOpenAiApiKey).toBe(false);
  });
});
