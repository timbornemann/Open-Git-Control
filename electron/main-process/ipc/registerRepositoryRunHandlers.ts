import { handleNativeRequest } from '../handleNativeRequest';
import { nativeMessage, nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { type IpcMainInvokeEvent, type WebContents } from 'electron';
import { IpcChannel } from '../../../src/types/ipcContract';
import { REPOSITORY_RUN_ACTION_IDS } from '../../../src/types/repositoryRun';
import type { RepositoryRunActionId } from '../../../src/types/repositoryRun';
import { repositoryPathKey } from '../activeRepositoryAuthorization';
import { normalizeRepositoryRunConfig, type RepositoryRunConfigService } from '../RepositoryRunConfigService';
import { RepositoryRunPrerequisites } from '../RepositoryRunPrerequisites';
import { RepositoryRunConfigWatcher } from '../RepositoryRunConfigWatcher';
import type { RepositoryRunService } from '../RepositoryRunService';
import { RepositoryRunApprovals } from '../RepositoryRunApprovals';

type Deps = {
  configService: RepositoryRunConfigService;
  runService: RepositoryRunService;
  readStoredRepoPaths: () => string[];
  approvals?: Pick<RepositoryRunApprovals, 'authorize'>;
};

const isAction = (value: unknown): value is RepositoryRunActionId =>
  typeof value === 'string' && (REPOSITORY_RUN_ACTION_IDS as readonly string[]).includes(value);

export const registerRepositoryRunHandlers = ({ configService, runService, readStoredRepoPaths, approvals = new RepositoryRunApprovals() }: Deps): void => {
  const configWatchers = new Map<number, RepositoryRunConfigWatcher>();
  const prerequisites = new RepositoryRunPrerequisites();
  const requireStoredRepository = (value: unknown): string => {
    const requested = String(value || '').trim();
    const repo = readStoredRepoPaths().find((candidate) => repositoryPathKey(candidate) === repositoryPathKey(requested));
    if (!repo) throw new NativeMessageError('backend.repositoryRun.runCommandsOnlyAvailableSavedRepositories');
    return repo;
  };

  const getConfigWatcher = (sender: WebContents): RepositoryRunConfigWatcher => {
    const existing = configWatchers.get(sender.id);
    if (existing) return existing;
    const watcher = new RepositoryRunConfigWatcher((repositoryPath) => {
      if (!sender.isDestroyed()) sender.send(IpcChannel.RepositoryRunConfigChanged, repositoryPath);
    });
    configWatchers.set(sender.id, watcher);
    sender.once('destroyed', () => {
      watcher.dispose();
      configWatchers.delete(sender.id);
    });
    return watcher;
  };

  handleNativeRequest(IpcChannel.RepositoryRunGetConfig, async (_event, repoPath: unknown) => {
    try {
      const repository = requireStoredRepository(repoPath);
      const state = configService.read(repository);
      const steps = [...Object.values(state.config?.actions ?? {}).flatMap((action) => action.steps), ...state.templates.map((template) => template.step)];
      return { success: true as const, data: { ...state, prerequisites: await prerequisites.check(repository, steps) } };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.repositoryRun.couldNotLoadRunConfiguration'),
      };
    }
  });

  handleNativeRequest(IpcChannel.RepositoryRunCheckPrerequisites, async (_event, repoPath: unknown, rawConfig: unknown) => {
    try {
      const repository = requireStoredRepository(repoPath);
      const config = normalizeRepositoryRunConfig(rawConfig);
      const templates = configService.read(repository).templates;
      const steps = [...Object.values(config.actions).flatMap((action) => action.steps), ...templates.map((template) => template.step)];
      return { success: true as const, data: await prerequisites.check(repository, steps) };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.repositoryRun.couldNotCheckRequiredPrograms'),
      };
    }
  });

  handleNativeRequest(IpcChannel.RepositoryRunSaveConfig, async (_event, repoPath: unknown, config: unknown) => {
    try {
      return { success: true as const, data: configService.write(requireStoredRepository(repoPath), config) };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.repositoryRun.couldNotSaveRunConfiguration'),
      };
    }
  });

  handleNativeRequest(IpcChannel.RepositoryRunWatchConfig, async (event: IpcMainInvokeEvent, repoPath: unknown) => {
    try {
      const watcher = getConfigWatcher(event.sender);
      const requestedRepositoryPath = String(repoPath || '').trim();
      watcher.setRepository(requestedRepositoryPath ? requireStoredRepository(requestedRepositoryPath) : null);
      return { success: true as const, data: true };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.repositoryRun.couldNotWatchRunConfiguration'),
      };
    }
  });

  handleNativeRequest(IpcChannel.RepositoryRunStart, async (event: IpcMainInvokeEvent, repoPath: unknown, action: unknown) => {
    try {
      if (!isAction(action)) throw new NativeMessageError('backend.repositoryRun.unknownRunAction');
      const repository = requireStoredRepository(repoPath);
      // Commands from the committed run.json only start after a main-process approval.
      const data = await runService.start(repository, action, (config) => approvals.authorize(event.sender, repository, config, action));
      return { success: true as const, data };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.repositoryRun.couldNotStartCommand'),
      };
    }
  });

  handleNativeRequest(IpcChannel.RepositoryRunStop, async (_event, runId: unknown) => {
    return { success: true as const, data: runService.stop(typeof runId === 'string' ? runId : undefined) };
  });

  handleNativeRequest(IpcChannel.RepositoryRunGetState, async () => ({ success: true as const, data: runService.getState() }));
};
