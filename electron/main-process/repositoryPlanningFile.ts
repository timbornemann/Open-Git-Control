import { fieldArgument, nativeField, type NativeField } from '../nativeField';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'crypto';
import { writeTextFileAtomically } from './atomicFile';
import { readBoundedTextFile, readBoundedTextFileAsync } from './boundedTextFile';
import {
  createEmptyProjectPlannerData,
  normalizePlannerRepoPath,
  normalizeProjectPlannerData,
  type PlannerProject,
  type ProjectPlannerData,
} from './projectPlannerData';

/**
 * Repository planning files are meant to be committed and shared with a team,
 * so their content must not depend on the machine that wrote them. The absolute
 * repository path is therefore never stored inside the file; it is re-attached
 * from the directory the file was read from. Identifiers are kept exactly as
 * committed so that pulling a colleague's file does not immediately rewrite the
 * working copy.
 */

export const REPOSITORY_PLANNING_FILE = 'planning.json';
export const MAX_REPOSITORY_PLANNING_BYTES = 8 * 1024 * 1024;

export function parsePlannerData(raw: string, fileLabel: NativeField, prepare: (value: unknown) => unknown = (value) => value): ProjectPlannerData {
  const parsed = prepare(JSON.parse(raw) as unknown);
  if (!parsed || typeof parsed !== 'object')
    throw new NativeMessageError('backend.repositoryPlanningFile.filelabelNotJSONObject', { fileLabel: fieldArgument(fileLabel) });
  const candidate = parsed as Partial<ProjectPlannerData>;
  if (candidate.version !== 1 || !Array.isArray(candidate.projects) || !Array.isArray(candidate.items)) {
    throw new NativeMessageError('backend.repositoryPlanningFile.filelabelHasUnsupportedIncompleteSchema', { fileLabel: fieldArgument(fileLabel) });
  }
  const normalized = normalizeProjectPlannerData(candidate);
  if (normalized.projects.length !== candidate.projects.length || normalized.items.length !== candidate.items.length) {
    throw new NativeMessageError('backend.repositoryPlanningFile.filelabelContainsInvalidOrphanedRecords', { fileLabel: fieldArgument(fileLabel) });
  }
  return normalized;
}

/**
 * A repository planning file always describes the repository it lives in, even
 * when it was committed on a machine with a different checkout path.
 */
const withRepositoryIdentity = (value: unknown, repoPath: string): unknown => {
  if (!value || typeof value !== 'object') return value;
  const candidate = value as Partial<ProjectPlannerData>;
  // Validate this before general normalization: additional repository records
  // could otherwise send fs.realpathSync to paths supplied by a committed
  // file, including a Windows network share, even though they are discarded.
  if (Array.isArray(candidate.projects) && candidate.projects.length > 1) {
    throw new NativeMessageError('backend.repositoryPlanningFile.repositoryPlanningDataMayDescribeOnlyOneProject');
  }
  const [first] = Array.isArray(candidate.projects) ? candidate.projects : [];
  if (!first || typeof first !== 'object') return value;
  return { ...candidate, projects: [{ ...(first as PlannerProject), kind: 'repository', repoPath }] };
};

/** Reduces planner data to the single project a repository file may describe. */
export function normalizeRepositoryPlannerData(data: ProjectPlannerData, repoPath: string): ProjectPlannerData {
  const repository = data.projects.find((project) => project.kind === 'repository');
  const normalizedRepoPath = normalizePlannerRepoPath(repoPath);
  if (!repository || !normalizedRepoPath) return createEmptyProjectPlannerData();
  const project: PlannerProject = { ...repository, kind: 'repository', repoPath: normalizedRepoPath };
  return { version: 1, projects: [project], items: data.items.filter((item) => item.projectId === repository.id) };
}

export function readRepositoryPlanningFile(planningPath: string, repoPath: string): ProjectPlannerData {
  let raw: string;
  try {
    raw = readBoundedTextFile(planningPath, MAX_REPOSITORY_PLANNING_BYTES, nativeField('repositoryPlanningData'));
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return createEmptyProjectPlannerData();
    const message = error instanceof Error ? error : String(error);
    throw new NativeMessageError('backend.repositoryPlanningFile.repositoryPlanningDataCouldNotReadSafelyExisting', { message });
  }
  try {
    return normalizeRepositoryPlannerData(
      parsePlannerData(raw, nativeField('repositoryPlanningData'), (value) => withRepositoryIdentity(value, repoPath)),
      repoPath,
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error : String(error);
    throw new NativeMessageError('backend.repositoryPlanningFile.repositoryPlanningDataCouldNotReadSafelyExisting', { message });
  }
}

export async function readRepositoryPlanningFileAsync(planningPath: string, repoPath: string): Promise<ProjectPlannerData> {
  try {
    const raw = await readBoundedTextFileAsync(planningPath, MAX_REPOSITORY_PLANNING_BYTES, nativeField('repositoryPlanningData'));
    return normalizeRepositoryPlannerData(
      parsePlannerData(raw, nativeField('repositoryPlanningData'), (value) => withRepositoryIdentity(value, repoPath)),
      repoPath,
    );
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return createEmptyProjectPlannerData();
    throw error;
  }
}

/** Serializes without the machine-local repository path so the file stays identical on every checkout. */
export function serializeRepositoryPlanningFile(data: ProjectPlannerData): string {
  const projects = data.projects.map(({ repoPath: _repoPath, ...project }) => project);
  return `${JSON.stringify({ version: 1, projects, items: data.items }, null, 2)}\n`;
}

export function writeRepositoryPlanningFile(planningPath: string, data: ProjectPlannerData): void {
  const text = serializeRepositoryPlanningFile(data);
  if (Buffer.byteLength(text, 'utf8') > MAX_REPOSITORY_PLANNING_BYTES)
    throw new NativeMessageError('backend.repositoryPlanningFile.repositoryPlanningDataTooLarge');
  writeTextFileAtomically(planningPath, text);
}

/**
 * Gives a repository its own identifiers. Shared files legitimately contain the
 * same identifiers on every checkout, so only a second repository that already
 * uses them (a clone or a copied folder) needs to be renumbered.
 */
export function renumberRepositoryPlannerData(data: ProjectPlannerData): ProjectPlannerData {
  const project = data.projects[0];
  if (!project) return data;
  const projectId = randomUUID();
  return {
    version: 1,
    projects: [{ ...project, id: projectId }],
    items: data.items.map((item) => ({
      ...item,
      id: randomUUID(),
      projectId,
      ...(item.references
        ? {
            references: {
              ...item.references,
              branches: item.references.branches.map((branch) => (branch.projectId === project.id ? { ...branch, projectId } : branch)),
            },
          }
        : {}),
    })),
  };
}
