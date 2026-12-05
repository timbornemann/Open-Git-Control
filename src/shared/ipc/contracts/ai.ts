import type { AiAutoCommitResultDto, AiConnectionResultDto, AiGeneratedCommitMessageDto, GitJobEventDto } from '../../../types/aiDtos';
import type { IpcResult } from '../../../types/ipc';
import type { ReleaseNotesGenerationParamsDto, ReleaseNotesGenerationResultDto } from '../../../types/releaseNotes';

export interface ElectronReleaseNotesAPI {
  aiGenerateReleaseNotes: (params: ReleaseNotesGenerationParamsDto) => Promise<IpcResult<ReleaseNotesGenerationResultDto>>;
}

export interface ElectronAiAPI extends ElectronReleaseNotesAPI {
  aiTestConnection: () => Promise<IpcResult<AiConnectionResultDto>>;
  aiListModels: () => Promise<IpcResult<string[]>>;
  ollamaTestConnection: () => Promise<IpcResult<AiConnectionResultDto>>;
  ollamaListModels: () => Promise<IpcResult<string[]>>;
  runAiAutoCommit: (params: { repoPath: string }) => Promise<IpcResult<AiAutoCommitResultDto> & { cancelled?: boolean }>;
  cancelAiAutoCommit: () => Promise<{ success: boolean; canceled: boolean }>;
  getAiAutoCommitState: () => Promise<IpcResult<GitJobEventDto | null>>;
  aiGenerateCommitMessage: (params: { notes: string }) => Promise<IpcResult<AiGeneratedCommitMessageDto>>;
  aiGenerateCommitMessageFromStaged: (params: { repoPath: string; notes: string }) => Promise<IpcResult<AiGeneratedCommitMessageDto | null>>;
  onJobEvent: (callback: (event: GitJobEventDto) => void) => () => void;
}
