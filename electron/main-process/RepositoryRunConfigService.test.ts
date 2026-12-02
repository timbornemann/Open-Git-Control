import { rememberNativeLanguage } from './settingsFile';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { RepositoryRunConfigService, normalizeRepositoryRunConfig } from './RepositoryRunConfigService';
import { createEmptyRepositoryRunConfig } from '../../src/types/repositoryRun';

const temporaryDirectories: string[] = [];
const createRepository = () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-run-config-'));
  temporaryDirectories.push(directory);
  return directory;
};

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

describe('RepositoryRunConfigService', () => {
  it('skips oversized package manifests while detecting workflow templates', () => {
    const repoPath = createRepository();
    const manifest = path.join(repoPath, 'package.json');
    fs.writeFileSync(manifest, '');
    fs.truncateSync(manifest, 256 * 1024 + 1);
    expect(new RepositoryRunConfigService().read(repoPath).templates).toEqual([]);
  });

  it('rejects an oversized configuration before replacing an existing one', () => {
    const repoPath = createRepository();
    const service = new RepositoryRunConfigService();
    service.write(repoPath, createEmptyRepositoryRunConfig());
    const file = service.getConfigPath(repoPath);
    const original = fs.readFileSync(file, 'utf8');
    const config = createEmptyRepositoryRunConfig();
    config.actions.run.steps = Array.from({ length: 24 }, (_, index) => ({
      id: String(index),
      label: 'Large step',
      parser: 'none' as const,
      windows: { shell: 'powershell' as const, command: 'x'.repeat(16_000) },
    }));
    expect(() => service.write(repoPath, config)).toThrow('too large');
    expect(fs.readFileSync(file, 'utf8')).toBe(original);
  });

  it('keeps a missing configuration empty and does not create files while reading', () => {
    const repoPath = createRepository();
    const service = new RepositoryRunConfigService();

    const state = service.read(repoPath);

    expect(state.exists).toBe(false);
    expect(state.config?.actions.run.steps).toEqual([]);
    expect(fs.existsSync(state.configPath)).toBe(false);
    expect(fs.existsSync(path.join(repoPath, '.Open-Git-Control', 'README.md'))).toBe(false);
  });

  it('writes a validated configuration below .Open-Git-Control', () => {
    const repoPath = createRepository();
    const service = new RepositoryRunConfigService();
    const config = createEmptyRepositoryRunConfig();
    config.actions.test.steps.push({
      id: 'test',
      label: 'Test',
      parser: 'vitest-jest',
      windows: { shell: 'powershell', command: 'npm test' },
      macos: { shell: 'zsh', command: 'npm test' },
      linux: { shell: 'bash', command: 'npm test' },
    });

    service.write(repoPath, config);

    expect(JSON.parse(fs.readFileSync(path.join(repoPath, '.Open-Git-Control', 'run.json'), 'utf8'))).toEqual(config);
    const readme = fs.readFileSync(path.join(repoPath, '.Open-Git-Control', 'README.md'), 'utf8');
    expect(readme).toContain('repository-local workflow configuration');
    expect(readme).toContain('https://github.com/timbornemann/Open-Git-Control');
    expect(readme).toContain('https://github.com/timbornemann/Open-Git-Control/releases');
  });

  it('writes new workflow documentation in the selected language and keeps existing repository text on a language change', () => {
    const repoPath = createRepository();
    const service = new RepositoryRunConfigService();
    const readmePath = path.join(repoPath, '.Open-Git-Control', 'README.md');
    try {
      rememberNativeLanguage('de');
      service.write(repoPath, createEmptyRepositoryRunConfig());
      const german = fs.readFileSync(readmePath, 'utf8');
      expect(german).toContain('# Repository-Daten von Open Git Control');
      expect(german).toContain('`planning.json`');
      rememberNativeLanguage('en');
      service.write(repoPath, createEmptyRepositoryRunConfig());
      expect(fs.readFileSync(readmePath, 'utf8')).toBe(german);
    } finally {
      rememberNativeLanguage('en');
    }
  });

  it('keeps an existing run-workflow README unchanged', () => {
    const repoPath = createRepository();
    const readmePath = path.join(repoPath, '.Open-Git-Control', 'README.md');
    fs.mkdirSync(path.dirname(readmePath));
    fs.writeFileSync(readmePath, '# Team-specific workflow notes\n', 'utf8');

    new RepositoryRunConfigService().write(repoPath, createEmptyRepositoryRunConfig());

    expect(fs.readFileSync(readmePath, 'utf8')).toBe('# Team-specific workflow notes\n');
  });

  it('updates the former generated workflow README with the planning-file description', () => {
    const repoPath = createRepository();
    const readmePath = path.join(repoPath, '.Open-Git-Control', 'README.md');
    fs.mkdirSync(path.dirname(readmePath));
    fs.writeFileSync(
      readmePath,
      `# Open Git Control run workflows

This directory contains \`run.json\`, the repository-local workflow configuration used by Open Git Control's **Run** menu. It can define command steps for running, testing, formatting, starting, and building this repository. Open Git Control selects the command for the current platform and runs each configured step in order.

Commit this directory when you want to share the same repository workflows with your team.

## Created with Open Git Control

[Open Git Control](https://github.com/timbornemann/Open-Git-Control) is a desktop app for working with local Git repositories. It brings together staging and commits, branches and remotes, a commit graph, GitHub tools, project planning, AI assistance, and configurable repository workflows.

- [Open the Open Git Control repository](https://github.com/timbornemann/Open-Git-Control)
- [View Open Git Control releases](https://github.com/timbornemann/Open-Git-Control/releases)
`,
      'utf8',
    );

    new RepositoryRunConfigService().write(repoPath, createEmptyRepositoryRunConfig());

    expect(fs.readFileSync(readmePath, 'utf8')).toContain('`planning.json`');
  });

  it('rejects a symlinked run-configuration directory', () => {
    const repoPath = createRepository();
    const externalDirectory = createRepository();
    const configDirectory = path.join(repoPath, '.Open-Git-Control');
    try {
      fs.symlinkSync(externalDirectory, configDirectory, process.platform === 'win32' ? 'junction' : 'dir');
    } catch {
      // Some locked-down Windows environments disallow creating junctions. The
      // production path is still covered where the platform permits them.
      return;
    }

    expect(() => new RepositoryRunConfigService().write(repoPath, createEmptyRepositoryRunConfig())).toThrow('cannot be a symbolic link');
    expect(fs.existsSync(path.join(externalDirectory, 'run.json'))).toBe(false);
  });

  it('rejects unsupported shells instead of passing an arbitrary executable to the runner', () => {
    const config = createEmptyRepositoryRunConfig();
    config.actions.run.steps.push({
      id: 'run',
      label: 'Run',
      parser: 'none',
      windows: { shell: 'bash' as any, command: 'echo unsafe' },
    });

    expect(() => normalizeRepositoryRunConfig(config)).toThrow('not supported on windows');
  });
});
