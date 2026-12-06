import { describe, expect, it } from 'vitest';
import { APP_LANGUAGES } from '@/shared/languages';
import { TUTORIAL_CHAPTERS } from '@/shared/tutorial/catalog';
import { practiceCommitHash } from '@/shared/tutorial/exampleGitIds';
import { DemoRepository } from './demoRepository';
import { matchesTutorialWorkingTree } from './matchesTutorialWorkingTree';

describe.each(APP_LANGUAGES)('reset lessons in %s', (language) => {
  it.each(['soft', 'mixed', 'hard'])('recognizes the working tree after confirming a %s reset', (mode) => {
    const chapter = TUTORIAL_CHAPTERS.find((chapter) => chapter.id === 'reset-' + mode);
    const step = chapter?.steps.find((step) => step.id === 'guard-confirm');
    const rule = step?.completion;
    const workingTree = rule?.kind === 'all' && rule.conditions.find((condition) => condition.kind === 'working-tree');
    if (!step || !workingTree) throw new Error('Missing working-tree condition on reset confirmation');

    const repo = new DemoRepository();
    repo.reset(step, language);
    expect(matchesTutorialWorkingTree(repo, workingTree, language)).toBe(false);
    expect(repo.command('reset', '--' + mode, practiceCommitHash(3)).success).toBe(true);
    expect(matchesTutorialWorkingTree(repo, workingTree, language)).toBe(true);
  });
});
