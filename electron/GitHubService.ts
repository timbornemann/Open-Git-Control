import { NativeMessageError } from '../src/shared/nativeTranslation';
import { GitHubAuthService, type GitHubAuthenticationFailure } from './github/GitHubAuthService';
import { GitHubPullRequestService } from './github/GitHubPullRequestService';
import { GitHubReleaseService } from './github/GitHubReleaseService';
import { GitHubRepositoryService } from './github/GitHubRepositoryService';
import { GitHubWorkflowService } from './github/GitHubWorkflowService';
import { GitHubIssueService } from './github/GitHubIssueService';
import {
  DEFAULT_HOST,
  type CreateReleaseParams,
  type DeviceFlowPollResult,
  type DeviceFlowStartResult,
  type GitHubReleaseDto,
  type GitHubOctokit,
  type MergeMethod,
  type WebFlowExchangeParams,
  type WebFlowExchangeResult,
} from './github/types';

export type { CreateReleaseParams, DeviceFlowPollResult, DeviceFlowStartResult, GitHubReleaseDto, WebFlowExchangeParams, WebFlowExchangeResult };

export class GitHubService {
  private octokit: GitHubOctokit | null = null;
  private token: string | null = null;
  private username: string | null = null;
  private host: string = DEFAULT_HOST;
  private authenticationGeneration = 0;
  private activeAuthenticationController: AbortController | null = null;
  private lastAuthenticationFailure: GitHubAuthenticationFailure | null = null;

  private readonly authService = new GitHubAuthService();
  private readonly repositories = new GitHubRepositoryService(() => this.requireOctokit());
  private readonly pullRequests = new GitHubPullRequestService(() => this.requireOctokit());
  private readonly workflows = new GitHubWorkflowService(() => this.requireOctokit());
  private readonly issues = new GitHubIssueService(() => this.requireOctokit());
  private readonly releases = new GitHubReleaseService(
    () => this.requireOctokit(),
    () => this.host,
  );

  private requireOctokit(): GitHubOctokit {
    if (!this.octokit) {
      throw new NativeMessageError('backend.gitHub.notAuthenticated');
    }
    return this.octokit;
  }

  normalizeHost(value: unknown): string {
    return this.authService.normalizeHost(value);
  }

  isDeviceFlowConfigured(configuredClientId?: string | null, _configuredHost?: string | null): boolean {
    return this.authService.isDeviceFlowConfigured(configuredClientId);
  }

  getHost(): string {
    return this.host;
  }

  getAuthenticationGeneration(): number {
    return this.authenticationGeneration;
  }

  getLastAuthenticationFailure(): GitHubAuthenticationFailure | null {
    return this.lastAuthenticationFailure;
  }

  cancelPendingAuthentication(): void {
    this.authenticationGeneration += 1;
    this.activeAuthenticationController?.abort();
    this.activeAuthenticationController = null;
  }

  async authenticate(token: string, configuredHost?: string | null, shouldApplySession: () => boolean = () => true): Promise<boolean> {
    const generation = ++this.authenticationGeneration;
    this.activeAuthenticationController?.abort();
    const controller = new AbortController();
    this.activeAuthenticationController = controller;
    this.lastAuthenticationFailure = null;
    const session = await this.authService.authenticate(token, configuredHost, controller.signal);
    if (this.activeAuthenticationController === controller) this.activeAuthenticationController = null;
    if (generation !== this.authenticationGeneration || !shouldApplySession()) {
      return false;
    }
    if (!session) {
      this.lastAuthenticationFailure = this.authService.getLastAuthenticationFailure();
      return false;
    }

    this.lastAuthenticationFailure = null;
    this.octokit = session.octokit;
    this.token = session.token;
    this.username = session.username;
    this.host = session.host;
    return true;
  }

  startDeviceFlow(configuredClientId?: string | null, configuredHost?: string | null): Promise<DeviceFlowStartResult> {
    return this.authService.startDeviceFlow(configuredClientId, configuredHost || this.host);
  }

  pollDeviceFlow(deviceCode: string, configuredClientId?: string | null, configuredHost?: string | null): Promise<DeviceFlowPollResult> {
    return this.authService.pollDeviceFlow(deviceCode, configuredClientId, configuredHost || this.host);
  }

  exchangeWebFlowCode(params: WebFlowExchangeParams): Promise<WebFlowExchangeResult> {
    return this.authService.exchangeWebFlowCode({
      ...params,
      configuredHost: params.configuredHost || this.host,
    });
  }

  isAuthenticated(): boolean {
    return this.octokit !== null;
  }

  logout(): void {
    this.cancelPendingAuthentication();
    this.octokit = null;
    this.token = null;
    this.username = null;
    this.host = DEFAULT_HOST;
    this.lastAuthenticationFailure = null;
  }

  getUsername(): string | null {
    return this.username;
  }

  getMyRepositories(page: number = 1, perPage: number = 50, search: string = '', signal?: AbortSignal) {
    return this.repositories.getMyRepositories(page, perPage, search, signal);
  }

  createRepository(name: string, description: string, isPrivate: boolean) {
    return this.repositories.createRepository(name, description, isPrivate);
  }

  createRepositoryWithReadme(name: string, description: string, isPrivate: boolean) {
    return this.repositories.createRepositoryWithReadme(name, description, isPrivate);
  }

  getBranches(owner: string, repo: string) {
    return this.repositories.getBranches(owner, repo);
  }

  getBranchesPage(owner: string, repo: string, page: number, signal?: AbortSignal) {
    return this.repositories.getBranchesPage(owner, repo, page, signal);
  }

  getRepository(owner: string, repo: string) {
    return this.repositories.getRepository(owner, repo);
  }

  forkRepository(
    owner: string,
    repo: string,
    options: {
      name?: string;
      defaultBranchOnly?: boolean;
    } = {},
  ) {
    return this.repositories.forkRepository(owner, repo, options);
  }

  getPullRequests(owner: string, repo: string, state: 'open' | 'closed' | 'all' = 'open') {
    return this.pullRequests.getPullRequests(owner, repo, state);
  }

  createPullRequest(owner: string, repo: string, title: string, body: string, head: string, base: string) {
    return this.pullRequests.createPullRequest(owner, repo, title, body, head, base);
  }

  mergePullRequest(
    owner: string,
    repo: string,
    pullNumber: number,
    mergeMethod: MergeMethod,
    commitTitle?: string,
    commitMessage?: string,
    expectedHeadSha?: string,
  ) {
    return this.pullRequests.mergePullRequest(owner, repo, pullNumber, mergeMethod, commitTitle, commitMessage, expectedHeadSha);
  }

  getWorkflowRuns(owner: string, repo: string, params: { branch?: string; headSha?: string; perPage?: number } = {}) {
    return this.workflows.getWorkflowRuns(owner, repo, params);
  }

  getWorkflowRunsPage(owner: string, repo: string, params: { branch?: string; status?: string; page?: number; perPage?: number } = {}) {
    return this.workflows.getWorkflowRunsPage(owner, repo, params);
  }

  getWorkflowJobsPage(owner: string, repo: string, runId: number, page?: number, perPage?: number) {
    return this.workflows.getWorkflowJobsPage(owner, repo, runId, page, perPage);
  }

  rerunFailedJobs(owner: string, repo: string, runId: number) {
    return this.workflows.rerunFailedJobs(owner, repo, runId);
  }

  cancelWorkflowRun(owner: string, repo: string, runId: number) {
    return this.workflows.cancelWorkflowRun(owner, repo, runId);
  }

  getStatusChecks(owner: string, repo: string, ref: string) {
    return this.workflows.getStatusChecks(owner, repo, ref);
  }

  createFeedbackIssue(title: string, body: string, label: string) {
    return this.issues.createFeedbackIssue(title, body, label);
  }

  listRepositoryTags(owner: string, repo: string, perPage: number = 200): Promise<string[]> {
    return this.releases.listRepositoryTags(owner, repo, perPage);
  }

  getLatestReleaseTag(owner: string, repo: string): Promise<string | null> {
    return this.releases.getLatestReleaseTag(owner, repo);
  }

  createRelease(params: CreateReleaseParams): Promise<GitHubReleaseDto> {
    return this.releases.createRelease(params);
  }

  resolvePublishedReleaseCommit(owner: string, repo: string, ref: string, signal: AbortSignal): Promise<string | null> {
    return this.releases.resolvePublishedCommit(owner, repo, ref, signal);
  }

  uploadReleaseAsset(params: { owner: string; repo: string; releaseId: number; filePath: string; name?: string }) {
    return this.releases.uploadReleaseAsset(params);
  }
}

export const githubService = new GitHubService();
