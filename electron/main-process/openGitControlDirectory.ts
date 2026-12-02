import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'fs';
import * as path from 'path';
import { resolveRepositoryPathForCreate } from '../git/RepositoryPathSafety';
import { writeTextFileAtomically } from './atomicFile';
import { readBoundedTextFile } from './boundedTextFile';

export const OPEN_GIT_CONTROL_DIRECTORY = '.Open-Git-Control';
export const OPEN_GIT_CONTROL_README_FILE = 'README.md';

const PREVIOUS_REPOSITORY_README_CONTENT = `# Open Git Control repository data

This directory contains repository-local data created by [Open Git Control](https://github.com/timbornemann/Open-Git-Control):

- \`run.json\` is the repository-local workflow configuration for optional command workflows in the **Run** menu.
- \`planning.json\` contains this repository's project plan and todos.

Commit this directory when you want to share and version these workflows and planning data with your team. Both files are optional and are only created when their respective feature is used.

## Created with Open Git Control

[Open Git Control](https://github.com/timbornemann/Open-Git-Control) is a desktop app for working with local Git repositories. It brings together staging and commits, branches and remotes, a commit graph, GitHub tools, project planning, AI assistance, and configurable repository workflows.

- [Open the Open Git Control repository](https://github.com/timbornemann/Open-Git-Control)
- [View Open Git Control releases](https://github.com/timbornemann/Open-Git-Control/releases)
`;

const OPEN_GIT_CONTROL_README_CONTENT = PREVIOUS_REPOSITORY_README_CONTENT.replace('Both files are optional', 'These files are optional').replace(
  "- `planning.json` contains this repository's project plan and todos.",
  "- `planning.json` contains this repository's project plan and todos.\n- `secret-scan-allowlist.txt` contains shared secret-scan exceptions. Saved working-tree rules apply immediately; commit the file to share them with your team.",
);

const LEGACY_RUN_WORKFLOW_README_CONTENT = `# Open Git Control run workflows

This directory contains \`run.json\`, the repository-local workflow configuration used by Open Git Control's **Run** menu. It can define command steps for running, testing, formatting, starting, and building this repository. Open Git Control selects the command for the current platform and runs each configured step in order.

Commit this directory when you want to share the same repository workflows with your team.

## Created with Open Git Control

[Open Git Control](https://github.com/timbornemann/Open-Git-Control) is a desktop app for working with local Git repositories. It brings together staging and commits, branches and remotes, a commit graph, GitHub tools, project planning, AI assistance, and configurable repository workflows.

- [Open the Open Git Control repository](https://github.com/timbornemann/Open-Git-Control)
- [View Open Git Control releases](https://github.com/timbornemann/Open-Git-Control/releases)
`;

const pathExistsWithoutFollowingLinks = (filePath: string): boolean => {
  try {
    fs.lstatSync(filePath);
    return true;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
};

export function getOpenGitControlAssetPath(repoPath: string, fileName: string, label: string): string {
  const physicalRepoPath = fs.realpathSync(repoPath);
  const directoryPath = path.join(physicalRepoPath, OPEN_GIT_CONTROL_DIRECTORY);
  if (pathExistsWithoutFollowingLinks(directoryPath) && fs.lstatSync(directoryPath).isSymbolicLink()) {
    throw new NativeMessageError('backend.openGitControlDirectory.openGitControlDirectoryCannotSymbolicLink');
  }
  return resolveRepositoryPathForCreate(physicalRepoPath, `${OPEN_GIT_CONTROL_DIRECTORY}/${fileName}`, label);
}

export function ensureOpenGitControlReadme(repoPath: string): void {
  const readmePath = getOpenGitControlAssetPath(repoPath, OPEN_GIT_CONTROL_README_FILE, 'Open Git Control README path');
  if (!pathExistsWithoutFollowingLinks(readmePath)) {
    writeTextFileAtomically(readmePath, OPEN_GIT_CONTROL_README_CONTENT);
    return;
  }
  // A custom README is user data. Only inspect small regular files for the
  // exact legacy text; do not load an arbitrary committed file into memory.
  const stats = fs.lstatSync(readmePath);
  if (!stats.isFile() || stats.size > 64 * 1024) return;
  const existing = readBoundedTextFile(readmePath, 64 * 1024, 'Open Git Control README');
  if (existing === LEGACY_RUN_WORKFLOW_README_CONTENT || existing === PREVIOUS_REPOSITORY_README_CONTENT) {
    writeTextFileAtomically(readmePath, OPEN_GIT_CONTROL_README_CONTENT);
  }
}
