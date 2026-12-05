import type { BranchCleanupApi, BranchCleanupCandidate, BranchCleanupInspection, BranchCleanupOutcome } from '@/shared/ipc/branchCleanup';
import { normalizeCleanupPreferences } from '@/shared/git/branchCleanupProtection';
import { ok, type DemoRepository } from './demoRepository';
import { inspectDemoCleanup } from './demoBranchCleanupModel';
import { demoRepositoryFingerprint as cleanupFingerprint } from './demoRepositoryFingerprint';
import { canSelectForExtendedCleanup, resolveCleanupSelection } from '@/shared/git/branchCleanupSelection';
import { removeDemoBranchRef } from './demoBranchCommands';

type Plan = { inspection: BranchCleanupInspection; fingerprint: string; contextVersion: number };
const fail = (error: string) => ({ success: false as const, error });

function reviewedCandidateChanged(repo: DemoRepository, plan: Plan, candidate: BranchCleanupCandidate): boolean {
  const target = plan.inspection.targets.find((entry) => entry.id === candidate.targetId);
  if (!target || repo.activeRepo !== plan.inspection.repoPath || repo.contextVersion !== plan.contextVersion) return true;
  const fresh = inspectDemoCleanup(repo, plan.inspection.id, { local: target.id }, Date.now());
  const current = fresh.candidates.find((entry) => entry.id === candidate.id);
  return (
    !current ||
    current.oid !== candidate.oid ||
    !canSelectForExtendedCleanup(current) ||
    fresh.targets.find((entry) => entry.id === target.id)?.oid !== target.oid ||
    JSON.stringify(fresh.protectedPatterns) !== JSON.stringify(plan.inspection.protectedPatterns)
  );
}

export function createDemoBranchCleanupApi(repo: DemoRepository): BranchCleanupApi {
  const plans = new Map<string, Plan>();
  const operations = new Map<string, { cancelled: boolean }>();
  let writing = false;
  return {
    inspectBranchCleanup: async (request) => {
      if (request.repoPath !== repo.activeRepo || !request.operationId || operations.has(request.operationId) || writing) return repo.unavailable();
      const operation = { cancelled: false };
      operations.set(request.operationId, operation);
      const fingerprint = cleanupFingerprint(repo);
      try {
        await Promise.resolve();
        if (operation.cancelled) return fail('cancelled');
        if (fingerprint !== cleanupFingerprint(repo)) return fail('changed');
        const overrides = request.targetOverrides ?? {};
        if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || Object.values(overrides).some((value) => typeof value !== 'string'))
          return repo.unavailable();
        const inspection = inspectDemoCleanup(repo, crypto.randomUUID(), overrides, Date.now());
        for (const [id, plan] of plans) if (plan.inspection.expiresAt <= Date.now()) plans.delete(id);
        while (plans.size >= 16) plans.delete(plans.keys().next().value!);
        plans.set(inspection.id, { inspection, fingerprint, contextVersion: repo.contextVersion });
        return ok(structuredClone(inspection));
      } finally {
        operations.delete(request.operationId);
      }
    },
    executeBranchCleanup: async (request) => {
      const plan = plans.get(request.planId);
      if (!plan || plan.inspection.expiresAt <= Date.now()) return fail('expired');
      if (
        request.repoPath !== repo.activeRepo ||
        request.repoPath !== plan.inspection.repoPath ||
        plan.contextVersion !== repo.contextVersion ||
        (!request.confirmation && plan.fingerprint !== cleanupFingerprint(repo))
      )
        return fail('changed');
      if (writing || !request.operationId || operations.has(request.operationId)) return repo.unavailable();
      const selection = resolveCleanupSelection(plan.inspection.candidates, request);
      if ('error' in selection) return repo.unavailable();
      const operation = { cancelled: false };
      const outcomes: BranchCleanupOutcome[] = [];
      writing = true;
      operations.set(request.operationId, operation);
      plans.delete(request.planId);
      let fingerprint = plan.fingerprint;
      try {
        for (const candidate of selection.selected) {
          await Promise.resolve();
          const changed = request.confirmation ? reviewedCandidateChanged(repo, plan, candidate) : fingerprint !== cleanupFingerprint(repo);
          if (operation.cancelled || changed) {
            outcomes.push({
              id: candidate.id,
              name: candidate.name,
              kind: 'local',
              status: 'skipped',
              message: operation.cancelled ? 'cancelled' : 'changed',
            });
            continue;
          }
          const result = request.confirmation ? removeDemoBranchRef(repo, candidate.name) : repo.command('branch', '-D', candidate.name);
          outcomes.push({
            id: candidate.id,
            name: candidate.name,
            kind: 'local',
            status: result.success ? 'deleted' : 'failed',
            message: result.success ? 'deleted' : result.error,
          });
          if (!request.confirmation) fingerprint = cleanupFingerprint(repo);
        }
        return ok({ outcomes, cancelled: operation.cancelled });
      } finally {
        writing = false;
        operations.delete(request.operationId);
      }
    },
    cancelBranchCleanup: async (id) => {
      const operation = operations.get(id);
      if (!operation) return false;
      operation.cancelled = true;
      return true;
    },
    getBranchCleanupPreferences: async (path) =>
      path === repo.activeRepo ? ok({ protectedPatterns: [...repo.branchProtectionPatterns] }) : repo.unavailable(),
    saveBranchCleanupPreferences: async (path, preferences) => {
      if (path !== repo.activeRepo || writing) return repo.unavailable();
      try {
        const normalized = normalizeCleanupPreferences(preferences);
        repo.branchProtectionPatterns = normalized.protectedPatterns;
        repo.mark('setting-changed');
        return ok(structuredClone(normalized));
      } catch {
        return repo.unavailable();
      }
    },
  };
}
