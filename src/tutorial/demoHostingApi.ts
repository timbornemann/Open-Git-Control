import type { AppLanguage } from '@/shared/languages';
import { practiceText } from './practiceText';
import type { ElectronHostingAPI, HostingOperation, HostingOperations } from '@/shared/ipc/contracts/hosting';
import type { HostedRepository, HostingCapabilities, HostingChangeRequest, HostingConnection } from '@/types/hostingDtos';
import { DEMO_URL, DEMO_TIME, hashFor, ok, unavailable, type DemoRepository } from './demoRepository';
import { demoRemoteSnapshot } from './demoRemoteSnapshot';

export const DEMO_CAPABILITIES: HostingCapabilities = {
  createRepository: true,
  fork: true,
  defaultBranchOnlyFork: false,
  changeRequests: true,
  changeRequestLabel: 'Pull Requests',
  mergeMethods: ['merge', 'squash'],
  ciLabel: 'Actions',
  runs: true,
  jobs: true,
  steps: true,
  logs: true,
  artifacts: true,
  cancelRun: true,
  retryRun: true,
  dispatch: true,
  releases: 'native',
  releaseAssets: true,
  draftRelease: true,
  prerelease: true,
};
const practiceConnection = (language: AppLanguage): HostingConnection => ({
  id: 'demo-hosting',
  provider: 'github',
  label: practiceText('practiceAccount', language),
  baseUrl: 'https://git.example.invalid',
  apiBaseUrl: 'https://git.example.invalid/api',
  username: 'alex-beispiel',
  userId: 'demo-user',
  authenticated: true,
  hasCredentials: true,
});
export const practiceHostingRepository = (language: AppLanguage): HostedRepository => ({
  ref: { connectionId: 'demo-hosting', repositoryId: 'demo-project', fullPath: 'lernen/OGC-Lernprojekt' },
  name: 'OGC-Lernprojekt',
  fullName: 'lernen/OGC-Lernprojekt',
  private: false,
  cloneUrl: DEMO_URL,
  htmlUrl: 'https://git.example.invalid/lernen/OGC-Lernprojekt',
  description: practiceText('aProjectWithSampleData', language),
  defaultBranch: 'main',
  fork: false,
  updatedAt: new Date(DEMO_TIME).toISOString(),
  capabilities: DEMO_CAPABILITIES,
});

export function createDemoHostingApi(repo: DemoRepository): ElectronHostingAPI {
  const repository = practiceHostingRepository(repo.language);
  const connection = practiceConnection(repo.language);
  const date = new Date(DEMO_TIME).toISOString();
  const changes: HostingChangeRequest[] = [
    {
      id: 'pr-1',
      number: '1',
      title: practiceText('addAFriendlyWelcome', repo.language),
      body: practiceText('thisSampleChangeAddsAWelcome', repo.language),
      state: 'open',
      author: 'alex-beispiel',
      source: repository.ref,
      sourceBranch: 'feature/begruessung',
      headSha: hashFor(4),
      target: repository.ref,
      targetBranch: 'main',
      draft: false,
      htmlUrl: `${repository.htmlUrl}/pull/1`,
      createdAt: date,
      updatedAt: date,
    },
  ];
  const page = <T>(items: T[]) => ({ items, nextCursor: null });
  const handlers: { [K in HostingOperation]?: (input: HostingOperations[K]['input']) => HostingOperations[K]['output'] } = {
    connections: () => [connection],
    capabilities: () => DEMO_CAPABILITIES,
    repositories: () => page([repository]),
    cachedRepositories: () => page([repository]),
    creationTargets: () => ({
      ...page([
        { id: 'demo-user', namespace: 'alex-beispiel', label: 'Alex Beispiel', kind: 'personal' as const, visibility: ['private' as const, 'public' as const] },
      ]),
      requiresProject: false,
      allowsManual: true,
    }),
    publicationContext: () => ({
      snapshot: demoRemoteSnapshot(repo),
      branches: [...repo.branchHeads].map(([name, oid]) => ({ name, oid })),
      tags: [...repo.tagRefs].map(([name, tag]) => ({ name, oid: tag.target })),
      dirtyFiles: repo.changeCount(),
      publications: [],
    }),
    cancelPublication: () => true,
    repository: () => {
      repo.mark('hosting-inspected');
      return repository;
    },
    resolveRepository: () => repository,
    branches: () => page(repo.branches),
    tags: () => page(repo.tags),
    changeRequests: () => {
      repo.mark('hosting-inspected');
      return page(changes);
    },
    createChangeRequest: (input) => {
      const entry: HostingChangeRequest = {
        ...changes[0],
        id: `pr-${changes.length + 1}`,
        number: String(changes.length + 1),
        title: input.title,
        body: input.body,
        sourceBranch: input.sourceBranch,
        targetBranch: input.targetBranch,
      };
      changes.push(entry);
      repo.mark('pr-created');
      return entry;
    },
    merge: (input) => {
      const change = changes.find((entry) => entry.id === input.id);
      if (change) change.state = 'merged';
      repo.mark('pr-merged');
      return { merged: true, message: practiceText('exerciseMerged', repo.language), sha: hashFor(4) };
    },
    status: () => ({
      sha: hashFor(4),
      state: 'success',
      checks: [
        {
          id: 'tests',
          name: practiceText('testRunStep', repo.language),
          status: 'success',
          htmlUrl: null,
          description: practiceText('testsPassed', repo.language),
        },
      ],
    }),
    runs: () =>
      page([
        {
          id: 'run-1',
          number: '12',
          name: practiceText('testRunStep', repo.language),
          status: 'completed',
          conclusion: 'success',
          branch: 'main',
          headSha: hashFor(4),
          event: 'push',
          htmlUrl: `${repository.htmlUrl}/actions/12`,
          createdAt: date,
          updatedAt: date,
        },
      ]),
    jobs: () =>
      page([
        {
          id: 'job-1',
          name: practiceText('unitTests', repo.language),
          status: 'completed',
          conclusion: 'success',
          htmlUrl: repository.htmlUrl,
          steps: [{ id: 'test', name: practiceText('runTests', repo.language), status: 'completed', conclusion: 'success' }],
        },
      ]),
    logs: () => ({ text: '✓ greeting.test.ts (3 tests)\n3 passed\n', truncated: false, nextCursor: null }),
    artifacts: () => page([]),
    releases: () =>
      page([
        {
          id: 'release-1',
          tagName: 'v1.0.0',
          name: practiceText('ourFirstVersion', repo.language),
          body: practiceText('aWorkingLearningProject', repo.language),
          publishedAt: date,
          htmlUrl: `${repository.htmlUrl}/releases/v1.0.0`,
          draft: false,
          prerelease: false,
        },
      ]),
    releaseAssets: () => page([]),
    inspectRelease: () => ({
      inspectionId: 'demo-inspection',
      localSha: hashFor(4),
      remoteSha: hashFor(4),
      ahead: 0,
      behind: 0,
      canPush: true,
      canReleaseRemote: true,
      pushBlockedReason: null,
    }),
    createRelease: (input) => {
      if (!repo.tagRefs.has(input.tagName)) {
        const created = repo.command('tag', input.tagName);
        if (!created.success) throw new Error(created.error);
      }
      repo.mark('release-created');
      return {
        id: 'release-2',
        tagName: input.tagName,
        name: input.name,
        body: input.body,
        htmlUrl: repository.htmlUrl,
        draft: Boolean(input.draft),
        prerelease: Boolean(input.prerelease),
      };
    },
    releaseNotesCommits: () => repo.commits.map((commit) => ({ sha: commit.hash, message: commit.subject, author: 'Alex Beispiel', date: commit.date })),
    releaseContext: () => ({
      existingTags: repo.tags,
      lastReleaseTag: 'v1.0.0',
      repositoryHtmlUrl: repository.htmlUrl,
      commitsSinceLastRelease: repo.commits.map((commit) => ({
        hash: commit.hash,
        shortHash: commit.hash.slice(0, 7),
        subject: commit.subject,
        author: 'Alex Beispiel',
        date: commit.date,
      })),
      commitsTarget: repo.branch,
      targetOid: hashFor(4),
      fallbackUsed: false,
    }),
    localWorkflows: () => ({
      provider: 'github',
      workflows: [{ id: 'tests', name: practiceText('testRunStep', repo.language), filePath: '.github/workflows/test.yml' }],
      files: ['.github/workflows/test.yml'],
      issues: [],
    }),
    login: () => connection,
    loginBrowser: () => connection,
    saveConnection: () => connection,
    logout: () => true,
    removeConnection: () => true,
    cancelAuth: () => true,
    dispatch: () => {
      repo.mark('ci-dispatched');
      return true;
    },
    cancelRun: () => true,
    retryRun: () => true,
  };
  return {
    hostingRequest: async <K extends HostingOperation>(operation: K, input: HostingOperations[K]['input']) => {
      const handler = handlers[operation];
      return handler ? ok(handler(input)) : unavailable();
    },
  };
}
