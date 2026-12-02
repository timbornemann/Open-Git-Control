import { localizeUtilityError } from '@/shared/utilityMessages';
import { practiceText } from './practiceText';
import type { ElectronGitAPI } from '@/shared/ipc/contracts/git';
import type { RepositoryFileContextDto, RepositoryFilePreviewDto } from '@/shared/ipc/repositoryFiles';
import { DEMO_TIME, ok, type DemoRepository } from './demoRepository';
import { writeDemoFile, writeDemoIndexFile, isDemoIgnored } from './demoFiles';
import { demoFileVersion, demoFileRevision } from './demoFileVersions';
import { demoBlob, demoBlobBytes, readDemoBlob, isDemoGitlink } from './demoBlob';
import { demoFileHashes } from './demoHashes';
import { demoFileHistory } from './demoHistory';

/** Source-bound editor snapshots for the isolated renderer, without native IO. */
export function createDemoFileApi(repo: DemoRepository): Partial<ElectronGitAPI> {
  const error = (message: string) => ({ success: false as const, error: message });
  const valid = (request: RepositoryFileContextDto) =>
    request.repoPath === repo.activeRepo &&
    ['unstaged', 'staged', 'commit'].includes(request.source) &&
    (request.source !== 'commit' || repo.commits.some((commit) => commit.hash === request.commitHash));
  const preview = (request: RepositoryFileContextDto): RepositoryFilePreviewDto => {
    const blob = repo.fileAt(request.source, request.path, request.commitHash);
    const version =
      request.source === 'commit'
        ? JSON.stringify([request.repoPath, request.path, request.source, request.commitHash])
        : demoFileVersion(repo, request.source, request.path);
    const snapshot = {
      version,
      editable: request.source !== 'commit',
      modifiedAt: new Date(DEMO_TIME + (request.source === 'unstaged' ? demoFileRevision(repo, 'unstaged', request.path) * 1000 : 0)).toISOString(),
      ...(request.source === 'commit' ? { readOnlyReason: practiceText('commitFilesAreReadOnly', repo.language) } : {}),
    };
    if (isDemoGitlink(blob))
      return {
        ...snapshot,
        kind: 'missing',
        bytes: 0,
        editable: false,
        reason: practiceText('aSubmoduleContainsASeparateRepositoryUseThe', repo.language),
      };
    if (blob === undefined)
      return {
        ...snapshot,
        kind: 'missing',
        bytes: 0,
        editable: false,
        reason: practiceText('theSampleFileIsAbsentInThisSource', repo.language),
      };
    const decoded = readDemoBlob(blob, repo.language),
      bytes = decoded.bytes.length;
    if (decoded.encoding === 'binary') return { ...snapshot, kind: 'binary', bytes, mimeType: null, reason: 'binary', editable: false };
    return { ...snapshot, kind: 'text', text: decoded.text, bytes, isMarkdown: /\.md$/i.test(request.path), encoding: decoded.encoding };
  };
  const info = async (request: RepositoryFileContextDto) => {
    if (!valid(request)) return error(practiceText('thePracticeRepositoryOrCommitChanged', repo.language));
    const file = preview(request);
    if (file.kind === 'missing') return error(file.reason);
    try {
      const hashes = await demoFileHashes(demoBlobBytes(repo.fileAt(request.source, request.path, request.commitHash)!, repo.language), repo.language);
      if (!valid(request) || preview(request).version !== file.version) return error(practiceText('theFileSourceChangedPleaseRetry', repo.language));
      return ok({ ...file, path: request.path, hashes });
    } catch (cause) {
      return error(cause instanceof Error ? localizeUtilityError(cause, repo.language) : practiceText('hashFailed', repo.language));
    }
  };
  return {
    getRepositoryFilePreview: async (request) =>
      valid(request) ? ok(preview(request)) : error(practiceText('thePracticeRepositoryOrCommitChanged', repo.language)),
    getRepositoryFileInfo: info,
    getWorkingDirectoryFileInfo: async (path, repoPath) => {
      const request = { path, repoPath, source: 'unstaged' as const },
        result = await info(request);
      if (!result.success) return result;
      if (!valid(request) || preview(request).version !== result.data.version) return error(practiceText('thePracticeFileSourceChanged', repo.language));
      const history = demoFileHistory(repo, path);
      const entry = (commit: (typeof history)[number] | undefined) =>
        commit ? { hash: commit.hash, abbrevHash: commit.abbrevHash, author: commit.author, date: commit.date, subject: commit.subject } : null;
      const time = new Date(DEMO_TIME).toISOString(),
        name = path.split('/').at(-1) || path;
      return ok({
        path,
        name,
        extension: name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : null,
        bytes: result.data.bytes,
        createdAt: time,
        modifiedAt: result.data.modifiedAt || time,
        accessedAt: time,
        readOnly: !result.data.editable,
        hashes: result.data.hashes,
        git: {
          tracked: Object.prototype.hasOwnProperty.call(repo.indexFiles, path),
          ignored: isDemoIgnored(repo, path),
          staged: repo.staged.has(path),
          modified: repo.modified.has(path),
          conflicted: Boolean(repo.mergeState?.conflicts.has(path)),
          historyCount: history.length,
          firstCommit: entry(history.at(-1)),
          latestCommit: entry(history[0]),
        },
      });
    },
    saveRepositoryFile: async (request) => {
      if (!valid(request) || request.source === 'commit') return error(practiceText('thisFileSourceCannotBeEditedInPractice', repo.language));
      const current = preview(request);
      if (!current.editable || current.kind !== 'text') return error(practiceText('thisSampleFileCannotBeEditedAsText', repo.language));
      if (request.expectedVersion !== current.version) return error(practiceText('theFileVersionChangedYourDraftIsPreserved', repo.language));
      if (request.content.includes('\0')) return error(practiceText('theEditorExerciseExpectsTextWithoutNulCharacters', repo.language));
      const blob = demoBlob(request.content, request.encoding);
      try {
        readDemoBlob(blob, repo.language);
      } catch (cause) {
        return error(cause instanceof Error ? localizeUtilityError(cause, repo.language) : practiceText('unsupportedTextEncoding', repo.language));
      }
      if (request.source === 'staged') writeDemoIndexFile(repo, request.path, blob);
      else writeDemoFile(repo, request.path, blob);
      const saved = preview(request);
      return ok({ version: saved.version, bytes: saved.bytes, modifiedAt: saved.modifiedAt });
    },
    getWorkingDirectoryPreview: async (path, repoPath) => {
      if (repoPath !== repo.activeRepo) return error(practiceText('thePracticeRepositoryChanged', repo.language));
      const file = preview({ repoPath: repo.activeRepo, path, source: 'unstaged' });
      return file.kind === 'missing' ? error(file.reason) : ok({ ...file, modifiedAt: file.modifiedAt || new Date(DEMO_TIME).toISOString() });
    },
    getMarkdownPreviewFile: async (request) => {
      const context = { ...request, repoPath: request.repoPath || repo.activeRepo };
      if (!valid(context)) return error(practiceText('thePracticeSourceChanged', repo.language));
      const file = preview(context);
      return file.kind === 'text' ? ok({ text: file.text }) : error(practiceText('noTextPreviewForThisSampleFile', repo.language));
    },
  };
}
