import type { CatalogTranslateFn } from './catalogTranslation';
import { getRunPlatformCommand, type RepositoryRunPlatform, type RepositoryRunShell, type RepositoryRunStepDto } from '../types/repositoryRun';

export const RUN_PROGRAM_LABELS = {
  node: 'Node.js',
  npm: 'npm',
  npx: 'npx',
  pnpm: 'pnpm',
  yarn: 'Yarn',
  bun: 'Bun',
  bunx: 'bunx',
  python: 'Python (python)',
  python3: 'Python (python3)',
  py: 'py',
  pytest: 'pytest',
  black: 'Black',
  ruff: 'Ruff',
  cargo: 'Cargo (Rust)',
  go: 'Go',
  dotnet: '.NET SDK',
  mvn: 'Maven',
  java: 'Java (JDK)',
  flutter: 'Flutter',
  dart: 'Dart',
  cmake: 'CMake',
  ctest: 'CTest',
  gradlew: 'gradlew',
} as const;
export type RepositoryRunProgram = keyof typeof RUN_PROGRAM_LABELS;
export function runProgramLabel(program: RepositoryRunProgram, t: CatalogTranslateFn): string {
  return program === 'py' || program === 'gradlew' ? t('utils.programLabels.' + program) : RUN_PROGRAM_LABELS[program];
}

export type RepositoryRunPrerequisiteCheckDto = {
  program: RepositoryRunProgram;
  shell: RepositoryRunShell;
  state: 'available' | 'missing' | 'unknown';
};
export type RepositoryRunPrerequisitesDto = {
  platform: RepositoryRunPlatform;
  checkedAt: number;
  checks: RepositoryRunPrerequisiteCheckDto[];
};

/** Recognize known template executables, without interpreting or executing shell commands. */
export function getRepositoryRunPrograms(command: string, platform: RepositoryRunPlatform): RepositoryRunProgram[] {
  const match = /^\s*(?:&\s+)?(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s;&|<>]+))/.exec(command);
  if (!match) return [];
  let executable = match[1] || match[2] || match[3];
  if (platform === 'windows') executable = executable.toLowerCase().replace(/\.(?:cmd|bat|exe|ps1)$/, '');
  if (executable === './gradlew' || executable === '.\\gradlew') return ['gradlew', 'java'];
  if (!Object.hasOwn(RUN_PROGRAM_LABELS, executable) || executable === 'gradlew') return [];
  const program = executable as RepositoryRunProgram;
  if (['npm', 'npx', 'pnpm', 'yarn'].includes(program)) return ['node', program];
  return program === 'mvn' ? ['java', program] : [program];
}

export function getRepositoryRunPrerequisiteIssues(steps: Array<Omit<RepositoryRunStepDto, 'id'>>, report?: RepositoryRunPrerequisitesDto | null) {
  const missing = new Set<RepositoryRunProgram>();
  const unknown = new Set<RepositoryRunProgram>();
  if (report)
    for (const step of steps) {
      const command = getRunPlatformCommand(step, report.platform);
      if (!command) continue;
      for (const program of getRepositoryRunPrograms(command.command, report.platform)) {
        const state = report.checks.find((check) => check.program === program && check.shell === command.shell)?.state;
        if (state === 'missing') missing.add(program);
        else if (state !== 'available') unknown.add(program);
      }
    }
  return { missing: [...missing], unknown: [...unknown] };
}

export const RUN_PREREQUISITE_ERROR_PREFIX = 'RUN_PREREQUISITES:';
export function describeRunPrerequisiteError(error: string, t: CatalogTranslateFn): string | null {
  if (!error.startsWith(RUN_PREREQUISITE_ERROR_PREFIX)) return null;
  try {
    const { missing, unknown } = JSON.parse(error.slice(RUN_PREREQUISITE_ERROR_PREFIX.length)) as {
      missing: RepositoryRunProgram[];
      unknown: RepositoryRunProgram[];
    };
    const labels = (programs: RepositoryRunProgram[]) => programs.map((program) => runProgramLabel(program, t)).join(', ');
    return missing.length
      ? t('native.runPrerequisites.missing', { programs: labels(missing) })
      : t('native.runPrerequisites.unknown', { programs: labels(unknown) });
  } catch {
    return null;
  }
}
