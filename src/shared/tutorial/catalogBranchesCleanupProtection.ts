import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchStep as s, branchPanel as panel, branchElement as element, branchValue as value } from './branchLessonHelpers';
import {
  branchCleanupRecipe as seed,
  cleanupMerged as merged,
  cleanupManual as manual,
  cleanupTrigger as trigger,
  cleanupMenuItem as menuItem,
  cleanupDialog as dialog,
  cleanupCandidate as candidate,
  cleanupCheckbox as checkbox,
  cleanupDialogAction as button,
  cleanupTarget as target,
  cleanupTargetId as targetId,
  cleanupProtection as field,
  cleanupSaveProtection as save,
  cleanupCustomPatterns as patterns,
  cleanupCustomText as text,
} from './branchCleanupHelpers';
const open = { open: 'dialog' as const };
const protection = { ...open, protection: true };
const protectedOpen = { ...protection, patterns };
export const TUTORIAL_BRANCHES_CLEANUP_PROTECTION: TutorialChapter = {
  id: 'branches-cleanup-protection',
  section: 'repo',
  title: lessonText('branchesCleanupProtection', 'branchesCleanupProtectionTitle'),
  description: lessonText('branchesCleanupProtection', 'branchesCleanupProtectionDescription'),
  question: lessonText('branchesCleanupProtection', 'branchesCleanupProtectionQuestion'),
  keywords: tutorialKeywords(lessonText('branchesCleanupProtection', 'branchesCleanupProtectionKeywords')),
  steps: [
    s('overview', lessonText('branchesCleanupProtection', 'overviewTitle'), lessonText('branchesCleanupProtection', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('actions', lessonText('branchesCleanupProtection', 'actionsTitle'), lessonText('branchesCleanupProtection', 'actionsDescription'), trigger, {
      prepare: seed(),
      completion: element(menuItem),
    }),
    s('open', lessonText('branchesCleanupProtection', 'openTitle'), lessonText('branchesCleanupProtection', 'openDescription'), menuItem, {
      prepare: seed({ open: 'menu' }),
      completion: element(target),
    }),
    s('comparison', lessonText('branchesCleanupProtection', 'comparisonTitle'), lessonText('branchesCleanupProtection', 'comparisonDescription'), target, {
      prepare: seed(open),
    }),
    s(
      'choose-target',
      lessonText('branchesCleanupProtection', 'chooseTargetTitle'),
      lessonText('branchesCleanupProtection', 'chooseTargetDescription'),
      target,
      { prepare: seed(open), completion: value(target, targetId(manual)) },
    ),
    s(
      'open-kept-target',
      lessonText('branchesCleanupProtection', 'openKeptTargetTitle'),
      lessonText('branchesCleanupProtection', 'openKeptTargetDescription'),
      '.branch-cleanup-kept > summary',
      { prepare: seed({ ...open, target: manual }), gesture: 'enter', completion: element('.branch-cleanup-kept[open]') },
    ),
    s(
      'target-protected',
      lessonText('branchesCleanupProtection', 'targetProtectedTitle'),
      lessonText('branchesCleanupProtection', 'targetProtectedDescription'),
      candidate(manual),
      { prepare: seed({ ...open, target: manual, kept: true }) },
    ),
    s(
      'restore-target',
      lessonText('branchesCleanupProtection', 'restoreTargetTitle'),
      lessonText('branchesCleanupProtection', 'restoreTargetDescription'),
      target,
      { prepare: seed({ ...open, target: manual }), completion: value(target, targetId('main')) },
    ),
    s('manual', lessonText('branchesCleanupProtection', 'manualTitle'), lessonText('branchesCleanupProtection', 'manualDescription'), candidate(manual), {
      prepare: seed(open),
    }),
    s(
      'protection',
      lessonText('branchesCleanupProtection', 'protectionTitle'),
      lessonText('branchesCleanupProtection', 'protectionDescription'),
      '.branch-cleanup-protection > summary',
      { prepare: seed(open), gesture: 'enter', completion: element('.branch-cleanup-protection[open]') },
    ),
    s('defaults', lessonText('branchesCleanupProtection', 'defaultsTitle'), lessonText('branchesCleanupProtection', 'defaultsDescription'), field, {
      prepare: seed(protection),
    }),
    s('pattern', lessonText('branchesCleanupProtection', 'patternTitle'), lessonText('branchesCleanupProtection', 'patternDescription'), field, {
      prepare: seed(protection),
      completion: value(field, text),
    }),
    s('dirty', lessonText('branchesCleanupProtection', 'dirtyTitle'), lessonText('branchesCleanupProtection', 'dirtyDescription'), button('confirm'), {
      prepare: seed({ ...protection, draftPatterns: text }),
    }),
    s('save', lessonText('branchesCleanupProtection', 'saveTitle'), lessonText('branchesCleanupProtection', 'saveDescription'), save, {
      prepare: seed({ ...protection, draftPatterns: text }),
      completion: element(candidate(merged[0]) + '.is-blocked'),
    }),
    s(
      'open-protected',
      lessonText('branchesCleanupProtection', 'openProtectedTitle'),
      lessonText('branchesCleanupProtection', 'openProtectedDescription'),
      '.branch-cleanup-kept > summary',
      { prepare: seed({ ...open, patterns }), gesture: 'enter', completion: element('.branch-cleanup-kept[open]') },
    ),
    s(
      'protected-merged',
      lessonText('branchesCleanupProtection', 'protectedMergedTitle'),
      lessonText('branchesCleanupProtection', 'protectedMergedDescription'),
      candidate(merged[0]),
      { prepare: seed({ ...open, patterns, kept: true }) },
    ),
    s(
      'protected-manual',
      lessonText('branchesCleanupProtection', 'protectedManualTitle'),
      lessonText('branchesCleanupProtection', 'protectedManualDescription'),
      candidate(manual),
      { prepare: seed({ ...open, patterns, kept: true }) },
    ),
    s(
      'other-group',
      lessonText('branchesCleanupProtection', 'otherGroupTitle'),
      lessonText('branchesCleanupProtection', 'otherGroupDescription'),
      candidate(merged[1]),
      { prepare: seed({ ...open, patterns }) },
    ),
    s(
      'edit-again',
      lessonText('branchesCleanupProtection', 'editAgainTitle'),
      lessonText('branchesCleanupProtection', 'editAgainDescription'),
      '.branch-cleanup-protection > summary',
      { prepare: seed({ ...open, patterns }), gesture: 'enter', completion: element('.branch-cleanup-protection[open]') },
    ),
    s('clear', lessonText('branchesCleanupProtection', 'clearTitle'), lessonText('branchesCleanupProtection', 'clearDescription'), field, {
      prepare: seed(protectedOpen),
      completion: value(field, ''),
    }),
    s('save-defaults', lessonText('branchesCleanupProtection', 'saveDefaultsTitle'), lessonText('branchesCleanupProtection', 'saveDefaultsDescription'), save, {
      prepare: seed({ ...protectedOpen, draftPatterns: '' }),
      completion: element(checkbox(merged[0]) + ':not(:disabled):checked'),
    }),
    s(
      'defaults-again',
      lessonText('branchesCleanupProtection', 'defaultsAgainTitle'),
      lessonText('branchesCleanupProtection', 'defaultsAgainDescription'),
      '.branch-cleanup-protection > summary',
      { prepare: seed(open), gesture: 'enter', completion: element('.branch-cleanup-protection[open]') },
    ),
    s('mandatory', lessonText('branchesCleanupProtection', 'mandatoryTitle'), lessonText('branchesCleanupProtection', 'mandatoryDescription'), field, {
      prepare: seed(protection),
    }),
    s('cancel', lessonText('branchesCleanupProtection', 'cancelTitle'), lessonText('branchesCleanupProtection', 'cancelDescription'), button('cancel'), {
      prepare: seed(protection),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('finish', lessonText('branchesCleanupProtection', 'finishTitle'), lessonText('branchesCleanupProtection', 'finishDescription'), panel, {
      prepare: seed(),
    }),
  ],
};
