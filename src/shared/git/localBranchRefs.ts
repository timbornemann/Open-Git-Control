export const BRANCH_WORKTREE_FORMAT = '--format=%(refname)%00%(HEAD)%00%(worktreepath)%00';

export const validLocalRef = (ref: string) =>
  ref.startsWith('refs/heads/') &&
  !ref.endsWith('.') &&
  !ref.includes('..') &&
  !ref.includes('@{') &&
  !/[ \u007f~^:?*\[\\]/u.test(ref) &&
  !Array.from(ref).some((character) => character.charCodeAt(0) < 32) &&
  ref.split('/').every((part) => part && !part.startsWith('.') && !part.endsWith('.lock'));
