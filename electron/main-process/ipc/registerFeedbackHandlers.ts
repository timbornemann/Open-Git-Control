import { handleNativeRequest } from '../handleNativeRequest';
import { nativeMessage, nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { app } from 'electron';
import * as os from 'os';
import type { GitHubService } from '../../GitHubService';
import { IpcChannel } from '../../../src/types/ipcContract';
import type {
  FeedbackReportCapabilityDto,
  FeedbackReportInputDto,
  FeedbackReportPreviewDto,
  FeedbackReportSubmissionResultDto,
} from '../../../src/types/feedbackDtos';
import type { IpcResult } from '../../../src/types/ipc';
import { prepareFeedbackReport, redactFeedbackText } from '../feedback/feedbackReport';
import { feedbackRepositoryUrl } from '../feedback/feedbackReportFallback';

type RegisterFeedbackHandlersDeps = {
  githubService: GitHubService;
  hasPublicGithubConnection?: () => boolean;
  createPublicGithubSession?: () => Promise<{ client: GitHubService; dispose: () => void } | null>;
};

const capabilityFor = (githubService: GitHubService): FeedbackReportCapabilityDto => {
  if (!githubService.isAuthenticated()) return { directSubmissionAvailable: false, reason: 'not-authenticated' };
  if (githubService.normalizeHost(githubService.getHost()) !== 'github.com') return { directSubmissionAvailable: false, reason: 'wrong-host' };
  return { directSubmissionAvailable: true, reason: null };
};

export function registerFeedbackHandlers({ githubService, hasPublicGithubConnection, createPublicGithubSession }: RegisterFeedbackHandlersDeps): void {
  const capability = (): FeedbackReportCapabilityDto =>
    hasPublicGithubConnection
      ? hasPublicGithubConnection()
        ? { directSubmissionAvailable: true, reason: null }
        : { directSubmissionAvailable: false, reason: 'not-authenticated' }
      : capabilityFor(githubService);
  handleNativeRequest(IpcChannel.FeedbackGetCapability, async () => capability());

  handleNativeRequest(
    IpcChannel.FeedbackPreview,
    async (_event: unknown, input: FeedbackReportInputDto, delivery?: 'browser'): Promise<IpcResult<FeedbackReportPreviewDto>> => {
      try {
        if (delivery !== undefined && delivery !== 'browser') throw new NativeMessageError('backend.feedback.invalidFeedbackDelivery');
        const prepared = prepareFeedbackReport(input, {
          appVersion: app.getVersion(),
          platform: `${process.platform} ${os.release()} ${process.arch}`,
        });
        const browser = delivery === 'browser' || !capability().directSubmissionAvailable;
        return {
          success: true,
          data: {
            title: browser ? prepared.browserPreview.title : prepared.title,
            body: browser ? prepared.browserPreview.body : prepared.body,
            repositoryUrl: feedbackRepositoryUrl,
            delivery: browser ? 'browser' : 'direct',
            diagnosticsIncluded: !browser && prepared.diagnosticsIncluded,
            truncated: browser && prepared.browserPreview.truncated,
            ...(browser ? { fallbackUrl: prepared.fallbackUrl } : {}),
          },
        };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? redactFeedbackText(nativeErrorMessage(error)) : nativeMessage('backend.feedback.invalidFeedbackReport'),
        };
      }
    },
  );

  handleNativeRequest(IpcChannel.FeedbackSubmit, async (_event: unknown, input: FeedbackReportInputDto): Promise<FeedbackReportSubmissionResultDto> => {
    let prepared: ReturnType<typeof prepareFeedbackReport>;
    try {
      prepared = prepareFeedbackReport(input, {
        appVersion: app.getVersion(),
        platform: `${process.platform} ${os.release()} ${process.arch}`,
      });
    } catch (error: unknown) {
      return {
        success: false,
        code: 'VALIDATION_FAILED',
        error: error instanceof Error ? redactFeedbackText(nativeErrorMessage(error)) : nativeMessage('backend.feedback.invalidFeedbackReport'),
      };
    }

    const available = capability();
    if (!available.directSubmissionAvailable) {
      return {
        success: false,
        code: 'DIRECT_UNAVAILABLE',
        error:
          available.reason === 'wrong-host'
            ? nativeMessage('backend.feedback.directReportsRequireGitHubComSession')
            : nativeMessage('backend.feedback.directReportsRequireGitHubAuthentication'),
        ...(prepared.fallbackUrl ? { fallbackUrl: prepared.fallbackUrl } : {}),
      };
    }

    let session: Awaited<ReturnType<NonNullable<typeof createPublicGithubSession>>> = null;
    try {
      session = (await createPublicGithubSession?.()) || null;
      if (createPublicGithubSession && !session) throw new NativeMessageError('backend.feedback.signInGitHubComConnectionBeforeSubmittingFeedback');
      const client = session?.client || githubService;
      if (!capabilityFor(client).directSubmissionAvailable) throw new NativeMessageError('backend.feedback.signInGitHubComConnectionBeforeSubmittingFeedback');
      const issue = await client.createFeedbackIssue(prepared.title, prepared.body, prepared.label);
      return { success: true, data: { issueNumber: issue.number, htmlUrl: issue.htmlUrl, deduplicated: false } };
    } catch (error: unknown) {
      return {
        success: false,
        code: 'GITHUB_FAILED',
        error: error instanceof Error ? redactFeedbackText(nativeErrorMessage(error)) : nativeMessage('backend.feedback.githubIssueCouldNotCreated'),
        ...(prepared.fallbackUrl ? { fallbackUrl: prepared.fallbackUrl } : {}),
      };
    } finally {
      session?.dispose();
    }
  });
}
