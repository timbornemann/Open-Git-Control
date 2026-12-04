import type { ReactElement } from 'react';
import type { AppSettingsDto } from '@/types/appDtos';
import type { WorkingTreeSnapshotDto, WorkingTreeStatsDto } from '@/types/gitDtos';
import type { FileEntry, GitStatusDetailed } from '@/utils/gitParsing';
import type { DiffRequest } from '@/types/diff';
import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';

export type { ConfirmDialogState, InputDialogState };

export interface StagingAreaProps {
  repoPath: string | null;
  onRepoChanged?: () => void;
  onCommitsCreated?: () => void;
  onOpenDiff?: (request: DiffRequest) => void;
  onSelectFileInspect?: (filePath: string, source: 'staged' | 'unstaged') => void;
  selectedFile?: { path: string; source: 'staged' | 'unstaged' } | null;
  onOpenConflictResolver?: (filePath: string) => void;
  onCloseConflictResolver?: () => void;
  headProblemNotice?: ReactElement;
  viewMode?: 'default' | 'conflictOnly';
  initialConflictPath?: string | null;
  settings: AppSettingsDto;
  /** Repository that owns the shared working-tree data, if it is current. */
  workingTreeRepoPath?: string | null;
  workingTreeSnapshot?: WorkingTreeSnapshotDto | null;
  workingTreeStatusRaw?: string;
  workingTreeStatus?: GitStatusDetailed | null;
  workingTreeStats?: WorkingTreeStatsDto | null;
  onRefreshWorkingTree?: () => Promise<void>;
}

export type ConflictEntry = FileEntry & { code: string };
export type GitStatusWithConflicts = GitStatusDetailed & { conflicts: ConflictEntry[] };
export type DiffStats = { files: number; additions: number; deletions: number };
export type FileSection = 'staged' | 'unstaged' | 'untracked';
export type ConflictResolutionChoice = 'ours' | 'theirs' | 'both';

export type ConflictEditorState = {
  filePath: string;
  originalContent: string;
  content: string;
  lineEnding: '\r\n' | '\n' | '\r';
  isSaving: boolean;
};

export type ConflictBlock = {
  start: number;
  end: number;
  marker: string;
  oursLabel: string;
  baseLabel?: string;
  theirsLabel: string;
  ours: string;
  base?: string;
  theirs: string;
  startLine: number;
  endLine: number;
};

export type StagingContextMenuState = {
  x: number;
  y: number;
  entry: FileEntry;
  section: FileSection;
};
