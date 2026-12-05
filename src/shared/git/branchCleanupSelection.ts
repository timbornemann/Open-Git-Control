import type { BranchCleanupCandidate, ExecuteBranchCleanupRequest } from '../ipc/branchCleanup';

export function canSelectForExtendedCleanup(candidate: BranchCleanupCandidate): boolean {
  const explicitException = candidate.requiresForce || candidate.blocks.some((reason) => reason.code === 'primary-name');
  return candidate.blocks.every(({ code }) => code === 'primary-name' || code === 'not-candidate' || (code === 'other-comparison' && explicitException));
}

/** Validate the entire selection against the owning process's inspection before the first write. */
export function resolveCleanupSelection(
  candidates: BranchCleanupCandidate[],
  { selectedIds, confirmation }: ExecuteBranchCleanupRequest,
): { selected: BranchCleanupCandidate[] } | { error: string } {
  if (!Array.isArray(selectedIds) || !selectedIds.length || selectedIds.length > 10_000 || new Set(selectedIds).size !== selectedIds.length)
    return { error: 'backend.branchCleanup.invalidCleanupSelection' };
  if (confirmation !== undefined) {
    const ids = confirmation?.candidateIds;
    if (!Array.isArray(ids) || ids.length !== selectedIds.length || (confirmation.kind !== 'local' && confirmation.kind !== 'server'))
      return { error: 'backend.branchCleanup.invalidCleanupSelection' };
    const confirmed = new Set(ids);
    if (!selectedIds.every((id) => confirmed.has(id))) return { error: 'backend.branchCleanup.invalidCleanupSelection' };
  }
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const selected: BranchCleanupCandidate[] = [];
  for (const id of selectedIds) {
    const candidate = byId.get(id);
    if (!candidate) return { error: 'backend.branchCleanup.selectionContainsProtectedUnknownBranch' };
    if (confirmation) {
      if (candidate.kind !== confirmation.kind || !canSelectForExtendedCleanup(candidate))
        return { error: 'backend.branchCleanup.selectionContainsProtectedUnknownBranch' };
    } else {
      if (candidate.blocks.length || (candidate.kind === 'server' && candidate.classification === 'other'))
        return { error: 'backend.branchCleanup.selectionContainsProtectedUnknownBranch' };
      if (candidate.requiresForce) return { error: 'backend.branchCleanup.unmergedBranchesRequireExplicitAdditionalConfirmation' };
    }
    selected.push(candidate);
  }
  return { selected };
}
