import { CLEANUP_OID, type CleanupContext, type CleanupGit, type CleanupInternalTarget } from './branchCleanupModel';

// Keep even SHA-256 argument lists below the Windows command line limit. The
// graph cap bounds both process output and the amount of work per traversal.
const TIPS_PER_BATCH = 128;
const MAX_GRAPH_COMMITS = 20_000;

type Tip = { oid: string; target?: CleanupInternalTarget; requests: Array<{ mergeSha: string }> };

export async function countOutside(git: CleanupGit, repo: string, oid: string, target: string) {
  try {
    const raw = (await git.run(repo, ['rev-list', '--count', oid, '--not', target, '--'])).trim();
    return /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null;
  } catch {
    return null;
  }
}

async function commitDates(git: CleanupGit, repo: string, oids: string[], context: CleanupContext) {
  const dates = new Map<string, number>();
  for (let offset = 0; offset < oids.length; offset += TIPS_PER_BATCH) {
    context.ensureActive();
    const batch = oids.slice(offset, offset + TIPS_PER_BATCH);
    try {
      // Missing merge SHAs are common after a rebase. Only a positive commit
      // record authorizes using a tip or a comparison target in the graph.
      const output = await git.run(repo, ['rev-list', '--no-walk=unsorted', '--timestamp', '--ignore-missing', '--end-of-options', ...batch, '--']);
      for (const line of output.split(/\r?\n/)) {
        const [timestamp, oid] = line.split(' ');
        if (CLEANUP_OID.test(oid) && /^\d+$/.test(timestamp)) dates.set(oid, Number(timestamp) * 1000);
      }
    } catch {
      context.ensureActive();
      // Unverified objects cannot establish ancestry or inactivity.
    }
  }
  return dates;
}

function readParents(raw: string) {
  const parents = new Map<string, string[]>();
  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue;
    const [oid, ...links] = line.split(' ');
    if (parents.size >= MAX_GRAPH_COMMITS || !CLEANUP_OID.test(oid) || links.some((link) => !CLEANUP_OID.test(link))) return null;
    parents.set(oid, links);
  }
  return parents;
}

// rev-list lists the union of commits reachable from these tips but not from
// the target. For each tip, follow only edges inside that union. A shared
// ancestor of two merge parents counts once, just as in rev-list --count.
function reachableCount(parents: Map<string, string[]>, tip: string) {
  const visited = new Set<string>();
  const pending = [tip];
  while (pending.length) {
    const oid = pending.pop()!;
    if (visited.has(oid)) continue;
    const links = parents.get(oid);
    if (!links) continue;
    visited.add(oid);
    for (const link of links) pending.push(link);
  }
  return visited.size;
}

async function countTips(git: CleanupGit, repo: string, target: string, tips: string[], context: CleanupContext) {
  const counts = new Map<string, number>();
  for (let offset = 0; offset < tips.length; offset += TIPS_PER_BATCH) {
    context.ensureActive();
    const batch = tips.slice(offset, offset + TIPS_PER_BATCH);
    let parents = null;
    try {
      const raw = await git.run(repo, ['rev-list', '--parents', `--max-count=${MAX_GRAPH_COMMITS + 1}`, ...batch, '--not', target, '--']);
      parents = readParents(raw);
    } catch {
      context.ensureActive();
    }
    // Never infer that a missing tip is merged from a truncated/failed walk.
    // Fall back to the original exact query for exceptionally large histories.
    for (const oid of batch) {
      context.ensureActive();
      const count = parents ? reachableCount(parents, oid) : await countOutside(git, repo, oid, target);
      if (count !== null) counts.set(oid, count);
    }
  }
  return counts;
}

export async function readCleanupHistory(git: CleanupGit, repo: string, tips: Tip[], incomplete: boolean, context: CleanupContext) {
  const oids = new Set<string>();
  const byTarget = new Map<string, Set<string>>();
  for (const { oid, target, requests } of tips) {
    oids.add(oid);
    if (!target || incomplete) continue;
    oids.add(target.oid);
    const group = byTarget.get(target.oid) ?? new Set<string>();
    group.add(oid);
    for (const { mergeSha } of requests) {
      oids.add(mergeSha);
      group.add(mergeSha);
    }
    byTarget.set(target.oid, group);
  }
  const dates = await commitDates(git, repo, [...oids], context);
  const counts = new Map<string, Map<string, number>>();
  for (const [target, group] of byTarget) {
    if (!dates.has(target)) continue;
    const present = [...group].filter((oid) => dates.has(oid));
    counts.set(target, await countTips(git, repo, target, present, context));
  }
  return {
    dates,
    count: (oid: string, target?: CleanupInternalTarget) => (target ? (counts.get(target.oid)?.get(oid) ?? null) : null),
  };
}
