import { fieldArgument, nativeField, type NativeField } from './nativeField';
import { nativeMessage } from './main-process/nativeMessage';
import { NativeMessageError } from '../src/shared/nativeTranslation';
import { SecretAllowlistMatcher, type SecretAllowlistRule } from './SecretAllowlistMatcher';
import type { GitService } from './GitService';
import { scanLfsSecrets } from './git/GitLfsSecretScanner';
import { SecretScanProgress } from './git/SecretScanProgress';
import { SecretScanLongLine } from './git/SecretScanLongLine';
import type { SecretScanProgressDto, SecretScanPushScopeDto } from '../src/types/secretScan';
import type { PushSecretScanScope } from './git/PushSecretScanScope';
import { SecretScanHistoryCache, SECRET_SCAN_HISTORY_ENV, type HistoryScanEntry } from './git/SecretScanHistoryCache';
import type { GitRunOptions } from './git/GitProcessTypes';
import { expandPushScanSources } from './git/SecretScanPushRefspecs';

export type SecretScanStrictness = 'low' | 'medium' | 'high';
export type SecretScanSource = 'staged' | 'to-push' | 'tag';

// Keep batched `git show` invocations well below Windows' command-line limit,
// including SHA-256 object IDs and all fixed diff flags.
const MAX_COMMITS_PER_DIFF_PROCESS = 96;
const scanReadOptions = (options: Pick<GitRunOptions, 'signal' | 'envOverrides'> & { background?: boolean; preflight?: boolean }): GitRunOptions => ({
  signal: options.signal,
  envOverrides: options.envOverrides,
  requestedKind: options.preflight ? 'preflight' : options.background ? 'background' : undefined,
});
type PreparedHistory = Awaited<ReturnType<SecretScanHistoryCache['prepare']>>;
const includeStagedInScan = (options: { background?: boolean; pushScanScope?: PushSecretScanScope; pushArgs?: string[] }) =>
  !options.background && !options.pushScanScope && !options.pushArgs;
function historyBatchPlan(background: boolean | undefined, cache: PreparedHistory, commits: string[], history: SecretScanHistoryCache) {
  const idleCached = Boolean(background && cache && commits.every((oid) => history.get(cache.keys.get(oid))));
  return { idleCached, batchSize: idleCached ? commits.length : background ? 8 : MAX_COMMITS_PER_DIFF_PROCESS };
}
const reuseNotes = (count: number) => (count ? [nativeMessage('secretScan.reusedResults', { count })] : []);
function appendCachedFindings(findings: SecretScanFinding[], cached: HistoryScanEntry, source: SecretScanSource): boolean {
  for (const finding of cached.findings) {
    if (findings.length >= 1000) return true;
    findings.push({ ...finding, source, id: `${source}:${finding.filePath}:${finding.lineNumber}:${finding.ruleId}:${findings.length + 1}` });
  }
  return false;
}
function recordHistoryFinding(entry: HistoryScanEntry | undefined, finding: SecretScanFinding) {
  if (!entry) return;
  if (entry.findings.length >= 1000) entry.truncated = true;
  else entry.findings.push(finding);
}
function completeHistoryCheckpoint(progress: SecretScanProgress, count: number, notify?: (count: number) => void) {
  progress.completeBatch(count);
  notify?.(count);
}
async function verifyHistoryCheckpoint(cache: PreparedHistory, batch: string[], last: boolean) {
  // Earlier checkpoints protect just their own entries. The final checkpoint
  // must revalidate every path, including files from previously finished batches.
  await cache?.assertCurrent(last ? undefined : batch);
}
type SecretSeverity = 'medium' | 'high' | 'critical';

type PatternDefinition = {
  id: string;
  minStrictness: SecretScanStrictness;
  severity: SecretSeverity;
  regex: RegExp;
  configFileOnly?: boolean;
  validateMatch?: (match: RegExpMatchArray) => boolean;
};

type ParsedAllowlistRule = SecretAllowlistRule;

type DiffCandidateLine = {
  filePath: string;
  lineNumber: number;
  line: string;
  source: SecretScanSource;
};

export interface SecretScanFinding {
  id: string;
  ruleId: string;
  severity: SecretSeverity;
  source: SecretScanSource;
  filePath: string;
  lineNumber: number;
  contextLine: string;
}

export interface SecretScanResult {
  scanned: boolean;
  strictness: SecretScanStrictness;
  findings: SecretScanFinding[];
  notes: string[];
  /** True when at least one requested push source could not be fully inspected. */
  historyScanIncomplete?: boolean;
  pushScope?: SecretScanPushScopeDto;
  stats: {
    checkedLines: number;
    stagedLines: number;
    toPushLines: number;
    tagLines: number;
  };
}

const STRICTNESS_RANK: Record<SecretScanStrictness, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const SECRET_PATTERNS: PatternDefinition[] = [
  {
    id: 'openai-project-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bsk-proj-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'openai-service-account-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bsk-svcacct-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'anthropic-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bsk-ant-api\d{2,}-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'google-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bAIza[A-Za-z0-9_-]{30,}\b/,
  },
  {
    id: 'groq-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bgsk_[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'openrouter-api-key',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bsk-or-v1-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'hugging-face-access-token',
    minStrictness: 'low',
    severity: 'high',
    regex: /\bhf_[A-Za-z0-9]{20,}\b/,
  },
  {
    id: 'replicate-api-token',
    minStrictness: 'low',
    severity: 'high',
    regex: /\br8_[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'xai-api-key',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\bxai-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'perplexity-api-key',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\bpplx-[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'together-ai-api-key',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\btgp_v1_[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'fireworks-ai-api-key',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\bfw_[A-Za-z0-9_-]{20,}\b/,
  },
  {
    id: 'aws-access-key-id',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    id: 'github-token',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bgh[pousr]_[A-Za-z0-9_]{20,255}\b/,
  },
  {
    // Fine-grained personal access tokens (github_pat_...). These are not
    // matched by the gh[pousr]_ rule and, being unquoted in typical .env
    // assignments, are also missed by the credential-assignment rules.
    id: 'github-fine-grained-pat',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bgithub_pat_[A-Za-z0-9_]{20,255}\b/,
  },
  {
    id: 'slack-token',
    minStrictness: 'low',
    severity: 'critical',
    regex: /\bxox[baprs]-[A-Za-z0-9-]{10,255}\b/,
  },
  {
    id: 'stripe-live-key',
    minStrictness: 'low',
    severity: 'high',
    regex: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/,
  },
  {
    id: 'private-key-block',
    minStrictness: 'low',
    severity: 'critical',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    id: 'jwt-token',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
  },
  {
    id: 'credential-assignment',
    minStrictness: 'medium',
    severity: 'high',
    regex: /\b(?:api[_-]?key|secret|token|password|passwd|private[_-]?key)\b\s*[:=]\s*["'][^"']{12,}["']/i,
  },
  {
    id: 'high-entropy-assignment',
    minStrictness: 'high',
    severity: 'medium',
    regex: /\b(?:api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*["'][A-Za-z0-9+/_=-]{20,}["']/i,
  },
  {
    id: 'configuration-secret-assignment',
    minStrictness: 'medium',
    severity: 'high',
    configFileOnly: true,
    // Both repetitions are bounded: an unbounded name prefix or value (up to the
    // end-of-line lookahead) made every word boundary rescan the rest of the
    // line, so one crafted 1 MB line blocked the main process for minutes.
    // Longer values are rejected by isLikelyHighEntropySecret anyway.
    regex:
      /\b(?:[A-Za-z0-9]+[_-]){0,16}(?:api[_-]?(?:key|token)|access[_-]?(?:key|token)|auth(?:entication|orization)?[_-]?(?:key|token)|bearer[_-]?token|client[_-]?(?:secret|key)|consumer[_-]?(?:secret|key)|webhook[_-]?secret|signing[_-]?key|encryption[_-]?key|private[_-]?key|secret(?:[_-]?key)?|token|password|passwd|credential(?:s)?|key)\b\s*[:=]\s*["']?([A-Za-z0-9+/_=.-]{20,512})["']?(?=\s*(?:[#;].*)?$)/i,
    validateMatch: (match) => isLikelyHighEntropySecret(match[1] || ''),
  },
];

function normalizePathForMatch(filePath: string): string {
  return (filePath || '').replace(/\\/g, '/').toLowerCase();
}

function isConfigurationFile(filePath: string): boolean {
  const fileName = normalizePathForMatch(filePath).split('/').pop() || '';
  return /^\.env(?:\..+)?$/.test(fileName) || /\.(?:env|ini|conf|cfg|config|properties)$/.test(fileName);
}

function isLikelyHighEntropySecret(value: string): boolean {
  if (value.length < 20 || value.length > 512) return false;

  const characterClasses = [/[a-z]/.test(value), /[A-Z]/.test(value), /\d/.test(value), /[+/_=.-]/.test(value)].filter(Boolean).length;
  return characterClasses >= 3 && new Set(value).size >= 10;
}

function parseAllowlist(rawAllowlist: string): ParsedAllowlistRule[] {
  if (!rawAllowlist || !rawAllowlist.trim()) {
    return [];
  }

  const rules: ParsedAllowlistRule[] = [];
  const lines = rawAllowlist.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (trimmed.startsWith('path:')) {
      const value = trimmed.slice(5).trim();
      if (value) {
        rules.push({ kind: 'path', value: normalizePathForMatch(value) });
      }
      continue;
    }

    if (trimmed.startsWith('regex:')) {
      const value = trimmed.slice(6).trim();
      if (!value) {
        continue;
      }
      try {
        rules.push({ kind: 'regex', pattern: new RegExp(value, 'i'), timedOut: false });
      } catch {
        // Ignore malformed allowlist regex entries.
      }
      continue;
    }

    rules.push({ kind: 'text', value: trimmed.toLowerCase() });
  }

  return rules;
}

function isAllowlisted(findingCandidate: { filePath: string; line: string; ruleId: string }, rules: ParsedAllowlistRule[]): boolean {
  if (rules.length === 0) {
    return false;
  }

  const normalizedPath = normalizePathForMatch(findingCandidate.filePath);
  const normalizedLine = findingCandidate.line.toLowerCase();
  const normalizedRuleId = findingCandidate.ruleId.toLowerCase();

  return rules.some((rule) => {
    if (rule.kind === 'path') {
      return normalizedPath.includes(rule.value);
    }
    if (rule.kind === 'text') {
      return normalizedPath.includes(rule.value) || normalizedLine.includes(rule.value) || normalizedRuleId.includes(rule.value);
    }
    return false; // Regex rules are evaluated only in the worker.
  });
}

function patternEnabledForStrictness(pattern: PatternDefinition, strictness: SecretScanStrictness): boolean {
  return STRICTNESS_RANK[pattern.minStrictness] <= STRICTNESS_RANK[strictness];
}

function sanitizeContextLine(line: string): string {
  // A PEM block can occupy one physical line through escaped newlines. Redact
  // that whole line so no key body leaks into this or another finding's preview.
  if (SECRET_PATTERNS.some((pattern) => pattern.id === 'private-key-block' && pattern.regex.test(line))) return '[REDACTED_SECRET]';
  const replacedQuotedValues = line.replace(/(["'])([^"'\\]{8,})(\1)/g, (_full, quote: string) => `${quote}[REDACTED]${quote}`);
  const sanitized = SECRET_PATTERNS.reduce((sanitized, pattern) => {
    const flags = `${pattern.regex.flags.replace('g', '')}g`;
    return sanitized.replace(new RegExp(pattern.regex.source, flags), '[REDACTED_SECRET]');
  }, replacedQuotedValues);
  if (sanitized.length <= 2048) return sanitized;
  const marker = sanitized.indexOf('[REDACTED');
  let start = Math.max(0, marker < 0 ? 0 : marker - 1024);
  if (start && sanitized.charCodeAt(start) >= 0xdc00 && sanitized.charCodeAt(start) <= 0xdfff) start--;
  let end = Math.min(sanitized.length, start + 2048);
  if (sanitized.charCodeAt(end - 1) >= 0xd800 && sanitized.charCodeAt(end - 1) <= 0xdbff) end--;
  return `${start ? '…' : ''}${sanitized.slice(start, end)}${end < sanitized.length ? '…' : ''}`;
}

/** Redact detected credentials in AI context while retaining ordinary code literals. */
export function redactAiContext(text: string): string {
  return SECRET_PATTERNS.reduce(
    (value, pattern) => value.replace(new RegExp(pattern.regex.source, `${pattern.regex.flags.replace('g', '')}g`), '[REDACTED_SECRET]'),
    text,
  );
}

function decodeGitQuotedPath(rawPath: string): string | null {
  const value = rawPath.trim();
  if (!value) return null;
  if (!(value.startsWith('"') && value.endsWith('"'))) return value;

  const escaped = value.slice(1, -1);
  const bytes: number[] = [];
  let decoded = '';
  const flushBytes = () => {
    if (bytes.length === 0) return;
    decoded += Buffer.from(bytes).toString('utf8');
    bytes.length = 0;
  };

  for (let index = 0; index < escaped.length; index += 1) {
    const char = escaped[index];
    if (char !== '\\') {
      flushBytes();
      decoded += char;
      continue;
    }

    const next = escaped[index + 1];
    if (!next) return null;
    if (/[0-7]/.test(next)) {
      const octal = escaped.slice(index + 1, index + 4);
      if (!/^[0-7]{3}$/.test(octal)) return null;
      bytes.push(Number.parseInt(octal, 8));
      index += 3;
      continue;
    }

    flushBytes();
    const escapes: Record<string, string> = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', '"': '"' };
    decoded += escapes[next] ?? next;
    index += 1;
  }
  flushBytes();
  return decoded;
}

function parsePatchTargetPath(line: string): string | null {
  const match = line.match(/^\+\+\+\s+(.+)$/);
  if (!match) return null;
  const decoded = decodeGitQuotedPath(match[1]);
  if (!decoded || decoded === '/dev/null') return null;
  return decoded.startsWith('b/') ? decoded.slice(2) : decoded;
}

function normalizeSecretScanRevision(value: unknown, label: NativeField): string {
  const revision = String(value || '').trim();
  if (!revision || revision.length > 255 || revision.startsWith('-') || /[\0\r\n]/.test(revision)) {
    throw new NativeMessageError('backend.secretScan.invalidLabelSecretScan', { label: fieldArgument(label) });
  }
  return revision;
}

function normalizeSecretScanRemote(value: unknown): string | undefined {
  const remote = String(value || '').trim();
  if (!remote) return undefined;
  if (remote.length > 512 || remote.startsWith('-') || /[\0\r\n]/.test(remote)) {
    throw new NativeMessageError('backend.secretScan.invalidPushDestinationRemoteSecretScan');
  }
  return remote;
}

export class SecretScanService {
  private readonly historyCache = new SecretScanHistoryCache();

  constructor(private readonly gitService: GitService) {}

  async scanPushDiffs(options: {
    repoPath: string;
    strictness: SecretScanStrictness;
    allowlistText: string;
    signal?: AbortSignal;
    onProgress?: (checkedLines: number) => void;
    onScanProgress?: (progress: SecretScanProgressDto) => void;
    includeTags?: boolean;
    revisions?: string[];
    excludeRemote?: string;
    pushArgs?: string[];
    /** Main-owned freshly verified endpoint scope; never provided through IPC. */
    pushScanScope?: PushSecretScanScope;
    /** Restricts the scan to the staged diff, for the fast pre-commit check. */
    includePushHistory?: boolean;
    /** Internal-only Git environment overrides, used for private AI indexes. */
    envOverrides?: NodeJS.ProcessEnv;
    stagedBaseTree?: string;
    /** Main-only idle preflight: local history, no mutable staged content or UI events. */
    background?: boolean;
    /** Local warm-up hint only. Never used as the authorized scope of a push. */
    preflightCommits?: string[];
    /** Durable idle jobs yield at a verified checkpoint when a push takes over. */
    preflight?: boolean;
    shouldYield?: () => boolean;
    onHistoryBatch?: (commits: string[]) => void;
    onHistoryBatchComplete?: (count: number) => void;
  }): Promise<SecretScanResult> {
    options = { ...options, envOverrides: { ...options.envOverrides, ...SECRET_SCAN_HISTORY_ENV } };
    const readOptions = scanReadOptions(options);
    const read = (args: string[]) =>
      this.gitService.runner ? this.gitService.runner.run(options.repoPath, args, readOptions) : this.gitService.runCommandAtPath(options.repoPath, args);
    const strictness = options.strictness;
    const allowlistRules = parseAllowlist(options.allowlistText || '');
    const longLineAllowlistRules = allowlistRules.filter((rule) => rule.kind === 'path');
    const matcher = allowlistRules.some((rule) => rule.kind === 'regex') ? new SecretAllowlistMatcher(allowlistRules, options.signal) : undefined;
    try {
      const notes: string[] = [...(options.pushScanScope?.notes ?? [])];
      const longLineNote = nativeMessage('backend.secretScan.veryLongLinesWereScannedInOverlappingSegments');
      const findings: SecretScanFinding[] = [];
      let historyScanIncomplete = options.pushScanScope?.historyScanIncomplete === true;
      let stagedLines = 0;
      let toPushLines = 0;
      let tagLines = 0;
      let findingLimitNoted = false;
      let activeHistoryEntry: HistoryScanEntry | undefined;
      let lastBackgroundYield = Date.now();
      const progress = new SecretScanProgress(options.onScanProgress, options.pushScanScope?.summary);
      progress.phase('preparing');
      const pushPlan = options.pushArgs && !options.pushScanScope ? await this.resolvePushPlan(options.repoPath, options.pushArgs) : null;
      if (pushPlan && options.includePushHistory !== false) notes.push(nativeMessage('backend.secretScan.fullHistoryScanRequestHasNoVerifiedEndpoint'));
      const scannedCommits = new Set<string>();
      const scannedLfs = new Set<string>();
      const mediaCache: { value?: Promise<string> } = {};
      let reusedCommits = 0;
      const scanLfs = async (commits: string[] | null, source: SecretScanSource, cache?: Awaited<ReturnType<SecretScanHistoryCache['prepare']>>) => {
        const lfsNotes = await scanLfsSecrets(
          options.repoPath,
          this.gitService.runner,
          commits,
          scannedLfs,
          (candidate) => scanCandidate({ ...candidate, source }),
          { ...options, ...readOptions, mediaCache, ...(commits && cache ? { paths: cache.lfsPaths(commits), pointers: cache.pointers } : {}) },
        );
        if (lfsNotes.length) {
          notes.push(...lfsNotes);
          historyScanIncomplete = true;
        }
      };

      const scanCandidate = async (candidate: DiffCandidateLine, fragment?: { first: boolean; last: boolean; seen: Set<string> }) => {
        if (options.signal?.aborted) return;
        if (!fragment || fragment.first) {
          if (activeHistoryEntry) activeHistoryEntry.checkedLines++;
          if (candidate.source === 'staged') stagedLines += 1;
          else if (candidate.source === 'tag') tagLines += 1;
          else toPushLines += 1;
        }
        const checkedLines = stagedLines + toPushLines + tagLines;
        if (checkedLines % 128 === 0 && Date.now() - lastBackgroundYield >= 8) {
          await new Promise<void>((resolve) => {
            setImmediate(resolve);
          });
          options.signal?.throwIfAborted();
          lastBackgroundYield = Date.now();
        }
        progress.lines(checkedLines);
        if (checkedLines % 250 === 0) options.onProgress?.(checkedLines);
        for (const pattern of SECRET_PATTERNS) {
          if (fragment?.seen.has(pattern.id)) continue;
          if (!patternEnabledForStrictness(pattern, strictness)) continue;
          if (pattern.configFileOnly && !isConfigurationFile(candidate.filePath)) continue;
          const match = candidate.line.match(pattern.regex);
          if (!match || (pattern.validateMatch && !pattern.validateMatch(match))) continue;
          if (fragment && !fragment.last && pattern.configFileOnly && !/^\s*[#;]/.test(candidate.line.slice(match.index! + match[0].length))) continue;
          const finding = { filePath: candidate.filePath, line: candidate.line, ruleId: pattern.id };
          // Partial/normalized content must not manufacture a content-regex
          // allowlist match that would not match the complete original line.
          if (fragment ? isAllowlisted(finding, longLineAllowlistRules) : matcher ? await matcher.test(finding) : isAllowlisted(finding, allowlistRules))
            continue;
          fragment?.seen.add(pattern.id);
          const detected: SecretScanFinding = {
            id: `${candidate.source}:${candidate.filePath}:${candidate.lineNumber}:${pattern.id}:${findings.length + 1}`,
            ruleId: pattern.id,
            severity: pattern.severity,
            source: candidate.source,
            filePath: candidate.filePath,
            lineNumber: candidate.lineNumber,
            // A credential can begin in an earlier fragment. Never expose its
            // unrecognizable tail as context for another finding on that line.
            contextLine: fragment ? nativeMessage('output.secretScan.redactedSECRETLongLinePreviewOmitted') : sanitizeContextLine(candidate.line),
          };
          recordHistoryFinding(activeHistoryEntry, detected);
          if (findings.length >= 1000) {
            if (!findingLimitNoted) {
              notes.push(nativeMessage('backend.secretScan.secretScanFindingLimitReached1000AdditionalFindings'));
              findingLimitNoted = true;
            }
            continue;
          }
          findings.push(detected);
        }
      };

      const streamDiff = async (args: string[], source: SecretScanSource, capture?: Map<string, HistoryScanEntry>) => {
        let currentFile = '';
        let currentNewLineNumber = 0;
        let combinedParentCount = 0;
        let longLine: SecretScanLongLine | undefined;
        const consumeLine = async (line: string) => {
          const marker = capture && /^OGC_SECRET_COMMIT:([a-f0-9]{40,64})$/.exec(line);
          if (marker && args.includes(marker[1])) {
            activeHistoryEntry = { checkedLines: 0, findings: [], longLines: false };
            capture!.set(marker[1], activeHistoryEntry);
            currentFile = '';
            currentNewLineNumber = 0;
            return;
          }
          if (line.startsWith('diff --')) {
            // Never retain the prior file for a malformed or quoted header.
            // The following +++ line provides the authoritative target path.
            currentFile = '';
            currentNewLineNumber = 0;
            combinedParentCount = 0;
            return;
          }
          const patchTargetPath = parsePatchTargetPath(line);
          if (patchTargetPath !== null) {
            currentFile = patchTargetPath;
            return;
          }
          const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
          if (hunkMatch) {
            currentNewLineNumber = Number(hunkMatch[1]) || 0;
            combinedParentCount = 0;
            return;
          }
          const combinedHunkMatch = line.match(/^(@{3,})\s+(.*?)\+(\d+)(?:,\d+)?\s+\1/);
          if (combinedHunkMatch) {
            currentNewLineNumber = Number(combinedHunkMatch[3]) || 0;
            combinedParentCount = combinedHunkMatch[1].length - 1;
            return;
          }
          if (!currentFile || currentNewLineNumber <= 0) return;
          if (combinedParentCount > 0) {
            const prefix = line.slice(0, combinedParentCount);
            if (prefix.length !== combinedParentCount || !/^[ +\-]+$/.test(prefix)) return;
            if ([...prefix].every((character) => character === '+')) {
              await scanCandidate({
                filePath: currentFile,
                lineNumber: currentNewLineNumber,
                line: line.slice(combinedParentCount),
                source,
              });
            }
            if (![...prefix].every((character) => character === '-')) currentNewLineNumber += 1;
            return;
          }
          if (line.startsWith('+') && !line.startsWith('+++')) {
            await scanCandidate({
              filePath: currentFile,
              lineNumber: currentNewLineNumber,
              line: line.slice(1),
              source,
            });
            currentNewLineNumber += 1;
            return;
          }
          if (line.startsWith(' ')) currentNewLineNumber += 1;
        };
        await this.gitService.streamCommandLinesAtPath(
          options.repoPath,
          args,
          async (line, fragment) => {
            if (!fragment) return consumeLine(line);
            if (fragment.first) {
              const prefix = combinedParentCount || 1;
              const added = combinedParentCount ? /^\++$/.test(line.slice(0, prefix)) : line.startsWith('+') && !line.startsWith('+++');
              if (added && currentFile && currentNewLineNumber > 0) {
                const seen = new Set<string>();
                const filePath = currentFile,
                  lineNumber = currentNewLineNumber;
                longLine = new SecretScanLongLine((window, first, last) =>
                  scanCandidate({ filePath, lineNumber, line: window, source }, { first, last, seen }),
                );
                if (activeHistoryEntry) activeHistoryEntry.longLines = true;
                if (!notes.includes(longLineNote)) {
                  notes.push(longLineNote);
                }
                line = line.slice(prefix);
              } else {
                // Removed/context lines and diff metadata still advance the
                // parser exactly once, rather than once per output fragment.
                await consumeLine(line);
              }
            }
            if (longLine) await longLine.consume(line, fragment.last);
            if (fragment.last) {
              if (longLine) currentNewLineNumber++;
              longLine = undefined;
            }
          },
          options.signal,
          { ...readOptions, redactOutput: false, fragmentLongLines: true },
        );
        activeHistoryEntry = undefined;
      };

      const scanCommits = async (commits: string[], source: SecretScanSource) => {
        const commitsToScan: string[] = [];
        for (const commitHash of commits) {
          if (scannedCommits.has(commitHash)) continue;
          scannedCommits.add(commitHash);
          commitsToScan.push(commitHash);
        }

        if (commitsToScan.length) progress.beginCommits(commitsToScan.length, source === 'tag');
        let cache: Awaited<ReturnType<SecretScanHistoryCache['prepare']>>;
        if (commitsToScan.length && this.gitService.runner) {
          try {
            cache = await this.historyCache.prepare(
              options.repoPath,
              commitsToScan,
              JSON.stringify([strictness, options.allowlistText]),
              this.gitService.runner,
              readOptions,
            );
          } catch (error) {
            options.signal?.throwIfAborted();
            if ((error as Error)?.name === 'AbortError') throw error;
            // Cache failure never replaces or skips the ordinary secret scan.
          }
        }
        const { idleCached, batchSize } = historyBatchPlan(options.background, cache, commitsToScan, this.historyCache);
        for (let offset = 0; offset < commitsToScan.length; offset += batchSize) {
          if (options.shouldYield?.()) {
            historyScanIncomplete = true;
            break;
          }
          options.signal?.throwIfAborted();
          const batch = commitsToScan.slice(offset, offset + batchSize);
          options.onHistoryBatch?.(batch);
          // LFS files are mutable outside Git's object store. Always recheck
          // their availability and integrity, including when patches are cached.
          if (!idleCached) await scanLfs(batch, source, cache);
          const missing: string[] = [];
          let reusedLines = 0;
          for (const oid of batch) {
            const cached = this.historyCache.get(cache?.keys.get(oid));
            if (!cached) {
              missing.push(oid);
              continue;
            }
            if (source === 'tag') tagLines += cached.checkedLines;
            else toPushLines += cached.checkedLines;
            reusedLines += cached.checkedLines;
            if (appendCachedFindings(findings, cached, source)) {
              if (!findingLimitNoted) notes.push(nativeMessage('backend.secretScan.secretScanFindingLimitReached1000AdditionalFindings'));
              findingLimitNoted = true;
            }
            if (cached.longLines && !notes.includes(longLineNote)) notes.push(longLineNote);
          }
          const captured = cache ? new Map<string, HistoryScanEntry>() : undefined;
          if (missing.length)
            await streamDiff(
              [
                'show',
                cache ? '--format=OGC_SECRET_COMMIT:%H' : '--format=',
                '--diff-merges=first-parent',
                '--no-ext-diff',
                '--no-textconv',
                '--no-color',
                '--unified=0',
                '--find-renames',
                '--find-copies',
                ...missing,
              ],
              source,
              captured,
            );
          options.signal?.throwIfAborted();
          await verifyHistoryCheckpoint(cache, batch, offset + batch.length >= commitsToScan.length);
          if (captured && !matcher?.timedOutCount)
            for (const [oid, entry] of captured) if (!entry.truncated) this.historyCache.put(cache!.keys.get(oid)!, entry);
          if (reusedLines) progress.lines(stagedLines + toPushLines + tagLines);
          reusedCommits += batch.length - missing.length;
          progress.reused(batch.length - missing.length);
          completeHistoryCheckpoint(progress, batch.length, options.onHistoryBatchComplete);
        }
      };

      const parseCommitList = (raw: string) =>
        raw
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(line));

      const normalizeRequestedRevisions = (revisions: string[] | undefined): string[] =>
        [...new Set((revisions || []).map((revision) => String(revision || '').trim()).filter(Boolean))].map((revision) =>
          normalizeSecretScanRevision(revision, nativeField('pushSourceRevision')),
        );

      const excludedRemote = normalizeSecretScanRemote(pushPlan?.excludeRemote ?? options.excludeRemote);
      // A push guard must not trust remote-tracking refs to establish that a
      // commit is already published. They can be stale after a force-push (or
      // simply before the next fetch), which would otherwise exclude a commit
      // that the pending push can publish again. For an explicit source, scan
      // its full reachable history instead. The upstream fallback below remains
      // precise because Git calculates that range from the selected upstream.
      const remoteExclusionArgs =
        pushPlan || options.revisions?.length ? [] : excludedRemote ? ['--not', `--remotes=${excludedRemote}`] : ['--not', '--remotes'];

      const scanRequestedRevisions = async (revisions: string[], continueOnFailure = false): Promise<boolean> => {
        let scannedSource = false;
        for (const revision of revisions) {
          progress.phase('preparing');
          try {
            const commitsRaw = await read(['rev-list', '--reverse', '--topo-order', revision, ...remoteExclusionArgs]);
            const commits = parseCommitList(commitsRaw);
            await scanCommits(commits, 'to-push');
            scannedSource = true;
            notes.push(
              commits.length > 0
                ? nativeMessage('secretScan.scannedPushSource', { count: commits.length, revision })
                : nativeMessage('backend.secretScan.noUnpublishedCommitsFoundRequestedPushSourceRevision', { revision }),
            );
          } catch (error) {
            if (isAbortError(error)) throw error;
            historyScanIncomplete = true;
            if (!continueOnFailure) throw error;
            notes.push(nativeMessage('backend.secretScan.couldNotInspectRequestedPushSourceRevisionContinuing', { revision }));
          }
        }
        return scannedSource;
      };

      const isAbortError = (error: unknown): boolean => options.signal?.aborted === true || (error as { name?: string } | null)?.name === 'AbortError';

      const scanUpstreamAheadCommits = async () => {
        const upstreamRefRaw = await read(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
        const upstreamRef = normalizeSecretScanRevision(upstreamRefRaw, nativeField('upstreamRevision'));
        if (!upstreamRef) return;
        const commitsRaw = await read(['rev-list', '--reverse', '--topo-order', `${upstreamRef}..HEAD`]);
        const commits = parseCommitList(commitsRaw);
        await scanCommits(commits, 'to-push');
        notes.push(
          commits.length > 0
            ? nativeMessage('secretScan.scannedAhead', { count: commits.length, upstreamRef })
            : nativeMessage('backend.secretScan.noCommitsFoundAheadUpstreamRef', { upstreamRef }),
        );
      };

      const scanPushSourceCommits = async () => {
        const requestedRevisions = normalizeRequestedRevisions(pushPlan?.revisions ?? options.revisions);
        if (requestedRevisions.length > 0) {
          const scannedRequestedSource = await scanRequestedRevisions(requestedRevisions, Boolean(pushPlan || options.revisions?.length));
          if (!scannedRequestedSource && !requestedRevisions.includes('HEAD')) {
            const scannedHead = await scanRequestedRevisions(['HEAD'], true);
            if (!scannedHead) {
              notes.push(nativeMessage('backend.secretScan.couldNotInspectCommitSourcePushStagedDiff'));
            }
          }
          return;
        }
        if (pushPlan) {
          // An explicit deletion refspec, push.default=nothing, or a tag-only
          // configured refspec intentionally has no branch source. Falling back to
          // @{upstream} here scans unrelated commits and can falsely block a push.
          notes.push(nativeMessage('backend.secretScan.requestedPushHasNoBranchCommitSourceScan'));
          return;
        }
        try {
          await scanUpstreamAheadCommits();
        } catch (error) {
          if (isAbortError(error)) throw error;
          try {
            await scanRequestedRevisions(['HEAD']);
          } catch (fallbackError) {
            if (isAbortError(fallbackError)) throw fallbackError;
            throw new NativeMessageError('backend.secretScan.couldNotDetermineCommitsThatWouldPushedSecret');
          }
        }
      };

      const scanTagCommits = async () => {
        if (!options.includeTags && !pushPlan?.includeTags) return;
        progress.phase('preparing');
        try {
          const tagOnlyCommitsRaw = await read(['rev-list', '--reverse', '--topo-order', '--tags', ...remoteExclusionArgs]);
          const tagOnlyCommits = parseCommitList(tagOnlyCommitsRaw);
          await scanCommits(tagOnlyCommits, 'tag');
          if (tagOnlyCommits.length > 0) {
            notes.push(nativeMessage('secretScan.checkedTagCommits', { count: tagOnlyCommits.length }));
          }
        } catch (error) {
          if (isAbortError(error)) throw error;
          throw new NativeMessageError('backend.secretScan.couldNotDetermineTagCommitsThatWouldPushed');
        }
      };

      if (options.stagedBaseTree && !/^[0-9a-f]{40,64}$/.test(options.stagedBaseTree)) throw new NativeMessageError('backend.secretScan.invalidScanBaseTree');
      const includeStaged = includeStagedInScan(options);
      if (includeStaged) {
        progress.phase('staged');
        await streamDiff(
          ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-color', '--unified=0', ...(options.stagedBaseTree ? [options.stagedBaseTree] : [])],
          'staged',
        );
      }
      if (options.includePushHistory !== false) {
        progress.phase('preparing');
        if (options.background && options.preflightCommits) {
          if (options.preflightCommits.some((oid) => !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(oid)))
            throw new NativeMessageError('backend.secretScan.invalidPreflightCommit');
          await scanCommits(options.preflightCommits, 'to-push');
        } else if (options.pushScanScope) {
          await scanCommits(options.pushScanScope.historyCommits, 'to-push');
          await scanCommits(options.pushScanScope.tagCommits, 'tag');
        } else {
          await scanPushSourceCommits();
          await scanTagCommits();
        }
      }
      if (includeStaged) {
        progress.phase('lfs');
        await scanLfs(null, 'staged');
      }

      options.onProgress?.(stagedLines + toPushLines + tagLines);
      notes.push(...reuseNotes(reusedCommits));
      options.signal?.throwIfAborted();
      progress.phase('verifying');
      const timedOutAllowlistRules = matcher?.timedOutCount ?? 0;
      if (timedOutAllowlistRules > 0) {
        notes.push(nativeMessage('secretScan.allowlistTimeout', { timedOutAllowlistRules }));
      }

      return {
        scanned: true,
        strictness,
        findings,
        notes,
        historyScanIncomplete: historyScanIncomplete || undefined,
        ...(options.pushScanScope ? { pushScope: options.pushScanScope.summary } : {}),
        stats: {
          checkedLines: stagedLines + toPushLines + tagLines,
          stagedLines,
          toPushLines,
          tagLines,
        },
      };
    } finally {
      await matcher?.dispose();
    }
  }

  /**
   * Fast, local pre-commit scan. It deliberately inspects only the staged
   * patch, so creating a commit never waits for remote or history traversal.
   */
  async scanStagedDiffs(options: {
    repoPath: string;
    strictness: SecretScanStrictness;
    allowlistText: string;
    signal?: AbortSignal;
    onProgress?: (checkedLines: number) => void;
    envOverrides?: NodeJS.ProcessEnv;
    stagedBaseTree?: string;
  }): Promise<SecretScanResult> {
    return this.scanPushDiffs({ ...options, includePushHistory: false });
  }

  private async resolvePushPlan(repoPath: string, rawArgs: string[]): Promise<{ revisions: string[]; excludeRemote?: string; includeTags: boolean }> {
    const args = rawArgs.map((arg) => String(arg || ''));
    const values = args.filter((arg) => arg && !arg.startsWith('-'));
    const explicitRemote = values[0] || '';
    const explicitRefspecs = values.slice(1);
    const read = async (gitArgs: string[]): Promise<string> => {
      try {
        return (await this.gitService.runCommandAtPath(repoPath, gitArgs)).trim();
      } catch {
        return '';
      }
    };
    const currentBranch = await read(['symbolic-ref', '--quiet', '--short', 'HEAD']);
    const remote =
      explicitRemote ||
      (currentBranch ? await read(['config', '--get', `branch.${currentBranch}.pushRemote`]) : '') ||
      (await read(['config', '--get', 'remote.pushDefault'])) ||
      (currentBranch ? await read(['config', '--get', `branch.${currentBranch}.remote`]) : '') ||
      'origin';
    const configuredRemotes = new Set(
      (await read(['remote']))
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    );
    const excludeRemote = configuredRemotes.has(remote) ? remote : undefined;
    let includeTags = args.includes('--tags') || args.includes('--follow-tags');

    const normalizeRefspecSource = (refspec: string): string | null => {
      const normalized = refspec.replace(/^\+/, '');
      if (normalized.startsWith('^')) return null;
      const source = normalized.includes(':') ? normalized.slice(0, normalized.indexOf(':')) : normalized;
      if (!source) return null;
      if (source.startsWith('refs/tags/')) {
        includeTags = true;
        return null;
      }
      return source;
    };

    if (explicitRefspecs.length > 0) {
      const sources = explicitRefspecs.map(normalizeRefspecSource).filter((source): source is string => Boolean(source));
      const revisions = await expandPushScanSources(sources, explicitRefspecs.includes(':'), args, (query) =>
        this.gitService.runCommandAtPath(repoPath, query),
      );
      return { revisions, excludeRemote, includeTags };
    }

    const configuredPush = excludeRemote ? await read(['config', '--get-all', `remote.${excludeRemote}.push`]) : '';
    if (configuredPush) {
      const revisions = new Set<string>();
      for (const refspec of configuredPush
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)) {
        const source = normalizeRefspecSource(refspec);
        if (!source) continue;
        if (source.includes('*')) {
          const localHeads = await read(['for-each-ref', '--format=%(refname)', 'refs/heads']);
          localHeads
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .forEach((ref) => revisions.add(ref));
        } else {
          revisions.add(source);
        }
      }
      return { revisions: [...revisions], excludeRemote, includeTags };
    }

    const pushDefault = (await read(['config', '--get', 'push.default'])).toLowerCase() || 'simple';
    if (pushDefault === 'nothing') return { revisions: [], excludeRemote, includeTags };
    if (pushDefault === 'matching') {
      const localHeads = (await read(['for-each-ref', '--format=%(refname)', 'refs/heads']))
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (!excludeRemote) return { revisions: localHeads, includeTags };
      const remotePrefix = `refs/remotes/${excludeRemote}/`;
      const remoteBranches = new Set(
        (await read(['for-each-ref', '--format=%(refname)', remotePrefix]))
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((ref) => ref.startsWith(remotePrefix))
          .map((ref) => ref.slice(remotePrefix.length)),
      );
      return {
        revisions: localHeads.filter((ref) => remoteBranches.has(ref.replace(/^refs\/heads\//, ''))),
        excludeRemote,
        includeTags,
      };
    }
    if (!currentBranch) {
      throw new NativeMessageError('backend.secretScan.couldNotDetermineSourceBranchRequestedPushSecret');
    }
    // With Git's default push modes (simple, current, and upstream), the
    // source that is sent is the commit currently checked out. Using HEAD
    // rather than spelling the local branch ref is equivalent for the push,
    // but it also avoids a false incomplete-scan fallback when a branch ref
    // cannot be resolved while HEAD is perfectly readable. This matters for
    // an "Everything up-to-date" push just as much as for a real update.
    return { revisions: ['HEAD'], excludeRemote, includeTags };
  }
}
