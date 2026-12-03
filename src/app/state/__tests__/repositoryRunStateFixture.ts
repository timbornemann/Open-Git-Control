import { vi } from 'vitest';
import type { RepositoryRunState } from '../useRepositoryRun';

export const repositoryRunStateFixture = (overrides: Partial<RepositoryRunState> = {}): RepositoryRunState => ({
  runState: null,
  activeRunConfig: null,
  isRunConsoleOpen: false,
  hasUnreadRepositoryRunResult: false,
  startRun: vi.fn().mockResolvedValue(false),
  stopRun: vi.fn().mockResolvedValue(false),
  openRunConsole: vi.fn(),
  closeRunConsole: vi.fn(),
  refreshRunConfig: vi.fn().mockResolvedValue(undefined),
  ...overrides,
});
