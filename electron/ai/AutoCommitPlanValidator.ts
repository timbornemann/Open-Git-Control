import { nativeText, NativeMessageError } from '../../src/shared/nativeTranslation';
import { normalizeAppLanguage } from '../../src/shared/languages';
import type { AutoCommitContext, AutoCommitGroup } from './AutoCommitPlanTypes';
import { fallbackPlannedMessage, validatePlannedMessage, type CommitPolicy } from './AutoCommitMessagePolicy';
import { parseJsonFromText } from './jsonResponse';

export function validateAutoCommitPlan(raw: string, context: AutoCommitContext, policy: CommitPolicy): AutoCommitGroup[] {
  if (raw.length > 512 * 1024) throw new NativeMessageError('backend.autoCommitPlanValidator.planResponseExceedsSizeLimit');
  const parsed = parseJsonFromText(raw);
  if (!parsed || !Array.isArray(parsed.groups) || !parsed.groups.length || parsed.groups.length > context.changes.length)
    throw new NativeMessageError('backend.autoCommitPlanValidator.returnNonemptyGroupsArray');
  const byId = new Map(context.changes.map((change) => [change.id, change]));
  const assignment = new Map<string, number>();
  const staged = context.changes.filter((change) => change.source === 'staged');
  const groups = parsed.groups.map((value: unknown, index: number): AutoCommitGroup => {
    if (!value || typeof value !== 'object') throw new NativeMessageError('backend.autoCommitPlanValidator.invalidGroup');
    const item = value as Record<string, unknown>;
    if (!Array.isArray(item.changeIds) || !item.changeIds.length) throw new NativeMessageError('backend.autoCommitPlanValidator.eachGroupMustContainChangeIds');
    const ids = item.changeIds as unknown[];
    for (const id of ids) {
      if (typeof id !== 'string' || !byId.has(id))
        throw new NativeMessageError('backend.autoCommitPlanValidator.unknownChangeIDValue', { value: String(id).slice(0, 50) });
      if (assignment.has(id)) throw new NativeMessageError('backend.autoCommitPlanValidator.changeAssignedMoreThanOnceId', { id });
      assignment.set(id, index);
    }
    const changeIds = ids as string[];
    const source = byId.get(changeIds[0])!.source;
    if (changeIds.some((id) => byId.get(id)!.source !== source))
      throw new NativeMessageError('backend.autoCommitPlanValidator.stagedAndWorktreeChangesMustSeparate');
    if (source === 'staged' && (index !== 0 || changeIds.length !== staged.length))
      throw new NativeMessageError('backend.autoCommitPlanValidator.allStagedChangesMustFormExactlyFirstCommit');
    if (typeof item.rationale !== 'string' || !item.rationale.trim() || item.rationale.length > 1000)
      throw new NativeMessageError('backend.autoCommitPlanValidator.eachGroupNeedsShortFactualRationale');
    return { id: `group-${index + 1}`, source, changeIds, ...validatePlannedMessage(item, policy), rationale: item.rationale.trim(), messageSource: 'ai' };
  });
  if (assignment.size !== byId.size)
    throw new NativeMessageError('backend.autoCommitPlanValidator.missingChangeIDsValue', {
      value: [...byId.keys()]
        .filter((id) => !assignment.has(id))
        .slice(0, 30)
        .join(', '),
    });
  for (const edge of context.relationships) {
    if (edge.strong && assignment.get(edge.from) !== assignment.get(edge.to))
      throw new NativeMessageError('backend.autoCommitPlanValidator.relatedChangesFromAndMustStayTogetherReason', {
        from: edge.from,
        to: edge.to,
        reason: edge.reason,
      });
  }
  return groups;
}

export function fallbackAutoCommitPlan(context: AutoCommitContext, policy: CommitPolicy): AutoCommitGroup[] {
  return (['staged', 'worktree'] as const).flatMap((source) => {
    const changes = context.changes.filter((change) => change.source === source);
    if (!changes.length) return [];
    return [
      {
        id: `fallback-${source}`,
        source,
        changeIds: changes.map((change) => change.id),
        ...fallbackPlannedMessage(changes, policy),
        messageSource: 'fallback' as const,
        rationale: nativeText(normalizeAppLanguage(policy.aiCommitMessageLanguage), 'commit.combinedFallback'),
      },
    ];
  });
}
