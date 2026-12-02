import { FileCode2, LockKeyhole } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { SecretScanFindingDto } from '@/types/gitDtos';
import './secretScanFindings.css';

const RULE_LABELS: Record<string, string> = {
  'openai-project-api-key': 'ui.secretScanRules.openaiProjectApiKey',
  'openai-service-account-api-key': 'ui.secretScanRules.openaiServiceAccountApiKey',
  'anthropic-api-key': 'ui.secretScanRules.anthropicApiKey',
  'google-api-key': 'ui.secretScanRules.googleApiKey',
  'groq-api-key': 'ui.secretScanRules.groqApiKey',
  'openrouter-api-key': 'ui.secretScanRules.openrouterApiKey',
  'hugging-face-access-token': 'ui.secretScanRules.huggingFaceAccessToken',
  'replicate-api-token': 'ui.secretScanRules.replicateApiToken',
  'xai-api-key': 'ui.secretScanRules.xaiApiKey',
  'perplexity-api-key': 'ui.secretScanRules.perplexityApiKey',
  'together-ai-api-key': 'ui.secretScanRules.togetherAiApiKey',
  'fireworks-ai-api-key': 'ui.secretScanRules.fireworksAiApiKey',
  'aws-access-key-id': 'ui.secretScanRules.awsAccessKeyId',
  'github-token': 'ui.secretScanRules.githubToken',
  'github-fine-grained-pat': 'ui.secretScanRules.githubFineGrainedPat',
  'slack-token': 'ui.secretScanRules.slackToken',
  'stripe-live-key': 'ui.secretScanRules.stripeLiveKey',
  'jwt-token': 'ui.secretScanRules.jwtToken',
};

/** Only backend-redacted context is displayed. Missing redaction fails closed. */
function MaskedContext({ finding }: { finding: SecretScanFindingDto }) {
  const { t } = useI18n();
  // A PEM header can share a physical line with escaped key material. Keep the
  // entire line hidden even if an older scan only redacted the header itself.
  const contextLine = finding.ruleId === 'private-key-block' ? '[REDACTED_SECRET]' : finding.contextLine;
  const marker = contextLine.search(/\[REDACTED(?:_SECRET)?\]/);
  if (marker < 0) return <span className="secret-scan-finding__unavailable">{t('ui.secretScanFindings.noSafePreviewAvailable')}</span>;

  // Keep the finding in view, including when a minified line has a large prefix.
  const start = Math.max(0, marker - 100);
  const end = Math.min(contextLine.length, marker + 160);
  const preview = `${start ? '…' : ''}${contextLine.slice(start, end)}${end < contextLine.length ? '…' : ''}`;
  return preview.split(/(\[REDACTED(?:_SECRET)?\])/).map((part, index) =>
    /^\[REDACTED(?:_SECRET)?\]$/.test(part) ? (
      <span className="secret-scan-finding__mask" key={index}>
        {t('ui.secretScanFindings.secretHidden')}
      </span>
    ) : (
      part
    ),
  );
}

export function SecretScanFindings({ findings }: { findings: SecretScanFindingDto[] }) {
  const { t } = useI18n();
  const files = new Map<string, SecretScanFindingDto[]>();
  for (const finding of findings) {
    const group = files.get(finding.filePath) ?? [];
    group.push(finding);
    files.set(finding.filePath, group);
  }
  const sourceLabels = {
    staged: t('ui.secretScanFindings.indexStagedForCommit'),
    'to-push': t('ui.secretScanFindings.outgoingCommitHistory'),
    tag: t('ui.secretScanFindings.tagHistory'),
  };
  const severityLabels = { medium: t('ui.secretScanFindings.medium'), high: t('ui.secretScanFindings.high'), critical: t('ui.secretScanFindings.critical') };
  const ruleLabel = (ruleId: string) => {
    if (ruleId === 'private-key-block') return t('ui.secretScanFindings.privateKey');
    if (['credential-assignment', 'high-entropy-assignment', 'configuration-secret-assignment'].includes(ruleId)) {
      return t('ui.secretScanFindings.possibleCredentials');
    }
    const key = RULE_LABELS[ruleId];
    return key ? t(key) : ruleId;
  };

  return (
    <ol className="secret-scan-files" aria-label={t('ui.secretScanFindings.findingsByFile')}>
      {[...files].map(([filePath, matches]) => {
        const lastSlash = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
        return (
          <li className="secret-scan-file" key={filePath}>
            <div className="secret-scan-file__header">
              <FileCode2 size={17} aria-hidden="true" />
              <code>
                <span>{filePath.slice(0, lastSlash + 1)}</span>
                <strong>{filePath.slice(lastSlash + 1)}</strong>
              </code>
              <span className="secret-scan-file__count">{t('ui.secretScanFindings.matchCount', { count: matches.length })}</span>
            </div>
            <ol className="secret-scan-file__findings">
              {[...matches]
                .sort((a, b) => a.lineNumber - b.lineNumber)
                .map((finding) => (
                  <li className="secret-scan-finding" key={finding.id}>
                    <div className="secret-scan-finding__location">
                      <strong>{t('ui.secretScanFindings.lineLineNumber', { lineNumber: finding.lineNumber })}</strong>
                      <span>{sourceLabels[finding.source]}</span>
                      <span className={`secret-scan-finding__severity secret-scan-finding__severity--${finding.severity}`}>
                        {t('ui.secretScanFindings.riskLevel', { level: severityLabels[finding.severity] })}
                      </span>
                    </div>
                    <div className="secret-scan-finding__rule" title={finding.ruleId}>
                      <LockKeyhole size={13} aria-hidden="true" />
                      {ruleLabel(finding.ruleId)}
                    </div>
                    <pre className="secret-scan-finding__context">
                      <span className="secret-scan-finding__line-number" aria-hidden="true">
                        {finding.lineNumber}
                      </span>
                      <code>
                        <MaskedContext finding={finding} />
                      </code>
                    </pre>
                  </li>
                ))}
            </ol>
          </li>
        );
      })}
    </ol>
  );
}
