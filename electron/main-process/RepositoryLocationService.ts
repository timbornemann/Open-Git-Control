import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import type { GitService } from '../GitService';
import { toolExecutable } from '../system-tools/toolRuntime';
import { repositoryPathKey } from './activeRepositoryAuthorization';
import { readStoreData, normalizeStoredData, notifyRepoStoreChanged, notifyRepoStoreWillChange, type StoredData } from './repoStore';
import { prepareRepositoryLocationMetadata, publishRepositoryLocationMetadata } from './repositoryLocationMetadata';
import { relocateKnownPlannerRepository } from './projectPlannerStore';

export class RepositoryLocationService {
  constructor(
    private readonly git: Pick<GitService['runner'], 'run'>,
    private readonly directory: () => string = () => app.getPath('userData'),
  ) {}

  private saved(requested: string, data: StoredData = readStoreData()): string {
    if (typeof requested !== 'string' || !requested.trim() || !path.isAbsolute(requested))
      throw new NativeMessageError('backend.repositoryLocation.chooseSavedRepository');
    const entry = data.repos.find((repo) => repositoryPathKey(repo.path) === repositoryPathKey(requested));
    if (!entry) throw new NativeMessageError('backend.repositoryLocation.savedRepositoryChangedReopenRecoveryDialog');
    return entry.path;
  }

  private async resolve(candidate: string): Promise<string> {
    toolExecutable('git');
    if (!fs.statSync(candidate).isDirectory()) throw new NativeMessageError('backend.repositoryLocation.selectedLocationNotDirectory');
    const options = { signal: AbortSignal.timeout(10_000) };
    const bare = (await this.git.run(candidate, ['rev-parse', '--is-bare-repository'], options)).trim();
    if (!['true', 'false'].includes(bare)) throw new NativeMessageError('backend.repositoryLocation.selectedFolderNotGitRepository');
    const root = (await this.git.run(candidate, ['rev-parse', bare === 'true' ? '--absolute-git-dir' : '--show-toplevel'], options)).trim();
    if (!root || !path.isAbsolute(root)) throw new NativeMessageError('backend.repositoryLocation.gitRepositoryRootCouldNotDetermined');
    if (!fs.statSync(root).isDirectory()) throw new NativeMessageError('backend.repositoryLocation.gitRepositoryRootUnavailable');
    return path.resolve(root);
  }

  async recheck(repoPath: string, current: () => void): Promise<string> {
    const saved = this.saved(repoPath);
    current();
    const root = await this.resolve(saved);
    current();
    this.saved(saved);
    return root;
  }

  async relocate(repoPath: string, candidate: string, current: () => void): Promise<string> {
    const saved = this.saved(repoPath);
    current();
    if (typeof candidate !== 'string' || !path.isAbsolute(candidate)) throw new NativeMessageError('backend.repositoryLocation.chooseNewRepositoryFolder');
    const root = await this.resolve(candidate);
    current();
    if (repositoryPathKey(root) === repositoryPathKey(saved)) return root;
    // Selecting a folder cannot replace a repository which became available meanwhile.
    let originalAvailable = false;
    try {
      await this.resolve(saved);
      originalAvailable = true;
    } catch {
      toolExecutable('git');
    }
    current();
    if (originalAvailable) throw new NativeMessageError('backend.repositoryLocation.originalRepositoryAvailableAgainUseRecheckReopenIt');
    const data = readStoreData();
    this.saved(saved, data);
    if (data.repos.some((repo) => repositoryPathKey(repo.path) === repositoryPathKey(root)))
      throw new NativeMessageError('backend.repositoryLocation.selectedRepositoryAlreadyInYourListSettingsWere');
    const next: StoredData = {
      ...data,
      revision: (data.revision || 0) + 1,
      repos: data.repos.map((repo) => (repositoryPathKey(repo.path) === repositoryPathKey(saved) ? { ...repo, path: root } : repo)),
      activeRepo: data.activeRepo && repositoryPathKey(data.activeRepo) === repositoryPathKey(saved) ? root : data.activeRepo,
    };
    current();
    notifyRepoStoreWillChange(data, next);
    const changes = prepareRepositoryLocationMetadata(this.directory(), saved, root, next);
    publishRepositoryLocationMetadata(changes);
    notifyRepoStoreChanged();
    relocateKnownPlannerRepository(saved, root);
    return root;
  }

  async canonicalize(repoPath: string, canonicalPath: string, onRelocated?: (previousPath: string) => Promise<void>): Promise<StoredData> {
    const initial = readStoreData();
    if (
      !initial.repos.some((entry) => repositoryPathKey(entry.path) === repositoryPathKey(repoPath)) &&
      initial.repos.some((entry) => repositoryPathKey(entry.path) === repositoryPathKey(canonicalPath))
    )
      return initial;
    const saved = this.saved(repoPath, initial);
    if (typeof canonicalPath !== 'string' || !path.isAbsolute(canonicalPath))
      throw new NativeMessageError('backend.repositoryLocation.absoluteCanonicalPathRequired');
    // Equivalent path spellings need no migration or filesystem validation.
    // Background normalization must also leave unavailable saved entries alone.
    if (repositoryPathKey(saved) === repositoryPathKey(canonicalPath)) return initial;
    const root = await this.resolve(saved);
    const target = await this.resolve(canonicalPath);
    if (
      repositoryPathKey(fs.realpathSync.native(root)) !== repositoryPathKey(fs.realpathSync.native(target)) ||
      repositoryPathKey(target) !== repositoryPathKey(canonicalPath)
    )
      throw new NativeMessageError('backend.repositoryLocation.canonicalPathMustSameGitRepositoryRoot');
    if (repositoryPathKey(saved) === repositoryPathKey(target)) return readStoreData();
    const data = readStoreData();
    this.saved(saved, data);
    const next = normalizeStoredData({
      ...data,
      revision: (data.revision || 0) + 1,
      repos: data.repos.map((entry) => (repositoryPathKey(entry.path) === repositoryPathKey(saved) ? { ...entry, path: target } : entry)),
      activeRepo: data.activeRepo && repositoryPathKey(data.activeRepo) === repositoryPathKey(saved) ? target : data.activeRepo,
    });
    notifyRepoStoreWillChange(data, next);
    publishRepositoryLocationMetadata(prepareRepositoryLocationMetadata(this.directory(), saved, target, next));
    notifyRepoStoreChanged();
    relocateKnownPlannerRepository(saved, target);
    await onRelocated?.(saved);
    return readStoreData();
  }
}
